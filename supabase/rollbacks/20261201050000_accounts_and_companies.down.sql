-- Rolls back 20261201050000_accounts_and_companies.sql.
-- Deletes every company, membership, profile and audit event. Local and
-- staging use only; production rollbacks need a backup and owner approval.

drop trigger if exists on_auth_user_created on auth.users;
drop function if exists public.create_company(text, text, public.hvac_category[]);
drop table if exists public.company_memberships;
drop table if exists public.platform_admins;
drop table if exists public.companies;
drop table if exists public.profiles;
drop schema if exists audit cascade;
drop schema if exists private cascade;
drop type if exists public.membership_status;
drop type if exists public.company_role;
drop type if exists public.hvac_category;
