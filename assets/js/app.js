import { ask, DEFAULT_MODEL, GeminiError } from "./gemini.js";
import { askDemo, demoCapacity } from "./demo.js";
import { DEMO_URL } from "./config.js";
import { clearSession, exchangeCredential, getSession, saveSession, showGoogleButton, signInEnabled } from "./auth.js";
import { createStore } from "./store.js";
import { LAB_PARTS, PARTS, PLAYLISTS_URL, WEEKS } from "./data.js";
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
  const own = !!store.getKey();
  const session = signInEnabled() ? getSession() : null;
  $("keyLabel").textContent = own ? "Using your key" : session ? "Hi, " + (session.name || "there") : signInEnabled() ? "Sign in" : DEMO_URL ? "Free demo" : "Connect Gemini key";
  $("keyDot").classList.toggle("on", own || !!session || (!signInEnabled() && !!DEMO_URL));
  updateDemoBar();
}

let capacity = null;
function updateDemoBar() {
  const bar = $("demoBar");
  bar.hidden = !DEMO_URL || !!store.getKey();
  if (bar.hidden) return;
  const left = capacity ? Math.max(0, capacity.limit - capacity.used) : null;
  bar.classList.toggle("full", left === 0);
  const signedOut = signInEnabled() && !getSession();
  $("demoOwnKey").textContent = signedOut ? "Sign in" : "Use my own key";
  $("demoText").textContent = signedOut
    ? "Sign in with Google (free) to run the labs. We do not keep your email or your prompts. Google's free tier may review prompts, so use made-up text only."
    : left === 0
    ? "Today's free demo capacity is used up. Try again tomorrow, or use your own free key."
    : "Free demo: shared capacity" + (left != null ? `, about ${left} runs left today` : "") +
      ". Google's free tier may review prompts, so use made-up text only.";
}
async function loadCapacity() { if (DEMO_URL) { capacity = await demoCapacity(); updateDemoBar(); } }

// Runs one Gemini call and turns errors into a message. Visitors without their own key use the free demo.
async function run(options, statusEl) {
  const own = store.getKey();
  try {
    if (own) return await ask({ key: own, model: store.getModel(DEFAULT_MODEL), input: options.input, system: options.system });
    if (!DEMO_URL) { toast("Connect your Gemini key first."); openKeyDialog(); return null; }
    const session = signInEnabled() ? getSession() : null;
    if (signInEnabled() && !session) { startGate(); return null; }
    const result = await askDemo({ ...options, token: session?.token });
    if (result.remaining != null && capacity) { capacity.used = capacity.limit - result.remaining; updateDemoBar(); }
    return result;
  } catch (error) {
    const message = error instanceof GeminiError ? error.message : "Something went wrong. Try again.";
    if (error.kind === "login") { clearSession(); refreshKeyChip(); startGate(); }
    if (error.kind === "daily-limit") { capacity = capacity ? { ...capacity, used: capacity.limit } : { used: 1, limit: 1 }; updateDemoBar(); }
    if (statusEl) statusEl.textContent = message;
    return { error: message };
  }
}
const runFor = (lab) => (options, statusEl) => run({ ...options, lab }, statusEl);

const ctx = { store, toast, download, openKeyDialog, $ };

// ---------- key dialog ----------
$("keyBtn").addEventListener("click", () => (signInEnabled() && !store.getKey() ? openSignIn() : openKeyDialog()));
$("demoOwnKey").addEventListener("click", () => (signInEnabled() && !getSession() ? openSignIn() : openKeyDialog()));

// ---------- sign in ----------
const signinDialog = $("signinDialog");
function openSignIn() {
  const session = getSession();
  $("signinStatus").textContent = ""; $("signOut").hidden = !session;
  $("signinText").textContent = session
    ? `You are signed in as ${session.name || "a Google user"}. Your runs are counted for you alone.`
    : "Sign in with Google to run the labs. It is free. It gives you your own daily limit, so the shared demo lasts for everyone.";
  $("gsiButton").hidden = !!session;
  if (!signinDialog.open) signinDialog.showModal();
  if (!session) {
    showGoogleButton($("gsiButton"), async (credential) => {
      $("signinStatus").textContent = "Signing you in…";
      try {
        saveSession(await exchangeCredential(credential));
        refreshKeyChip(); signinDialog.close(); toast("Signed in. Pick a lab and press run.");
      } catch (error) { $("signinStatus").textContent = error.message; }
    }).catch(() => { $("signinStatus").textContent = "Google sign-in could not load. Check your connection or ad blocker, or use your own key."; });
  }
}
// The gate is the first thing people see when sign-in is on. "?gate=preview" shows it without Google, for design checks.
const gatePreview = new URLSearchParams(location.search).get("gate") === "preview";
function showGate() {
  document.body.classList.add("gated"); $("gate").hidden = false; $("gateStatus").textContent = "";
  if (gatePreview) { $("gateButton").textContent = "Google button appears here once sign-in is set up."; return; }
  showGoogleButton($("gateButton"), async (credential) => {
    $("gateStatus").textContent = "Signing you in…";
    try {
      saveSession(await exchangeCredential(credential));
      hideGate(); refreshKeyChip(); toast("Signed in. Pick a lab and press run.");
    } catch (error) { $("gateStatus").textContent = error.message; }
  }).catch(() => { $("gateStatus").textContent = "Google sign-in could not load. Check your connection or ad blocker and reload."; });
}
function hideGate() { document.body.classList.remove("gated"); $("gate").hidden = true; }
function startGate() { if (gatePreview || (signInEnabled() && !getSession())) showGate(); else hideGate(); document.body.classList.add("ready"); }

$("signinClose").addEventListener("click", () => signinDialog.close());
$("signOut").addEventListener("click", () => { clearSession(); refreshKeyChip(); signinDialog.close(); startGate(); });
$("signinOwnKey").addEventListener("click", () => { signinDialog.close(); openKeyDialog(); });
$("keyClose").addEventListener("click", () => keyDialog.close());
$("keyRemove").addEventListener("click", () => { store.clearKey(); refreshKeyChip(); setKeyStatus(DEMO_URL ? "Key removed. You are back on the free demo." : "Key removed from this browser.", "ok"); });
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

// ---------- watch the video for each lab ----------
for (const [lab, partName] of Object.entries(LAB_PARTS)) {
  const part = PARTS.find((p) => p.n === partName);
  const holder = $("watch-" + lab);
  const link = document.createElement("a");
  link.target = "_blank"; link.rel = "noopener noreferrer";
  link.href = part?.url || PLAYLISTS_URL;
  link.className = "btn watch-btn";
  link.textContent = part?.url ? `Watch ${partName} on YouTube →` : `Watch the series on YouTube →`;
  holder.append(link);
  if (!part?.url) {
    const note = document.createElement("span"); note.className = "muted";
    note.textContent = `${partName} is not published yet. You can still try the lab now.`;
    holder.append(note);
  }
}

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
loadCapacity();
initPrompt({ ...ctx, run: runFor("prompt") });
initRules({ ...ctx, run: runFor("rules") });
initMemory({ ...ctx, run: runFor("memory") });
initCheck({ ...ctx, run: runFor("check") });
startGate();

let installEvent = null;
const installBtn = document.getElementById("installBtn");
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  installEvent = e;
  if (installBtn) installBtn.hidden = false;
});
installBtn?.addEventListener("click", async () => {
  if (!installEvent) return;
  installEvent.prompt();
  await installEvent.userChoice;
  installEvent = null;
  installBtn.hidden = true;
});
if ("serviceWorker" in navigator && location.protocol === "https:") {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
