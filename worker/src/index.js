// Small proxy so visitors can use the labs without their own key.
// The Gemini key lives only in this Worker's secret (GEMINI_API_KEY). It is never sent to the browser.
// The Worker never logs prompts or answers.
import { detectSensitive } from "../../assets/js/lib.js";
import { shortHash, signSession, verifyGoogleIdToken, verifySession } from "./auth.js";

const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/interactions";
const LABS = new Set(["prompt", "rules", "memory", "check"]);
const MAX_BODY = 16000;
const MAX_SYSTEM = 1500;

const json = (body, status, origin, extra = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...(origin ? { "Access-Control-Allow-Origin": origin, Vary: "Origin" } : {}),
      ...extra,
    },
  });

const fail = (status, error, message, origin) => json({ error, message }, status, origin);
const today = () => new Date().toISOString().slice(0, 10);
const num = (value, fallback) => (Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value) : fallback);

function allowedOrigin(request, env) {
  const origin = request.headers.get("Origin");
  const list = [env.ALLOWED_ORIGIN, ...(env.DEV_ORIGINS ? env.DEV_ORIGINS.split(",") : [])].filter(Boolean).map((s) => s.trim());
  return origin && list.includes(origin) ? origin : null;
}

function extractText(data) {
  const parts = [];
  for (const step of Array.isArray(data?.steps) ? data.steps : []) {
    if (step?.type !== "model_output" || !Array.isArray(step.content)) continue;
    for (const block of step.content) if (block?.type === "text" && typeof block.text === "string") parts.push(block.text);
  }
  return parts.join("\n").trim();
}

async function usedToday(env) {
  return Number((await env.DAILY.get("d:" + today())) || 0);
}

export async function handle(request, env, fetchImpl = fetch) {
  const url = new URL(request.url);
  const origin = allowedOrigin(request, env);
  const dailyLimit = num(env.DAILY_LIMIT, 300);

  if (request.method === "OPTIONS") {
    if (!origin) return new Response(null, { status: 403 });
    return new Response(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": origin, Vary: "Origin",
        "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type, Authorization",
        "Access-Control-Max-Age": "86400",
      },
    });
  }

  if (url.pathname === "/health" && request.method === "GET") {
    return json({ ok: true, used: await usedToday(env), limit: dailyLimit }, 200, origin);
  }

  if (url.pathname === "/session" && request.method === "POST") return startSession(request, env, origin, fetchImpl);
  if (url.pathname !== "/ask" || request.method !== "POST") return fail(404, "not-found", "Not found.", origin);
  if (!origin) return fail(403, "forbidden", "This demo only works from the AI for IT Lab site.", null);
  if (!(request.headers.get("Content-Type") || "").includes("application/json")) return fail(415, "bad-request", "Send JSON.", origin);

  const raw = await request.text();
  if (raw.length > MAX_BODY) return fail(413, "too-long", "That request is too large.", origin);
  let body;
  try { body = JSON.parse(raw); } catch { return fail(400, "bad-request", "That request could not be read.", origin); }

  const input = typeof body.input === "string" ? body.input.trim() : "";
  const system = typeof body.system === "string" ? body.system.trim() : "";
  const maxInput = num(env.MAX_INPUT, 3000);
  if (!input) return fail(400, "bad-request", "Write something first.", origin);
  if (input.length > maxInput) return fail(413, "too-long", `In demo mode, keep it under ${maxInput} characters.`, origin);
  if (system.length > MAX_SYSTEM) return fail(413, "too-long", "The rules are too long for demo mode.", origin);
  if (!LABS.has(body.lab)) return fail(400, "bad-request", "Unknown lab.", origin);

  const found = detectSensitive(input + "\n" + system).filter((f) => f.level === "block");
  if (found.length) return fail(422, "sensitive", "This looks like it has " + found.map((f) => f.label).join(", ") + ". Remove it and use made-up data.", origin);

  let user = null;
  if (env.REQUIRE_LOGIN === "true") {
    const header = request.headers.get("Authorization") || "";
    user = header.startsWith("Bearer ") ? await verifySession(header.slice(7), env.SESSION_SECRET) : null;
    if (!user) return fail(401, "login", "Please sign in with Google to run the labs.", origin);
  }

  const who = user ? "u:" + user.sub : request.headers.get("CF-Connecting-IP") || "unknown";
  if (env.LIMITER) {
    const { success } = await env.LIMITER.limit({ key: who });
    if (!success) return fail(429, "slow-down", "Slow down a little and try again in a minute.", origin);
  }

  let userKey = null, userUsed = 0;
  const userLimit = num(env.USER_DAILY_LIMIT, 30);
  if (user) {
    userKey = "x:" + today() + ":" + (await shortHash(user.sub));
    userUsed = Number((await env.DAILY.get(userKey)) || 0);
    if (userUsed >= userLimit) return fail(429, "user-limit", `You have used today's ${userLimit} free runs. Come back tomorrow, or use your own key.`, origin);
  }

  if (!env.GEMINI_API_KEY) return fail(503, "not-ready", "The free demo is not switched on yet. Please check back soon, or use your own key.", origin);

  const used = await usedToday(env);
  if (used >= dailyLimit) return fail(429, "daily-limit", "Today's free demo capacity is used up.", origin);
  await env.DAILY.put("d:" + today(), String(used + 1), { expirationTtl: 172800 });
  if (userKey) await env.DAILY.put(userKey, String(userUsed + 1), { expirationTtl: 172800 });

  const payload = {
    model: env.MODEL || "gemini-3.5-flash-lite",
    input,
    store: false,
    generation_config: { max_output_tokens: num(env.MAX_OUTPUT_TOKENS, 700) },
  };
  if (system) payload.system_instruction = system;

  let response;
  try {
    response = await fetchImpl(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(25000),
    });
  } catch {
    return fail(504, "upstream", "Gemini took too long. Try again.", origin);
  }
  if (!response.ok) {
    // Google's error text is not forwarded: it is not useful to visitors and could carry request details.
    if (response.status === 429) return fail(429, "daily-limit", "Google's free capacity is busy right now. Try again later.", origin);
    return fail(502, "upstream", "The AI service had a problem. Try again in a moment.", origin);
  }
  let data;
  try { data = await response.json(); } catch { return fail(502, "upstream", "The AI service sent an answer that could not be read.", origin); }
  const text = extractText(data);
  if (!text) return fail(502, "upstream", "Gemini returned no text. Try rephrasing.", origin);
  return json({
    text,
    usage: { input: data?.usage?.total_input_tokens ?? null, output: data?.usage?.total_output_tokens ?? null },
    remaining: Math.max(0, dailyLimit - used - 1),
    ...(user ? { userRemaining: Math.max(0, userLimit - userUsed - 1) } : {}),
  }, 200, origin);
}

async function startSession(request, env, origin, fetchImpl) {
  if (!origin) return fail(403, "forbidden", "This demo only works from the AI for IT Lab site.", null);
  if (!env.GOOGLE_CLIENT_ID || !env.SESSION_SECRET) return fail(503, "upstream", "Sign-in is not set up yet.", origin);
  if (env.LIMITER) {
    const { success } = await env.LIMITER.limit({ key: "s:" + (request.headers.get("CF-Connecting-IP") || "unknown") });
    if (!success) return fail(429, "slow-down", "Slow down a little and try again in a minute.", origin);
  }
  let body;
  try { body = JSON.parse(await request.text()); } catch { return fail(400, "bad-request", "That request could not be read.", origin); }
  let account;
  try {
    account = await verifyGoogleIdToken(body?.credential, { clientId: env.GOOGLE_CLIENT_ID, fetchImpl });
  } catch {
    return fail(401, "login", "Google sign-in could not be checked. Try signing in again.", origin);
  }
  const { token, exp } = await signSession(account, env.SESSION_SECRET, { hours: num(env.SESSION_HOURS, 12) });
  return json({ token, name: account.name, exp }, 200, origin);
}

export default { fetch: (request, env) => handle(request, env) };
