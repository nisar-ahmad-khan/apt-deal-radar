-- Email + password accounts (replaces invite codes).
-- Run once in the Supabase SQL Editor. Safe to run again.
alter table public.users add column if not exists password_hash text;

-- The app reads users only with the server's secret key. Make sure the public
-- (anon) role can never read password hashes even if a policy is added later.
revoke select (password_hash) on public.users from anon, authenticated;
