"use client";
import { grokBotUrl } from "@/config/links";

/**
 * Grok Bot has no public "open with this prompt" deep link, so:
 * 1) phones: open the share sheet (pick Grok Bot) — falls through if canceled/unsupported;
 * 2) always copy to clipboard so the user can paste it into Grok Bot.
 */
export async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* fall back */ }
  try {
    const ta = document.createElement("textarea");
    ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  } catch { return false; }
}

export async function shareToGrok(text: string): Promise<"shared" | "copied" | "failed"> {
  const copied = await copyText(text);
  const mobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
  if (mobile && typeof navigator.share === "function") {
    try { await navigator.share({ text }); return "shared"; } catch { /* user canceled */ }
  }
  return copied ? "copied" : "failed";
}

export const openGrokBot = () => window.open(grokBotUrl(navigator.userAgent), "_blank", "noopener");
