import test from "node:test";
import assert from "node:assert/strict";
import { clearSession, getSession, saveSession } from "../assets/js/auth.js";

const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };

test("a saved session is returned until it expires", () => {
  const s = memory(), soon = Math.floor(Date.now() / 1000) + 3600;
  saveSession({ token: "t.s", name: "Asha", exp: soon, extra: "dropped" }, s);
  assert.deepEqual(getSession(s), { token: "t.s", name: "Asha", exp: soon });
  assert.equal(getSession(s, Date.now() + 2 * 3600 * 1000), null);
  assert.equal(getSession(s), null);
});

test("sign out and broken storage are safe", () => {
  const s = memory();
  saveSession({ token: "a.b", exp: Math.floor(Date.now() / 1000) + 60 }, s);
  clearSession(s);
  assert.equal(getSession(s), null);
  s.setItem("aiforit.v1.session", "{not json");
  assert.equal(getSession(s), null);
});
