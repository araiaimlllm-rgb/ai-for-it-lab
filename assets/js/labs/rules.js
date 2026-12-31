import { DEFAULT_RULES, RULE_TASK } from "../data.js";
import { instructionMarkdown, parseRules, rulesWarnings } from "../lib.js";
import { showResult, busy, sensitiveGuard } from "./common.js";

export function initRules({ $, run, store, download }) {
  const rulesEl = $("rRules"), taskEl = $("rTask"), runBtn = $("rRun"), status = $("rStatus");
  rulesEl.value = store.getText("rules", DEFAULT_RULES);
  taskEl.value = store.getText("ruleTask", RULE_TASK);
  let blocked = false;

  function update() {
    $("rCount").textContent = `${parseRules(rulesEl.value).length} rules`;
    const warnings = rulesWarnings(rulesEl.value);
    const warn = $("rWarn");
    warn.hidden = !warnings.length; warn.textContent = warnings.join(" ");
    blocked = sensitiveGuard($("rSecret"), [rulesEl.value, taskEl.value]);
    runBtn.disabled = blocked;
    store.setText("rules", rulesEl.value); store.setText("ruleTask", taskEl.value);
  }
  rulesEl.addEventListener("input", update);
  taskEl.addEventListener("input", update);

  runBtn.addEventListener("click", async () => {
    const rules = parseRules(rulesEl.value), input = taskEl.value.trim();
    if (!rules.length || !input) return;
    busy([runBtn], status, true);
    $("rOutputs").hidden = false;
    const system = "Follow these rules in every answer:\n" + rules.map((r) => "- " + r).join("\n");
    const [without, withRules] = await Promise.all([run({ input }, status), run({ input, system }, status)]);
    busy([runBtn], status, false);
    if (without === null || withRules === null) { $("rOutputs").hidden = true; return; }
    showResult($("rOutB"), $("rOutBMeta"), without);
    showResult($("rOutA"), $("rOutAMeta"), withRules);
  });

  $("rDownCopilot").addEventListener("click", () => download("copilot-instructions.md", instructionMarkdown(rulesEl.value, "copilot")));
  $("rDownAgents").addEventListener("click", () => download("AGENTS.md", instructionMarkdown(rulesEl.value, "agents")));
  update();
}
