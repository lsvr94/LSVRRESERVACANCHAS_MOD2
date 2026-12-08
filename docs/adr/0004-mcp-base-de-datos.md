# ADR 0004: Servidor MCP de base de datos (reservas-db) con seguridad en capas

**Estado:** Aceptado
**Fecha:** 2026-12-07

## Contexto
Queremos que un agente IA responda preguntas del negocio ("¿qué cancha se reserva más?", "¿cuánto se recaudó mañana?") con los datos reales, y que pueda crear reservas. Hasta ahora la regla era que los servidores MCP **nunca** hablan con la base (AGENTS.md). Conectar un agente a una base trae riesgos reales: en 2025 un agente borró una base de producción pese a una instrucción de "no tocar", y otro filtró tokens a través del MCP de Supabase leyendo un ticket con instrucciones maliciosas. Las instrucciones al agente no son controles; los permisos sí.

## Decisión
Crear `mcp_servers/db-server.ts` ("reservas-db") como **excepción explícita** a la regla, con cinco capas, de la más fuerte a la más débil:

1. **Rol `agente_lectura` de Postgres** (migración `rol_agente_lectura`): solo `SELECT`; `default_transaction_read_only`; `statement_timeout = 3s`; de `clientes` solo `id` y `nombre` (sin teléfono); políticas RLS solo de lectura. Es `NOLOGIN`: solo `supabase/seed.sql` (local) le activa el login. Se conecta con el paquete `pg`, **no** con `@supabase/` ni con la clave secreta de `servidor/`.
2. **Transacción `BEGIN READ ONLY` … `ROLLBACK`** en cada consulta: nada se confirma nunca.
3. **Validación del texto** (`mcp_servers/sql.ts`): una sola sentencia que empiece con `SELECT`/`WITH`. Da errores claros; no es la defensa principal.
4. **Límite de 50 filas** (subconsulta con `LIMIT 51`) para no volcar la base al contexto del agente.
5. **Auditoría** en `logs/auditoria.jsonl` (`mcp_servers/auditoria.ts`, solo `appendFile`), también de lo bloqueado. `logs/` no se sube a git.

**Escrituras:** no van por SQL. `crear_reserva` llama a `POST /api/reservas`, donde ya viven la validación de horario, fecha en Lima, tarifa y el choque de reservas (409). Las reglas siguen en un solo lugar (ADR-0002).

## Consecuencias
- (+) Aunque la validación de texto falle (por ejemplo `WITH … DELETE`), el motor rechaza la escritura: no depende de adivinar el SQL.
- (+) El agente nunca ve teléfonos: se minimizan los datos personales desde la base.
- (+) Todo lo que hizo el agente queda registrado y se puede investigar.
- (−) Es una puerta más a los datos; la tríada letal (datos privados + contenido no confiable como nombres de clientes + canal de salida) se mantiene rota porque el único canal de salida, `crear_reserva`, solo crea reservas.
- (−) `crear_reserva` necesita la app corriendo (`npm run dev`).
- (−) MCP protege *su* camino; si el agente tiene terminal, los permisos del propio agente protegen los demás.

## Alternativas consideradas
- **Conectar como `postgres` y solo validar el texto:** más simple, pero una validación engañada da control total. Rechazada.
- **Escribir con SQL desde el servidor MCP:** duplicaría las reglas de negocio fuera de `lib/` y la API. Rechazada.
- **Solo herramientas predefinidas (sin SQL libre):** más segura, menos flexible para explorar. Se podrá agregar para las preguntas frecuentes.
