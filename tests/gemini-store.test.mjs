import test from "node:test";
import assert from "node:assert/strict";
import { ask, extractText, ENDPOINT, GeminiError, MAX_INPUT } from "../assets/js/gemini.js";
import { createStore, KEY_RE } from "../assets/js/store.js";

const FAKE_KEY = "AIza" + "k".repeat(35);
const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
const okResponse = (body) => ({ ok: true, status: 200, json: async () => body });

test("extractText reads model_output text and ignores thoughts", () => {
  const data = { steps: [{ type: "thought", signature: "x" }, { type: "model_output", content: [{ type: "text", text: "Hello" }, { type: "text", text: "World" }] }] };
  assert.equal(extractText(data), "Hello\nWorld");
  assert.equal(extractText({}), "");
});

test("ask sends the key in a header, never in the URL, and turns storage off", async () => {
  let seen;
  const fetchImpl = async (url, init) => { seen = { url, init }; return okResponse({ steps: [{ type: "model_output", content: [{ type: "text", text: "OK" }] }], usage: { total_input_tokens: 3, total_output_tokens: 1 } }); };
  const result = await ask({ key: FAKE_KEY, model: "m", input: "hi", system: "be brief", fetchImpl });
  assert.equal(result.text, "OK");
  assert.equal(result.usage.input, 3);
  assert.equal(seen.url, ENDPOINT);
  assert.ok(!seen.url.includes(FAKE_KEY));
  assert.equal(seen.init.headers["x-goog-api-key"], FAKE_KEY);
  const body = JSON.parse(seen.init.body);
  assert.equal(body.store, false);
  assert.equal(body.system_instruction, "be brief");
  assert.equal(seen.init.credentials, "omit");
  assert.ok(!seen.init.body.includes(FAKE_KEY));
});

test("errors are friendly and never contain the key", async () => {
  const status = (s) => async () => ({ ok: false, status: s, json: async () => ({ error: { message: "bad " + FAKE_KEY } }) });
  for (const [code, kind] of [[400, "bad-request"], [403, "auth"], [404, "model"], [429, "rate"], [503, "server"]]) {
    await assert.rejects(ask({ key: FAKE_KEY, input: "x", fetchImpl: status(code) }), (e) => e instanceof GeminiError && e.kind === kind && !e.message.includes(FAKE_KEY));
  }
  await assert.rejects(ask({ key: FAKE_KEY, input: "x", fetchImpl: async () => { throw new TypeError("Failed to fetch"); } }), (e) => e.kind === "network");
});

test("input limits and missing key", async () => {
  await assert.rejects(ask({ key: "", input: "x" }), (e) => e.kind === "no-key");
  await assert.rejects(ask({ key: FAKE_KEY, input: " " }), (e) => e.kind === "empty");
  await assert.rejects(ask({ key: FAKE_KEY, input: "x".repeat(MAX_INPUT + 1) }), (e) => e.kind === "too-long");
});

test("key storage: session by default, local only when asked, validated", () => {
  const session = memory(), local = memory();
  const store = createStore(session, local);
  assert.throws(() => store.setKey("short", false));
  assert.ok(KEY_RE.test(FAKE_KEY));
  store.setKey(FAKE_KEY, false);
  assert.equal(store.getKey(), FAKE_KEY);
  assert.equal(local.getItem("aiforit.v1.key"), null);
  assert.equal(store.isRemembered(), false);
  store.setKey(FAKE_KEY, true);
  assert.equal(session.getItem("aiforit.v1.key"), null);
  assert.equal(store.isRemembered(), true);
  store.clearKey();
  assert.equal(store.getKey(), "");
});

test("notes: add, validate, delete, plan toggle", () => {
  const store = createStore(memory(), memory());
  const note = store.addNote({ title: " Tip ", text: " Use context " });
  assert.deepEqual([note.title, note.text], ["Tip", "Use context"]);
  assert.throws(() => store.addNote({ title: "", text: "x" }));
  assert.throws(() => store.addNote({ title: "t", text: "x".repeat(1001) }));
  assert.equal(store.listNotes().length, 1);
  store.deleteNote(note.id);
  assert.equal(store.listNotes().length, 0);
  store.setPlanItem("w1-0", true);
  assert.equal(store.getPlan()["w1-0"], true);
  store.setPlanItem("w1-0", false);
  assert.deepEqual(store.getPlan(), {});
});
