// Pure helpers: no DOM, no network. Covered by tests/lib.test.mjs.

const ACTION_VERBS = ["find", "write", "explain", "summarize", "summarise", "review", "draft", "list", "fix", "compare",
  "create", "check", "generate", "convert", "translate", "rewrite", "suggest", "give", "show", "make", "add", "turn", "extract", "describe"];
const FORMAT_WORDS = /\b(lines?|bullets?|table|json|steps?|words?|sentences?|short|brief|plain|list|code|markdown|paragraphs?|columns?|format|tone|example|summary)\b/i;

export function assemblePrompt({ context = "", task = "", format = "" }) {
  return [context, task, format].map((s) => s.trim()).filter(Boolean).join("\n");
}

export function scorePrompt({ context = "", task = "", format = "" }) {
  const ctx = context.trim(), tsk = task.trim(), fmt = format.trim();
  const firstWord = (tsk.match(/[A-Za-z]+/) || [""])[0].toLowerCase();
  const checks = [
    { id: "context", label: "Says what the code or text is", ok: ctx.length >= 25,
      tip: "Add what it is and where it lives, in a sentence or two." },
    { id: "task", label: "Says exactly what to do", ok: tsk.length >= 8 && ACTION_VERBS.includes(firstWord),
      tip: "Start the task with a verb: find, write, explain, summarize, review." },
    { id: "format", label: "Says how the answer should look", ok: FORMAT_WORDS.test(fmt) || /\b\d+\b/.test(fmt),
      tip: "Name a format: 3 lines, a table, bullets, a short summary." },
    { id: "specific", label: "Has a real detail (a number, a name or code)", ok: /\d/.test(ctx + tsk) || /[`()=_]/.test(ctx),
      tip: "Add one concrete detail, like the input, the output you expected, or a name." },
  ];
  return { checks, score: checks.filter((c) => c.ok).length, total: checks.length };
}

function luhn(digits) {
  let sum = 0, alt = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = Number(digits[i]);
    if (alt) { n *= 2; if (n > 9) n -= 9; }
    sum += n; alt = !alt;
  }
  return sum % 10 === 0;
}

const SENSITIVE = [
  { id: "google-key", label: "a Google API key", level: "block", re: /AIza[0-9A-Za-z_-]{30,}/ },
  { id: "secret-key", label: "a secret key (sk-...)", level: "block", re: /\bsk-[A-Za-z0-9_-]{20,}/ },
  { id: "github-token", label: "a GitHub token", level: "block", re: /\b(gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})/ },
  { id: "aws-key", label: "an AWS access key", level: "block", re: /\bAKIA[0-9A-Z]{16}\b/ },
  { id: "private-key", label: "a private key", level: "block", re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { id: "jwt", label: "a login token (JWT)", level: "block", re: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/ },
  { id: "secret-assign", label: "a password, key or token", level: "block",
    re: /\b(password|passwd|pwd|secret|api[_-]?key|token)\b\s*[:=]\s*["']?[^\s"']{6,}/i },
  { id: "ssn", label: "a US Social Security number", level: "block", re: /\b\d{3}-\d{2}-\d{4}\b/ },
  { id: "email", label: "an email address", level: "warn", re: /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i },
  { id: "phone", label: "a phone number", level: "warn", re: /(?:\+?\d{1,2}[\s.-]?)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}\b/ },
  { id: "internal-host", label: "an internal-looking host name", level: "warn", re: /\b[\w-]+(?:\.[\w-]+)*\.(?:internal|corp|intranet|local)\b/i },
];

export function detectSensitive(text) {
  const found = [];
  for (const rule of SENSITIVE) if (rule.re.test(text)) found.push({ id: rule.id, label: rule.label, level: rule.level });
  for (const match of text.matchAll(/\b(?:\d[ -]?){13,16}\b/g)) {
    const digits = match[0].replace(/\D/g, "");
    if (digits.length >= 13 && digits.length <= 16 && luhn(digits)) {
      found.push({ id: "card", label: "a payment card number", level: "block" });
      break;
    }
  }
  return found;
}

export const estimateTokens = (text) => Math.ceil(text.length / 4);

export function splitChat(text) {
  return text.split(/\n+/).map((s) => s.trim()).filter(Boolean);
}

// Newest messages fill the window first; older ones fall out.
export function windowMessages(messages, limit) {
  let used = 0;
  const flags = new Array(messages.length).fill(false);
  for (let i = messages.length - 1; i >= 0; i--) {
    const tokens = estimateTokens(messages[i]);
    if (used + tokens > limit) break;
    used += tokens; flags[i] = true;
  }
  return messages.map((text, i) => ({ text, tokens: estimateTokens(text), inWindow: flags[i] }));
}

const words = (s) => (s.toLowerCase().match(/[a-z0-9]{2,}/g) || []);

export function rankNotes(notes, query, k = 3) {
  const q = new Set(words(query));
  if (!q.size) return [];
  return notes
    .map((note) => {
      const title = new Set(words(note.title)), body = new Set(words(note.text));
      let score = 0;
      for (const w of q) { if (title.has(w)) score += 3; if (body.has(w)) score += 1; }
      return { note, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || b.note.created - a.note.created)
    .slice(0, k)
    .map((x) => x.note);
}

export function parseRules(text) {
  return text.split("\n").map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "").trim()).filter(Boolean);
}

export function rulesWarnings(text) {
  const rules = parseRules(text), out = [];
  if (!rules.length) return out;
  if (rules.length > 10) out.push(`${rules.length} rules is a lot. Try 5 to 7.`);
  const long = rules.filter((r) => r.length > 160);
  if (long.length) out.push(`${long.length} rule(s) are long. Make each rule one short sentence.`);
  const seen = new Set();
  for (const r of rules) { const k = r.toLowerCase(); if (seen.has(k)) { out.push("Two rules are the same. Remove one."); break; } seen.add(k); }
  if (rules.some((r) => /\b(remember to|always remember|don't forget)\b/i.test(r))) out.push("Say the rule directly: \"Return JSON\", not \"Remember to return JSON\".");
  return out;
}

export function instructionMarkdown(text, kind) {
  const rules = parseRules(text).map((r) => `- ${r}`).join("\n");
  return kind === "agents"
    ? `# Agent instructions\n\n${rules}\n`
    : `# Copilot instructions\n\n${rules}\n`;
}

export function notesMarkdown(notes) {
  return "# My notes\n\n" + notes.map((n) => `## ${n.title}\n\n${n.text}\n`).join("\n");
}
