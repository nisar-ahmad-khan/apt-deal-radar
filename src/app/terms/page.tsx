import Link from "next/link";
import { BRAND } from "@/lib/brand";
export const metadata = { title: "Terms of Use" };
export default function Terms() {
  return (
    <main className="mx-auto max-w-2xl space-y-4 p-6 text-slate-700">
      <Link href="/" className="text-sm underline">← {BRAND.name}</Link>
      <h1 className="text-3xl font-extrabold" style={{ color: "var(--brand)" }}>Terms of Use</h1>
      <p className="text-sm text-slate-500">Last updated November 16, 2026</p>
      <ol className="list-decimal space-y-3 pl-5">
        <li><b>The service.</b> {BRAND.name} provides underwriting tools, market data and distressed-property leads drawn from public records. You must be 18+.</li>
        <li><b>Not advice.</b> Everything in the app is an estimate for information only — not investment, legal, tax or lending advice. Public records can be incomplete, late or wrong, and AI can make mistakes. Always confirm a case on the official court or clerk website and talk to licensed professionals before you act.</li>
        <li><b>Your account.</b> Keep your sign-in and your Grok Bot private key secret. You are responsible for activity under your account.</li>
        <li><b>Subscriptions.</b> Paid plans (Scout, Pro, Team) bill monthly until canceled. Cancel any time; access continues to the end of the paid period. Prices may change with notice.</li>
        <li><b>Acceptable use.</b> Don&apos;t misuse the service, scrape it, break the law, harass property owners, or violate fair-housing, debt-collection, or telemarketing rules when contacting anyone found through the app.</li>
        <li><b>Third-party apps.</b> Grok Bot and other connected services are separate products with their own terms. We are not responsible for them.</li>
        <li><b>Liability.</b> The service is provided &quot;as is.&quot; To the extent the law allows, our total liability is limited to what you paid us in the last 12 months.</li>
        <li><b>Ending.</b> You can delete your account any time in the app. We may suspend accounts that break these terms.</li>
        <li><b>Law.</b> Florida law governs these terms.</li>
      </ol>
      <p>Contact: support@yieldwren.com · <Link className="underline" href="/privacy">Privacy Policy</Link></p>
    </main>
  );
}
