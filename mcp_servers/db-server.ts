// Servidor MCP "reservas-db" (SDK v2): consulta la base de reservas en SOLO LECTURA y crea
// reservas a través de la API. Decisión y capas de seguridad: docs/adr/0004-mcp-base-de-datos.md.
//   1. Rol agente_lectura de Postgres: solo SELECT, transacción read only, timeout 3 s, sin teléfonos.
//   2. Cada consulta corre en BEGIN READ ONLY ... ROLLBACK: nunca se confirma nada.
//   3. Una sola sentencia SELECT/WITH (mcp_servers/sql.ts).
//   4. Máximo 50 filas por consulta.
//   5. Auditoría: cada llamada queda en logs/auditoria.jsonl (mcp_servers/auditoria.ts).
// Las escrituras NO van por SQL: crear_reserva llama a POST /api/reservas (reglas en un solo lugar).
//   npm run mcp:db   → stdio (lo arranca el cliente MCP)
// NUNCA escribir en stdout (console.log): en stdio es el canal del protocolo. Logs → stderr.
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { McpServer } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import pg from "pg";
import * as z from "zod/v4";
import { auditar, type RegistroAuditoria } from "./auditoria";
import { conLimite, MAX_FILAS, validarConsulta } from "./sql";

const RAIZ = process.env.FS_RAIZ ?? fileURLToPath(new URL("..", import.meta.url));
// Credencial de DESARROLLO del rol de solo lectura (la activa supabase/seed.sql; no es un secreto).
const URL_BASE =
  process.env.MCP_DB_URL ?? "postgresql://agente_lectura:agente_lectura_local@127.0.0.1:54322/postgres";
const URL_API = process.env.RESERVAS_API ?? "http://localhost:3000";

// Las columnas date (OID 1082) llegan como texto "AAAA-MM-DD". Sin esto, pg las convierte en Date
// con la zona de la máquina y el agente ve "2026-11-27T05:00:00.000Z" (o hasta el día anterior).
pg.types.setTypeParser(pg.types.builtins.DATE, (valor) => valor);

const pool = new pg.Pool({ connectionString: URL_BASE, max: 2 });

const SOLO_LECTURA = { readOnlyHint: true, openWorldHint: false } as const;

function log(...partes: unknown[]) {
  console.error("[reservas-db]", ...partes);
}

/** Error con un mensaje apto para el agente (el detalle técnico solo va a stderr). */
class ErrorDeHerramienta extends Error {}

/** Registra la llamada en la auditoría sin que un fallo al registrar rompa la herramienta. */
async function registrar(registro: RegistroAuditoria) {
  try {
    await auditar(RAIZ, registro);
  } catch (error) {
    log("no se pudo escribir la auditoría:", error);
  }
}

/** Ejecuta la herramienta, la audita y convierte errores en isError. */
async function ejecutar(herramienta: string, entrada: Record<string, unknown>, accion: () => Promise<string>) {
  try {
    const texto = await accion();
    await registrar({ herramienta, entrada, resultado: "ok" });
    return { content: [{ type: "text" as const, text: texto }] };
  } catch (error) {
    const mensaje = error instanceof ErrorDeHerramienta ? error.message : "No se pudo completar la operación.";
    if (!(error instanceof ErrorDeHerramienta)) log("error inesperado:", error);
    await registrar({ herramienta, entrada, resultado: `bloqueado/error: ${mensaje}` });
    return { isError: true, content: [{ type: "text" as const, text: mensaje }] };
  }
}

/** Corre una consulta de lectura dentro de una transacción READ ONLY que siempre se deshace. */
async function leer(sql: string, valores: unknown[] = []): Promise<Record<string, unknown>[]> {
  let cliente: pg.PoolClient;
  try {
    cliente = await pool.connect();
  } catch (error) {
    log("sin conexión:", error);
    throw new ErrorDeHerramienta("No hay conexión con la base. ¿Corriste npx supabase start?");
  }
  try {
    await cliente.query("begin read only");
    const resultado = await cliente.query(sql, valores);
    return resultado.rows;
  } catch (error) {
    if (error instanceof pg.DatabaseError) throw new ErrorDeHerramienta(`La base rechazó la consulta: ${error.message}`);
    throw error;
  } finally {
    await cliente.query("rollback").catch(() => {});
    cliente.release();
  }
}

async function nombresDeTablas(): Promise<string[]> {
  // information_schema solo muestra lo que agente_lectura puede ver.
  const filas = await leer(
    "select table_name from information_schema.tables where table_schema = 'public' order by table_name",
  );
  return filas.map((f) => String(f.table_name));
}

async function esquemaSql(): Promise<string> {
  const carpeta = path.join(RAIZ, "supabase", "migrations");
  const archivos = (await readdir(carpeta)).filter((a) => a.endsWith(".sql")).sort();
  const partes = await Promise.all(
    archivos.map(async (a) => `-- ===== ${a} =====\n${await readFile(path.join(carpeta, a), "utf8")}`),
  );
  return partes.join("\n");
}

function crearServidor(): McpServer {
  const servidor = new McpServer({ name: "reservas-db", version: "1.0.0" });

  servidor.registerTool(
    "listar_tablas",
    {
      description:
        "Lista las tablas de la base de reservas de canchas que se pueden consultar (solo lectura), una por línea.",
      inputSchema: z.object({}),
      annotations: SOLO_LECTURA,
    },
    async () => ejecutar("listar_tablas", {}, async () => (await nombresDeTablas()).join("\n")),
  );

  servidor.registerTool(
    "describir_tabla",
    {
      description:
        "Devuelve las columnas visibles de una tabla (nombre, tipo, si es obligatoria). Solo lectura. " +
        "De clientes solo se ven id y nombre: el teléfono es un dato personal y no está disponible.",
      inputSchema: z.object({ tabla: z.string().min(1).describe("Nombre de la tabla, por ejemplo 'reservas'.") }),
      annotations: SOLO_LECTURA,
    },
    async ({ tabla }) =>
      ejecutar("describir_tabla", { tabla }, async () => {
        if (!(await nombresDeTablas()).includes(tabla)) throw new ErrorDeHerramienta(`La tabla '${tabla}' no existe`);
        // Parámetro ($1), nunca texto pegado en el SQL.
        const columnas = await leer(
          `select column_name as columna, data_type as tipo, is_nullable = 'NO' as obligatoria
             from information_schema.columns
            where table_schema = 'public' and table_name = $1
            order by ordinal_position`,
          [tabla],
        );
        return JSON.stringify(columnas, null, 2);
      }),
  );

  servidor.registerTool(
    "consulta_sql",
    {
      description:
        `Ejecuta UNA consulta SELECT (o WITH ... SELECT) de PostgreSQL sobre la base de reservas y devuelve hasta ${MAX_FILAS} ` +
        "filas en JSON. Solo lectura: no puede insertar, modificar ni borrar. Máximo 3 s por consulta. " +
        "Antes de escribir SQL, lee el resource esquema://reservas para usar los nombres reales de tablas y columnas. " +
        "Las fechas de las reservas están en la zona del negocio (America/Lima).",
      inputSchema: z.object({ sql: z.string().describe("Una sola consulta SELECT, sin ';' intermedios.") }),
      annotations: SOLO_LECTURA,
    },
    async ({ sql }) =>
      ejecutar("consulta_sql", { sql }, async () => {
        const validacion = validarConsulta(sql);
        if (!validacion.ok) throw new ErrorDeHerramienta(validacion.error);
        const filas = await leer(conLimite(validacion.sql));
        const aviso =
          filas.length > MAX_FILAS ? `\n(se muestran solo las primeras ${MAX_FILAS} filas; agrega filtros o agrupa)` : "";
        return JSON.stringify(filas.slice(0, MAX_FILAS), null, 2) + aviso;
      }),
  );

  servidor.registerTool(
    "crear_reserva",
    {
      description:
        "Crea una reserva PENDIENTE llamando a la API del sistema (POST /api/reservas), que valida horario, " +
        "fecha no pasada, tarifa y choque con otra reserva, y fija el precio. No escribe en la base directamente. " +
        "Requiere la app corriendo (npm run dev). Si el bloque ya está ocupado, responde un error de choque (409).",
      inputSchema: z.object({
        cliente_id: z.number().int().positive().describe("Id del cliente."),
        cancha_id: z.number().int().positive().describe("Id de la cancha (1, 2 o 3)."),
        fecha: z.string().describe("Fecha AAAA-MM-DD (hora de Lima), por ejemplo '2026-12-10'."),
        hora_inicio: z.number().int().describe("Hora de inicio del bloque de 1 hora, de 10 a 22."),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    async (datos) =>
      ejecutar("crear_reserva", datos, async () => {
        let respuesta: Response;
        try {
          respuesta = await fetch(`${URL_API}/api/reservas`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(datos),
          });
        } catch {
          throw new ErrorDeHerramienta(`La API no responde en ${URL_API}. ¿Está corriendo npm run dev?`);
        }
        const cuerpo = await respuesta.json().catch(() => null);
        if (respuesta.status !== 201) {
          const e = cuerpo?.error;
          const detalle = e ? `${e.codigo}: ${e.mensaje}${e.campos ? ` ${JSON.stringify(e.campos)}` : ""}` : "sin detalle";
          throw new ErrorDeHerramienta(`La API rechazó la reserva (${respuesta.status}) ${detalle}`);
        }
        return JSON.stringify(cuerpo, null, 2);
      }),
  );

  servidor.registerResource(
    "esquema",
    "esquema://reservas",
    {
      title: "Esquema de la base de reservas",
      description: "Todas las migraciones SQL en orden: tablas, restricciones, índices y reglas de la base.",
      mimeType: "text/plain",
    },
    async (uri) => ({ contents: [{ uri: uri.href, mimeType: "text/plain", text: await esquemaSql() }] }),
  );

  servidor.registerPrompt(
    "analizar_reservas",
    {
      title: "Analizar reservas",
      description: "Plantilla para analizar las reservas de las canchas con las herramientas de este servidor.",
      argsSchema: z.object({
        enfoque: z.string().optional().describe("Qué analizar, por ejemplo 'canchas y horas más reservadas'."),
      }),
    },
    ({ enfoque }) => ({
      messages: [
        {
          role: "user" as const,
          content: {
            type: "text" as const,
            text:
              `Analiza las reservas de las canchas con enfoque en: ${enfoque ?? "canchas y horas más reservadas"}.\n` +
              "1. Lee el resource esquema://reservas para entender las tablas.\n" +
              "2. Usa consulta_sql solo con consultas SELECT (no modifiques datos). Ignora las reservas canceladas " +
              "salvo que el análisis sea sobre cancelaciones.\n" +
              "3. Responde con una tabla breve y 3 conclusiones para el negocio.",
          },
        },
      ],
    }),
  );

  return servidor;
}

serveStdio(crearServidor);
log("listo por stdio");
