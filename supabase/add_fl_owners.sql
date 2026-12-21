-- Florida property owners (bots/owners/ingest_fl_owners.py). Safe to run more than once.
-- Run once in Supabase Dashboard -> SQL Editor.

create table if not exists public.fl_parcels (
  id text primary key,                 -- '<county no>-<parcel id>'
  county_no text not null,
  county text not null default '',
  parcel_id text not null,
  use_code text not null,              -- 003 = multifamily 10+ units, 008 = multifamily under 10
  address text not null default '',
  city text not null default '',
  zip text not null default '',
  address_key text not null default '',
  units integer not null default 0,
  year_built integer,
  just_value double precision,
  last_sale_price double precision,
  last_sale_year integer,
  owner_name text not null default '',
  owner_address text not null default '',
  owner_city text not null default '',
  owner_state text not null default '',
  owner_zip text not null default '',
  roll_year text not null,
  updated_at timestamptz not null default now()
);
create index if not exists idx_fl_parcels_address_key on public.fl_parcels (address_key);
create index if not exists idx_fl_parcels_county_units on public.fl_parcels (county, units);
alter table public.fl_parcels enable row level security;

alter table public.distressed add column if not exists owner_name text;
alter table public.distressed add column if not exists owner_mailing_address text;
alter table public.distressed add column if not exists owner_parcel_id text;
