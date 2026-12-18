import { BRAND } from "@/lib/brand";
export function Footer() {
  return (
    <footer className="mt-12 border-t border-slate-200 bg-white px-4 py-6 text-xs text-slate-500">
      <div className="mx-auto max-w-7xl space-y-2">
        <p>
          <strong>Not investment advice.</strong> {BRAND.name} provides analytical tools and estimates only. All figures depend on user inputs and
          public data that may be incomplete, delayed or sample data; verify everything independently and consult licensed professionals before
          making any investment, lending or legal decision.
        </p>
        <p>
          Data: HUD USER Fair Market Rents, U.S. Census Bureau ACS, Federal Reserve Bank of St. Louis (FRED), Florida Department of Revenue, and
          optional RentCast. This product uses the Census Bureau Data API but is not endorsed or certified by the Census Bureau. © {new Date().getFullYear()} {BRAND.name}. <a className="underline" href="/privacy">Privacy</a> · <a className="underline" href="/terms">Terms</a>
        </p>
      </div>
    </footer>
  );
}
