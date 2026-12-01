-- Phase 03 step 8: CSV import framework (decision 0019).
--
-- The apps read the file and map its columns; the API checks every row again
-- and imports it. This table records each run: what was imported and which
-- lines were refused. A run is keyed by the person's request key, so sending
-- the same import twice runs it once.

create type public.import_kind as enum ('team_invites');
create type public.import_status as enum ('running', 'completed');

create table public.import_runs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  kind public.import_kind not null,
  file_name text not null check (char_length(file_name) between 1 and 200),
  status public.import_status not null default 'running',
  total_rows int not null check (total_rows between 0 and 100000),
  imported_rows int not null default 0 check (imported_rows >= 0),
  failed_rows int not null default 0 check (failed_rows >= 0),
  -- [{ "line": 3, "message": "..." }], at most 500 kept.
  errors jsonb not null default '[]'::jsonb
    check (jsonb_typeof(errors) = 'array' and jsonb_array_length(errors) <= 500),
  created_by uuid references auth.users (id) on delete set null,
  request_key uuid not null,
  created_at timestamptz not null default now(),
  finished_at timestamptz,
  check (imported_rows + failed_rows <= total_rows),
  unique (company_id, created_by, request_key)
);

create index import_runs_company_idx on public.import_runs (company_id, created_at desc);

comment on table public.import_runs is
  'One CSV import: its kind, file, counts and refused lines. Written only through start_import_run and finish_import_run.';

alter table public.import_runs enable row level security;
create policy import_runs_select on public.import_runs
  for select to authenticated
  using (private.can(company_id, 'data.import'));
revoke all on public.import_runs from anon, authenticated;
grant select on public.import_runs to authenticated;
grant all on public.import_runs to service_role;

create trigger import_runs_audit
  after insert or update or delete on public.import_runs
  for each row execute function private.write_audit();

-- What each kind needs beyond data.import.
create function private.can_import(target_company uuid, run_kind public.import_kind)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.can(target_company, 'data.import')
    and case run_kind
      when 'team_invites' then private.can(target_company, 'team.invite')
    end;
$$;

create function private.import_run_json(r public.import_runs, with_errors boolean)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', r.id,
    'kind', r.kind,
    'fileName', r.file_name,
    'status', r.status,
    'totalRows', r.total_rows,
    'importedRows', r.imported_rows,
    'failedRows', r.failed_rows,
    'createdAt', r.created_at,
    'createdByName', (select nullif(p.display_name, '') from public.profiles p where p.id = r.created_by)
  ) || case when with_errors then jsonb_build_object('errors', r.errors) else '{}'::jsonb end;
$$;

-- Starts a run, or returns the caller's run with the same request key
-- ("existing": true) so a retry never imports twice.
create function public.start_import_run(
  target_company uuid,
  run_kind public.import_kind,
  run_file_name text,
  run_total int,
  run_request_key uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  found_run public.import_runs;
begin
  if not private.can_import(target_company, run_kind) then
    raise exception 'You can''t import that here' using errcode = '42501';
  end if;
  insert into public.import_runs (company_id, kind, file_name, total_rows, created_by, request_key)
  values (target_company, run_kind, btrim(run_file_name), run_total, caller, run_request_key)
  on conflict (company_id, created_by, request_key) do nothing
  returning * into found_run;
  if found then
    return private.import_run_json(found_run, true) || jsonb_build_object('existing', false);
  end if;
  select * into found_run from public.import_runs
  where company_id = target_company and created_by = caller and request_key = run_request_key;
  if found_run.kind <> run_kind then
    raise exception 'That request key was used for another import' using errcode = '22023';
  end if;
  return private.import_run_json(found_run, true) || jsonb_build_object('existing', true);
end;
$$;

-- Records the outcome. Only the person who started the run, while it runs.
create function public.finish_import_run(
  target_run uuid,
  imported int,
  failed int,
  run_errors jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  done_run public.import_runs;
begin
  update public.import_runs r
     set status = 'completed',
         imported_rows = imported,
         failed_rows = failed,
         errors = coalesce(run_errors, '[]'::jsonb),
         finished_at = now()
   where r.id = target_run
     and r.created_by = (select auth.uid())
     and r.status = 'running'
     and private.can_import(r.company_id, r.kind)
  returning * into done_run;
  if not found then
    raise exception 'import_not_found' using errcode = 'P0002';
  end if;
  return private.import_run_json(done_run, true);
end;
$$;

-- The company's runs, newest first (without their error lists).
create function public.company_imports(target_company uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.can(target_company, 'data.import') then
    raise exception 'You can''t see imports here' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(private.import_run_json(r, false) order by r.created_at desc)
    from (
      select * from public.import_runs
      where company_id = target_company
      order by created_at desc
      limit 50
    ) r
  ), '[]'::jsonb);
end;
$$;

-- One run with its refused lines; null when it isn't the company's or the
-- caller can't see imports.
create function public.import_run(target_company uuid, target_run uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select private.import_run_json(r, true)
  from public.import_runs r
  where r.id = target_run and r.company_id = target_company
    and private.can(target_company, 'data.import');
$$;

revoke all on function private.can_import(uuid, public.import_kind) from public;
revoke all on function private.import_run_json(public.import_runs, boolean) from public;
revoke all on function public.start_import_run(uuid, public.import_kind, text, int, uuid)
  from public, anon;
grant execute on function public.start_import_run(uuid, public.import_kind, text, int, uuid)
  to authenticated;
revoke all on function public.finish_import_run(uuid, int, int, jsonb) from public, anon;
grant execute on function public.finish_import_run(uuid, int, int, jsonb) to authenticated;
revoke all on function public.company_imports(uuid) from public, anon;
grant execute on function public.company_imports(uuid) to authenticated;
revoke all on function public.import_run(uuid, uuid) from public, anon;
grant execute on function public.import_run(uuid, uuid) to authenticated;
