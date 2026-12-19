# Multifamily Maturing Mortgages Bot (Python -> Supabase)

Zero-LLM ingestion pipeline feeding YieldWren's `distressed` table in Supabase (`case_type = 'maturing-loan'`).

## Sources
1. **SEC EDGAR (`ingest_edgar.py`)** — Fully automated. Pulls recent Form `ABS-EE` CMBS Schedule AL XML loan tapes, filters `MF` (multifamily) loans maturing within `MAX_MATURITY_MONTHS` (default `24`), and upserts to Supabase.
2. **HUD Insured MF (`ingest_hud.py`)** — Fully automated. Queries HUD Open Data's *HUD Insured Multifamily Properties* ArcGIS layer for loans whose `LOAN_MATURITY_DATE` falls in the window (address, units, original loan amount; no rate or lender in this layer), and upserts to Supabase.
3. **Freddie Mac MSIA / Fannie Mae DUS Disclose (`ingest_gse_templates.py`)** — Template loader for CSV/Excel exports downloaded with your free portal login.

## Run locally
```bash
cd bots/maturing_mortgages
pip install -r requirements.txt
python run_all.py
```

Environment variables (loaded automatically from root `.env.local` locally, or GitHub Actions Secrets in CI):
- `SUPABASE_URL`
- `SUPABASE_SECRET_KEY` (or `SUPABASE_SERVICE_ROLE_KEY`)
- `MAX_MATURITY_MONTHS` (default `24`, so users can filter 12 / 18 / 24 months in the UI)
- `STATE_FILTER` (default `ALL`, so users can toggle Florida only vs All US states in the UI)
- `EDGAR_MAX_FILINGS` (default `100`; the newest filing of each CMBS trust found by searching ABS-EE filings for "Mortgage Trust")

### Load a Freddie Mac MSIA or Fannie Mae DUS Disclose export
```bash
python ingest_gse_templates.py --source freddie --file path/to/msia-irp.xlsx
python ingest_gse_templates.py --source fannie --file path/to/dus-collateral.csv
```
Or drop files into `bots/maturing_mortgages/imports/freddie/` or `imports/fannie/` and run `python run_all.py`.
