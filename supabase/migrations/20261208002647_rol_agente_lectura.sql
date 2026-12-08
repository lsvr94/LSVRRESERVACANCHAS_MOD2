-- Rol de SOLO LECTURA para el servidor MCP de base de datos (docs/adr/0004-mcp-base-de-datos.md).
-- Es la capa 1 de seguridad: aunque la validación del SQL en el servidor falle,
-- Postgres rechaza cualquier escritura porque este rol no tiene permiso para hacerla.

-- NOLOGIN: en cualquier entorno nadie puede conectarse con este rol por defecto.
-- Solo en local, supabase/seed.sql le activa el login (el seed no corre en producción).
-- Los roles son del clúster (no de la base), por eso se crea solo si no existe.
do $$
begin
  if not exists (select from pg_roles where rolname = 'agente_lectura') then
    create role agente_lectura nologin;
  end if;
end
$$;

-- Defensa extra: toda transacción del rol es de solo lectura y ninguna consulta dura más de 3 s.
alter role agente_lectura set default_transaction_read_only = on;
alter role agente_lectura set statement_timeout = '3s';

-- Permisos mínimos: ver el esquema public y leer las tablas del negocio.
grant usage on schema public to agente_lectura;
grant select on public.canchas, public.tarifas, public.reservas to agente_lectura;
-- Minimización de datos personales: del cliente solo id y nombre, nunca el teléfono.
grant select (id, nombre) on public.clientes to agente_lectura;

-- Las tablas tienen RLS activado sin políticas, así que un rol normal no vería filas.
-- Estas políticas dejan leer (solo SELECT) únicamente a agente_lectura.
create policy agente_lectura_lee on public.canchas  for select to agente_lectura using (true);
create policy agente_lectura_lee on public.tarifas  for select to agente_lectura using (true);
create policy agente_lectura_lee on public.clientes for select to agente_lectura using (true);
create policy agente_lectura_lee on public.reservas for select to agente_lectura using (true);
