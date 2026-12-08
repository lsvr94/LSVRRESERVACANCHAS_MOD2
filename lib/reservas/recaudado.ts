import type { EstadoReserva } from "./estados";

/** Lo mínimo de una reserva para calcular lo recaudado. precio llega como texto desde numeric. */
export type ReservaParaRecaudar = { cancha_id: number; estado: EstadoReserva; precio: number | string };

export type RecaudadoPorCancha = { cancha_id: number; reservas_confirmadas: number; recaudado: number };

/**
 * Recaudado de un día: solo cuentan las reservas CONFIRMADAS (pendiente = aún sin pagar,
 * cancelada = no se cobra). Suma en céntimos para no arrastrar errores de decimales
 * (0.1 + 0.2 ≠ 0.3). Devuelve el total y el detalle por cancha, ordenado por cancha.
 */
export function calcularRecaudado(reservas: readonly ReservaParaRecaudar[]): {
  total: number;
  por_cancha: RecaudadoPorCancha[];
} {
  const centimos = new Map<number, { reservas: number; centimos: number }>();
  for (const r of reservas) {
    if (r.estado !== "confirmada") continue;
    const actual = centimos.get(r.cancha_id) ?? { reservas: 0, centimos: 0 };
    actual.reservas += 1;
    actual.centimos += Math.round(Number(r.precio) * 100);
    centimos.set(r.cancha_id, actual);
  }

  const por_cancha = [...centimos.entries()]
    .sort(([a], [b]) => a - b)
    .map(([cancha_id, v]) => ({ cancha_id, reservas_confirmadas: v.reservas, recaudado: v.centimos / 100 }));
  const total = por_cancha.reduce((suma, c) => suma + Math.round(c.recaudado * 100), 0) / 100;
  return { total, por_cancha };
}
