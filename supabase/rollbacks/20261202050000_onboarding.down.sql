-- Rolls back 20261202050000_onboarding.sql. Onboarding progress and the
-- service area and settings fields are lost; audit rows stay.
drop function if exists public.set_onboarding_step(uuid, public.onboarding_step, public.onboarding_status);
drop trigger if exists companies_start_onboarding on public.companies;
drop function if exists private.start_onboarding();
drop table if exists public.company_onboarding;
drop trigger if exists companies_check_postal_codes on public.companies;
drop function if exists private.check_service_postal_codes();
alter table public.companies
  drop column if exists service_radius_miles,
  drop column if exists service_postal_codes,
  drop column if exists phone,
  drop column if exists contact_email,
  drop column if exists website,
  drop column if exists units;
drop type if exists public.measurement_units;
drop type if exists public.onboarding_status;
drop type if exists public.onboarding_step;
