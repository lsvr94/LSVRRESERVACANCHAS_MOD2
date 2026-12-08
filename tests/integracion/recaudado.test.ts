import { createClient } from "@supabase/supabase-js";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GET as getRecaudado } from "@/app/api/(reservas)/recaudado/route";

// Fecha lejana propia de este archivo: no choca con el seed ni con otras pruebas.
const FECHA = "2099-12-28";

const db = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const limpiar = () => db.from("reservas").delete().eq("fecha", FECHA);

function pedir(query: string) {
  return getRecaudado(new NextRequest(`http://localhost/api/recaudado${query}`));
}

beforeAll(async () => {
  await limpiar();
  const { data: clientes, error } = await db.from("clientes").select("id").eq("telefono", "+51900000001");
  if (error) throw error;
  const cliente_id = clientes[0].id;
  // precio 0: el trigger de la base lo fija desde la tarifa (día S/ 80, noche S/ 120).
  const { error: errorInsert } = await db.from("reservas").insert([
    { cliente_id, cancha_id: 1, fecha: FECHA, hora_inicio: 10, estado: "confirmada", precio: 0 }, // 80
    { cliente_id, cancha_id: 1, fecha: FECHA, hora_inicio: 19, estado: "confirmada", precio: 0 }, // 120
    { cliente_id, cancha_id: 2, fecha: FECHA, hora_inicio: 20, estado: "confirmada", precio: 0 }, // 120
    { cliente_id, cancha_id: 3, fecha: FECHA, hora_inicio: 11, estado: "pendiente", precio: 0 }, // no cuenta
  ]);
  if (errorInsert) throw errorInsert;
});

afterAll(limpiar);

describe("GET /api/recaudado contra Supabase local", () => {
  it("suma solo las confirmadas, total y por cancha", async () => {
    const respuesta = await pedir(`?fecha=${FECHA}`);
    expect(respuesta.status).toBe(200);
    expect(await respuesta.json()).toEqual({
      fecha: FECHA,
      moneda: "PEN",
      total: 320,
      por_cancha: [
        { cancha_id: 1, reservas_confirmadas: 2, recaudado: 200 },
        { cancha_id: 2, reservas_confirmadas: 1, recaudado: 120 },
      ],
    });
  });

  it("fecha inválida → 422 con el campo", async () => {
    const respuesta = await pedir("?fecha=2099-13-40");
    expect(respuesta.status).toBe(422);
    expect((await respuesta.json()).error.campos).toHaveProperty("fecha");
  });
});
