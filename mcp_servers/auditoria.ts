// Auditoría del servidor reservas-db (capa 5 de docs/adr/0004-mcp-base-de-datos.md):
// cada llamada, permitida o bloqueada, agrega UNA línea JSON a logs/auditoria.jsonl.
// Solo agrega al final (appendFile): nunca reescribe ni borra lo anterior.
// ESLint solo permite appendFile y mkdir aquí. logs/ está en .gitignore.
import { appendFile, mkdir } from "node:fs/promises";
import path from "node:path";

export const ARCHIVO_AUDITORIA = "logs/auditoria.jsonl";

export type RegistroAuditoria = {
  herramienta: string;
  entrada: Record<string, unknown>;
  resultado: string;
};

/** Línea JSON con la fecha (ISO, UTC) al inicio. Pura, para poder probarla. */
export function lineaDeAuditoria(registro: RegistroAuditoria, fecha: Date): string {
  return `${JSON.stringify({ fecha: fecha.toISOString(), ...registro })}\n`;
}

export async function auditar(raiz: string, registro: RegistroAuditoria): Promise<void> {
  const archivo = path.join(raiz, ...ARCHIVO_AUDITORIA.split("/"));
  await mkdir(path.dirname(archivo), { recursive: true });
  await appendFile(archivo, lineaDeAuditoria(registro, new Date()), "utf8");
}
