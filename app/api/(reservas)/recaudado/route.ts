import type { NextRequest } from "next/server";
import { MONEDA } from "@/lib/canchas/tarifas";
import { errorDeValidacion } from "@/lib/compartido/validacion";
import { esquemaRecaudado } from "@/lib/reservas/esquemas";
import { calcularRecaudado } from "@/lib/reservas/recaudado";
import { responderError, responderInesperado } from "@/servidor/http";
import { reservasDelDia } from "@/servidor/reservas/consultas";

/** GET /api/recaudado?fecha=YYYY-MM-DD: lo cobrado ese día (solo reservas confirmadas), total y por cancha. */
export async function GET(request: NextRequest) {
  const entrada = esquemaRecaudado.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!entrada.success) return responderError(errorDeValidacion(entrada.error));
  const { fecha } = entrada.data;

  try {
    const { total, por_cancha } = calcularRecaudado(await reservasDelDia(fecha));
    return Response.json({ fecha, moneda: MONEDA, total, por_cancha });
  } catch (error) {
    return responderInesperado(error);
  }
}
