// Servidor MCP "reservas-contexto" (SDK v2): búsqueda por significado en el código y la documentación
// del proyecto, usando el índice de rag/ (docs/adr/0005-rag-del-codigo.md). Solo lectura.
//   npm run mcp:contexto   → stdio (lo arranca el cliente MCP)
// Requiere el índice: npm run rag:indexar (y reindexar tras cambios importantes).
// NUNCA escribir en stdout (console.log): en stdio es el canal del protocolo. Logs → stderr.
import { McpServer } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import * as z from "zod/v4";
import { buscar, SinIndice } from "../rag/buscar";

/** Tope de fragmentos por llamada: aunque el agente pida más, no se llena su contexto. */
export const MAX_FRAGMENTOS = 8;

function log(...partes: unknown[]) {
  console.error("[reservas-contexto]", ...partes);
}

function crearServidor(): McpServer {
  const servidor = new McpServer({ name: "reservas-contexto", version: "1.0.0" });

  servidor.registerTool(
    "buscar_codigo",
    {
      description:
        "Busca por SIGNIFICADO (no por texto exacto) en el código TypeScript y la documentación Markdown del " +
        "proyecto de reservas de canchas. Devuelve los fragmentos más parecidos con ruta, líneas, similitud " +
        "(más alto = más parecido) y el código. Úsala ANTES de modificar algo cuando no sabes en qué archivo está, " +
        "con preguntas como 'dónde se valida que el bloque no esté ocupado'. Si conoces el nombre exacto de una " +
        "función o palabra, una búsqueda de texto exacta suele ser mejor.",
      inputSchema: z.object({
        consulta: z.string().min(3).max(300).describe("Pregunta o tema, en español o inglés."),
        cantidad: z.number().int().default(4).describe(`Cuántos fragmentos devolver (1 a ${MAX_FRAGMENTOS}).`),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ consulta, cantidad }) => {
      try {
        const resultados = await buscar(consulta, Math.max(1, Math.min(cantidad, MAX_FRAGMENTOS)));
        const texto = resultados
          .map((r) => `### ${r.ruta}:${r.inicio}-${r.fin} · ${r.nombre} (similitud ${r.similitud})\n${r.fragmento}`)
          .join("\n\n");
        return { content: [{ type: "text" as const, text: texto }] };
      } catch (error) {
        const mensaje = error instanceof SinIndice ? error.message : "No se pudo completar la búsqueda.";
        if (!(error instanceof SinIndice)) log("error inesperado:", error);
        return { isError: true, content: [{ type: "text" as const, text: mensaje }] };
      }
    },
  );

  return servidor;
}

serveStdio(crearServidor);
log("listo por stdio");
