import test from "node:test";
import assert from "node:assert/strict";
import { handle } from "../worker/src/index.js";
import { b64uEncode, resetKeyCache, signSession, verifyGoogleIdToken, verifySession } from "../worker/src/auth.js";

const CLIENT = "123-abc.apps.googleusercontent.com";
const ORIGIN = "https://araiaimlllm-rgb.github.io";
const SECRET = "s".repeat(44);
const enc = new TextEncoder();
const NOW = Date.now();

const pair = await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
const jwk = { ...(await crypto.subtle.exportKey("jwk", pair.publicKey)), kid: "k1", alg: "RS256", use: "sig" };
const jwks = async () => ({ ok: true, json: async () => ({ keys: [jwk] }) });

async function idToken(over = {}, { key = pair.privateKey, kid = "k1" } = {}) {
  const header = b64uEncode(enc.encode(JSON.stringify({ alg: "RS256", kid, typ: "JWT" })));
  const claims = { iss: "https://accounts.google.com", aud: CLIENT, sub: "1100", email: "a@example.com", email_verified: true, given_name: "Asha", iat: Math.floor(NOW / 1000), exp: Math.floor(NOW / 1000) + 3600, ...over };
  const body = b64uEncode(enc.encode(JSON.stringify(claims)));
  const sig = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, enc.encode(header + "." + body)));
  return header + "." + body + "." + b64uEncode(sig);
}
const verify = (token) => { resetKeyCache(); return verifyGoogleIdToken(token, { clientId: CLIENT, fetchImpl: jwks, now: NOW }); };

test("a valid Google ID token gives the stable id and first name only", async () => {
  assert.deepEqual(await verify(await idToken()), { sub: "1100", name: "Asha" });
});

test("bad ID tokens are rejected", async () => {
  const other = await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
  const cases = [
    ["wrong audience", await idToken({ aud: "someone-else" })],
    ["wrong issuer", await idToken({ iss: "https://evil.example" })],
    ["expired", await idToken({ exp: Math.floor(NOW / 1000) - 600 })],
    ["unverified email", await idToken({ email_verified: false })],
    ["no subject", await idToken({ sub: "" })],
    ["signed by another key", await idToken({}, { key: other.privateKey })],
    ["unknown key id", await idToken({}, { kid: "zzz" })],
    ["not a token", "abc"],
  ];
  for (const [name, token] of cases) await assert.rejects(verify(token), undefined, name);
});

test("session tokens verify, expire and resist tampering", async () => {
  const { token } = await signSession({ sub: "1100", name: "Asha" }, SECRET, { now: NOW });
  assert.equal((await verifySession(token, SECRET, NOW)).sub, "1100");
  assert.equal(await verifySession(token, "x".repeat(44), NOW), null);
  assert.equal(await verifySession(token, SECRET, NOW + 13 * 3600 * 1000), null);
  const [body, sig] = token.split(".");
  const forged = b64uEncode(enc.encode(JSON.stringify({ sub: "admin", name: "x", exp: 9999999999 })));
  assert.equal(await verifySession(forged + "." + sig, SECRET, NOW), null);
  assert.equal(await verifySession(body + ".AAAA", SECRET, NOW), null);
  assert.equal(await verifySession("", SECRET, NOW), null);
});

function makeEnv(over = {}) {
  const kv = new Map();
  return {
    ALLOWED_ORIGIN: ORIGIN, MODEL: "m", DAILY_LIMIT: "50", USER_DAILY_LIMIT: "2", MAX_INPUT: "100", GEMINI_API_KEY: "AIza" + "z".repeat(35),
    REQUIRE_LOGIN: "true", GOOGLE_CLIENT_ID: CLIENT, SESSION_SECRET: SECRET,
    DAILY: { get: async (k) => kv.get(k) ?? null, put: async (k, v) => { kv.set(k, v); } },
    LIMITER: { limit: async () => ({ success: true }) },
    ...over,
  };
}
const post = (path, body, headers = {}) => new Request("https://proxy.example" + path, { method: "POST", headers: { Origin: ORIGIN, "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });
const google = async (url, init) => url.includes("/certs") ? jwks() : { ok: true, status: 200, json: async () => ({ steps: [{ type: "model_output", content: [{ type: "text", text: "Hi" }] }] }) };

test("asking requires a session, and a session needs a real Google token", async () => {
  resetKeyCache();
  const env = makeEnv();
  assert.equal((await handle(post("/ask", { lab: "prompt", input: "x" }), env, google)).status, 401);
  assert.equal((await handle(post("/ask", { lab: "prompt", input: "x" }, { Authorization: "Bearer nope" }), env, google)).status, 401);
  assert.equal((await handle(post("/session", { credential: "garbage" }), env, google)).status, 401);

  const res = await handle(post("/session", { credential: await idToken({}, {}) }), env, (u, i) => google(u, i));
  const data = await res.json();
  assert.equal(res.status, 200);
  assert.equal(data.name, "Asha");
  assert.ok(!JSON.stringify(data).includes("example.com"));

  const ok = await handle(post("/ask", { lab: "prompt", input: "x" }, { Authorization: "Bearer " + data.token }), env, google);
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).userRemaining, 1);
});

test("each signed-in user has a daily limit", async () => {
  const env = makeEnv();
  const { token } = await signSession({ sub: "u1", name: "A" }, SECRET);
  const ask = () => handle(post("/ask", { lab: "prompt", input: "x" }, { Authorization: "Bearer " + token }), env, google);
  assert.equal((await ask()).status, 200);
  assert.equal((await ask()).status, 200);
  const third = await ask();
  assert.equal(third.status, 429);
  assert.equal((await third.json()).error, "user-limit");
  const other = await signSession({ sub: "u2", name: "B" }, SECRET);
  assert.equal((await handle(post("/ask", { lab: "prompt", input: "x" }, { Authorization: "Bearer " + other.token }), env, google)).status, 200);
});

test("sign-in endpoint refuses other origins and unset config", async () => {
  const env = makeEnv();
  const wrong = new Request("https://proxy.example/session", { method: "POST", headers: { Origin: "https://evil.example", "Content-Type": "application/json" }, body: "{}" });
  assert.equal((await handle(wrong, env, google)).status, 403);
  assert.equal((await handle(post("/session", { credential: "x" }), makeEnv({ GOOGLE_CLIENT_ID: "" }), google)).status, 503);
});
