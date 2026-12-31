// Sign-in helpers for the Worker: verify a "Sign in with Google" ID token, and issue/verify our own short session token.
// Only the Google account's stable id (sub) and first name are used. The email is never stored or returned.

const JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs";
const ISSUERS = new Set(["https://accounts.google.com", "accounts.google.com"]);
const enc = new TextEncoder();

export const b64uEncode = (bytes) => {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
export const b64uDecode = (text) => {
  const s = atob(text.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (text.length % 4)) % 4));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
};
const parseJson = (text) => JSON.parse(new TextDecoder().decode(b64uDecode(text)));

let jwksCache = { keys: null, at: 0 };

async function googleKeys(fetchImpl, now) {
  if (jwksCache.keys && now - jwksCache.at < 3600_000) return jwksCache.keys;
  const response = await fetchImpl(JWKS_URL);
  if (!response.ok) throw new Error("jwks");
  jwksCache = { keys: (await response.json()).keys || [], at: now };
  return jwksCache.keys;
}

export function resetKeyCache() { jwksCache = { keys: null, at: 0 }; }

// Returns { sub, name } or throws. Checks signature, issuer, audience, expiry and a verified email.
export async function verifyGoogleIdToken(token, { clientId, fetchImpl = fetch, now = Date.now() }) {
  const parts = String(token || "").split(".");
  if (parts.length !== 3 || token.length > 4096) throw new Error("format");
  const header = parseJson(parts[0]);
  if (header.alg !== "RS256" || !header.kid) throw new Error("alg");

  const jwk = (await googleKeys(fetchImpl, now)).find((k) => k.kid === header.kid);
  if (!jwk) throw new Error("kid");
  const key = await crypto.subtle.importKey("jwk", { ...jwk, alg: "RS256", ext: true }, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const valid = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64uDecode(parts[2]), enc.encode(parts[0] + "." + parts[1]));
  if (!valid) throw new Error("signature");

  const claims = parseJson(parts[1]);
  const seconds = Math.floor(now / 1000);
  if (!ISSUERS.has(claims.iss)) throw new Error("iss");
  if (!clientId || claims.aud !== clientId) throw new Error("aud");
  if (typeof claims.exp !== "number" || claims.exp < seconds - 60) throw new Error("exp");
  if (typeof claims.iat === "number" && claims.iat > seconds + 300) throw new Error("iat");
  if (claims.email_verified !== true || typeof claims.sub !== "string" || !claims.sub) throw new Error("account");
  const name = typeof claims.given_name === "string" ? claims.given_name : typeof claims.name === "string" ? claims.name.split(" ")[0] : "";
  return { sub: claims.sub, name: name.slice(0, 40) };
}

const hmacKey = (secret, usage) => crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, usage);

export async function signSession({ sub, name }, secret, { hours = 12, now = Date.now() } = {}) {
  const exp = Math.floor(now / 1000) + hours * 3600;
  const body = b64uEncode(enc.encode(JSON.stringify({ sub, name, exp })));
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", await hmacKey(secret, ["sign"]), enc.encode(body)));
  return { token: body + "." + b64uEncode(sig), exp };
}

export async function verifySession(token, secret, now = Date.now()) {
  const [body, sig, extra] = String(token || "").split(".");
  if (!body || !sig || extra !== undefined || !secret) return null;
  let ok = false;
  try { ok = await crypto.subtle.verify("HMAC", await hmacKey(secret, ["verify"]), b64uDecode(sig), enc.encode(body)); } catch { return null; }
  if (!ok) return null;
  let claims;
  try { claims = parseJson(body); } catch { return null; }
  if (typeof claims.exp !== "number" || claims.exp * 1000 < now || typeof claims.sub !== "string") return null;
  return { sub: claims.sub, name: claims.name || "", exp: claims.exp };
}

export async function shortHash(text) {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(text)));
  return b64uEncode(digest).slice(0, 16);
}
