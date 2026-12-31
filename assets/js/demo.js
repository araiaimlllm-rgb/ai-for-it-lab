// Free demo mode: calls the small proxy that holds the site owner's key.
import { GeminiError } from "./gemini.js";
import { DEMO_URL } from "./config.js";

export const DEMO_MAX_INPUT = 3000;

const KINDS = {
  sensitive: "sensitive", login: "login", "user-limit": "user-limit", "daily-limit": "daily-limit", "slow-down": "rate", "too-long": "too-long",
  "bad-request": "bad-request", upstream: "server", forbidden: "server", "not-ready": "server",
};

export async function askDemo({ lab, input, system, token, fetchImpl = globalThis.fetch, timeoutMs = 35000 }) {
  if (!input || !input.trim()) throw new GeminiError("empty", "Write something first.");
  if (input.length > DEMO_MAX_INPUT) throw new GeminiError("too-long", `In demo mode, keep it under ${DEMO_MAX_INPUT} characters.`);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const started = performance.now();
  let response;
  try {
    response = await fetchImpl(DEMO_URL + "/ask", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) },
      body: JSON.stringify({ lab, input, ...(system ? { system } : {}) }),
      signal: controller.signal,
      credentials: "omit",
      referrerPolicy: "no-referrer",
      cache: "no-store",
    });
  } catch (error) {
    if (error?.name === "AbortError") throw new GeminiError("timeout", "That took too long. Try a shorter prompt.");
    throw new GeminiError("network", "Could not reach the demo service. Check your internet connection.");
  } finally { clearTimeout(timer); }

  let data = null;
  try { data = await response.json(); } catch { /* handled below */ }
  if (!response.ok || !data?.text) {
    throw new GeminiError(KINDS[data?.error] || "server", data?.message || "The demo service had a problem. Try again.");
  }
  return {
    text: data.text,
    ms: Math.round(performance.now() - started),
    usage: { input: data.usage?.input ?? null, output: data.usage?.output ?? null },
    remaining: data.remaining ?? null,
    userRemaining: data.userRemaining ?? null,
  };
}

export async function demoCapacity(fetchImpl = globalThis.fetch) {
  try {
    const response = await fetchImpl(DEMO_URL + "/health", { credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store" });
    if (!response.ok) return null;
    const data = await response.json();
    return { used: data.used, limit: data.limit };
  } catch { return null; }
}
