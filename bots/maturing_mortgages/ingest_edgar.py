"""
SEC EDGAR Form ABS-EE (CMBS Schedule AL XML) -> Supabase maturing-loan ingestion.
Zero LLM required. Uses official SEC public APIs (<= 10 req/sec with User-Agent).
"""
from __future__ import annotations

import io
import os
import time
import xml.etree.ElementTree as ET
from datetime import date, timedelta
from typing import Any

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

SEC_HEADERS = {
    "User-Agent": os.environ.get("SEC_USER_AGENT", "YieldWrenBot/1.0 (contact@yieldwren.com)"),
    "Accept-Encoding": "gzip, deflate",
}

EFTS_URL = "https://efts.sec.gov/LATEST/search-index"


def sec_get(url: str, params: dict[str, Any] | None = None, timeout: int = 60) -> requests.Response:
    time.sleep(0.15)  # stay comfortably under SEC's 10 req/sec cap
    r = requests.get(url, params=params, headers=SEC_HEADERS, timeout=timeout)
    r.raise_for_status()
    return r


def local_tag(elem: ET.Element) -> str:
    tag = elem.tag
    if isinstance(tag, str) and "}" in tag:
        return tag.split("}", 1)[1]
    return str(tag)


def first_child_text(parent: ET.Element, *names: str) -> str:
    """Text of the first of `names` (in the order given, so the preferred field wins) that is present and non-empty."""
    found: dict[str, str] = {}
    for child in parent:
        tag = local_tag(child)
        if tag in names and tag not in found and child.text and child.text.strip():
            found[tag] = child.text.strip()
    return next((found[n] for n in names if n in found), "")


def find_cmbs_xml_urls(max_filings: int = 100, lookback_days: int = 45) -> list[tuple[str, str, str]]:
    """Return list of (cik, adsh, xml_url) for the newest ABS-EE filing of each CMBS trust.

    EDGAR full-text search does not index the loan-tape XML, so we find CMBS trusts by name
    ("Mortgage Trust") and page through every hit. Each trust files monthly; keep only its newest filing.
    """
    end_dt = date.today()
    start_dt = end_dt - timedelta(days=lookback_days)
    newest: dict[str, tuple[str, str]] = {}  # cik -> (file_date, adsh)
    offset = 0
    while True:
        r = sec_get(
            EFTS_URL,
            params={
                "q": '"Mortgage Trust"',
                "forms": "ABS-EE",
                "dateRange": "custom",
                "startdt": start_dt.isoformat(),
                "enddt": end_dt.isoformat(),
                "from": offset,
            },
        )
        page = r.json().get("hits", {})
        hits = page.get("hits", [])
        for h in hits:
            src = h.get("_source", {})
            adsh = src.get("adsh") or ""
            ciks = src.get("ciks") or []
            if not adsh or not ciks:
                continue
            cik_int = str(int(ciks[0]))
            fdate = src.get("file_date") or ""
            if cik_int not in newest or fdate > newest[cik_int][0]:
                newest[cik_int] = (fdate, adsh)
        offset += len(hits)
        total = int((page.get("total") or {}).get("value") or 0)
        if not hits or offset >= total or offset >= 1000:
            break

    out: list[tuple[str, str, str]] = []
    for cik_int, (_, adsh) in sorted(newest.items(), key=lambda kv: kv[1][0], reverse=True):
        adsh_nodash = adsh.replace("-", "")
        idx_url = f"https://www.sec.gov/Archives/edgar/data/{cik_int}/{adsh_nodash}/index.json"
        try:
            idx = sec_get(idx_url, timeout=30).json()
        except Exception:
            continue
        items = idx.get("directory", {}).get("item", [])
        xml_files = [
            it.get("name", "")
            for it in items
            if it.get("name", "").lower().endswith(".xml")
            and "primary_doc" not in it.get("name", "").lower()
            and not it.get("name", "").lower().startswith("xsl")
        ]
        if not xml_files:
            continue
        # Prefer the largest XML file (the Schedule AL loan tape exhibit)
        xml_files.sort(
            key=lambda name: next((int(it.get("size") or 0) for it in items if it.get("name") == name), 0),
            reverse=True,
        )
        xml_url = f"https://www.sec.gov/Archives/edgar/data/{cik_int}/{adsh_nodash}/{xml_files[0]}"
        out.append((cik_int, adsh, xml_url))
        if len(out) >= max_filings:
            break
    return out


def property_income(p: Any) -> dict[str, Any] | None:
    """The servicer's most recent operating statement for one property; the underwritten figures from
    securitization when no statement has been reported yet. None when the file has neither."""
    noi = parse_float(first_child_text(p, "mostRecentNetOperatingIncomeAmount"))
    rev = parse_float(first_child_text(p, "mostRecentRevenueAmount"))
    opex = parse_float(first_child_text(p, "operatingExpensesAmount"))
    if noi and rev:
        start = parse_iso_date(first_child_text(p, "mostRecentFinancialsStartDate"))
        end = parse_iso_date(first_child_text(p, "mostRecentFinancialsEndDate"))
        opex = opex or rev - noi
        basis = "most recent"
        months = 12.0
        if start and end:
            # Statements run from the end of the prior period ("12-31-2024" to "12-31-2025" is a full year).
            days = (date.fromisoformat(end) - date.fromisoformat(start)).days
            if 20 <= days < 350:
                months = days / 30.44
                basis = f"most recent, {round(months)} months annualized"
        k = 12.0 / months
        return {"revenue": round(rev * k, 2), "noi": round(noi * k, 2), "operating_expenses": round(opex * k, 2), "financials_end_date": end, "financials_basis": basis}
    noi = parse_float(first_child_text(p, "netOperatingIncomeSecuritizationAmount"))
    opex = parse_float(first_child_text(p, "operatingExpensesSecuritizationAmount"))
    if noi and opex:
        return {"revenue": round(noi + opex, 2), "noi": noi, "operating_expenses": opex, "financials_end_date": "", "financials_basis": "underwritten at securitization"}
    return None


def parse_cmbs_xml(
    xml_bytes: bytes,
    source_url: str,
    max_months: int = 24,
    state_filter: str = "ALL",
    trust_id: str = "",
) -> tuple[int, list[dict[str, Any]]]:
    """Stream-parse CMBS Schedule AL XML and return (scanned_assets, maturing_mf_leads)."""
    scanned = 0
    leads: list[dict[str, Any]] = []
    want_state = "" if state_filter.upper() in ("", "ALL") else normalize_state(state_filter)

    ctx = ET.iterparse(io.BytesIO(xml_bytes), events=("end",))
    for _, elem in ctx:
        if local_tag(elem) != "assets":
            continue
        scanned += 1
        try:
            asset_num = first_child_text(elem, "assetNumber", "prospectusLoanId")
            maturity_raw = first_child_text(elem, "maturityDate", "scheduledMaturityDate")
            maturity_iso = parse_iso_date(maturity_raw)
            if not within_maturity_window(maturity_iso, max_months=max_months):
                continue

            orig_iso = parse_iso_date(first_child_text(elem, "originationDate"))
            balance = parse_float(
                first_child_text(
                    elem,
                    "reportPeriodEndActualBalanceAmount",
                    "reportPeriodEndScheduledLoanBalanceAmount",
                    "originalLoanAmount",
                )
            )
            rate = parse_float(
                first_child_text(
                    elem,
                    "reportPeriodInterestRatePercentage",
                    "originalInterestRatePercentage",
                )
            )
            servicer = first_child_text(elem, "primaryServicerName", "originatorName") or "CMBS Trust"

            # Properties may sit inside <property> children or directly on <assets>
            props = [c for c in elem if local_tag(c) == "property"]
            targets = props if props else [elem]
            for idx, p in enumerate(targets):
                ptype = (
                    first_child_text(p, "propertyTypeCode")
                    or first_child_text(elem, "propertyTypeCode")
                ).upper()
                if ptype and ptype != "MF":
                    continue
                if not ptype:
                    # Fallback check if asset isn't explicitly tagged MF
                    continue

                st = normalize_state(first_child_text(p, "propertyState"))
                if want_state and st != want_state:
                    continue

                street = first_child_text(p, "propertyAddress")
                city = first_child_text(p, "propertyCity")
                zip_code = first_child_text(p, "propertyZip")
                full_addr = ", ".join(x for x in (street, city, f"{st} {zip_code}".strip()) if x)
                if not full_addr:
                    continue

                pname = first_child_text(p, "propertyName") or full_addr
                county = first_child_text(p, "propertyCounty")
                units = int(parse_float(first_child_text(p, "unitsBedsRoomsNumber", "netRentableSquareFeetNumber")))
                # Only treat unitsBedsRoomsNumber as units
                units = int(parse_float(first_child_text(p, "unitsBedsRoomsNumber")))
                val = parse_float(
                    first_child_text(
                        p,
                        "mostRecentValuationAmount",
                        "valuationSecuritizationAmount",
                    )
                )
                dscr = parse_float(
                    first_child_text(
                        p,
                        # Tag names as filed in Schedule AL (note the lower-case "percentage" on the NCF tag).
                        "mostRecentDebtServiceCoverageNetOperatingIncomePercentage",
                        "mostRecentDebtServiceCoverageNetCashFlowpercentage",
                        "debtServiceCoverageNetOperatingIncomeSecuritizationPercentage",
                    )
                )
                occ = parse_float(
                    first_child_text(
                        p,
                        "mostRecentPhysicalOccupancyPercentage",
                        "physicalOccupancySecuritizationPercentage",
                    )
                )
                if 0 < occ <= 1.0:
                    occ *= 100.0
                income = property_income(p)
                if 0 < rate <= 1.0:
                    rate *= 100.0

                # Asset numbers restart at 1 in every trust, so prefix the trust's CIK to keep ids unique.
                prefix = f"CMBS-{trust_id}-" if trust_id else "CMBS-"
                loan_id = f"{prefix}{asset_num}" + (f"-{idx+1}" if len(targets) > 1 else "")
                leads.append(
                    make_lead_row(
                        loan_id=loan_id,
                        property_name=pname,
                        address=full_addr,
                        county=county,
                        state=st,
                        units=units,
                        origination_date=orig_iso,
                        maturity_date=maturity_iso,
                        lender=servicer,
                        balance=balance / len(targets) if len(targets) > 1 else balance,
                        est_value=val,
                        interest_rate=rate or None,
                        dscr=dscr or None,
                        occupancy_pct=occ or None,
                        income=income,
                        loan_source="SEC EDGAR ABS-EE",
                        origin="edgar",
                        source_url=source_url,
                    )
                )
        finally:
            elem.clear()
    return scanned, leads


def run(max_months: int = 24, state_filter: str = "ALL", max_filings: int = 100) -> int:
    sb = get_supabase()
    filings = find_cmbs_xml_urls(max_filings=max_filings)
    total_scanned = 0
    all_leads: list[dict[str, Any]] = []
    for cik, _, xml_url in filings:
        try:
            res = sec_get(xml_url, timeout=90)
            scanned, leads = parse_cmbs_xml(
                res.content, source_url=xml_url, max_months=max_months, state_filter=state_filter, trust_id=cik
            )
            total_scanned += scanned
            all_leads.extend(leads)
        except Exception as exc:
            print(f"[edgar] skipped {xml_url}: {exc}")
            continue

    upserted = upsert_leads_supabase(
        sb,
        all_leads,
        source_name="sec_edgar_abs_ee",
        scanned=total_scanned,
        note=f"filings={len(filings)}, state={state_filter}, max_months={max_months}",
    )
    print(f"[edgar] filings={len(filings)} assets_scanned={total_scanned} upserted={upserted}")
    return upserted


if __name__ == "__main__":
    months = int(os.environ.get("MAX_MATURITY_MONTHS", "24"))
    state = os.environ.get("STATE_FILTER", "ALL")
    filings = int(os.environ.get("EDGAR_MAX_FILINGS", "100"))
    run(max_months=months, state_filter=state, max_filings=filings)
