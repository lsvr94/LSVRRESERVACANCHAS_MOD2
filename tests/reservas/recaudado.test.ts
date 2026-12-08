import { describe, expect, it } from "vitest";
import { calcularRecaudado } from "../../lib/reservas/recaudado";

describe("calcularRecaudado", () => {
  it("solo suma las confirmadas, agrupadas por cancha y ordenadas", () => {
    expect(
      calcularRecaudado([
        { cancha_id: 2, estado: "confirmada", precio: "120.00" },
        { cancha_id: 1, estado: "confirmada", precio: "80.00" },
        { cancha_id: 1, estado: "pendiente", precio: "120.00" }, // aún sin pagar
        { cancha_id: 1, estado: "cancelada", precio: "120.00" }, // no se cobra
        { cancha_id: 1, estado: "confirmada", precio: 120 },
      ]),
    ).toEqual({
      total: 320,
      por_cancha: [
        { cancha_id: 1, reservas_confirmadas: 2, recaudado: 200 },
        { cancha_id: 2, reservas_confirmadas: 1, recaudado: 120 },
      ],
    });
  });

  it("sin confirmadas el total es 0 y no hay detalle", () => {
    expect(calcularRecaudado([{ cancha_id: 1, estado: "pendiente", precio: "80.00" }])).toEqual({
      total: 0,
      por_cancha: [],
    });
  });

  it("no arrastra errores de decimales", () => {
    const { total } = calcularRecaudado([
      { cancha_id: 1, estado: "confirmada", precio: "0.10" },
      { cancha_id: 1, estado: "confirmada", precio: "0.20" },
    ]);
    expect(total).toBe(0.3);
  });
});
