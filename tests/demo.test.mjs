import test from "node:test";
import assert from "node:assert/strict";
import { askDemo, demoCapacity, DEMO_MAX_INPUT } from "../assets/js/demo.js";

const reply = (status, body) => async () => ({ ok: status >= 200 && status < 300, status, json: async () => body });

test("demo answers carry text, usage and what is left today", async () => {
  const r = await askDemo({ lab: "prompt", input: "hi", fetchImpl: reply(200, { text: "Hello", usage: { input: 2, output: 1 }, remaining: 41 }) });
  assert.deepEqual([r.text, r.remaining, r.usage.input], ["Hello", 41, 2]);
});

test("demo sends no key and no cookies", async () => {
  let seen;
  await askDemo({ lab: "rules", input: "hi", system: "be brief", fetchImpl: async (url, init) => { seen = init; return { ok: true, status: 200, json: async () => ({ text: "x" }) }; } });
  assert.equal(seen.credentials, "omit");
  assert.deepEqual(Object.keys(seen.headers), ["Content-Type"]);
  assert.deepEqual(JSON.parse(seen.body), { lab: "rules", input: "hi", system: "be brief" });
});

test("demo errors keep the service's friendly message and a usable kind", async () => {
  await assert.rejects(askDemo({ lab: "prompt", input: "x", fetchImpl: reply(429, { error: "daily-limit", message: "Today's free demo capacity is used up." }) }),
    (e) => e.kind === "daily-limit" && e.message.includes("used up"));
  await assert.rejects(askDemo({ lab: "prompt", input: "x", fetchImpl: reply(422, { error: "sensitive", message: "Remove it." }) }), (e) => e.kind === "sensitive");
  await assert.rejects(askDemo({ lab: "prompt", input: "x", fetchImpl: async () => { throw new TypeError("fetch failed"); } }), (e) => e.kind === "network");
  await assert.rejects(askDemo({ lab: "prompt", input: "x".repeat(DEMO_MAX_INPUT + 1) }), (e) => e.kind === "too-long");
});

test("capacity is null when the service cannot be reached", async () => {
  assert.equal(await demoCapacity(async () => { throw new Error("x"); }), null);
  assert.deepEqual(await demoCapacity(reply(200, { used: 5, limit: 300 })), { used: 5, limit: 300 });
});
