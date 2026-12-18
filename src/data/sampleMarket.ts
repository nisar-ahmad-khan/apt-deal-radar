/**
 * SAMPLE market data bundled for offline/demo use. Approximate values for
 * illustration only — NOT official figures. Every value rendered from this
 * file is labeled "sample" in the UI. Configure HUD_API_TOKEN / FRED_API_KEY /
 * CENSUS_API_KEY for live data.
 */
export const SAMPLE_FMR: Record<string, { area: string; year: number; rents: Record<string, number> }> = {
  sarasota: { area: "North Port-Sarasota-Bradenton, FL MSA", year: 2025, rents: { "0BR": 1500, "1BR": 1620, "2BR": 1960, "3BR": 2500, "4BR": 3000 } },
  manatee: { area: "North Port-Sarasota-Bradenton, FL MSA", year: 2025, rents: { "0BR": 1500, "1BR": 1620, "2BR": 1960, "3BR": 2500, "4BR": 3000 } },
  hillsborough: { area: "Tampa-St. Petersburg-Clearwater, FL MSA", year: 2025, rents: { "0BR": 1560, "1BR": 1650, "2BR": 1930, "3BR": 2480, "4BR": 3050 } },
  pinellas: { area: "Tampa-St. Petersburg-Clearwater, FL MSA", year: 2025, rents: { "0BR": 1560, "1BR": 1650, "2BR": 1930, "3BR": 2480, "4BR": 3050 } },
};

export const SAMPLE_ACS_RENT: Record<string, { name: string; medianGrossRent: number; vintage: string }> = {
  sarasota: { name: "Sarasota County, Florida", medianGrossRent: 1600, vintage: "ACS 2019-2023 5-yr (approx.)" },
  manatee: { name: "Manatee County, Florida", medianGrossRent: 1645, vintage: "ACS 2019-2023 5-yr (approx.)" },
  hillsborough: { name: "Hillsborough County, Florida", medianGrossRent: 1570, vintage: "ACS 2019-2023 5-yr (approx.)" },
  pinellas: { name: "Pinellas County, Florida", medianGrossRent: 1480, vintage: "ACS 2019-2023 5-yr (approx.)" },
};

export const SAMPLE_RATES = {
  DGS10: { label: "10-Year Treasury", value: 4.3, date: "2025-10-01" },
  MORTGAGE30US: { label: "30-Yr Fixed Mortgage (Freddie Mac PMMS)", value: 6.3, date: "2025-10-02" },
};
