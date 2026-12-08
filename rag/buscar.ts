// Búsqueda por significado en el índice del proyecto.
//   npm run rag:buscar -- "dónde se valida que el bloque no esté ocupado"
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Indice } from "./indexar";
import { embeber, masParecidos, MODELO } from "./vectores";

const ARCHIVO_INDICE = path.resolve(fileURLToPath(new URL("..", import.meta.url)), ".indice", "codigo.json");

export class SinIndice extends Error {}

export type Resultado = {
  ruta: string;
  nombre: string;
  tipo: string;
  inicio: number;
  fin: number;
  similitud: number;
  fragmento: string;
};

async function cargarIndice(): Promise<Indice> {
  let texto: string;
  try {
    texto = await readFile(ARCHIVO_INDICE, "utf8");
  } catch {
    throw new SinIndice("No hay índice. Ejecuta: npm run rag:indexar");
  }
  const indice = JSON.parse(texto) as Indice;
  // Indexar y buscar con modelos distintos da resultados sin sentido.
  if (indice.modelo !== MODELO) throw new SinIndice(`El índice usa otro modelo (${indice.modelo}). Reindexa.`);
  return indice;
}

export async function buscar(consulta: string, n = 3): Promise<Resultado[]> {
  const indice = await cargarIndice();
  const [vector] = await embeber([consulta], "consulta");
  return masParecidos(vector, indice.fragmentos.map((f) => f.vector), n).map(({ i, similitud }) => {
    const { ruta, nombre, tipo, inicio, fin, texto } = indice.fragmentos[i];
    return { ruta, nombre, tipo, inicio, fin, similitud: Number(similitud.toFixed(3)), fragmento: texto };
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const consulta = process.argv.slice(2).join(" ");
  if (!consulta) {
    console.error('Uso: npm run rag:buscar -- "tu pregunta"');
    process.exit(1);
  }
  buscar(consulta)
    .then((resultados) => {
      for (const r of resultados) console.error(`${r.similitud.toFixed(3)}  ${r.ruta}:${r.inicio}-${r.fin}  (${r.nombre})`);
    })
    .catch((error) => {
      console.error("❌", error instanceof Error ? error.message : error);
      process.exit(1);
    });
}
