// Indexa el código (.ts/.tsx) y la documentación (.md) del proyecto para la búsqueda por significado.
// Solo indexa archivos que git conoce y no ignora (o, sin git, excluye las mismas carpetas): nunca .env*, node_modules, logs ni .indice.
// El índice es DERIVADO: se puede borrar y regenerar. Vive en .indice/codigo.json (fuera de git).
//   npm run rag:indexar
import { execFileSync } from "node:child_process";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { fragmentar, textoParaIndexar, type Fragmento } from "./fragmentar";
import { embeber, MODELO } from "./vectores";

export const RAIZ = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
export const ARCHIVO_INDICE = path.join(RAIZ, ".indice", "codigo.json");

export type FragmentoIndexado = Fragmento & { vector: number[] };
export type Indice = { modelo: string; creado: string; fragmentos: FragmentoIndexado[] };

/** Carpetas que nunca se indexan cuando no hay git (las mismas que ignora .gitignore). */
const CARPETAS_IGNORADAS = new Set([".git", "node_modules", ".next", "out", "build", "coverage", "logs", ".indice", ".codex", ".gemini", ".agents", ".vercel"]);

/** Sin git (por ejemplo, el proyecto entregado como zip): recorre las carpetas con las exclusiones de arriba. */
async function archivosSinGit(carpeta = ""): Promise<string[]> {
  const entradas = await readdir(path.join(RAIZ, carpeta), { withFileTypes: true });
  const rutas: string[] = [];
  for (const e of entradas) {
    const relativa = carpeta ? `${carpeta}/${e.name}` : e.name;
    if (e.isDirectory() && !CARPETAS_IGNORADAS.has(e.name)) rutas.push(...(await archivosSinGit(relativa)));
    else if (e.isFile() && !e.name.startsWith(".env")) rutas.push(relativa);
  }
  return rutas;
}

/** Archivos versionados o nuevos (no ignorados) con extensión indexable. */
async function archivosDelProyecto(): Promise<string[]> {
  let rutas: string[];
  try {
    rutas = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], {
      cwd: RAIZ,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).split("\n");
  } catch {
    rutas = await archivosSinGit();
  }
  return rutas
    // rag/evaluar.ts tiene las preguntas de prueba escritas tal cual: indexarlo haría trampa en la medición.
    .filter((r) => /\.(tsx?|md)$/.test(r) && !r.endsWith(".d.ts") && r !== "rag/evaluar.ts")
    .sort();
}

async function indexar(): Promise<number> {
  const fragmentos: Fragmento[] = [];
  for (const ruta of await archivosDelProyecto()) {
    fragmentos.push(...fragmentar(ruta, await readFile(path.join(RAIZ, ruta), "utf8")));
  }
  if (fragmentos.length === 0) throw new Error("No se encontraron archivos .ts ni .md para indexar");

  // De a 16 para no cargar toda la memoria de una vez.
  const indexados: FragmentoIndexado[] = [];
  for (let i = 0; i < fragmentos.length; i += 16) {
    const lote = fragmentos.slice(i, i + 16);
    const vectores = await embeber(lote.map(textoParaIndexar), "documento");
    // 5 decimales bastan para comparar y el archivo pesa la mitad.
    lote.forEach((f, k) => indexados.push({ ...f, vector: vectores[k].map((x) => Number(x.toFixed(5))) }));
    process.stderr.write(`\r  ${indexados.length}/${fragmentos.length} fragmentos`);
  }

  // Reindexado completo: se reemplaza el archivo entero (sin fragmentos huérfanos de código borrado).
  const indice: Indice = { modelo: MODELO, creado: new Date().toISOString(), fragmentos: indexados };
  await mkdir(path.dirname(ARCHIVO_INDICE), { recursive: true });
  await writeFile(ARCHIVO_INDICE, JSON.stringify(indice));
  return indexados.length;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const inicio = Date.now();
  indexar()
    .then((n) =>
      console.error(`\n✅ ${n} fragmentos indexados en .indice/codigo.json (${((Date.now() - inicio) / 1000).toFixed(1)} s)`),
    )
    .catch((error) => {
      console.error("\n❌", error instanceof Error ? error.message : error);
      process.exit(1);
    });
}
