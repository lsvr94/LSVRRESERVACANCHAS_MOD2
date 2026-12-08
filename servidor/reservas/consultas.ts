import "server-only";
import { MONEDA } from "@/lib/canchas/tarifas";
import { enmascararTelefono } from "@/lib/reservas/clientes";
import type { EstadoReserva } from "@/lib/reservas/estados";
import type { ErrorDeBase } from "@/lib/reservas/errores-db";
import type { CrearReserva } from "@/lib/reservas/esquemas";
import type { ReservaParaRecaudar } from "@/lib/reservas/recaudado";
import { obtenerSupabase } from "@/servidor/supabase";

type FilaReserva = {
  id: number;
  cliente_id: number;
  cancha_id: number;
  fecha: string;
  hora_inicio: number;
  estado: EstadoReserva;
  precio: number | string;
  creada_en: string;
};

/** Respuesta de POST /api/reservas (contrato acordado). */
export type ReservaCreada = Omit<FilaReserva, "precio"> & {
  hora_fin: number;
  precio: number;
  moneda: typeof MONEDA;
};

/** Respuesta de GET /api/reservas/[id]: sin teléfono del cliente. */
export type ReservaDetalle = {
  id: number;
  cancha: { id: number; nombre: string };
  cliente: { id: number; nombre: string };
  fecha: string;
  hora_inicio: number;
  hora_fin: number;
  estado: EstadoReserva;
  precio: number;
  moneda: typeof MONEDA;
  creada_en: string;
};

/** Horas de inicio ocupadas (reservas no canceladas) de una cancha en una fecha. */
export async function horasOcupadas(canchaId: number, fecha: string): Promise<number[]> {
  const { data, error } = await obtenerSupabase()
    .from("reservas")
    .select("hora_inicio")
    .eq("cancha_id", canchaId)
    .eq("fecha", fecha)
    .neq("estado", "cancelada");
  if (error) throw error;
  return (data as { hora_inicio: number }[]).map((r) => r.hora_inicio);
}

/** Reservas de un día (todas las canchas y estados) con lo necesario para calcular lo recaudado. */
export async function reservasDelDia(fecha: string): Promise<ReservaParaRecaudar[]> {
  const { data, error } = await obtenerSupabase()
    .from("reservas")
    .select("cancha_id, estado, precio")
    .eq("fecha", fecha);
  if (error) throw error;
  return data as ReservaParaRecaudar[];
}

/**
 * Inserta sin consultar antes si el bloque está libre: el índice único decide
 * (ADR-0002). El error se devuelve para que la ruta lo traduzca.
 * El precio final lo fija la base (trigger reservas_precio_insert), no este valor.
 */
export async function insertarReserva(
  datos: CrearReserva & { precio: number },
): Promise<{ reserva: ReservaCreada } | { error: ErrorDeBase }> {
  const { data, error } = await obtenerSupabase()
    .from("reservas")
    .insert(datos)
    .select("id, cliente_id, cancha_id, fecha, hora_inicio, estado, precio, creada_en")
    .single();
  if (error) return { error };
  const fila = data as FilaReserva;
  return {
    reserva: { ...fila, hora_fin: fila.hora_inicio + 1, precio: Number(fila.precio), moneda: MONEDA },
  };
}

/** Columnas comunes de una reserva con su cancha (para detalle y listas). */
const COLUMNAS_RESERVA_CON_CANCHA = "id, fecha, hora_inicio, estado, precio, creada_en, cancha:canchas(id, nombre)";

type FilaConCancha = Omit<FilaReserva, "cliente_id" | "cancha_id"> & { cancha: { id: number; nombre: string } };

/** Reserva de una lista (GET /api/clientes/[id]/reservas): con cancha, sin datos del cliente. */
export type ReservaDeCliente = Omit<ReservaDetalle, "cliente">;

function aReservaConCancha(f: FilaConCancha): ReservaDeCliente {
  return {
    id: f.id,
    cancha: f.cancha,
    fecha: f.fecha,
    hora_inicio: f.hora_inicio,
    hora_fin: f.hora_inicio + 1,
    estado: f.estado,
    precio: Number(f.precio),
    moneda: MONEDA,
    creada_en: f.creada_en,
  };
}

/** La reserva con su cancha y cliente, o null si no existe. */
export async function obtenerReserva(id: number): Promise<ReservaDetalle | null> {
  const { data, error } = await obtenerSupabase()
    .from("reservas")
    .select(`${COLUMNAS_RESERVA_CON_CANCHA}, cliente:clientes(id, nombre)`)
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const f = data as unknown as FilaConCancha & { cliente: { id: number; nombre: string } };
  const { id: reservaId, cancha, ...resto } = aReservaConCancha(f);
  return { id: reservaId, cancha, cliente: f.cliente, ...resto };
}

/** Cliente con el teléfono enmascarado (riesgo 2): el número completo no sale de este módulo. */
export type ClientePublico = { id: number; nombre: string; telefono: string };

export async function obtenerCliente(id: number): Promise<ClientePublico | null> {
  const { data, error } = await obtenerSupabase()
    .from("clientes")
    .select("id, nombre, telefono")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return { id: data.id, nombre: data.nombre, telefono: enmascararTelefono(data.telefono) };
}

/** Reservas de un cliente (incluidas las canceladas), de la más reciente a la más antigua. */
export async function listarReservasDeCliente(clienteId: number): Promise<ReservaDeCliente[]> {
  const { data, error } = await obtenerSupabase()
    .from("reservas")
    .select(COLUMNAS_RESERVA_CON_CANCHA)
    .eq("cliente_id", clienteId)
    .order("fecha", { ascending: false })
    .order("hora_inicio", { ascending: false })
    .order("id", { ascending: false });
  if (error) throw error;
  return (data as unknown as FilaConCancha[]).map(aReservaConCancha);
}

/** Estado actual de una reserva, o null si no existe. */
export async function obtenerEstado(id: number): Promise<EstadoReserva | null> {
  const { data, error } = await obtenerSupabase().from("reservas").select("estado").eq("id", id).maybeSingle();
  if (error) throw error;
  return data ? (data.estado as EstadoReserva) : null;
}

/**
 * Cambia el estado solo si sigue siendo `de` (UPDATE condicional): si otra petición lo
 * cambió entre la lectura y este UPDATE, no se actualiza ninguna fila. El trigger
 * reservas_transicion_estado es la última barrera.
 */
export async function actualizarEstado(
  id: number,
  de: EstadoReserva,
  a: EstadoReserva,
): Promise<{ actualizada: boolean } | { error: ErrorDeBase }> {
  const { data, error } = await obtenerSupabase()
    .from("reservas")
    .update({ estado: a })
    .eq("id", id)
    .eq("estado", de)
    .select("id");
  if (error) return { error };
  return { actualizada: data.length === 1 };
}
