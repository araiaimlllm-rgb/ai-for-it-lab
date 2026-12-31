import { CHECK_EXAMPLE, CHECK_ITEMS } from "../data.js";
import { showResult, busy, sensitiveGuard } from "./common.js";

export function initCheck({ $, run, store, toast }) {
  const input = $("kInput"), runBtn = $("kRun"), status = $("kStatus");
  input.addEventListener("input", () => { $("kCount").textContent = input.value.length; });
  $("kExample").addEventListener("click", () => { input.value = CHECK_EXAMPLE; $("kCount").textContent = input.value.length; });

  const list = $("kList");
  const saved = store.getPlan();
  function score() { $("kScore").textContent = `${list.querySelectorAll("input:checked").length}/${CHECK_ITEMS.length}`; }
  CHECK_ITEMS.forEach((text, i) => {
    const li = document.createElement("li"), label = document.createElement("label");
    const box = document.createElement("input"); box.type = "checkbox"; box.checked = !!saved["chk-" + i];
    box.addEventListener("change", () => { store.setPlanItem("chk-" + i, box.checked); score(); });
    label.append(box, document.createTextNode(text)); li.append(label); list.append(li);
  });
  score();

  runBtn.addEventListener("click", async () => {
    const text = input.value.trim();
    if (!text) return toast("Paste an AI answer first.");
    if (sensitiveGuard($("kWarn"), [text])) return;
    busy([runBtn], status, true);
    const prompt = "Below is an answer written by an AI. List each factual claim as a numbered list (at most 8). " +
      "For each claim say how a person can verify it: run it, write a test, read the official docs, or open a source. " +
      "Mark any claim that sounds too exact or too certain. Do not say whether the claim is true.\n\nAnswer to check:\n" + text;
    const result = await run({ input: prompt }, status);
    busy([runBtn], status, false);
    if (!result) return;
    $("kOut").hidden = false;
    showResult($("kOut"), document.createElement("span"), result);
  });
}
