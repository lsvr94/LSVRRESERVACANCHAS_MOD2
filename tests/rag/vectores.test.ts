import { describe, expect, it } from "vitest";
import { masParecidos, similitud } from "../../rag/vectores";

describe("similitud coseno (vectores normalizados)", () => {
  it("1 si son iguales, 0 si son perpendiculares, -1 si son opuestos", () => {
    expect(similitud([1, 0], [1, 0])).toBe(1);
    expect(similitud([1, 0], [0, 1])).toBe(0);
    expect(similitud([1, 0], [-1, 0])).toBe(-1);
  });
});

describe("masParecidos", () => {
  it("devuelve los n más parecidos, del más al menos parecido", () => {
    const vectores = [
      [0, 1],
      [1, 0],
      [Math.SQRT1_2, Math.SQRT1_2],
    ];
    expect(masParecidos([1, 0], vectores, 2).map((r) => r.i)).toEqual([1, 2]);
  });
});
