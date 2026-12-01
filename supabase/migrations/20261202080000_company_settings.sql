-- Phase 03 step 9: business settings (decision 0020): opening hours, tax
-- defaults and number formats. Changed by people with company.edit through
-- the existing companies_update policy; read by everyone in the company.
-- TradeFast does not decide tax rates: the default rate is what the company
-- enters, used as the starting rate on new estimates and invoices.

create type public.date_format as enum ('mdy', 'dmy', 'ymd');

alter table public.companies
  add column business_hours jsonb,
  add column tax_label text not null default 'Sales tax'
    check (char_length(btrim(tax_label)) between 1 and 30),
  add column default_tax_rate_bp int check (default_tax_rate_bp between 0 and 10000),
  add column tax_registration text check (char_length(tax_registration) <= 50),
  add column prices_include_tax boolean not null default false,
  add column currency text not null default 'USD'
    check (currency in ('USD', 'CAD', 'MXN', 'EUR', 'GBP', 'AUD')),
  add column date_format public.date_format not null default 'mdy',
  add column week_starts_on smallint not null default 0 check (week_starts_on in (0, 1));

comment on column public.companies.business_hours is
  'Opening hours, Sunday first: 7 of {"closed": bool, "open": "HH:MM", "close": "HH:MM"}; null until set.';
comment on column public.companies.default_tax_rate_bp is
  'The company''s own default tax rate in basis points (825 = 8.25%); null for none.';

-- Opening hours must be seven days, each closed or open before it closes.
create function private.check_business_hours()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  day jsonb;
begin
  if new.business_hours is null then
    return new;
  end if;
  if jsonb_typeof(new.business_hours) <> 'array' or jsonb_array_length(new.business_hours) <> 7 then
    raise exception 'Opening hours need all seven days' using errcode = '23514';
  end if;
  for day in select value from jsonb_array_elements(new.business_hours) loop
    if jsonb_typeof(day -> 'closed') <> 'boolean' then
      raise exception 'Each day is open or closed' using errcode = '23514';
    end if;
    if not (day ->> 'closed')::boolean and not (
      coalesce(day ->> 'open', '') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
      and coalesce(day ->> 'close', '') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
      and (day ->> 'open') < (day ->> 'close')
    ) then
      raise exception 'Each open day opens before it closes' using errcode = '23514';
    end if;
    if (select count(*) from jsonb_object_keys(day) k where k not in ('closed', 'open', 'close')) > 0 then
      raise exception 'Unknown opening hours field' using errcode = '23514';
    end if;
  end loop;
  return new;
end;
$$;

create trigger companies_check_business_hours
  before insert or update of business_hours on public.companies
  for each row execute function private.check_business_hours();

revoke all on function private.check_business_hours() from public;

grant update (business_hours, tax_label, default_tax_rate_bp, tax_registration,
  prices_include_tax, currency, date_format, week_starts_on)
  on public.companies to authenticated;
