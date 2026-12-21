import { BRAND } from "@/lib/brand";
export function Footer() {
  return (
    <footer className="mt-12 border-t border-slate-200 bg-white px-4 py-6 text-xs text-slate-500">
      <div className="mx-auto max-w-7xl space-y-2">
        <p>
          <strong>Not investment advice.</strong> {BRAND.name} provides analytical tools and estimates only. All figures depend on user inputs and
          public data that may be incomplete or delayed; verify everything independently and consult licensed professionals before
          making any investment, lending or legal decision.
        </p>
        <p>
          Data: SEC EDGAR loan filings (CMBS ABS-EE), HUD insured multifamily loans, Florida Department of Revenue property roll and Federal
          Reserve Bank of St. Louis (FRED) rates. © {new Date().getFullYear()} {BRAND.name}. <a className="underline" href="/privacy">Privacy</a> · <a className="underline" href="/terms">Terms</a>
        </p>
      </div>
    </footer>
  );
}
