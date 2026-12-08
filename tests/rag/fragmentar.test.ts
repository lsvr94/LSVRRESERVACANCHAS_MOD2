import { describe, expect, it } from "vitest";
import { fragmentar, fragmentosMarkdown, fragmentosTypescript, textoParaIndexar } from "../../rag/fragmentar";

const CODIGO = `import { z } from "zod";

/** Todos los precios están en soles. */
export const MONEDA = "PEN";

export type Tarifa = { hora_desde: number; precio_hora: number };

/** Precio del bloque que empieza a \`hora\`. */
export function tarifaParaHora(tarifas: Tarifa[], hora: number) {
  return tarifas.find((t) => hora >= t.hora_desde)?.precio_hora ?? null;
}

console.log("suelto");
`;

describe("fragmentosTypescript", () => {
  it("corta una pieza por declaración de primer nivel, sin imports ni llamadas sueltas", () => {
    expect(fragmentosTypescript("lib/x.ts", CODIGO).map((f) => f.nombre)).toEqual(["MONEDA", "Tarifa", "tarifaParaHora"]);
  });

  it("incluye el comentario JSDoc y marca las líneas exactas", () => {
    const funcion = fragmentosTypescript("lib/x.ts", CODIGO)[2];
    expect(funcion).toMatchObject({ ruta: "lib/x.ts", tipo: "typescript", inicio: 8, fin: 11 });
    expect(funcion.texto.startsWith("/** Precio del bloque")).toBe(true);
  });

  it("un archivo sin declaraciones se indexa completo", () => {
    const [unico, ...resto] = fragmentosTypescript("scripts/s.ts", 'console.log("hola");\n');
    expect(resto).toEqual([]);
    expect(unico).toMatchObject({ nombre: "s.ts", inicio: 1 });
  });
});

describe("fragmentosMarkdown", () => {
  it("corta por encabezados #, ## y ### y conserva lo que hay antes del primero", () => {
    const md = "intro\n# Título\ntexto\n## Sección\nmás\n#### no corta\nfin";
    expect(fragmentosMarkdown("docs/a.md", md).map((f) => [f.nombre, f.inicio, f.fin])).toEqual([
      ["intro", 1, 1],
      ["Título", 2, 3],
      ["Sección", 4, 7],
    ]);
  });
});

describe("fragmentar", () => {
  it("ignora extensiones que no indexa", () => {
    expect(fragmentar("supabase/seed.sql", "select 1;")).toEqual([]);
  });

  it("el texto indexado empieza con la ruta y el nombre", () => {
    const [f] = fragmentosTypescript("lib/x.ts", "export const A = 1;\n");
    expect(textoParaIndexar(f)).toBe("// lib/x.ts · A\nexport const A = 1;");
  });
});
