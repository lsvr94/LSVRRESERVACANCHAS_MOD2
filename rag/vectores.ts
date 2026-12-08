// Embeddings y similitud para el índice RAG.
// Modelo: multilingual-e5-small, local con @huggingface/transformers. Se eligió midiendo con
// npm run rag:evaluar frente a all-MiniLM-L6-v2 (el de Chroma en la clase), que solo entiende bien
// inglés y fallaba con las preguntas en español (ver docs/bitacora.md, sesión 5).
// La primera vez se descarga a node_modules/@huggingface/transformers/.cache/ (fuera de git).
import { pipeline, type FeatureExtractionPipeline } from "@huggingface/transformers";

export const MODELO = "Xenova/multilingual-e5-small";

/** e5 se entrenó con prefijos: "query: " para la pregunta y "passage: " para lo indexado. */
export type Uso = "consulta" | "documento";
const PREFIJO: Record<Uso, string> = { consulta: "query: ", documento: "passage: " };

let extractor: Promise<FeatureExtractionPipeline> | null = null;

/** Convierte textos en vectores normalizados (largo 1), de 384 números cada uno. */
export async function embeber(textos: string[], uso: Uso): Promise<number[][]> {
  // dtype explícito: evita el aviso por consola (en un servidor MCP stdio, stdout es el protocolo).
  extractor ??= pipeline("feature-extraction", MODELO, { dtype: "q8" });
  const salida = await (await extractor)(
    textos.map((t) => PREFIJO[uso] + t),
    { pooling: "mean", normalize: true },
  );
  return salida.tolist() as number[][];
}

/**
 * Similitud coseno entre dos vectores normalizados: más alto = más parecido.
 * (Chroma en la clase muestra "distancia" = 1 − similitud: menor es mejor.)
 */
export function similitud(a: readonly number[], b: readonly number[]): number {
  let suma = 0;
  for (let i = 0; i < a.length; i++) suma += a[i] * b[i];
  return suma;
}

/** Índices de los n vectores más parecidos a la consulta, del más al menos parecido. */
export function masParecidos(consulta: readonly number[], vectores: readonly (readonly number[])[], n: number) {
  return vectores
    .map((v, i) => ({ i, similitud: similitud(consulta, v) }))
    .sort((x, y) => y.similitud - x.similitud)
    .slice(0, n);
}
