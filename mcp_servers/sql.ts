// Validación del SQL que llega a consulta_sql (capa 3 de docs/adr/0004-mcp-base-de-datos.md).
// No es la defensa principal: la principal es el rol agente_lectura de Postgres (capa 1).
// Esta capa solo da errores claros y rápidos al agente antes de tocar la base.
// Pruebas: tests/mcp/sql.test.ts.

/** Máximo de filas que vuelven al contexto del agente (capa 4). */
export const MAX_FILAS = 50;
export const MAX_LARGO_SQL = 5_000;

export type ResultadoSql = { ok: true; sql: string } | { ok: false; error: string };

/**
 * Acepta UNA sola sentencia que empiece con SELECT o WITH.
 * Devuelve el SQL limpio (sin espacios ni ";" al final) listo para envolverlo con LIMIT.
 */
export function validarConsulta(sql: string): ResultadoSql {
  const limpio = sql.trim().replace(/;+\s*$/, "").trim();
  if (limpio.length === 0) return { ok: false, error: "La consulta está vacía" };
  if (limpio.length > MAX_LARGO_SQL) {
    return { ok: false, error: `La consulta tiene ${limpio.length} caracteres; el máximo es 5 000` };
  }
  // Un ";" en medio = otra sentencia escondida ("SELECT 1; DROP TABLE reservas").
  // Rechaza también un ";" dentro de un texto: es raro en consultas de lectura y es más seguro.
  if (limpio.includes(";")) return { ok: false, error: "Solo se permite una sentencia por consulta" };
  if (!/^(select|with)\b/i.test(limpio)) return { ok: false, error: "Solo se permiten consultas SELECT" };
  return { ok: true, sql: limpio };
}

/**
 * Envuelve la consulta para traer como máximo MAX_FILAS + 1 filas: la fila extra solo
 * sirve para saber si hubo más y avisarlo. Al ser una subconsulta, tampoco admite otra sentencia.
 */
export function conLimite(sql: string): string {
  return `select * from (\n${sql}\n) as consulta limit ${MAX_FILAS + 1}`;
}
