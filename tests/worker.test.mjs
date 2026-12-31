import test from "node:test";
import assert from "node:assert/strict";
import { handle } from "../worker/src/index.js";

const ORIGIN = "https://araiaimlllm-rgb.github.io";
const SECRET = "AIza" + "w".repeat(35);

function makeEnv(over = {}) {
  const kv = new Map();
  return {
    ALLOWED_ORIGIN: ORIGIN, MODEL: "m", DAILY_LIMIT: "3", MAX_INPUT: "100", MAX_OUTPUT_TOKENS: "50", GEMINI_API_KEY: SECRET,
    DAILY: { get: async (k) => kv.get(k) ?? null, put: async (k, v) => { kv.set(k, v); }, _kv: kv },
    LIMITER: { limit: async () => ({ success: true }) },
    ...over,
  };
}
const req = (body, { origin = ORIGIN, method = "POST", path = "/ask", type = "application/json" } = {}) =>
  new Request("https://proxy.example" + path, { method, headers: { Origin: origin, "Content-Type": type }, body: method === "GET" || method === "OPTIONS" ? undefined : typeof body === "string" ? body : JSON.stringify(body) });
const okGoogle = (seen) => async (url, init) => {
  seen.url = url; seen.init = init;
  return { ok: true, status: 200, json: async () => ({ steps: [{ type: "model_output", content: [{ type: "text", text: "Hi" }] }], usage: { total_input_tokens: 2, total_output_tokens: 1 } }) };
};

test("a good request reaches Gemini with the server key, store off and a token cap", async () => {
  const seen = {}, env = makeEnv();
  const res = await handle(req({ lab: "prompt", input: "Explain a bug", system: "Be brief" }), env, okGoogle(seen));
  const data = await res.json();
  assert.equal(res.status, 200);
  assert.equal(data.text, "Hi");
  assert.equal(data.remaining, 2);
  assert.equal(res.headers.get("Access-Control-Allow-Origin"), ORIGIN);
  assert.equal(seen.init.headers["x-goog-api-key"], SECRET);
  const sent = JSON.parse(seen.init.body);
  assert.equal(sent.store, false);
  assert.equal(sent.generation_config.max_output_tokens, 50);
  assert.equal(sent.system_instruction, "Be brief");
  assert.ok(!JSON.stringify(data).includes(SECRET));
});

test("other origins and missing origin are refused, even for preflight", async () => {
  const env = makeEnv();
  assert.equal((await handle(req({ lab: "prompt", input: "x" }, { origin: "https://evil.example" }), env, okGoogle({}))).status, 403);
  assert.equal((await handle(req({ lab: "prompt", input: "x" }, { origin: "" }), env, okGoogle({}))).status, 403);
  assert.equal((await handle(req(undefined, { method: "OPTIONS", origin: "https://evil.example" }), env)).status, 403);
  const pre = await handle(req(undefined, { method: "OPTIONS" }), env);
  assert.equal(pre.status, 204);
  assert.equal(pre.headers.get("Access-Control-Allow-Origin"), ORIGIN);
});

test("input is validated", async () => {
  const env = makeEnv(), g = okGoogle({});
  assert.equal((await handle(req({ lab: "prompt", input: "  " }), env, g)).status, 400);
  assert.equal((await handle(req({ lab: "nope", input: "x" }), env, g)).status, 400);
  assert.equal((await handle(req({ lab: "prompt", input: "x".repeat(101) }), env, g)).status, 413);
  assert.equal((await handle(req("not json"), env, g)).status, 400);
  assert.equal((await handle(req({ lab: "prompt", input: "x" }, { type: "text/plain" }), env, g)).status, 415);
  assert.equal((await handle(req({ lab: "prompt", input: "x" }, { path: "/other" }), env, g)).status, 404);
});

test("secrets in the prompt are rejected before anything is sent", async () => {
  const env = makeEnv();
  const res = await handle(req({ lab: "prompt", input: "my key is " + SECRET }), env, async () => { throw new Error("must not call Google"); });
  assert.equal(res.status, 422);
  assert.equal((await res.json()).error, "sensitive");
});

test("per-visitor limiter and daily cap", async () => {
  const slow = makeEnv({ LIMITER: { limit: async () => ({ success: false }) } });
  assert.equal((await handle(req({ lab: "prompt", input: "x" }), slow, okGoogle({}))).status, 429);

  const env = makeEnv();
  for (let i = 0; i < 3; i++) assert.equal((await handle(req({ lab: "prompt", input: "x" }), env, okGoogle({}))).status, 200);
  const res = await handle(req({ lab: "prompt", input: "x" }), env, okGoogle({}));
  assert.equal(res.status, 429);
  assert.equal((await res.json()).error, "daily-limit");
  const health = await (await handle(req(undefined, { method: "GET", path: "/health" }), env)).json();
  assert.deepEqual([health.used, health.limit], [3, 3]);
});

test("Google errors are not forwarded", async () => {
  const env = makeEnv();
  const bad = async () => ({ ok: false, status: 400, json: async () => ({ error: { message: "leak " + SECRET } }) });
  const res = await handle(req({ lab: "prompt", input: "x" }), env, bad);
  const text = await res.text();
  assert.equal(res.status, 502);
  assert.ok(!text.includes(SECRET) && !text.includes("leak"));
  const timeout = await handle(req({ lab: "prompt", input: "x" }), makeEnv(), async () => { throw new Error("t"); });
  assert.equal(timeout.status, 504);
});

test("without the server key the demo says it is not switched on and uses no capacity", async () => {
  const env = makeEnv({ GEMINI_API_KEY: undefined });
  const res = await handle(req({ lab: "prompt", input: "x" }), env, async () => { throw new Error("must not call Google"); });
  assert.equal(res.status, 503);
  assert.equal((await res.json()).error, "not-ready");
  assert.equal(await env.DAILY.get("d:" + new Date().toISOString().slice(0, 10)), null);
});
