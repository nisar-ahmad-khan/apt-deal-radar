-- Property income from CMBS loan files (bots/maturing_mortgages/ingest_edgar.py). Safe to run more than once.
-- Run once in Supabase Dashboard -> SQL Editor.
alter table public.distressed add column if not exists revenue double precision;            -- annual, USD
alter table public.distressed add column if not exists noi double precision;                -- annual net operating income
alter table public.distressed add column if not exists operating_expenses double precision; -- annual
alter table public.distressed add column if not exists financials_end_date text;            -- period end of the statement
alter table public.distressed add column if not exists financials_basis text;               -- 'most recent', '... annualized', or 'underwritten at securitization'
