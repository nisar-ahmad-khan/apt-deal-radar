"""
Template loader for downloaded Freddie Mac MSIA (IRP / K-Deal / SB-Deal)
and Fannie Mae DUS Disclose (collateral CSV / Annex A Excel) files.

Drop exported .csv or .xlsx files into:
  bots/maturing_mortgages/imports/freddie/
  bots/maturing_mortgages/imports/fannie/
or pass --source freddie|fannie --file path/to/export.xlsx
"""
from __future__ import annotations

import argparse
import csv
import os
import re
from pathlib import Path
from typing import Any

import openpyxl

from common import (
    get_supabase,
    make_lead_row,
    normalize_state,
    parse_float,
    parse_iso_date,
    upsert_leads_supabase,
    within_maturity_window,
)

IMPORTS_DIR = Path(__file__).resolve().parent / "imports"

ALIASES = {
    "loan_id": ["loan_id", "prospectus_loan_id", "asset_number", "fannie_mae_loan_number", "freddie_mac_loan_number", "loan_number"],
    "property_name": ["property_name", "project_name", "collateral_name", "name"],
    "street": ["property_street_address", "property_address", "street_address", "address", "address_line_1"],
    "city": ["property_city", "city"],
    "state": ["property_state", "state", "st"],
    "zip": ["property_zip", "zip_code", "zip", "postal_code"],
    "county": ["property_county", "county"],
    "units": ["units", "unit_count", "total_units", "number_of_units", "no_of_units"],
    "maturity_date": ["maturity_date", "current_maturity_date", "scheduled_maturity_date", "loan_maturity_date"],
    "origination_date": ["origination_date", "note_date", "first_payment_date"],
    "balance": ["current_upb", "actual_balance", "scheduled_principal_balance", "current_balance", "upb", "original_loan_amount", "loan_amount"],
    "est_value": ["most_recent_valuation", "appraised_value", "valuation_at_securitization", "est_value"],
    "rate": ["note_rate", "interest_rate", "current_interest_rate", "gross_rate"],
    "dscr": ["dscr", "most_recent_dscr_noi", "most_recent_dscr_ncf", "underwritten_dscr"],
    "occupancy": ["occupancy", "most_recent_occupancy", "physical_occupancy"],
    "lender": ["master_servicer", "primary_servicer", "servicer", "seller_servicer", "lender"],
}


def read_tabular(path: Path) -> list[dict[str, Any]]:
    ext = path.suffix.lower()
    if ext == ".csv":
        with path.open("r", encoding="utf-8-sig", errors="ignore") as f:
            return [dict(r) for r in csv.DictReader(f)]
    if ext in (".xlsx", ".xlsm"):
        wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
        # Prefer collateral / loan-level sheets if multiple tabs exist (e.g. Annex A)
        sheet = wb.active
        for name in wb.sheetnames:
            if any(k in name.lower() for k in ("collateral", "loan", "annex", "property", "irp")):
                sheet = wb[name]
                break
        rows_iter = sheet.iter_rows(values_only=True)
        headers: list[str] = []
        for raw in rows_iter:
            vals = [str(v or "").strip() for v in raw]
            joined = " ".join(vals).lower()
            if any(k in joined for k in ("maturity", "property", "address", "loan")):
                headers = vals
                break
        if not headers:
            return []
        out: list[dict[str, Any]] = []
        for raw in rows_iter:
            row = {headers[i]: raw[i] for i in range(min(len(headers), len(raw))) if headers[i]}
            if any(row.values()):
                out.append(row)
        return out
    raise ValueError(f"Unsupported file format: {path.suffix}")


def get_field(norm_row: dict[str, Any], key: str) -> Any:
    for alias in ALIASES[key]:
        if alias in norm_row and norm_row[alias] not in (None, ""):
            return norm_row[alias]
    for k, v in norm_row.items():
        if any(alias in k for alias in ALIASES[key]) and v not in (None, ""):
            return v
    return ""


def parse_gse_file(
    path: Path,
    source: str,
    max_months: int = 24,
    state_filter: str = "ALL",
) -> tuple[int, list[dict[str, Any]]]:
    raw_rows = read_tabular(path)
    want_state = "" if state_filter.upper() in ("", "ALL") else normalize_state(state_filter)
    origin = "freddie" if source == "freddie" else "fannie"
    loan_source = "Freddie Mac MSIA" if source == "freddie" else "Fannie Mae DUS Disclose"
    source_url = (
        "https://mf.freddiemac.com/"
        if source == "freddie"
        else "https://capitalmarkets.fanniemae.com/mortgage-backed-securities/multifamily-mbs"
    )

    leads: list[dict[str, Any]] = []
    for idx, raw in enumerate(raw_rows):
        norm = {re.sub(r"[^a-z0-9]+", "_", k.lower()).strip("_"): v for k, v in raw.items()}
        mat_iso = parse_iso_date(get_field(norm, "maturity_date"))
        if not within_maturity_window(mat_iso, max_months=max_months):
            continue
        st = normalize_state(get_field(norm, "state"))
        if want_state and st != want_state:
            continue

        street = str(get_field(norm, "street") or "").strip()
        city = str(get_field(norm, "city") or "").strip()
        zip_code = str(get_field(norm, "zip") or "").strip()
        address = ", ".join(x for x in (street, city, f"{st} {zip_code}".strip()) if x)
        if not address:
            continue

        loan_id_raw = str(get_field(norm, "loan_id") or f"{path.stem}-{idx+1}").strip()
        prefix = "FMAC" if source == "freddie" else "FNMA"
        pname = str(get_field(norm, "property_name") or address).strip()
        county = str(get_field(norm, "county") or "").strip()
        units = int(parse_float(get_field(norm, "units")))
        balance = parse_float(get_field(norm, "balance"))
        est_value = parse_float(get_field(norm, "est_value"))
        rate = parse_float(get_field(norm, "rate"))
        dscr = parse_float(get_field(norm, "dscr"))
        occ = parse_float(get_field(norm, "occupancy"))
        if 0 < rate <= 1.0:
            rate *= 100.0
        if 0 < occ <= 1.0:
            occ *= 100.0
        lender = str(get_field(norm, "lender") or loan_source).strip()
        orig_iso = parse_iso_date(get_field(norm, "origination_date"))

        leads.append(
            make_lead_row(
                loan_id=f"{prefix}-{loan_id_raw}",
                property_name=pname,
                address=address,
                county=county,
                state=st,
                units=units,
                origination_date=orig_iso,
                maturity_date=mat_iso,
                lender=lender,
                balance=balance,
                est_value=est_value,
                interest_rate=rate or None,
                dscr=dscr or None,
                occupancy_pct=occ or None,
                loan_source=loan_source,
                origin=origin,
                source_url=source_url,
            )
        )
    return len(raw_rows), leads


def run_folder(max_months: int = 24, state_filter: str = "ALL") -> int:
    sb = get_supabase()
    total = 0
    for source in ("freddie", "fannie"):
        folder = IMPORTS_DIR / source
        if not folder.exists():
            continue
        files = [p for p in folder.iterdir() if p.suffix.lower() in (".csv", ".xlsx", ".xlsm")]
        for path in files:
            scanned, leads = parse_gse_file(path, source=source, max_months=max_months, state_filter=state_filter)
            up = upsert_leads_supabase(
                sb, leads, source_name=f"{source}_template", scanned=scanned, note=path.name
            )
            print(f"[{source}] file={path.name} scanned={scanned} upserted={up}")
            total += up
    return total


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--source", choices=["freddie", "fannie"])
    ap.add_argument("--file", type=Path)
    ap.add_argument("--months", type=int, default=int(os.environ.get("MAX_MATURITY_MONTHS", "24")))
    ap.add_argument("--state", default=os.environ.get("STATE_FILTER", "ALL"))
    args = ap.parse_args()

    if args.file:
        if not args.source:
            raise SystemExit("--source freddie|fannie is required with --file")
        sb = get_supabase()
        scanned, leads = parse_gse_file(args.file, source=args.source, max_months=args.months, state_filter=args.state)
        up = upsert_leads_supabase(sb, leads, source_name=f"{args.source}_template", scanned=scanned, note=args.file.name)
        print(f"[{args.source}] file={args.file.name} scanned={scanned} upserted={up}")
    else:
        run_folder(max_months=args.months, state_filter=args.state)
