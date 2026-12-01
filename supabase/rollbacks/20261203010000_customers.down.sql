-- Rolls back 20261203010000_customers.sql. Every customer, contact, service
-- location and assignment is lost; audit rows stay.
drop function if exists public.customer_duplicates(uuid, text, text, text, text, uuid);
drop function if exists public.search_customers(uuid, text, public.customer_kind,
  public.record_status, text, int, int);
drop function if exists public.customer_detail(uuid, uuid);
drop function if exists public.create_customer(uuid, jsonb, uuid);
drop function if exists private.customer_assignees(uuid, uuid);
drop table if exists public.customer_assignments;
drop table if exists public.service_locations;
drop table if exists public.customer_contacts;
drop table if exists public.customers;
drop function if exists private.sees_customer(uuid, uuid);
drop function if exists private.record_scope(uuid);
drop function if exists private.my_membership(uuid);
drop function if exists private.one_primary_contact();
drop function if exists private.customer_before_write();
drop function if exists private.tags_ok(text[]);
drop type if exists public.record_status;
drop type if exists public.customer_kind;
