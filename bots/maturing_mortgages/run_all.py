"""Run all automated maturing-mortgage ingestion pipelines into Supabase."""
from __future__ import annotations

import os
import sys

import ingest_edgar
import ingest_gse_templates
import ingest_hud


def main() -> int:
    max_months = int(os.environ.get("MAX_MATURITY_MONTHS", "24"))
    state_filter = os.environ.get("STATE_FILTER", "ALL")
    max_filings = int(os.environ.get("EDGAR_MAX_FILINGS", "100"))

    failures = 0
    for name, fn in (
        ("SEC EDGAR ABS-EE", lambda: ingest_edgar.run(max_months=max_months, state_filter=state_filter, max_filings=max_filings)),
        ("HUD Active MF", lambda: ingest_hud.run(max_months=max_months, state_filter=state_filter)),
        ("GSE Templates (imports/)", lambda: ingest_gse_templates.run_folder(max_months=max_months, state_filter=state_filter)),
    ):
        try:
            fn()
        except Exception as exc:
            failures += 1
            print(f"[error] {name}: {exc}", file=sys.stderr)

    # Fail the GitHub Actions run if any source breaks, so a broken source is noticed instead of silently saving nothing.
    return 1 if failures else 0


if __name__ == "__main__":
    raise SystemExit(main())
