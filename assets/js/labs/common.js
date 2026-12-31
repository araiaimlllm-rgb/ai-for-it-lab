import { renderAnswer, showError, clearError } from "../render.js";
import { detectSensitive } from "../lib.js";

export function showResult(box, metaEl, result) {
  clearError(box);
  if (result.error) { showError(box, result.error); metaEl.textContent = ""; return false; }
  renderAnswer(box, result.text);
  const tokens = result.usage.input != null ? ` · ${result.usage.input} in / ${result.usage.output} out tokens` : "";
  metaEl.textContent = `${(result.ms / 1000).toFixed(1)}s${tokens}`;
  return true;
}

export function busy(buttons, status, on, text = "Asking Gemini…") {
  for (const b of buttons) b.disabled = on;
  status.replaceChildren();
  if (on) {
    const s = document.createElement("span"); s.className = "spin";
    status.append(s, document.createTextNode(text));
  }
}

// Shows what was found in the text. Returns true when sending must be blocked.
export function sensitiveGuard(alertEl, texts) {
  const found = new Map();
  for (const text of texts) for (const f of detectSensitive(text)) found.set(f.id, f);
  const list = [...found.values()];
  const blocked = list.some((f) => f.level === "block");
  if (!list.length) { alertEl.hidden = true; return false; }
  alertEl.hidden = false;
  alertEl.classList.toggle("soft", !blocked);
  alertEl.textContent = (blocked ? "Not sent. This looks like " : "Check before you send. This looks like ") +
    list.map((f) => f.label).join(", ") + (blocked ? ". Remove it and use made-up data." : ". Use made-up data if you can.");
  return blocked;
}
