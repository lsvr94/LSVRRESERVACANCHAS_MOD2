import { describe, expect, it } from "vitest";
import { conLimite, MAX_FILAS, validarConsulta } from "../../mcp_servers/sql";

describe("validarConsulta (capa 3 de reservas-db)", () => {
  it("acepta un SELECT y quita el ';' final", () => {
    expect(validarConsulta("  SELECT * FROM canchas;  ")).toEqual({ ok: true, sql: "SELECT * FROM canchas" });
  });

  it("acepta WITH ... SELECT en minúsculas", () => {
    expect(validarConsulta("with x as (select 1) select * from x").ok).toBe(true);
  });

  it.each([
    ["DROP TABLE reservas", "Solo se permiten consultas SELECT"],
    ["DELETE FROM reservas", "Solo se permiten consultas SELECT"],
    ["selected_canchas", "Solo se permiten consultas SELECT"], // empieza con "select" pero no es la palabra
    ["-- comentario\nSELECT 1", "Solo se permiten consultas SELECT"],
    ["SELECT 1; DROP TABLE reservas", "Solo se permite una sentencia por consulta"],
    ["SELECT 1;; DELETE FROM reservas;", "Solo se permite una sentencia por consulta"],
    ["   ;  ", "La consulta está vacía"],
  ])("rechaza %j", (sql, error) => {
    expect(validarConsulta(sql)).toEqual({ ok: false, error });
  });

  it("rechaza consultas de más de 5 000 caracteres", () => {
    const resultado = validarConsulta(`SELECT '${"x".repeat(5_000)}'`);
    expect(resultado.ok).toBe(false);
  });

  it("el WITH ... DELETE pasa esta capa: lo frenan la subconsulta y el rol de la base", () => {
    // Documenta por qué esta capa no basta sola (ver ADR-0004).
    expect(validarConsulta("WITH x AS (SELECT 1) DELETE FROM reservas").ok).toBe(true);
  });
});

describe("conLimite (capa 4)", () => {
  it("envuelve la consulta y pide una fila más que el máximo para detectar si hay más", () => {
    expect(conLimite("SELECT 1")).toBe(`select * from (\nSELECT 1\n) as consulta limit ${MAX_FILAS + 1}`);
  });
});
