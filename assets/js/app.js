import { ask, DEFAULT_MODEL, GeminiError } from "./gemini.js";
import { askDemo, demoCapacity } from "./demo.js";
import { DEMO_URL } from "./config.js";
import { clearSession, exchangeCredential, getSession, saveSession, showGoogleButton, signInEnabled } from "./auth.js";
import { createStore } from "./store.js";
import { LABS, LAB_PARTS, PARTS, PLAYLISTS_URL, WEEKS } from "./data.js";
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
  const name = session?.name || "";
  const label = own ? "Your own key" : session ? name || "Signed in" : signInEnabled() ? "Sign in" : DEMO_URL ? "Free demo" : "Connect key";
  const sub = own ? "Unlimited on your key" : session ? "Signed in with Google" : signInEnabled() ? "Tap to sign in" : "Free demo";
  document.querySelectorAll(".js-account-label").forEach((el) => { el.textContent = label; });
  document.querySelectorAll(".js-account-sub").forEach((el) => { el.textContent = sub; });
  document.querySelectorAll(".js-initial").forEach((el) => { el.textContent = (name || (own ? "K" : "?")).trim().charAt(0).toUpperCase() || "?"; });
  document.querySelectorAll(".js-dot").forEach((el) => el.classList.toggle("on", own || !!session || (!signInEnabled() && !!DEMO_URL)));
  $("greetTitle").textContent = name ? `Hi, ${name}` : "Welcome";
  updateDemoBar();
  updateRuns();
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
let userLeft = null;
function updateRuns() {
  const card = $("runsCard");
  if (store.getKey()) { $("runsNum").textContent = "∞"; $("runsText").textContent = "on your own key"; card.className = "runs-card"; return; }
  const limit = 30;
  const left = userLeft ?? limit;
  const shared = capacity ? Math.max(0, capacity.limit - capacity.used) : null;
  const out = shared === 0 || left === 0;
  $("runsNum").textContent = out ? "0" : String(left);
  $("runsText").textContent = shared === 0 ? "demo capacity used up today" : userLeft == null ? "free runs a day, yours alone" : "left today";
  card.className = "runs-card" + (out ? " out" : left <= 5 ? " low" : "");
}
async function loadCapacity() { if (DEMO_URL) { capacity = await demoCapacity(); updateDemoBar(); updateRuns(); } }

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
    if (result.userRemaining != null) { userLeft = result.userRemaining; updateRuns(); }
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
document.querySelectorAll(".js-account").forEach((el) => el.addEventListener("click", () => (signInEnabled() && !store.getKey() ? openSignIn() : openKeyDialog())));
$("moreOwnKey").addEventListener("click", openKeyDialog);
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
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#070b14" : "#f3f6fc");
  document.querySelectorAll(".theme-ic use").forEach((u) => u.setAttribute("href", theme === "dark" ? "#i-moon" : "#i-sun"));
}
applyTheme(store.getTheme() || "dark");
document.querySelectorAll(".js-theme").forEach((el) => el.addEventListener("click", () => {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  applyTheme(next); store.setTheme(next);
}));

// ---------- screens (hash routes: #/home, #/labs, #/labs/prompt, #/plan, #/videos, #/more) ----------
const views = [...document.querySelectorAll(".view")];
const labIds = LABS.map((l) => l.id);
function route() {
  const [, top = "home", sub] = location.hash.split("/");
  let name = ["home", "labs", "plan", "videos", "more"].includes(top) ? top : "home";
  if (name === "labs" && labIds.includes(sub)) name = "lab-" + sub;
  const view = views.find((v) => v.dataset.view === name);
  for (const v of views) v.hidden = v !== view;
  const section = name.startsWith("lab-") ? "labs" : name;
  document.body.dataset.view = section;
  document.querySelectorAll("[data-nav]").forEach((el) => {
    const on = el.dataset.nav === section;
    el.classList.toggle("on", on);
    if (on) el.setAttribute("aria-current", "page"); else el.removeAttribute("aria-current");
  });
  const inLab = name.startsWith("lab-");
  $("appBack").hidden = !inLab;
  $("appLogo").hidden = inLab;
  $("appTitle").textContent = view.dataset.title;
  document.title = (name === "home" ? "AI for IT Lab" : view.dataset.title + " · AI for IT Lab");
  window.scrollTo(0, 0);
}
window.addEventListener("hashchange", route);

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
const planKey = (w, i) => `${w.id}-${i}`;
function renderPlan() {
  const plan = store.getPlan(), total = WEEKS.reduce((n, w) => n + w.items.length, 0);
  const done = WEEKS.reduce((n, w) => n + w.items.filter((_, i) => plan[planKey(w, i)]).length, 0);
  const pct = Math.round((done / total) * 100);
  const offset = String(CIRC * (1 - done / total));
  for (const id of ["planPct", "homePct"]) $(id).textContent = pct + "%";
  for (const id of ["planRing", "homeRing"]) $(id).style.strokeDashoffset = offset;
  let current = WEEKS.find((w) => w.items.some((_, i) => !plan[planKey(w, i)]));
  const card = $("nextCard");
  if (!current) {
    $("nextTitle").textContent = "Plan complete. Well done!";
    $("nextItem").textContent = "Pick a lab and keep practicing.";
  } else {
    const i = current.items.findIndex((_, k) => !plan[planKey(current, k)]);
    $("nextTitle").textContent = done ? `${current.n}: ${current.title}` : "Start with week 1";
    $("nextItem").textContent = current.items[i];
  }
  card.setAttribute("aria-label", `Your 4-week plan, ${pct} percent done`);
  document.querySelectorAll(".week").forEach((el, n) => {
    const w = WEEKS[n];
    const c = w.items.filter((_, i) => plan[planKey(w, i)]).length;
    el.querySelector(".cnt").textContent = `${c}/${w.items.length}`;
    el.classList.toggle("now", w === current);
  });
}
const weeks = $("weeks");
for (const week of WEEKS) {
  const card = document.createElement("div"); card.className = "week";
  const top = document.createElement("div"); top.className = "week-top";
  const wk = document.createElement("span"); wk.className = "wk"; wk.textContent = week.n;
  const cnt = document.createElement("span"); cnt.className = "cnt";
  top.append(wk, cnt);
  const h = document.createElement("h3"); h.textContent = week.title;
  card.append(top, h);
  week.items.forEach((text, i) => {
    const id = planKey(week, i);
    const label = document.createElement("label");
    const box = document.createElement("input"); box.type = "checkbox"; box.checked = !!store.getPlan()[id];
    box.addEventListener("change", () => { store.setPlanItem(id, box.checked); renderPlan(); });
    const span = document.createElement("span"); span.textContent = text;
    label.append(box, span); card.append(label);
  });
  const link = document.createElement("a"); link.href = "#/labs/" + week.lab; link.className = "lab-link";
  link.textContent = week.labText + " →";
  card.append(link); weeks.append(card);
}
renderPlan();

// ---------- labs on Home and the Labs screen ----------
const svg = (id) => {
  const el = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  el.setAttribute("class", "ic"); el.setAttribute("aria-hidden", "true");
  const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
  use.setAttribute("href", "#i-" + id); el.append(use);
  return el;
};
function labIcon(lab) {
  const span = document.createElement("span"); span.className = "lab-ic"; span.append(svg(lab.id)); return span;
}
for (const lab of LABS) {
  const tile = document.createElement("a");
  tile.className = "tile"; tile.href = "#/labs/" + lab.id; tile.dataset.color = lab.color;
  const t = document.createElement("b"); t.textContent = lab.title;
  const m = document.createElement("small"); m.textContent = `${lab.part} · ${lab.minutes} min`;
  tile.append(labIcon(lab), t, m);
  $("homeLabs").append(tile);

  const card = document.createElement("a");
  card.className = "lab-card"; card.href = "#/labs/" + lab.id; card.dataset.color = lab.color;
  const body = document.createElement("span"); body.className = "lc";
  const name = document.createElement("b"); name.textContent = lab.title;
  const blurb = document.createElement("span"); blurb.textContent = lab.blurb;
  const meta = document.createElement("small"); meta.textContent = `${lab.part} · about ${lab.minutes} min`;
  body.append(name, blurb, meta);
  const chev = svg("chev"); chev.classList.add("chev");
  card.append(labIcon(lab), body, chev);
  $("labList").append(card);
}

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
  const add = (text, href) => {
    const a = document.createElement("a"); a.textContent = text; a.href = href;
    if (!href.startsWith("#")) { a.rel = "noopener noreferrer"; if (href.startsWith("http")) a.target = "_blank"; }
    links.append(a);
  };
  if (part.url) add("Watch on YouTube →", part.url);
  if (part.lab) add("Try the lab →", "#/labs/" + part.lab);
  if (part.demo) add("Demo code →", part.demo);
  if (part.mcp) add("MCP server →", "https://github.com/araiaimlllm-rgb/gemini-notes-mcp");
  if (links.children.length) card.append(links);
  parts.append(card);
}

// ---------- labs ----------
if (matchMedia("(display-mode: standalone)").matches || navigator.standalone || document.referrer.startsWith("android-app://")) document.body.classList.add("standalone");
route();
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
