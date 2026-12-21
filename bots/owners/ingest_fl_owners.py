"""
Florida property owners -> Supabase. Zero LLM required.

1. Reads the Florida Department of Revenue's statewide real-property roll (the "NAL" file: one zip per
   county on the DOR data portal) and keeps apartment parcels (use codes 003 and 008) with at least
   MIN_UNITS units, with the owner's name and mailing address, into `fl_parcels`.
2. Attaches the owner to Florida leads in `distressed` by matching street address + ZIP.

The DOR portal is SharePoint; its folder listing is read through SharePoint's public REST API.
"""
from __future__ import annotations

import csv
import io
import os
import re
import sys
import tempfile
import time
import urllib.parse
import zipfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterator

import requests

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "maturing_mortgages"))
from common import get_supabase  # noqa: E402

SITE = "https://floridarevenue.com"
NAL_ROOT = "/property/dataportal/Documents/PTO Data Portal/Tax Roll Data Files/NAL"
HEADERS = {"User-Agent": "Mozilla/5.0 (compatible; YieldWrenBot/1.0)", "Accept": "application/json;odata=nometadata"}
APARTMENT_CODES = {"003", "008"}  # 003 = multifamily 10+ units, 008 = multifamily fewer than 10 units
MIN_UNITS = int(os.environ.get("MIN_UNITS", "5"))
ATTACH_ONLY = os.environ.get("ATTACH_ONLY", "").strip() in ("1", "true", "yes")  # skip the download, redo matching only
COUNTY_FILTER = {c.strip().lower() for c in os.environ.get("COUNTIES", "ALL").split(",") if c.strip()} - {"all"}

# ---------------------------------------------------------------- address matching

SUFFIXES = {
    "STREET": "ST", "ST": "ST", "AVENUE": "AVE", "AVE": "AVE", "AV": "AVE", "ROAD": "RD", "RD": "RD",
    "DRIVE": "DR", "DR": "DR", "BOULEVARD": "BLVD", "BLVD": "BLVD", "LANE": "LN", "LN": "LN",
    "COURT": "CT", "CT": "CT", "CIRCLE": "CIR", "CIR": "CIR", "PLACE": "PL", "PL": "PL",
    "TERRACE": "TER", "TER": "TER", "PARKWAY": "PKWY", "PKWY": "PKWY", "HIGHWAY": "HWY", "HWY": "HWY",
    "WAY": "WAY", "TRAIL": "TRL", "TRL": "TRL", "LOOP": "LOOP", "PATH": "PATH", "PIKE": "PIKE",
}
DIRECTIONS = {
    "N", "S", "E", "W", "NE", "NW", "SE", "SW",
    "NORTH", "SOUTH", "EAST", "WEST", "NORTHEAST", "NORTHWEST", "SOUTHEAST", "SOUTHWEST",
}
UNIT_WORDS = {"APT", "UNIT", "STE", "SUITE", "BLDG", "BUILDING", "LOT"}


def address_key(street: str, zip_code: str) -> str:
    """'13200 Village Park Drive' + '48195' -> '13200 VILLAGE PARK 48195'.

    House number + street name with directions and the trailing street type dropped, + 5-digit ZIP,
    so 'Drive' vs 'DR' or a missing 'N' still match. Empty when there is no house number or ZIP.
    """
    toks = re.sub(r"[^A-Z0-9 ]", " ", (street or "").upper()).split()
    z = re.sub(r"\D", "", zip_code or "")[:5]
    if not toks or len(z) < 5:
        return ""
    m = re.match(r"^(\d+)", toks[0])
    if not m:
        return ""
    rest = toks[1:]
    if rest and rest[0].isdigit():  # an address range "1300-1320 MAIN ST" keeps the first number
        rest = rest[1:]
    core: list[str] = []
    for t in rest:
        if t in UNIT_WORDS:
            break
        if t in DIRECTIONS:
            continue
        core.append(t)
    if len(core) > 1 and core[-1] in SUFFIXES:
        core = core[:-1]
    return f"{m.group(1)} {' '.join(core)} {z}" if core else ""


def lead_address_key(address: str) -> str:
    """Lead addresses look like '618 Bushwick Avenue, Brooklyn, NY 11206'."""
    street = (address or "").split(",")[0]
    zips = re.findall(r"\b(\d{5})(?:-\d{4})?\b", address or "")
    return address_key(street, zips[-1]) if zips else ""


# ---------------------------------------------------------------- DOR portal

def sp_list(kind: str, path: str) -> list[dict[str, Any]]:
    url = f"{SITE}/property/dataportal/_api/web/GetFolderByServerRelativeUrl('{urllib.parse.quote(path)}')/{kind}"
    r = requests.get(url, headers=HEADERS, timeout=60)
    r.raise_for_status()
    return r.json().get("value", [])


def latest_roll_folder() -> str:
    """Folders are named like '2026F' (final roll) or '2026P' (preliminary); prefer the newest, final over preliminary."""
    names = [f["Name"] for f in sp_list("Folders", NAL_ROOT) if re.fullmatch(r"\d{4}[FP]", f.get("Name", ""))]
    if not names:
        raise RuntimeError("No NAL roll folders found on the DOR data portal.")
    return max(names, key=lambda n: (n[:4], n[4] == "F"))


def county_files(roll: str) -> list[tuple[str, str]]:
    """[(county name, server-relative url)] for each county zip, e.g. ('Sarasota', '/property/.../Sarasota 68 Final NAL 2026.zip')."""
    out = []
    for f in sp_list("Files", f"{NAL_ROOT}/{roll}"):
        name = f.get("Name", "")
        if not name.lower().endswith(".zip"):
            continue
        county = re.split(r"\s+\d", name, maxsplit=1)[0].strip()
        if COUNTY_FILTER and county.lower() not in COUNTY_FILTER:
            continue
        out.append((county, f["ServerRelativeUrl"]))
    return sorted(out)


def download(server_path: str, dest: Path) -> None:
    for attempt in range(3):
        try:
            with requests.get(SITE + urllib.parse.quote(server_path), headers=HEADERS, timeout=300, stream=True) as r:
                r.raise_for_status()
                with open(dest, "wb") as fh:
                    for chunk in r.iter_content(1 << 20):
                        fh.write(chunk)
            return
        except requests.RequestException:
            if attempt == 2:
                raise
            time.sleep(10 * (attempt + 1))


def num(v: Any) -> float:
    try:
        return float(str(v).strip() or 0)
    except ValueError:
        return 0.0


def parse_county(zip_path: Path, county: str, roll: str) -> Iterator[dict[str, Any]]:
    with zipfile.ZipFile(zip_path) as z:
        csv_name = next(n for n in z.namelist() if n.lower().endswith(".csv"))
        with z.open(csv_name) as raw:
            reader = csv.reader(io.TextIOWrapper(raw, encoding="latin-1", newline=""))
            head = next(reader)
            ix = {name: i for i, name in enumerate(head)}

            def col(row: list[str], name: str) -> str:
                i = ix.get(name)
                return row[i].strip() if i is not None and i < len(row) else ""

            for row in reader:
                if col(row, "DOR_UC").zfill(3) not in APARTMENT_CODES:
                    continue
                units = int(num(col(row, "NO_RES_UNTS")))
                if units < MIN_UNITS:
                    continue
                street, city, zip_code = col(row, "PHY_ADDR1"), col(row, "PHY_CITY"), col(row, "PHY_ZIPCD")[:5]
                parcel = col(row, "PARCEL_ID")
                co_no = col(row, "CO_NO")
                sale_year = int(num(col(row, "SALE_YR1"))) or None
                yb = int(num(col(row, "ACT_YR_BLT"))) or None
                owner_addr = " ".join(x for x in (col(row, "OWN_ADDR1"), col(row, "OWN_ADDR2")) if x)
                yield {
                    "id": f"{co_no}-{parcel}",
                    "county_no": co_no,
                    "county": county,
                    "parcel_id": parcel,
                    "use_code": col(row, "DOR_UC").zfill(3),
                    "address": street,
                    "city": city,
                    "zip": zip_code,
                    "address_key": address_key(street, zip_code),
                    "units": units,
                    "year_built": yb,
                    "just_value": num(col(row, "JV")) or None,
                    "last_sale_price": num(col(row, "SALE_PRC1")) or None,
                    "last_sale_year": sale_year,
                    "owner_name": col(row, "OWN_NAME"),
                    "owner_address": owner_addr,
                    "owner_city": col(row, "OWN_CITY"),
                    "owner_state": col(row, "OWN_STATE"),
                    "owner_zip": col(row, "OWN_ZIPCD")[:5],
                    "roll_year": roll,
                    "updated_at": datetime.now(timezone.utc).isoformat(),
                }


# ---------------------------------------------------------------- Supabase

def upsert_parcels(sb: Any, rows: list[dict[str, Any]]) -> int:
    dedup = {r["id"]: r for r in rows}
    rows = list(dedup.values())
    for i in range(0, len(rows), 500):
        sb.table("fl_parcels").upsert(rows[i : i + 500], on_conflict="id").execute()
    return len(rows)


def mailing(p: dict[str, Any]) -> str:
    tail = " ".join(x for x in (p.get("owner_state") or "", p.get("owner_zip") or "") if x)
    return ", ".join(x for x in (p.get("owner_address") or "", p.get("owner_city") or "", tail) if x)


NAME_STOPWORDS = {
    "APARTMENTS", "APARTMENT", "APTS", "APT", "THE", "AT", "OF", "AND", "HOMES", "HOME", "TOWNHOMES",
    "RESIDENCES", "COMPLEX", "PHASE", "I", "II", "III", "IV", "LLC", "LP", "LTD", "INC",
}


def name_tokens(name: str) -> set[str]:
    return {t for t in re.sub(r"[^A-Z0-9 ]", " ", (name or "").upper()).split() if len(t) >= 3 and t not in NAME_STOPWORDS}


def find_by_name(sb: Any, cols: str, lead: dict[str, Any]) -> list[dict[str, Any]]:
    """Agency addresses are sometimes another door of the same complex ('1800 Woodwinds Dr' vs '1701 WOODWINDS CIR').
    Accept a parcel in the same ZIP with nearly the same unit count whose owner name or street holds every word of
    the property's name."""
    zips = re.findall(r"\b(\d{5})(?:-\d{4})?\b", lead.get("address") or "")
    words, units = name_tokens(lead.get("property_name") or ""), int(lead.get("units") or 0)
    if not zips or not words or units < MIN_UNITS:
        return []
    near = sb.table("fl_parcels").select(cols + ",address").eq("zip", zips[-1]).execute().data
    tol = max(2, round(units * 0.05))
    return [
        p for p in near
        if abs((p.get("units") or 0) - units) <= tol
        and words <= (name_tokens(p.get("owner_name") or "") | name_tokens(p.get("address") or ""))
    ]


def find_parcel(sb: Any, key: str, lead: dict[str, Any]) -> dict[str, Any] | None:
    cols = "id,units,owner_name,owner_address,owner_city,owner_state,owner_zip,address_key"
    hits = sb.table("fl_parcels").select(cols).eq("address_key", key).execute().data if key else []
    if not hits and key:
        # Same house number and ZIP, street spelled differently: accept only if every candidate has one owner.
        number, zip5 = key.split(" ")[0], key.split(" ")[-1]
        near = sb.table("fl_parcels").select(cols).like("address_key", f"{number} % {zip5}").execute().data
        if near and len({p["owner_name"] for p in near}) == 1:
            hits = near
    if not hits:
        by_name = find_by_name(sb, cols, lead)
        if by_name and len({p["owner_name"] for p in by_name}) == 1:
            hits = by_name
    if not hits:
        return None
    return max(hits, key=lambda p: p.get("units") or 0)  # a complex spread over parcels: take the largest


def attach_owners(sb: Any) -> tuple[int, int]:
    leads, start = [], 0
    while True:
        page = sb.table("distressed").select("id,address,property_name,units").eq("state", "FL").range(start, start + 999).execute().data
        leads += page
        if len(page) < 1000:
            break
        start += 1000
    matched = 0
    for lead in leads:
        p = find_parcel(sb, lead_address_key(lead["address"]), lead)
        if not p:
            continue
        sb.table("distressed").update(
            {"owner_name": p["owner_name"], "owner_mailing_address": mailing(p), "owner_parcel_id": p["id"]}
        ).eq("id", lead["id"]).execute()
        matched += 1
    return len(leads), matched


def main() -> int:
    sb = get_supabase()
    if ATTACH_ONLY:
        fl_leads, matched = attach_owners(sb)
        print(f"[fl-owners] attach only: florida_leads={fl_leads} owners_attached={matched}")
        return 0
    roll = latest_roll_folder()
    files = county_files(roll)
    print(f"[fl-owners] roll={roll} counties={len(files)} min_units={MIN_UNITS}")
    scanned_counties, kept, failures = 0, 0, []
    with tempfile.TemporaryDirectory() as tmp:
        for county, path in files:
            dest = Path(tmp) / "county.zip"
            try:
                download(path, dest)
                rows = list(parse_county(dest, county, roll))
                kept += upsert_parcels(sb, rows)
                scanned_counties += 1
                print(f"[fl-owners] {county}: {len(rows)} apartment parcels with {MIN_UNITS}+ units")
            except Exception as exc:  # keep going; report at the end
                failures.append(county)
                print(f"[fl-owners] {county}: FAILED ({exc})", file=sys.stderr)
            finally:
                dest.unlink(missing_ok=True)

    fl_leads, matched = attach_owners(sb)
    print(f"[fl-owners] parcels_upserted={kept} florida_leads={fl_leads} owners_attached={matched}")
    sb.table("ingestion_runs").insert(
        {
            "source": "fl_dor_nal",
            "status": "ok" if not failures else "partial",
            "records_scanned": scanned_counties,
            "leads_upserted": kept,
            "note": f"roll={roll}, min_units={MIN_UNITS}, fl_leads={fl_leads}, owners_attached={matched}"
            + (f", failed={','.join(failures)}" if failures else ""),
            "finished_at": datetime.now(timezone.utc).isoformat(),
        }
    ).execute()
    return 1 if failures else 0


if __name__ == "__main__":
    raise SystemExit(main())
