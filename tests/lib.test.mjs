import test from "node:test";
import assert from "node:assert/strict";
import { assemblePrompt, scorePrompt, detectSensitive, windowMessages, rankNotes, parseRules, rulesWarnings, instructionMarkdown, estimateTokens } from "../assets/js/lib.js";
import { ROLES } from "../assets/js/data.js";

test("every role example passes the whole checklist", () => {
  for (const role of ROLES) {
    const { score, total } = scorePrompt(role);
    assert.equal(score, total, role.id);
  }
});

test("a vague prompt fails the checklist", () => {
  const { score } = scorePrompt({ context: "", task: "Fix my code", format: "" });
  assert.ok(score <= 1);
});

test("assemblePrompt skips empty parts", () => {
  assert.equal(assemblePrompt({ context: " A ", task: "", format: "B" }), "A\nB");
});

test("secrets and personal data are detected", () => {
  const fakeKey = "AIza" + "x".repeat(35);
  assert.equal(detectSensitive("my key " + fakeKey)[0].level, "block");
  assert.equal(detectSensitive("password: hunter22!")[0].id, "secret-assign");
  assert.equal(detectSensitive("ssn 123-45-6789")[0].id, "ssn");
  assert.equal(detectSensitive("card 4111 1111 1111 1111").some((f) => f.id === "card"), true);
  assert.equal(detectSensitive("mail me at a.b@example.com")[0].level, "warn");
  assert.equal(detectSensitive("-----BEGIN RSA PRIVATE KEY-----")[0].id, "private-key");
});

test("made-up sample text is not flagged", () => {
  for (const role of ROLES) assert.deepEqual(detectSensitive(Object.values(role).filter((v) => typeof v === "string").join(" ")), []);
  assert.deepEqual(detectSensitive("order total 4111 and id 1234567890123"), []);
});

test("window keeps the newest messages", () => {
  const msgs = ["a".repeat(40), "b".repeat(40), "c".repeat(40)];
  const out = windowMessages(msgs, 25);
  assert.deepEqual(out.map((m) => m.inWindow), [false, true, true]);
  assert.equal(estimateTokens("abcd"), 1);
});

test("rankNotes prefers title matches and ignores no-match notes", () => {
  const notes = [
    { id: 1, title: "Cooking", text: "rice and prompt", created: 1 },
    { id: 2, title: "Prompt tips", text: "context task format", created: 2 },
    { id: 3, title: "Other", text: "nothing", created: 3 },
  ];
  assert.deepEqual(rankNotes(notes, "prompt tips", 3).map((n) => n.id), [2, 1]);
  assert.deepEqual(rankNotes(notes, "", 3), []);
});

test("rules parsing and warnings", () => {
  assert.deepEqual(parseRules("- one\n* two\n3. three\n\n"), ["one", "two", "three"]);
  assert.ok(rulesWarnings("- Remember to return JSON").length === 1);
  assert.ok(rulesWarnings(Array.from({ length: 11 }, (_, i) => "- rule " + i).join("\n")).some((w) => w.includes("11 rules")));
  assert.match(instructionMarkdown("- a", "agents"), /^# Agent instructions/);
  assert.match(instructionMarkdown("- a", "copilot"), /- a\n$/);
});
