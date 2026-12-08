// Fragmentación (chunking) del código y la documentación para el índice RAG.
//   .ts/.tsx → un fragmento por declaración de primer nivel (función, clase, interfaz, tipo,
//              enum o constante), con su comentario JSDoc. Usa el compilador de TypeScript
//              (el equivalente al módulo ast de Python de la clase).
//   .md      → un fragmento por sección (encabezados #, ## y ###).
// Es lógica pura (texto → fragmentos), sin archivos ni modelos: tests/rag/fragmentar.test.ts.
import ts from "typescript";

export type Fragmento = {
  ruta: string;
  nombre: string;
  tipo: "typescript" | "markdown";
  inicio: number; // línea (1 = primera)
  fin: number;
  texto: string;
};

function nombreDe(sentencia: ts.Statement): string | null {
  if (
    ts.isFunctionDeclaration(sentencia) ||
    ts.isClassDeclaration(sentencia) ||
    ts.isInterfaceDeclaration(sentencia) ||
    ts.isTypeAliasDeclaration(sentencia) ||
    ts.isEnumDeclaration(sentencia)
  ) {
    return sentencia.name?.text ?? "default";
  }
  if (ts.isVariableStatement(sentencia)) {
    const nombres = sentencia.declarationList.declarations.map((d) => d.name.getText());
    return nombres.join(", ");
  }
  return null; // imports, llamadas sueltas, etc.: no forman un fragmento propio
}

export function fragmentosTypescript(ruta: string, texto: string): Fragmento[] {
  const archivo = ts.createSourceFile(ruta, texto, ts.ScriptTarget.Latest, true);
  const linea = (pos: number) => archivo.getLineAndCharacterOfPosition(pos).line + 1;
  const salida: Fragmento[] = [];

  for (const sentencia of archivo.statements) {
    const nombre = nombreDe(sentencia);
    if (!nombre) continue;
    // getFullStart incluye los comentarios de arriba (el JSDoc explica qué hace la función).
    // Se saltan los saltos de línea iniciales para que la línea de inicio sea la del comentario o el código.
    let desde = sentencia.getFullStart();
    while (/\s/.test(texto[desde] ?? "")) desde++;
    const codigo = texto.slice(desde, sentencia.getEnd());
    salida.push({ ruta, nombre, tipo: "typescript", inicio: linea(desde), fin: linea(sentencia.getEnd()), texto: codigo });
  }

  // Un archivo sin declaraciones (por ejemplo, un script) se indexa completo.
  if (salida.length === 0 && texto.trim()) {
    const lineas = texto.split("\n").length;
    salida.push({ ruta, nombre: ruta.split("/").pop() ?? ruta, tipo: "typescript", inicio: 1, fin: lineas, texto });
  }
  // Se probó unir declaraciones pequeñas en fragmentos de 8, 15 y 30 líneas: no mejoró
  // acierto@1 (npm run rag:evaluar), así que cada declaración queda en su propio fragmento.
  return salida;
}

export function fragmentosMarkdown(ruta: string, texto: string): Fragmento[] {
  const lineas = texto.split("\n");
  const cortes = lineas.flatMap((l, i) => (/^#{1,3} /.test(l) ? [i] : []));
  if (cortes[0] !== 0) cortes.unshift(0); // lo que hay antes del primer encabezado

  const salida: Fragmento[] = [];
  cortes.forEach((a, k) => {
    const b = cortes[k + 1] ?? lineas.length;
    const bloque = lineas.slice(a, b).join("\n").trim();
    if (!bloque) return;
    const titulo = lineas[a].replace(/^#+\s*/, "").trim() || ruta;
    salida.push({ ruta, nombre: titulo, tipo: "markdown", inicio: a + 1, fin: b, texto: bloque });
  });
  return salida;
}

export function fragmentar(ruta: string, texto: string): Fragmento[] {
  if (/\.tsx?$/.test(ruta)) return fragmentosTypescript(ruta, texto);
  if (ruta.endsWith(".md")) return fragmentosMarkdown(ruta, texto);
  return [];
}

/** Texto que se convierte en vector: la ruta y el nombre ayudan a que la búsqueda acierte. */
export function textoParaIndexar(f: Fragmento): string {
  return `// ${f.ruta} · ${f.nombre}\n${f.texto}`;
}
