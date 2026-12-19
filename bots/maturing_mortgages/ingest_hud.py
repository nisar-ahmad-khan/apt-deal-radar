"""
HUD Active Insured Multifamily Mortgages + HUD ArcGIS Open Data -> Supabase.
Zero LLM required. Uses official HUD public Excel/CSV downloads.
"""
from __future__ import annotations

import csv
import io
import os
import re
from typing import Any
from urllib.parse import urljoin

import openpyxl
import requests

from common import (
    get_supabase,
    make_lead_row,
    normalize_state,
    parse_float,
    parse_iso_date,
    upsert_leads_supabase,
    within_maturity_window,
)

# HUD moved this page in its 2025 site redesign; try the current address first, then the older ones.
HUD_LANDING_URLS = [
    "https://www.hud.gov/hud-partners/multifamily-fhasl-active",
    "https://www.hud.gov/program_offices/housing/comp/mf_fhasl_active",
    "https://www.hud.gov/program_offices/housing/comp/mf_fhasl",
]
HUD_LANDING_URL = HUD_LANDING_URLS[0]
HUD_HEADERS = {"User-Agent": "Mozilla/5.0 (compatible; YieldWrenBot/1.0)"}
HUD_GIS_CSV_URL = os.environ.get(
    "HUD_GIS_CSV_URL",
    "https://services.arcgis.com/VTyQ9soqVukalItT/arcgis/rest/services/Insured_Multifamily_Properties/FeatureServer/0/query"
    "?where=1%3D1&outFields=ASSOCIATED_FHA_NUMBER,ADDRESS_LINE1_TEXT,CITY_NAME_TEXT,STATE_CODE,ZIP_CODE,COUNTY_NAME_TEXT,TOTAL_UNIT_COUNT,PROPERTY_NAME_TEXT&f=csv",
)


def find_hud_active_url() -> str:
    override = os.environ.get("HUD_ACTIVE_URL", "").strip()
    if override:
        return override
    errors: list[str] = []
    for landing in HUD_LANDING_URLS:
        try:
            r = requests.get(landing, timeout=45, headers=HUD_HEADERS)
            r.raise_for_status()
        except Exception as exc:
            errors.append(f"{landing}: {exc}")
            continue
        # Look for the Active MF Insured Mortgages spreadsheet link (.xlsx / .xls / .csv)
        matches = re.findall(r'href=["\']([^"\']+\.(?:xlsx?|csv))["\']', r.text, flags=re.I)
        for href in matches:
            if any(k in href.lower() for k in ("active", "mf_ins", "fhasl", "insur")):
                return urljoin(landing, href)
        if matches:
            return urljoin(landing, matches[0])
        errors.append(f"{landing}: no spreadsheet link found")
    raise RuntimeError("Could not locate the Active MF Insured Mortgages download. Tried: " + " | ".join(errors))


def fetch_hud_addresses() -> dict[str, dict[str, str]]:
    """Map FHA Project Number -> street address / county / units from HUD Open Data."""
    out: dict[str, dict[str, str]] = {}
    try:
        r = requests.get(HUD_GIS_CSV_URL, timeout=90, headers=HUD_HEADERS)
        r.raise_for_status()
        reader = csv.DictReader(io.StringIO(r.text))
        for row in reader:
            fha = re.sub(r"[^0-9A-Za-z]", "", row.get("ASSOCIATED_FHA_NUMBER") or "")
            if not fha:
                continue
            out[fha] = {
                "address": (row.get("ADDRESS_LINE1_TEXT") or "").strip(),
                "city": (row.get("CITY_NAME_TEXT") or "").strip(),
                "state": (row.get("STATE_CODE") or "").strip(),
                "zip": (row.get("ZIP_CODE") or "").strip(),
                "county": (row.get("COUNTY_NAME_TEXT") or "").strip(),
                "units": (row.get("TOTAL_UNIT_COUNT") or "").strip(),
                "name": (row.get("PROPERTY_NAME_TEXT") or "").strip(),
            }
    except Exception as exc:
        print(f"[hud] warning: HUD GIS address lookup failed ({exc}); falling back to city/state/zip.")
    return out


def iter_rows_from_bytes(content: bytes, url: str) -> list[dict[str, Any]]:
    lower = url.lower()
    if lower.endswith(".csv"):
        reader = csv.DictReader(io.StringIO(content.decode("utf-8", errors="ignore")))
        return [dict(r) for r in reader]
    if lower.endswith(".xls"):
        import xlrd  # type: ignore

        book = xlrd.open_workbook(file_contents=content)
        sheet = book.sheet_by_index(0)
        header_idx = 0
        for i in range(min(10, sheet.nrows)):
            vals = [str(sheet.cell_value(i, c)).strip().lower() for c in range(sheet.ncols)]
            if any("fha" in v or "project" in v or "maturity" in v for v in vals):
                header_idx = i
                break
        headers = [str(sheet.cell_value(header_idx, c)).strip() for c in range(sheet.ncols)]
        rows = []
        for r_idx in range(header_idx + 1, sheet.nrows):
            rows.append({headers[c]: sheet.cell_value(r_idx, c) for c in range(sheet.ncols) if headers[c]})
        return rows

    wb = openpyxl.load_workbook(io.BytesIO(content), read_only=True, data_only=True)
    ws = wb.active
    rows_iter = ws.iter_rows(values_only=True)
    headers: list[str] = []
    for raw in rows_iter:
        vals = [str(v or "").strip() for v in raw]
        joined = " ".join(vals).lower()
        if "maturity" in joined and ("project" in joined or "fha" in joined):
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


def pick_col(row: dict[str, Any], *needles: str) -> Any:
    norm = {re.sub(r"[^a-z0-9]+", "_", k.lower()).strip("_"): v for k, v in row.items()}
    for n in needles:
        if n in norm and norm[n] not in (None, ""):
            return norm[n]
    for k, v in norm.items():
        if any(n in k for n in needles) and v not in (None, ""):
            return v
    return ""


def run(max_months: int = 24, state_filter: str = "ALL") -> int:
    sb = get_supabase()
    url = find_hud_active_url()
    r = requests.get(url, timeout=90, headers=HUD_HEADERS)
    r.raise_for_status()
    rows = iter_rows_from_bytes(r.content, url)
    addr_map = fetch_hud_addresses()
    want_state = "" if state_filter.upper() in ("", "ALL") else normalize_state(state_filter)

    leads: list[dict[str, Any]] = []
    for row in rows:
        fha_raw = str(pick_col(row, "fha_project_number", "project_number", "fha_number", "project_no")).strip()
        fha_key = re.sub(r"[^0-9A-Za-z]", "", fha_raw)
        if not fha_key:
            continue
        mat_iso = parse_iso_date(pick_col(row, "maturity_date", "mat_date"))
        if not within_maturity_window(mat_iso, max_months=max_months):
            continue

        gis = addr_map.get(fha_key, {})
        st = normalize_state(pick_col(row, "project_state", "state") or gis.get("state"))
        if want_state and st != want_state:
            continue

        city = str(pick_col(row, "project_city", "city") or gis.get("city") or "").strip()
        zip_code = str(pick_col(row, "project_zip", "zip") or gis.get("zip") or "").strip()
        street = gis.get("address", "")
        address = ", ".join(x for x in (street, city, f"{st} {zip_code}".strip()) if x)
        if not address:
            continue

        pname = str(pick_col(row, "project_name", "property_name") or gis.get("name") or address).strip()
        units = int(parse_float(pick_col(row, "number_of_total_units", "total_units", "units") or gis.get("units")))
        upb = parse_float(
            pick_col(row, "amortized_unpaid_principal_balance", "unpaid_principal_balance", "upb", "original_mortgage_amount")
        )
        rate = parse_float(pick_col(row, "interest_rate", "rate"))
        if 0 < rate <= 1.0:
            rate *= 100.0
        lender = str(pick_col(row, "holding_lender_name", "servicing_lender_name", "holder_name", "servicer_name") or "FHA / HUD Lender").strip()
        orig_iso = parse_iso_date(pick_col(row, "initial_endorsement_date", "final_endorsement_date", "first_payment_date"))

        leads.append(
            make_lead_row(
                loan_id=f"HUD-{fha_raw}",
                property_name=pname,
                address=address,
                county=gis.get("county", ""),
                state=st,
                units=units,
                origination_date=orig_iso,
                maturity_date=mat_iso,
                lender=lender,
                balance=upb,
                interest_rate=rate or None,
                loan_source="HUD Active MF",
                origin="hud",
                source_url=HUD_LANDING_URL,
            )
        )

    upserted = upsert_leads_supabase(
        sb,
        leads,
        source_name="hud_active_mf",
        scanned=len(rows),
        note=f"state={state_filter}, max_months={max_months}",
    )
    print(f"[hud] rows_scanned={len(rows)} upserted={upserted}")
    return upserted


if __name__ == "__main__":
    months = int(os.environ.get("MAX_MATURITY_MONTHS", "24"))
    state = os.environ.get("STATE_FILTER", "ALL")
    run(max_months=months, state_filter=state)
