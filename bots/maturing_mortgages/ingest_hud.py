"""
HUD Insured Multifamily Properties (HUD Open Data, ArcGIS) -> Supabase.
Zero LLM required.

The layer carries each insured property's address, unit count, original loan amount and
LOAN_MATURITY_DATE, so we ask ArcGIS for just the loans maturing in the window. This replaced
scraping the hud.gov "Active MF Insured Mortgages" spreadsheet, whose page moved and blocks bots.
"""
from __future__ import annotations

import os
from datetime import date, datetime, timedelta, timezone
from typing import Any

import requests

from common import (
    get_supabase,
    make_lead_row,
    normalize_state,
    parse_float,
    upsert_leads_supabase,
    within_maturity_window,
)

HUD_LAYER_URL = os.environ.get(
    "HUD_LAYER_URL",
    "https://services.arcgis.com/VTyQ9soqVukalItT/arcgis/rest/services/HUD_Insured_Multifamily_Properties/FeatureServer/0",
)
HUD_SOURCE_URL = "https://hudgis-hud.opendata.arcgis.com/datasets/HUD::hud-insured-multifamily-properties"
HUD_HEADERS = {"User-Agent": "Mozilla/5.0 (compatible; YieldWrenBot/1.0)"}
OUT_FIELDS = ",".join(
    [
        "PRIMARY_FHA_NUMBER",
        "ASSOCIATED_FHA_NUMBER",
        "PROPERTY_NAME_TEXT",
        "ADDRESS_LINE1_TEXT",
        "STD_ADDR",
        "STD_CITY",
        "PLACED_BASE_CITY_NAME_TEXT",
        "STD_ST",
        "STD_ZIP5",
        "TOTAL_UNIT_COUNT",
        "ORIGINAL_LOAN_AMOUNT",
        "INITIAL_ENDORSEMENT_DATE",
        "LOAN_MATURITY_DATE",
    ]
)
PAGE_SIZE = 1000


def esri_date(ms: Any) -> str:
    """ArcGIS date fields are epoch milliseconds (UTC)."""
    if ms in (None, ""):
        return ""
    try:
        return datetime.fromtimestamp(int(ms) / 1000, tz=timezone.utc).date().isoformat()
    except (TypeError, ValueError, OverflowError, OSError):
        return ""


def clean(v: Any) -> str:
    return " ".join(str(v or "").split())


def fetch_maturing(max_months: int, state: str) -> list[dict[str, Any]]:
    today = date.today()
    low = today - timedelta(days=30)
    high = today + timedelta(days=int(max_months * 30.5))
    where = f"LOAN_MATURITY_DATE >= DATE '{low}' AND LOAN_MATURITY_DATE <= DATE '{high}'"
    if state:
        where += f" AND STD_ST = '{state}'"

    rows: list[dict[str, Any]] = []
    offset = 0
    while True:
        r = requests.get(
            f"{HUD_LAYER_URL}/query",
            params={
                "where": where,
                "outFields": OUT_FIELDS,
                "returnGeometry": "false",
                "orderByFields": "LOAN_MATURITY_DATE",
                "resultOffset": offset,
                "resultRecordCount": PAGE_SIZE,
                "f": "json",
            },
            headers=HUD_HEADERS,
            timeout=90,
        )
        r.raise_for_status()
        data = r.json()
        if "error" in data:
            raise RuntimeError(f"HUD ArcGIS query failed: {data['error']}")
        feats = data.get("features") or []
        rows.extend(f.get("attributes") or {} for f in feats)
        if not feats or not data.get("exceededTransferLimit"):
            break
        offset += len(feats)
    return rows


def run(max_months: int = 24, state_filter: str = "ALL") -> int:
    sb = get_supabase()
    want_state = "" if state_filter.upper() in ("", "ALL") else normalize_state(state_filter)
    rows = fetch_maturing(max_months, want_state)

    leads: list[dict[str, Any]] = []
    seen: set[str] = set()
    for a in rows:
        fha = clean(a.get("PRIMARY_FHA_NUMBER") or a.get("ASSOCIATED_FHA_NUMBER"))
        if not fha or fha in seen:
            continue
        seen.add(fha)
        mat_iso = esri_date(a.get("LOAN_MATURITY_DATE"))
        if not within_maturity_window(mat_iso, max_months=max_months):
            continue

        st = normalize_state(a.get("STD_ST"))
        street = clean(a.get("STD_ADDR") or a.get("ADDRESS_LINE1_TEXT"))
        city = clean(a.get("STD_CITY") or a.get("PLACED_BASE_CITY_NAME_TEXT"))
        zip_code = clean(a.get("STD_ZIP5"))
        address = ", ".join(x for x in (street, city, f"{st} {zip_code}".strip()) if x)
        if not address:
            continue

        leads.append(
            make_lead_row(
                loan_id=f"HUD-{fha}",
                property_name=clean(a.get("PROPERTY_NAME_TEXT")).title() or address,
                address=address,
                county="",
                state=st,
                units=int(parse_float(a.get("TOTAL_UNIT_COUNT"))),
                origination_date=esri_date(a.get("INITIAL_ENDORSEMENT_DATE")),
                maturity_date=mat_iso,
                lender="FHA / HUD Lender",
                balance=parse_float(a.get("ORIGINAL_LOAN_AMOUNT")),
                loan_source="HUD Insured MF",
                origin="hud",
                source_url=HUD_SOURCE_URL,
            )
        )

    upserted = upsert_leads_supabase(
        sb,
        leads,
        source_name="hud_insured_mf",
        scanned=len(rows),
        note=f"state={state_filter}, max_months={max_months}",
    )
    print(f"[hud] rows_scanned={len(rows)} upserted={upserted}")
    return upserted


if __name__ == "__main__":
    months = int(os.environ.get("MAX_MATURITY_MONTHS", "24"))
    state = os.environ.get("STATE_FILTER", "ALL")
    run(max_months=months, state_filter=state)
