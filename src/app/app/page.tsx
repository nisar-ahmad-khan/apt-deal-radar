import { Suspense } from "react";
import { Underwrite } from "./Underwrite";
export default function Page() {
  return <Suspense fallback={<p className="text-sm text-slate-500">Loading…</p>}><Underwrite /></Suspense>;
}
