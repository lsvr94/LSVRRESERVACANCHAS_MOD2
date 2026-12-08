// Mide la calidad del índice RAG (ejercicio 5.1): acierto@1 y acierto@3.
//   acierto@1 = el PRIMER resultado es el archivo correcto.
//   acierto@3 = el archivo correcto está entre los 3 primeros.
// Cambia una cosa a la vez (fragmentación, modelo) y vuelve a medir.
//   npm run rag:evaluar
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buscar } from "./buscar";

/** Pregunta → archivos que cuentan como respuesta correcta. La mitad en español, la mitad en inglés. */
export const PREGUNTAS: { pregunta: string; esperado: string[] }[] = [
  { pregunta: "cómo se calcula el precio de una reserva", esperado: ["lib/canchas/tarifas.ts"] },
  { pregunta: "how is the reservation price calculated", esperado: ["lib/canchas/tarifas.ts"] },
  { pregunta: "cómo se bloquean las rutas fuera del proyecto", esperado: ["mcp_servers/rutas.ts", "mcp_servers/archivos.ts"] },
  { pregunta: "how are paths outside the project blocked", esperado: ["mcp_servers/rutas.ts", "mcp_servers/archivos.ts"] },
  { pregunta: "qué cambios de estado se permiten en una reserva", esperado: ["lib/reservas/estados.ts"] },
  { pregunta: "which reservation state transitions are allowed", esperado: ["lib/reservas/estados.ts"] },
  { pregunta: "por qué no separamos canchas en un microservicio", esperado: ["docs/adr/0003-microservicio-canchas.md"] },
  { pregunta: "why not split courts into a separate microservice", esperado: ["docs/adr/0003-microservicio-canchas.md"] },
];

async function evaluar() {
  let a1 = 0;
  let a3 = 0;
  for (const { pregunta, esperado } of PREGUNTAS) {
    const rutas = (await buscar(pregunta, 3)).map((r) => r.ruta);
    const posicion = rutas.findIndex((r) => esperado.includes(r));
    if (posicion === 0) a1++;
    if (posicion >= 0) a3++;
    const marca = posicion === 0 ? "✅@1" : posicion > 0 ? `☑️@${posicion + 1}` : "❌  ";
    console.error(`${marca}  ${pregunta}\n       → ${rutas.join(" | ")}`);
  }
  const n = PREGUNTAS.length;
  console.error(`\nacierto@1 = ${a1}/${n}   acierto@3 = ${a3}/${n}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  evaluar().catch((error) => {
    console.error("❌", error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
