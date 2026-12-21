-- YieldWren + Multifamily Maturing Mortgages Bot schema for Supabase Postgres
-- Run this once in Supabase Dashboard -> SQL Editor.

create table if not exists public.users (
  id text primary key,
  email text not null,
  name text,
  plan_id text not null default 'trial',
  stripe_customer_id text,
  onboarded_at text,
  created_at text,
  last_login_at text,
  grok_token text unique,
  grok_connected_at text,
  grok_last_seen_at text,
  distressed_seen_at text,
  password_hash text
);

create table if not exists public.deals (
  id text primary key,
  user_id text not null,
  name text not null,
  status text not null default 'underwriting',
  input jsonb not null,
  summary jsonb not null,
  memo text,
  created_at text not null,
  updated_at text not null
);
create index if not exists idx_deals_user_updated on public.deals (user_id, updated_at desc);

create table if not exists public.comps (
  id text primary key,
  name text not null default '',
  address text not null default '',
  city text not null default '',
  county text not null default '',
  sale_date text not null default '',
  price double precision not null default 0,
  units integer not null default 0,
  sf double precision not null default 0,
  year_built integer not null default 0,
  noi double precision,
  reported_cap_pct double precision,
  source text not null default ''
);

create table if not exists public.distressed (
  id text primary key,
  property_name text not null,
  address text not null,
  county text not null default '',
  county_key text generated always as (lower(county)) stored,
  state text not null default '',
  units integer not null default 0,
  case_number text not null,
  case_type text not null,
  filing_date text not null default '',
  auction_date text not null default '',
  maturity_date text not null default '',
  lender text not null default '',
  amount_owed double precision not null default 0,
  est_value double precision not null default 0,
  interest_rate double precision,
  dscr double precision,
  occupancy_pct double precision,
  loan_source text,
  source_url text not null default '',
  received_at text not null,
  origin text not null,
  user_id text not null default '',
  search_id text,
  unique (case_number, county_key, user_id)
);
create index if not exists idx_distressed_state_maturity
  on public.distressed (state, maturity_date);
create index if not exists idx_distressed_user_received
  on public.distressed (user_id, received_at desc);

create table if not exists public.usage (
  id text primary key,
  user_id text not null,
  kind text not null,
  model text not null,
  prompt_tokens integer not null default 0,
  completion_tokens integer not null default 0,
  total_tokens integer not null default 0,
  cost_usd double precision not null default 0,
  live boolean not null default false,
  period text not null,
  created_at text not null
);
create index if not exists idx_usage_user_period on public.usage (user_id, period);

create table if not exists public.searches (
  id text primary key,
  user_id text not null,
  name text not null,
  locations jsonb not null default '[]'::jsonb,
  units_min integer not null default 0,
  units_max integer not null default 0,
  price_min bigint not null default 0,
  price_max bigint not null default 0,
  year_min integer not null default 0,
  year_max integer not null default 0,
  lead_kind text not null default 'both',
  frequency text not null default 'manual',
  created_at text not null,
  last_run_at text,
  last_run_note text,
  auto_alerts boolean not null default false
);
create index if not exists idx_searches_user on public.searches (user_id, created_at desc);

create table if not exists public.notifications (
  id text primary key,
  user_id text not null,
  key text not null,
  title text not null,
  body text not null,
  lead_id text not null,
  search_id text not null,
  read boolean not null default false,
  created_at text not null
);
create unique index if not exists idx_notifications_dedup on public.notifications (user_id, key);
create index if not exists idx_notifications_user_created on public.notifications (user_id, created_at desc);

create table if not exists public.ingestion_runs (
  id bigint generated always as identity primary key,
  source text not null,
  status text not null,
  records_scanned integer not null default 0,
  leads_upserted integer not null default 0,
  note text,
  started_at timestamptz not null default now(),
  finished_at timestamptz
);

-- Keep public anon access locked down; Next.js API routes & Python worker use SUPABASE_SECRET_KEY.
alter table public.users enable row level security;
alter table public.deals enable row level security;
alter table public.comps enable row level security;
alter table public.distressed enable row level security;
alter table public.usage enable row level security;
alter table public.searches enable row level security;
alter table public.notifications enable row level security;
alter table public.ingestion_runs enable row level security;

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

-- Property income from CMBS loan files (bots/maturing_mortgages/ingest_edgar.py). Safe to run more than once.
-- Run once in Supabase Dashboard -> SQL Editor.
alter table public.distressed add column if not exists revenue double precision;            -- annual, USD
alter table public.distressed add column if not exists noi double precision;                -- annual net operating income
alter table public.distressed add column if not exists operating_expenses double precision; -- annual
alter table public.distressed add column if not exists financials_end_date text;            -- period end of the statement
alter table public.distressed add column if not exists financials_basis text;               -- 'most recent', '... annualized', or 'underwritten at securitization'

-- Email + password accounts (see add_user_passwords.sql)
alter table public.users add column if not exists password_hash text;
