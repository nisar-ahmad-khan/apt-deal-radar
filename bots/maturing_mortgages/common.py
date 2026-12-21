from __future__ import annotations

import os
import re
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any

from dotenv import load_dotenv
from supabase import Client, create_client

ROOT = Path(__file__).resolve().parents[2]
load_dotenv(ROOT / ".env.local")
load_dotenv(ROOT / ".env")

STATE_NAMES = {
    "FLORIDA": "FL",
    "TEXAS": "TX",
    "GEORGIA": "GA",
    "NORTH CAROLINA": "NC",
    "SOUTH CAROLINA": "SC",
    "TENNESSEE": "TN",
    "ARIZONA": "AZ",
    "CALIFORNIA": "CA",
    "NEW YORK": "NY",
}


def get_supabase() -> Client:
    url = os.environ.get("SUPABASE_URL", "").strip()
    key = (
        os.environ.get("SUPABASE_SECRET_KEY")
        or os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
        or ""
    ).strip()
    if not url or not key:
        raise RuntimeError("SUPABASE_URL and SUPABASE_SECRET_KEY must be set.")
    return create_client(url, key)


def normalize_state(raw: Any) -> str:
    s = str(raw or "").strip().upper()
    if len(s) == 2 and s.isalpha():
        return s
    return STATE_NAMES.get(s, "")


def state_from_address(address: str) -> str:
    m = re.search(r"\b([A-Z]{2})\s+\d{5}(?:-\d{4})?\b", address or "") or re.search(
        r",\s*([A-Z]{2})\b", address or ""
    )
    return m.group(1) if m else ""


def parse_iso_date(raw: Any) -> str:
    if raw is None:
        return ""
    if isinstance(raw, datetime):
        return raw.date().isoformat()
    if isinstance(raw, date):
        return raw.isoformat()
    s = str(raw).strip()
    if not s:
        return ""
    for fmt in (
        "%Y-%m-%d",
        "%m/%d/%Y",
        "%m-%d-%Y",
        "%Y/%m/%d",
        "%Y%m%d",
        "%m/%d/%y",
    ):
        try:
            return datetime.strptime(s[:10], fmt).date().isoformat()
        except ValueError:
            pass
    try:
        return datetime.fromisoformat(s.replace("Z", "+00:00")).date().isoformat()
    except ValueError:
        return ""


def parse_float(raw: Any, default: float = 0.0) -> float:
    if raw is None or raw == "":
        return default
    if isinstance(raw, (int, float)):
        return float(raw)
    cleaned = re.sub(r"[^0-9.\-]", "", str(raw))
    if not cleaned:
        return default
    try:
        return float(cleaned)
    except ValueError:
        return default


def within_maturity_window(maturity_iso: str, max_months: int = 24) -> bool:
    if not maturity_iso:
        return False
    try:
        mat = date.fromisoformat(maturity_iso[:10])
    except ValueError:
        return False
    today = date.today()
    low = today - timedelta(days=30)
    high = today + timedelta(days=int(max_months * 30.5))
    return low <= mat <= high


def make_lead_row(
    *,
    loan_id: str,
    property_name: str,
    address: str,
    county: str,
    state: str,
    units: int,
    origination_date: str,
    maturity_date: str,
    lender: str,
    balance: float,
    est_value: float = 0.0,
    interest_rate: float | None = None,
    dscr: float | None = None,
    occupancy_pct: float | None = None,
    income: dict[str, Any] | None = None,
    loan_source: str,
    origin: str,
    source_url: str,
) -> dict[str, Any]:
    st = normalize_state(state) or state_from_address(address)
    clean_county = re.sub(r"\s+county$", "", (county or "").strip(), flags=re.I)
    now_iso = datetime.now(timezone.utc).isoformat()
    row_id = f"m_{origin}_{re.sub(r'[^a-zA-Z0-9_-]', '', loan_id)[:48]}"
    return {
        "id": row_id,
        "property_name": (property_name or address).strip()[:200],
        "address": address.strip()[:300],
        "county": clean_county[:80],
        "state": st,
        "units": max(0, int(round(units or 0))),
        "case_number": loan_id.strip()[:100],
        "case_type": "maturing-loan",
        "filing_date": origination_date or "",
        "auction_date": "",
        "maturity_date": maturity_date or "",
        "lender": (lender or "").strip()[:160],
        "amount_owed": round(float(balance or 0), 2),
        "est_value": round(float(est_value or 0), 2),
        "interest_rate": round(interest_rate, 3) if interest_rate and interest_rate > 0 else None,
        "dscr": round(dscr, 2) if dscr and dscr > 0 else None,
        "occupancy_pct": round(occupancy_pct, 1) if occupancy_pct and occupancy_pct > 0 else None,
        "loan_source": loan_source,
        "source_url": source_url.strip()[:500],
        "received_at": now_iso,
        "origin": origin,
        "user_id": "",
        "search_id": None,
        **({k: income.get(k) for k in INCOME_COLUMNS} if income else {}),
    }


# Property income reported by the loan servicer (CMBS loan tapes). Run supabase/add_cmbs_income.sql first;
# until then upserts drop these columns and save the rest.
INCOME_COLUMNS = ("revenue", "noi", "operating_expenses", "financials_end_date", "financials_basis")


def upsert_leads_supabase(
    sb: Client,
    leads: list[dict[str, Any]],
    source_name: str,
    scanned: int,
    note: str = "",
) -> int:
    # Deduplicate in-batch by (case_number, county.lower(), user_id)
    dedup: dict[tuple[str, str, str], dict[str, Any]] = {}
    for lead in leads:
        key = (lead["case_number"], lead["county"].lower(), lead["user_id"])
        dedup[key] = lead
    rows = list(dedup.values())

    upserted = 0
    chunk_size = 200
    for i in range(0, len(rows), chunk_size):
        chunk = rows[i : i + chunk_size]
        if any(k in r for r in chunk for k in INCOME_COLUMNS):
            chunk = [{**{k: None for k in INCOME_COLUMNS}, **r} for r in chunk]  # same keys in every row
        try:
            sb.table("distressed").upsert(chunk, on_conflict="case_number,county_key,user_id").execute()
        except Exception as exc:
            if not any(k in str(exc) for k in INCOME_COLUMNS):
                raise
            print("[upsert] income columns missing in Supabase (run supabase/add_cmbs_income.sql); saving without them")
            chunk = [{k: v for k, v in r.items() if k not in INCOME_COLUMNS} for r in chunk]
            sb.table("distressed").upsert(chunk, on_conflict="case_number,county_key,user_id").execute()
        upserted += len(chunk)

    sb.table("ingestion_runs").insert(
        {
            "source": source_name,
            "status": "ok",
            "records_scanned": scanned,
            "leads_upserted": upserted,
            "note": note[:500] if note else None,
            "finished_at": datetime.now(timezone.utc).isoformat(),
        }
    ).execute()
    return upserted
