import { buildMessages, templateMemo, MemoContext } from "./memo";

export interface MemoResult {
  memo: string;
  live: boolean;
  model: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  notice?: string;
}

export function llmConfig() {
  return {
    apiKey: process.env.LLM_API_KEY || "",
    baseUrl: (process.env.LLM_BASE_URL || "https://api.x.ai/v1").replace(/\/$/, ""),
    model: process.env.LLM_MODEL || "grok-4.3",
  };
}

/** rough token estimate for the template path (≈4 chars/token) */
const est = (s: string) => Math.ceil(s.length / 4);

export async function generateMemo(ctx: MemoContext): Promise<MemoResult> {
  const { apiKey, baseUrl, model } = llmConfig();
  const messages = buildMessages(ctx);
  if (!apiKey) {
    const memo = templateMemo(ctx);
    return { memo, live: false, model: "template", promptTokens: 0, completionTokens: 0, totalTokens: 0, notice: "LLM_API_KEY is not set — showing the built-in template memo (no AI tokens used)." };
  }
  try {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ model, messages, temperature: 0.3, max_tokens: 1200 }),
      signal: AbortSignal.timeout(60_000),
    });
    if (!res.ok) throw new Error(`LLM HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const j = await res.json();
    const memo: string = j.choices?.[0]?.message?.content ?? "";
    if (!memo) throw new Error("empty completion");
    const pt = j.usage?.prompt_tokens ?? est(JSON.stringify(messages));
    const ctk = j.usage?.completion_tokens ?? est(memo);
    return { memo, live: true, model: j.model || model, promptTokens: pt, completionTokens: ctk, totalTokens: j.usage?.total_tokens ?? pt + ctk };
  } catch (e) {
    return { memo: templateMemo(ctx), live: false, model: "template", promptTokens: 0, completionTokens: 0, totalTokens: 0, notice: `AI call failed (${(e as Error).message}); showing the template memo instead. No credit used.` };
  }
}
