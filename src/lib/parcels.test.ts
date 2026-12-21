import { describe, expect, it } from "vitest";
import { addressKey, applyParcel, fullAddressKey, type FlParcel } from "./parcels";
import { exampleDeal } from "@/data/exampleDeal";
import { analyze, maxOffer, stressTests } from "./underwriting";
import { templateMemo } from "./memo";

const phillippi: FlParcel = {
  id: "68-0001", countyNo: "68", county: "Sarasota", address: "1860 PHILLIPPI SHORES DR", city: "SARASOTA", zip: "34231",
  units: 28, yearBuilt: 1977, justValue: 3996700, lastSalePrice: 4900000, lastSaleYear: 2025,
  ownerName: "1860-1872 PHILLIPI SHORES DRIV", ownerMailingAddress: "", rollYear: "2026F",
};

describe("Florida parcel matching", () => {
  it("builds the same key as the owners bot", () => {
    expect(fullAddressKey("1860 Phillippi Shores Dr, Sarasota, FL 34231")).toBe("1860 PHILLIPPI SHORES 34231");
    expect(addressKey("1860 PHILLIPPI SHORES DR", "34231")).toBe("1860 PHILLIPPI SHORES 34231");
    expect(fullAddressKey("850 E Virginia Beach Blvd, Norfolk, VA 23504")).toBe(addressKey("850 VIRGINIA BEACH BLVD E", "23504"));
    expect(fullAddressKey("123 Main St, Tampa, FL")).toBe("");
  });

  it("fills name, year built, county, units and current taxes", () => {
    const d = applyParcel({ ...exampleDeal(), county: "orange", tax: { ...exampleDeal().tax, millage: 17.6 } }, phillippi);
    expect(d.name).toBe("1860 Phillippi Shores Dr");
    expect(d.yearBuilt).toBe(1977);
    expect(d.county).toBe("sarasota");
    expect(d.tax.millage).toBe(13.2);
    expect(d.unitMix.reduce((a, u) => a + u.count, 0)).toBe(28);
    expect(d.expenses.taxes).toBe(Math.round(3996700 * 13.2 / 1000));
  });
});

describe("offer letter", () => {
  it("states the loan-to-value at the offer price, not the asking price", () => {
    const d = { ...applyParcel(exampleDeal(), phillippi), askingPrice: 4_900_000, purchasePrice: 4_900_000 };
    const r = analyze(d), m = maxOffer(d);
    const memo = templateMemo({ deal: d, results: r, maxOffer: m, stress: stressTests(d) });
    const line = memo.split("\n").find((l) => l.includes("Financing contingency"))!;
    const ltv = Number(line.match(/~(\d+)% LTV at this price/)![1]);
    expect(ltv).toBeGreaterThan(Math.round((r.loan.loanAmount / d.purchasePrice) * 100));
    expect(ltv).toBeLessThanOrEqual(d.financing.maxLtvPct);
  });

  it("never offers a bigger loan at the offer price than at the asking price", () => {
    const d = { ...applyParcel(exampleDeal(), phillippi), askingPrice: 4_900_000, purchasePrice: 4_900_000 };
    const r = analyze(d), m = maxOffer(d);
    const memo = templateMemo({ deal: d, results: r, maxOffer: m, stress: stressTests(d) });
    const loan = Number(memo.split("\n").find((l) => l.includes("Financing contingency"))!.match(/loan ~\$([\d,]+)/)![1].replace(/,/g, ""));
    expect(loan).toBeLessThanOrEqual(Math.round(r.loan.loanAmount) + 1);
  });
});
