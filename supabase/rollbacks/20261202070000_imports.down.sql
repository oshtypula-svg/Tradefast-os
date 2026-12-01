-- Rolls back 20261202070000_imports.sql. The import history is lost; the
-- records an import made (invites) stay, and so do audit rows.
drop function if exists public.import_run(uuid, uuid);
drop function if exists public.company_imports(uuid);
drop function if exists public.finish_import_run(uuid, int, int, jsonb);
drop function if exists public.start_import_run(uuid, public.import_kind, text, int, uuid);
drop function if exists private.import_run_json(public.import_runs, boolean);
drop function if exists private.can_import(uuid, public.import_kind);
drop table if exists public.import_runs;
drop type if exists public.import_status;
drop type if exists public.import_kind;
