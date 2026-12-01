-- Business settings: who can change them and what is accepted.
begin;
\ir helpers.psql
select plan(10);

select pg_temp.make_user('8a000000-0000-0000-0000-0000000000a1', 'bea@example.test');   -- owner
select pg_temp.make_user('8b000000-0000-0000-0000-0000000000b1', 'bob@example.test');   -- technician

select pg_temp.act_as('8a000000-0000-0000-0000-0000000000a1');
select public.create_company('North Air', 'UTC', array['commercial']::public.hvac_category[]) as north \gset
select pg_temp.reset_role();
insert into public.company_memberships (company_id, user_id, role) values
  (:'north', '8b000000-0000-0000-0000-0000000000b1', 'technician');
create temp table ids as select :'north'::uuid as north;
grant select on ids to authenticated;

select is((select currency || ' ' || date_format::text || ' ' || tax_label from public.companies
  where id = :'north'), 'USD mdy Sales tax', 'new companies start with US formats');

-- The owner works with two-step sign-in, like the apps require.
select pg_temp.act_as('8a000000-0000-0000-0000-0000000000a1', 'aal2');
select lives_ok($$update public.companies set
  business_hours = '[{"closed": true}, {"closed": false, "open": "08:00", "close": "17:00"},
    {"closed": false, "open": "08:00", "close": "17:00"}, {"closed": false, "open": "08:00", "close": "17:00"},
    {"closed": false, "open": "08:00", "close": "17:00"}, {"closed": false, "open": "07:30", "close": "16:00"},
    {"closed": true}]',
  default_tax_rate_bp = 825, tax_registration = '12-3456789', currency = 'CAD',
  date_format = 'dmy', week_starts_on = 1
  where id = (select north from ids)$$, 'the owner saves hours, tax and formats');
select is((select default_tax_rate_bp from public.companies where id = (select north from ids)), 825,
  'and they are kept');
select throws_ok($$update public.companies set business_hours = '[{"closed": true}]'
  where id = (select north from ids)$$, '23514', null, 'all seven days are needed');
select throws_ok($$update public.companies set business_hours =
  '[{"closed": false, "open": "17:00", "close": "08:00"}, {"closed": true}, {"closed": true},
    {"closed": true}, {"closed": true}, {"closed": true}, {"closed": true}]'
  where id = (select north from ids)$$, '23514', null, 'a day opens before it closes');
select throws_ok($$update public.companies set default_tax_rate_bp = 10001
  where id = (select north from ids)$$, '23514', null, 'tax rates stay within 100%');
select throws_ok($$update public.companies set currency = 'XYZ'
  where id = (select north from ids)$$, '23514', null, 'only supported currencies');
select pg_temp.reset_role();

select pg_temp.act_as('8b000000-0000-0000-0000-0000000000b1');
select is((select default_tax_rate_bp from public.companies), 825,
  'everyone in the company can read the settings');
update public.companies set currency = 'USD';
select is((select currency from public.companies), 'CAD', 'but technicians can''t change them');
select pg_temp.reset_role();

select is((select count(*)::int from audit.events where company_id = :'north'
  and target_table = 'companies' and changes ? 'default_tax_rate_bp'), 1, 'changes are audited');

select * from finish();
rollback;
