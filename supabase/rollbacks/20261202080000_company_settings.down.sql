-- Rolls back 20261202080000_company_settings.sql. Opening hours, tax
-- defaults and number formats are lost; audit rows stay.
drop trigger if exists companies_check_business_hours on public.companies;
drop function if exists private.check_business_hours();
alter table public.companies
  drop column if exists business_hours,
  drop column if exists tax_label,
  drop column if exists default_tax_rate_bp,
  drop column if exists tax_registration,
  drop column if exists prices_include_tax,
  drop column if exists currency,
  drop column if exists date_format,
  drop column if exists week_starts_on;
drop type if exists public.date_format;
