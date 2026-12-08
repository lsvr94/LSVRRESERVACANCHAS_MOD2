import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { ARCHIVO_AUDITORIA, auditar, lineaDeAuditoria } from "../../mcp_servers/auditoria";

describe("auditoría de reservas-db (capa 5)", () => {
  let raiz: string | undefined;
  afterEach(async () => {
    if (raiz) await rm(raiz, { recursive: true, force: true });
  });

  it("arma una línea JSON con la fecha primero", () => {
    const linea = lineaDeAuditoria(
      { herramienta: "consulta_sql", entrada: { sql: "SELECT 1" }, resultado: "ok" },
      new Date("2026-12-08T00:00:00Z"),
    );
    expect(linea).toBe(
      '{"fecha":"2026-12-08T00:00:00.000Z","herramienta":"consulta_sql","entrada":{"sql":"SELECT 1"},"resultado":"ok"}\n',
    );
  });

  it("agrega al final sin borrar lo anterior y crea logs/ si no existe", async () => {
    raiz = await mkdtemp(path.join(tmpdir(), "auditoria-"));
    await auditar(raiz, { herramienta: "listar_tablas", entrada: {}, resultado: "ok" });
    await auditar(raiz, { herramienta: "consulta_sql", entrada: { sql: "DROP TABLE x" }, resultado: "bloqueado" });

    const lineas = (await readFile(path.join(raiz, ARCHIVO_AUDITORIA), "utf8")).trim().split("\n");
    expect(lineas.map((l) => JSON.parse(l).herramienta)).toEqual(["listar_tablas", "consulta_sql"]);
  });
});
