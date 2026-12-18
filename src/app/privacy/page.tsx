import Link from "next/link";
import { BRAND } from "@/lib/brand";
export const metadata = { title: "Privacy Policy" };
const UPDATED = "November 16, 2026";
export default function Privacy() {
  return (
    <main className="mx-auto max-w-2xl space-y-4 p-6 text-slate-700">
      <Link href="/" className="text-sm underline">← {BRAND.name}</Link>
      <h1 className="text-3xl font-extrabold" style={{ color: "var(--brand)" }}>Privacy Policy</h1>
      <p className="text-sm text-slate-500">Last updated {UPDATED}</p>
      <p>{BRAND.name} (&quot;we&quot;) helps real-estate investors underwrite apartment deals and track distressed properties. This policy explains what we collect and why.</p>
      <h2 className="text-xl font-bold">What we collect</h2>
      <ul className="list-disc space-y-1 pl-5">
        <li><b>Account info:</b> your name and email, used to sign you in.</li>
        <li><b>What you enter:</b> deals, saved searches (locations and buy box), uploaded files, and leads your Grok Bot sends to your private link.</li>
        <li><b>Usage:</b> basic logs (pages used, errors, AI usage counts) to run and improve the service.</li>
        <li><b>Payments:</b> handled by Stripe. We never see or store your full card number.</li>
      </ul>
      <h2 className="text-xl font-bold">How we use it</h2>
      <p>To provide the app: run calculations, show leads, send in-app and push alerts you turn on, and support your account. We do not sell your personal information and we don&apos;t use it for third-party advertising.</p>
      <h2 className="text-xl font-bold">Who we share with</h2>
      <p>Service providers that run the app for us (hosting, database, payments, and AI providers such as xAI when you request an AI memo or search) under contracts that limit their use of your data. Public-record data (court filings, property records) shown in the app comes from public sources.</p>
      <h2 className="text-xl font-bold">Grok Bot</h2>
      <p>Grok Bot is a separate app with its own privacy policy. When you connect it, it sends leads to your private link. You can cut it off any time with &quot;Make a new private key&quot; on the Connect Grok Bot screen.</p>
      <h2 className="text-xl font-bold">Your choices</h2>
      <ul className="list-disc space-y-1 pl-5">
        <li><b>Delete your account</b> any time: Plan &amp; settings → Account &amp; settings → Delete my account. This removes your account and data from our live systems right away (backups roll off within 30 days).</li>
        <li>Turn alerts off in your phone or browser settings.</li>
        <li>Email us to access or correct your data.</li>
      </ul>
      <h2 className="text-xl font-bold">Security &amp; retention</h2>
      <p>Data is encrypted in transit (HTTPS). We keep your data while your account is open.</p>
      <h2 className="text-xl font-bold">Children</h2>
      <p>{BRAND.name} is for adults (18+) and is not directed to children.</p>
      <h2 className="text-xl font-bold">Contact</h2>
      <p>Questions: support@yieldwren.com</p>
    </main>
  );
}
