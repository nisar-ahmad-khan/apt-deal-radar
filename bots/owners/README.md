# Florida property owners bot (Python -> Supabase)

Zero-LLM job that adds owner names and mailing addresses to APT-DEAL-RADAR.

- **Source:** Florida Department of Revenue statewide real-property roll ("NAL" files, one zip per county) on the
  [DOR data portal](https://floridarevenue.com/property/Pages/DataPortal_RequestAssessmentRollGISData.aspx).
  The newest roll folder (e.g. `2026F` final, `2026P` preliminary) is found through the portal's SharePoint REST API.
- **Keeps:** apartment parcels (use codes `003` = 10+ units, `008` = under 10 units) with at least `MIN_UNITS` units
  (default 5), into the `fl_parcels` table.
- **Attaches owners:** Florida leads in `distressed` get `owner_name`, `owner_mailing_address` and `owner_parcel_id`
  when their street address + ZIP matches a parcel, or, when the agency lists another door of the same complex,
  when a parcel in the same ZIP has nearly the same unit count and its owner name or street holds every word of the
  property's name. `attach_only=true` re-runs only this matching step.
- **Schedule:** monthly, `.github/workflows/ingest-fl-owners.yml` (the roll changes once a year).

Before the first run, create the table and columns once: run `supabase/add_fl_owners.sql` in the Supabase SQL Editor.

Run locally (the DOR site may not answer from outside the US):
```bash
pip install -r bots/maturing_mortgages/requirements.txt
COUNTIES=Sarasota python bots/owners/ingest_fl_owners.py
```
