import { ask, DEFAULT_MODEL, GeminiError } from "./gemini.js";
import { createStore } from "./store.js";
import { WEEKS, PARTS } from "./data.js";
import { initPrompt } from "./labs/prompt.js";
import { initRules } from "./labs/rules.js";
import { initMemory } from "./labs/memory.js";
import { initCheck } from "./labs/check.js";

const $ = (id) => document.getElementById(id);
const store = createStore(sessionStorage, localStorage);

// ---------- shared services for the labs ----------
let toastTimer;
function toast(message) {
  const el = $("toast");
  el.textContent = message; el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 2800);
}

function download(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/markdown" }));
  const a = document.createElement("a");
  a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const keyDialog = $("keyDialog");
function openKeyDialog() {
  $("keyInput").value = "";
  $("keyInput").placeholder = store.getKey() ? "A key is saved. Paste a new one to replace it." : "Paste your key";
  $("modelInput").value = store.getModel(DEFAULT_MODEL);
  $("rememberKey").checked = store.isRemembered();
  setKeyStatus("", "");
  keyDialog.showModal();
}

function setKeyStatus(text, kind) {
  const el = $("keyStatus");
  el.textContent = text; el.className = "status" + (kind ? " " + kind : "");
}

function refreshKeyChip() {
  const on = !!store.getKey();
  $("keyDot").classList.toggle("on", on);
  $("keyLabel").textContent = on ? "Gemini key connected" : "Connect Gemini key";
}

// Runs one Gemini call and turns errors into a message; returns null on failure.
async function run(options, statusEl) {
  const key = store.getKey();
  if (!key) { toast("Connect your Gemini key first."); openKeyDialog(); return null; }
  try {
    return await ask({ key, model: store.getModel(DEFAULT_MODEL), ...options });
  } catch (error) {
    const message = error instanceof GeminiError ? error.message : "Something went wrong. Try again.";
    if (statusEl) statusEl.textContent = message;
    return { error: message };
  }
}

const ctx = { store, run, toast, download, openKeyDialog, $ };

// ---------- key dialog ----------
$("keyBtn").addEventListener("click", openKeyDialog);
$("keyClose").addEventListener("click", () => keyDialog.close());
$("keyRemove").addEventListener("click", () => { store.clearKey(); refreshKeyChip(); setKeyStatus("Key removed from this browser.", "ok"); });
$("keySave").addEventListener("click", async () => {
  const value = $("keyInput").value.trim();
  const model = $("modelInput").value.trim() || DEFAULT_MODEL;
  try {
    if (value) store.setKey(value, $("rememberKey").checked);
    else if (store.getKey()) store.setKey(store.getKey(), $("rememberKey").checked);
    else return setKeyStatus("Paste your key first.", "err");
  } catch (error) { return setKeyStatus(error.message, "err"); }
  store.setModel(model);
  refreshKeyChip();
  setKeyStatus("Testing…", "");
  try {
    await ask({ key: store.getKey(), model, input: "Reply with the single word OK." });
    setKeyStatus("Connected. You can close this and try a lab.", "ok");
  } catch (error) {
    setKeyStatus(error instanceof GeminiError ? error.message : "The test failed.", "err");
  }
  $("keyInput").value = "";
});

// ---------- theme ----------
document.documentElement.dataset.theme = store.getTheme() || "dark";
$("themeBtn").addEventListener("click", () => {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = next; store.setTheme(next);
});

// ---------- tabs ----------
const tabs = [...document.querySelectorAll('[role="tab"]')];
function selectTab(name, focus) {
  for (const tab of tabs) {
    const on = tab.id === "tab-" + name;
    tab.setAttribute("aria-selected", String(on)); tab.tabIndex = on ? 0 : -1;
    $(tab.getAttribute("aria-controls")).hidden = !on;
    if (on && focus) tab.focus();
  }
}
tabs.forEach((tab, i) => {
  tab.addEventListener("click", () => selectTab(tab.id.slice(4)));
  tab.addEventListener("keydown", (e) => {
    const move = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!move) return;
    e.preventDefault();
    selectTab(tabs[(i + move + tabs.length) % tabs.length].id.slice(4), true);
  });
});
document.addEventListener("click", (e) => {
  const link = e.target.closest("[data-tab]");
  if (!link) return;
  selectTab(link.dataset.tab);
});

// ---------- 4-week plan ----------
const CIRC = 213.6;
function renderPlan() {
  const plan = store.getPlan(), total = WEEKS.reduce((n, w) => n + w.items.length, 0);
  const done = Object.keys(plan).filter((id) => WEEKS.some((w) => w.items.some((_, i) => `${w.id}-${i}` === id))).length;
  const pct = Math.round((done / total) * 100);
  $("planPct").textContent = pct + "%";
  $("planRing").style.strokeDashoffset = String(CIRC * (1 - done / total));
}
const weeks = $("weeks");
for (const week of WEEKS) {
  const card = document.createElement("div"); card.className = "week";
  const wk = document.createElement("span"); wk.className = "wk"; wk.textContent = week.n;
  const h = document.createElement("h3"); h.textContent = week.title;
  card.append(wk, h);
  week.items.forEach((text, i) => {
    const id = `${week.id}-${i}`;
    const label = document.createElement("label");
    const box = document.createElement("input"); box.type = "checkbox"; box.checked = !!store.getPlan()[id];
    box.addEventListener("change", () => { store.setPlanItem(id, box.checked); renderPlan(); });
    const span = document.createElement("span"); span.textContent = text;
    label.append(box, span); card.append(label);
  });
  const link = document.createElement("a"); link.href = "#labs"; link.className = "lab-link";
  link.dataset.tab = week.lab; link.textContent = week.labText + " →";
  card.append(link); weeks.append(card);
}
renderPlan();

// ---------- series ----------
const parts = $("parts");
for (const part of PARTS) {
  const card = document.createElement("div"); card.className = "part-card";
  const n = document.createElement("span"); n.className = "n"; n.textContent = part.n;
  const h = document.createElement("h3"); h.textContent = part.title;
  const badge = document.createElement("span"); badge.className = "badge " + (part.url ? "live" : "soon");
  badge.textContent = part.url ? "Watch now" : "Coming soon";
  card.append(n, h, badge);
  const links = document.createElement("div"); links.className = "links2";
  const add = (text, href, tab) => {
    const a = document.createElement("a"); a.textContent = text; a.href = href;
    if (tab) a.dataset.tab = tab; else a.rel = "noopener noreferrer";
    links.append(a);
  };
  if (part.url) add("Watch on YouTube →", part.url);
  if (part.lab) add("Try the lab →", "#labs", part.lab);
  if (part.demo) add("Demo code →", part.demo);
  if (part.mcp) add("MCP server →", "https://github.com/araiaimlllm-rgb/gemini-notes-mcp");
  if (links.children.length) card.append(links);
  parts.append(card);
}

// ---------- labs ----------
refreshKeyChip();
initPrompt(ctx);
initRules(ctx);
initMemory(ctx);
initCheck(ctx);
