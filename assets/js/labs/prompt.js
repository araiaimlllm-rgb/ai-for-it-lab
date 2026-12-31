import { ROLES, VAGUE_SAMPLE } from "../data.js";
import { assemblePrompt, scorePrompt } from "../lib.js";
import { renderAnswer } from "../render.js";
import { showResult, busy, sensitiveGuard } from "./common.js";

export function initPrompt({ $, run, toast }) {
  const ctxEl = $("pContext"), taskEl = $("pTask"), fmtEl = $("pFormat"), vagueEl = $("pVague");
  const runBtn = $("pRun"), cmpBtn = $("pCompare"), sampleBtn = $("pSample");
  const status = $("pStatus");
  let role = ROLES[0], history = [];

  const group = $("roleGroup");
  for (const r of ROLES) {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = r.label; b.dataset.role = r.id; b.setAttribute("aria-pressed", String(r === role));
    b.addEventListener("click", () => { role = r; load(); });
    group.append(b);
  }

  function load() {
    for (const b of group.children) b.setAttribute("aria-pressed", String(b.dataset.role === role.id));
    ctxEl.value = role.context; taskEl.value = role.task; fmtEl.value = role.format; vagueEl.value = role.vague;
    $("pOutputs").hidden = true; $("pFollow").hidden = true; history = [];
    update();
  }

  const fields = () => ({ context: ctxEl.value, task: taskEl.value, format: fmtEl.value });
  let blocked = false;

  function update() {
    const f = fields();
    $("cCount").textContent = f.context.length; $("tCount").textContent = f.task.length; $("fCount").textContent = f.format.length;
    $("pPreview").textContent = assemblePrompt(f) || "Your prompt appears here.";
    const { checks, score, total } = scorePrompt(f);
    $("pScore").textContent = `${score}/${total}`;
    const list = $("pChecks"); list.replaceChildren();
    for (const c of checks) {
      const li = document.createElement("li"); li.className = c.ok ? "ok" : "";
      const mark = document.createElement("span"); mark.className = "mark"; mark.textContent = c.ok ? "✓" : "·";
      const body = document.createElement("div"); body.append(document.createTextNode(c.label));
      if (!c.ok) { const s = document.createElement("small"); s.textContent = c.tip; body.append(s); }
      li.append(mark, body); list.append(li);
    }
    blocked = sensitiveGuard($("pWarn"), [f.context, f.task, f.format, vagueEl.value]);
    runBtn.disabled = cmpBtn.disabled = blocked;
  }
  [ctxEl, taskEl, fmtEl, vagueEl].forEach((el) => el.addEventListener("input", update));

  $("pCopy").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(assemblePrompt(fields())); toast("Prompt copied"); } catch { toast("Could not copy. Select the text and copy it."); }
  });

  function showOutputs(compare) {
    $("pOutputs").hidden = false;
    $("pOutBWrap").hidden = !compare;
    $("pOutputs").classList.toggle("one", !compare);
  }

  async function go(compare) {
    if (blocked) return;
    const prompt = assemblePrompt(fields());
    if (!prompt) return toast("Write a prompt first.");
    busy([runBtn, cmpBtn, sampleBtn], status, true);
    showOutputs(compare); $("pOutATitle").textContent = "Your prompt";
    const jobs = [run({ input: prompt }, status)];
    if (compare) jobs.push(run({ input: vagueEl.value.trim() || role.vague }, status));
    const results = await Promise.all(jobs);
    busy([runBtn, cmpBtn, sampleBtn], status, false);
    if (results.some((r) => r === null)) { $("pOutputs").hidden = true; return; }
    const okA = showResult($("pOutA"), $("pOutAMeta"), results[0]);
    if (compare) showResult($("pOutB"), $("pOutBMeta"), results[1]);
    history = okA ? [prompt, results[0].text] : [];
    $("pFollow").hidden = !okA;
  }
  runBtn.addEventListener("click", () => go(false));
  cmpBtn.addEventListener("click", () => go(true));

  sampleBtn.addEventListener("click", () => {
    showOutputs(true);
    $("pOutATitle").textContent = "Sample answer, written for the video";
    renderAnswer($("pOutA"), role.sample.join("\n")); $("pOutAMeta").textContent = "sample, not a live answer";
    renderAnswer($("pOutB"), VAGUE_SAMPLE); $("pOutBMeta").textContent = "typical reply to a vague prompt";
    $("pFollow").hidden = true;
  });

  $("pFollow").addEventListener("click", async (e) => {
    const q = e.target.dataset?.q;
    if (!q || !history.length || blocked) return;
    busy([runBtn, cmpBtn, sampleBtn], status, true);
    const result = await run({ input: `Earlier question:\n${history[0]}\n\nYour earlier answer:\n${history[1]}\n\nFollow-up: ${q}` }, status);
    busy([runBtn, cmpBtn, sampleBtn], status, false);
    if (!result) return;
    const turn = document.createElement("div");
    const you = document.createElement("p"); const b = document.createElement("b"); b.textContent = "You: " + q; you.append(b);
    const answer = document.createElement("div");
    turn.append(document.createElement("hr"), you, answer); $("pOutA").append(turn);
    if (result.error) answer.textContent = result.error;
    else { renderAnswer(answer, result.text); history = [history[0], history[1] + "\n\n" + q + "\n" + result.text]; }
  });

  load();
}
