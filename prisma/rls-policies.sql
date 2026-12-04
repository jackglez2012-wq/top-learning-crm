-- Row Level Security para Supabase (OPCIONAL; no aplicar en SQLite).
--
-- La app Next.js usa service_role / Prisma con DATABASE_URL y ya filtra por
-- workspaceId en cada consulta. Estas políticas protegen el acceso directo
-- desde PostgREST o desde un cliente con el rol `authenticated`.
--
-- Requiere que el JWT de Supabase incluya un claim `workspace_id`.
-- NO ejecutar si la app usa service_role para todas las consultas: el rol
-- service_role bypasa RLS y las políticas no afectarían al backend.

do $$
declare
  t text;
begin
  for t in
    select table_name
    from information_schema.columns
    where table_schema = 'public'
      and column_name = 'workspaceId'
  loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists workspace_isolation on %I', t);
    execute format(
      'create policy workspace_isolation on %I using ("workspaceId" = nullif(current_setting(''request.jwt.claim.workspace_id'', true), '''')) with check ("workspaceId" = nullif(current_setting(''request.jwt.claim.workspace_id'', true), ''''))',
      t
    );
    execute format('grant select, insert, update, delete on %I to authenticated', t);
  end loop;
end $$;

-- Verificación: las tablas sin `workspaceId` (User, Membership, Job con
-- workspaceId nullable) quedan protegidas por la lógica de la aplicación.
