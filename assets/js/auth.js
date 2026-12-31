// "Sign in with Google": gives each visitor their own daily limit. Only the account id and first name are used.
// No YouTube data is requested: the scopes are the basic sign-in ones (openid, email, profile).
import { DEMO_URL, GOOGLE_CLIENT_ID } from "./config.js";
import { GeminiError } from "./gemini.js";

const KEY = "aiforit.v1.session";
export const signInEnabled = () => !!GOOGLE_CLIENT_ID && !!DEMO_URL;

export function getSession(storage = sessionStorage, now = Date.now()) {
  try {
    const session = JSON.parse(storage.getItem(KEY));
    if (session && typeof session.token === "string" && session.exp * 1000 > now) return session;
    storage.removeItem(KEY);
  } catch { /* no session */ }
  return null;
}
export function saveSession(session, storage = sessionStorage) {
  try { storage.setItem(KEY, JSON.stringify({ token: session.token, name: session.name || "", exp: session.exp })); } catch { /* ignore */ }
}
export function clearSession(storage = sessionStorage) { try { storage.removeItem(KEY); } catch { /* ignore */ } }

export async function exchangeCredential(credential, fetchImpl = globalThis.fetch) {
  let response, data = null;
  try {
    response = await fetchImpl(DEMO_URL + "/session", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ credential }),
      credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store",
    });
    data = await response.json();
  } catch { throw new GeminiError("network", "Could not reach the sign-in service. Check your internet connection."); }
  if (!response.ok || !data?.token) throw new GeminiError("login", data?.message || "Sign-in did not work. Try again.");
  return data;
}

let loading;
// Loads Google's sign-in script once and draws the official button in the container.
export function showGoogleButton(container, onCredential) {
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client"; script.async = true; script.defer = true;
    script.onload = resolve; script.onerror = () => { loading = null; reject(new Error("blocked")); };
    document.head.append(script);
  });
  return loading.then(() => {
    window.google.accounts.id.initialize({ client_id: GOOGLE_CLIENT_ID, callback: (r) => onCredential(r.credential), auto_select: false });
    container.replaceChildren();
    window.google.accounts.id.renderButton(container, { theme: "filled_blue", size: "large", text: "continue_with", shape: "pill", width: 280 });
  });
}
