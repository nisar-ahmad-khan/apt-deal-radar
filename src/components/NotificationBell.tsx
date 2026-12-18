"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { AppNotification } from "@/lib/notify";

/**
 * Bell with unread count. Polls only while the app is open and visible (cheap, no background jobs).
 * When new matches arrive and the user allowed notifications, shows a system notification (PWA / browser).
 * Native push for the store apps: see MOBILE.md (Capacitor Push Notifications).
 */
export function NotificationBell() {
  const [list, setList] = useState<AppNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const [perm, setPerm] = useState<string>("default");
  const lastUnread = useRef<number | null>(null);

  const load = async () => {
    const r = await fetch("/api/notifications");
    if (!r.ok) return;
    const j = await r.json();
    setList(j.notifications ?? []);
    setUnread(j.unread ?? 0);
    if (lastUnread.current !== null && j.unread > lastUnread.current && typeof Notification !== "undefined" && Notification.permission === "granted") {
      const n = (j.notifications as AppNotification[]).find((x) => !x.read);
      if (n) {
        const reg = await navigator.serviceWorker?.getRegistration?.().catch(() => undefined);
        if (reg?.showNotification) reg.showNotification(n.title, { body: n.body, icon: "/icon-192.png", tag: n.id });
        else new Notification(n.title, { body: n.body, icon: "/icon-192.png" });
      }
    }
    lastUnread.current = j.unread ?? 0;
  };
  useEffect(() => {
    if (typeof Notification !== "undefined") setPerm(Notification.permission);
    load();
    const t = setInterval(() => { if (document.visibilityState === "visible") load(); }, 60_000);
    const h = () => load();
    window.addEventListener("yw:notes", h);
    return () => { clearInterval(t); window.removeEventListener("yw:notes", h); };
  }, []);

  const markRead = async () => { await fetch("/api/notifications", { method: "POST" }); load(); };
  const askPerm = async () => { if (typeof Notification !== "undefined") setPerm(await Notification.requestPermission()); };

  return (
    <div className="relative">
      <button aria-label={`Alerts${unread ? ` (${unread} new)` : ""}`} data-testid="bell" onClick={() => setOpen(!open)} className="relative flex h-11 w-11 items-center justify-center rounded-lg text-2xl hover:bg-white/10">
        🔔{unread > 0 && <span className="absolute right-0.5 top-0.5 min-w-5 rounded-full px-1 text-xs font-extrabold text-slate-900" style={{ background: "var(--accent)" }}>{unread > 9 ? "9+" : unread}</span>}
      </button>
      {open && (
        <div className="absolute right-0 top-12 z-50 w-80 max-w-[90vw] rounded-2xl bg-white p-3 text-slate-800 shadow-2xl">
          <div className="mb-2 flex items-center justify-between"><span className="text-base font-bold">Alerts</span>{unread > 0 && <button className="text-sm text-sky-700 underline" onClick={markRead}>Mark all read</button>}</div>
          {perm === "default" && <button className="btn-accent mb-2 w-full" onClick={askPerm}>Turn on phone alerts</button>}
          {!list.length && <p className="py-4 text-center text-sm text-slate-500">No alerts yet. Save a search and we&apos;ll tell you when a matching lead shows up.</p>}
          <div className="max-h-80 space-y-1 overflow-y-auto">
            {list.map((n) => (
              <Link key={n.id} href="/app/distressed" onClick={() => setOpen(false)} className={`block rounded-xl p-3 ${n.read ? "" : "bg-amber-50"}`}>
                <div className="text-sm font-bold">{n.title}</div>
                <div className="text-sm text-slate-600">{n.body}</div>
                <div className="text-[11px] text-slate-400">{new Date(n.createdAt).toLocaleString()}</div>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
