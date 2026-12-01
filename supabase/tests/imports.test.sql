-- Import runs: who can start, see and finish them, and retries.
begin;
\ir helpers.psql
select plan(15);

select pg_temp.make_user('7a000000-0000-0000-0000-0000000000a1', 'iva@example.test');   -- owner
select pg_temp.make_user('7b000000-0000-0000-0000-0000000000b1', 'olm@example.test');   -- office manager
select pg_temp.make_user('7c000000-0000-0000-0000-0000000000c1', 'tec@example.test');   -- technician
select pg_temp.make_user('7d000000-0000-0000-0000-0000000000d1', 'out@example.test');   -- other company

select pg_temp.act_as('7a000000-0000-0000-0000-0000000000a1');
select public.create_company('North Air', 'UTC', array['commercial']::public.hvac_category[]) as north \gset
select pg_temp.reset_role();
select pg_temp.act_as('7d000000-0000-0000-0000-0000000000d1');
select public.create_company('South Air', 'UTC', array['commercial']::public.hvac_category[]) as south \gset
select pg_temp.reset_role();
insert into public.company_memberships (company_id, user_id, role) values
  (:'north', '7b000000-0000-0000-0000-0000000000b1', 'office_manager'),
  (:'north', '7c000000-0000-0000-0000-0000000000c1', 'technician');
create temp table ids as select :'north'::uuid as north, :'south'::uuid as south;
grant select on ids to authenticated;

select pg_temp.act_as('7b000000-0000-0000-0000-0000000000b1');
select public.start_import_run(:'north', 'team_invites', 'team.csv', 3,
  'a0000000-0000-4000-8000-000000000001') as run \gset
select is((:'run'::jsonb) ->> 'existing', 'false', 'an office manager starts an import');
select is((:'run'::jsonb) ->> 'status', 'running', 'it is running');
select is((public.start_import_run(:'north', 'team_invites', 'team.csv', 3,
  'a0000000-0000-4000-8000-000000000001')) ->> 'id', (:'run'::jsonb) ->> 'id',
  'a retry with the same key returns the same run');
select is((public.start_import_run(:'north', 'team_invites', 'team.csv', 3,
  'a0000000-0000-4000-8000-000000000001')) ->> 'existing', 'true', 'and says so');
select is((public.finish_import_run(((:'run'::jsonb) ->> 'id')::uuid, 2, 1,
  '[{"line": 4, "message": "Already on the team"}]'::jsonb)) ->> 'importedRows', '2',
  'finishing records the counts');
select throws_ok(format($$select public.finish_import_run(%L, 2, 1, '[]')$$, (:'run'::jsonb) ->> 'id'),
  'P0002', null, 'a run finishes once');
select is(jsonb_array_length(public.company_imports(:'north')), 1, 'the history lists it');
select is((public.import_run(:'north', ((:'run'::jsonb) ->> 'id')::uuid)) -> 'errors' -> 0 ->> 'line', '4',
  'and keeps the refused lines');
select throws_ok($$update public.import_runs set imported_rows = 0$$, '42501', null,
  'runs can''t be changed directly');
select throws_ok($$select public.finish_import_run((select id from public.import_runs limit 1), 3, 0, '[]')$$,
  'P0002', null, 'or finished again');
select pg_temp.reset_role();

select pg_temp.act_as('7c000000-0000-0000-0000-0000000000c1');
select throws_ok($$select public.start_import_run((select north from ids), 'team_invites', 'x.csv', 1,
  'a0000000-0000-4000-8000-000000000002')$$, '42501', null, 'technicians can''t import');
select is((select count(*)::int from public.import_runs), 0, 'or see imports');
select pg_temp.reset_role();

create temp table runs as select id from public.import_runs where company_id = :'north';
grant select on runs to authenticated;
select pg_temp.act_as('7d000000-0000-0000-0000-0000000000d1');
select is(public.import_run((select south from ids), (select id from runs)), null,
  'another company can''t read a run through its own company');
select throws_ok($$select public.company_imports((select north from ids))$$, '42501', null,
  'or list another company''s imports');
select pg_temp.reset_role();

select is((select count(*)::int from audit.events where target_table = 'import_runs'
  and company_id = (select north from ids)), 2,
  'starting and finishing are audited');

select * from finish();
rollback;
