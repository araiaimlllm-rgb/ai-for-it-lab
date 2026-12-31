// All sample text is made up for teaching.

export const ROLES = [
  { id: "developer", label: "Developer: a bug",
    context: "Python function in a toy shop app. apply_discount(50, 20) should give 40, but I get -50. Code: return price - price * percent / 10",
    task: "Find the bug.", format: "Answer in 3 lines and show the fixed line.", vague: "Fix my code",
    sample: ["The code divides the percent by 10, not 100.", "Fixed line: return price - price * percent / 100", "Check: apply_discount(50, 20) should now give 40."] },
  { id: "tester", label: "Tester: test cases",
    context: "Requirement: a coupon gives 10% off orders over $50.",
    task: "Write 5 test cases.", format: "A table with the order total and the expected result.", vague: "Write tests",
    sample: ["| Order total | Expected |", "|---|---|", "| $49.99 | no discount |", "| $50.00 | no discount (exactly $50) |", "| $50.01 | 10% off |", "| $100.00 | pay $90.00 |", "| Empty cart | coupon is not applied |"] },
  { id: "analyst", label: "Analyst: meeting notes",
    context: "Meeting notes: search fix ships 1/15, Maya owns it, payments page is still in testing.",
    task: "Summarize the notes.", format: "3 bullets: decision, owner, date.", vague: "Summarize this",
    sample: ["- Decision: ship the search fix", "- Owner: Maya", "- Date: 1/15 (the payments page is still in testing)"] },
  { id: "manager", label: "Manager: status update",
    context: "Done: search fix. Next: payments testing, 60% done. Risk: slow test server.",
    task: "Draft a status update.", format: "3 lines, plain tone.", vague: "Write a status update",
    sample: ["Done: the search fix is finished.", "Next: payments testing is 60% done.", "Risk: the test server is slow and may delay us."] },
];

export const VAGUE_SAMPLE = "Sure, I can help. Could you share the code or text, and tell me what is going wrong or what you need?";

export const DEFAULT_RULES = [
  "Use Python 3 and the standard library only.",
  "Add a unittest test for every new function.",
  "Start every answer with a one-line summary.",
  "Keep answers short. Show the code, the test, and how to run it.",
  "If you are not sure, say so. Do not invent functions or libraries.",
].map((r) => "- " + r).join("\n");

export const RULE_TASK = "Add a function that marks a task as done in a small to-do list app.";

export const MEMORY_CHAT = [
  "User: I want a small to-do app in Python. Standard library only.",
  "AI: Sounds good. Which features first?",
  "User: Add a task, list tasks, mark a task done.",
  "AI: I will start with add_task and list_tasks.",
  "User: Decision: tasks are dicts with id, title and done.",
  "AI: Got it. Here is add_task with a test.",
  "User: Next step: write mark_done and its test.",
  "AI: Here is mark_done. It returns a new list.",
  "User: Please keep every function pure, no global state.",
  "AI: Understood. I will keep functions pure.",
].join("\n");

export const CHECK_EXAMPLE = [
  "To sort a list in Python, use sorted(items). It sorts the list in place and returns None, so do not assign the result.",
  "Python lists can hold at most 10,000 items, so for bigger data use a database.",
  "The sort is stable, which means equal items keep their original order.",
  "(This example has mistakes on purpose, so you can practice checking.)",
].join("\n");

export const CHECK_ITEMS = [
  "I ran it or tested it on a small made-up example",
  "I read the whole answer myself, not just the first line",
  "I opened the source link, not just the name of the source",
  "I looked for numbers and limits that sound too exact",
  "I know what I will do if it turns out to be wrong",
];

export const WEEKS = [
  { id: "w1", n: "Week 1", title: "Prompts", lab: "prompt", labText: "Open the Prompt Lab", items: [
    "Pick one AI tool and stay with it for the four weeks",
    "Write a prompt with context, task and format",
    "Ask two follow-up questions",
    "Ask about a made-up error: paste it, say what you tried, say what you want"] },
  { id: "w2", n: "Week 2", title: "Instruction files", lab: "rules", labText: "Open the Instruction Lab", items: [
    "Write 5 short rules for a made-up project",
    "Ask one prompt with the rules and once without",
    "Fix one rule the AI ignored",
    "Save the rules as copilot-instructions.md in a personal practice repository"] },
  { id: "w3", n: "Week 3", title: "Memory and steps", lab: "memory", labText: "Open the Memory Lab", items: [
    "Summarize a long chat in 5 lines and continue in a new chat",
    "Keep a notes file: goal, decisions, next step",
    "Split one task into 4 steps, one prompt per step",
    "Save the prompts that worked"] },
  { id: "w4", n: "Week 4", title: "Local model and checking", lab: "check", labText: "Open the Check Lab", items: [
    "Install Ollama and run a small model",
    "Ask the same question to the local model and to a cloud AI",
    "Check one AI answer with the Check Lab habits",
    "Write your own never-paste list"] },
];

const DEMOS = "https://github.com/araiaimlllm-rgb/ai-for-it-demos/tree/main/";
export const PARTS = [
  { n: "Part 0", title: "What are AI, Machine Learning and LLMs?", url: "https://youtu.be/O6kmgXwkul4" },
  { n: "Trailer", title: "Scared of AI? A simple series for IT employees", url: "https://youtu.be/xdMToA_08UU" },
  { n: "Part 1", title: "Where to start with AI: a 4-week plan" },
  { n: "Part 2", title: "Prompt engineering for IT tasks", lab: "prompt", demo: DEMOS + "part-02-prompts" },
  { n: "Part 3", title: "Use AI to explain, test and review a small function", demo: DEMOS + "part-03-explain-test-review" },
  { n: "Part 4", title: "Reusable instruction files", lab: "rules", demo: DEMOS + "part-04-instruction-files", mcp: true },
  { n: "Part 5", title: "Why AI forgets: chat memory, notes and free databases", lab: "memory", mcp: true },
  { n: "Part 6", title: "Break a big task into steps for AI" },
  { n: "Part 7", title: "Plan and build a small project with AI" },
  { n: "Part 8", title: "Run an AI model on your own laptop" },
  { n: "Part 9", title: "Check AI output before you trust it", lab: "check" },
  { n: "Part 10", title: "What never to paste into AI, and who to ask" },
];

export const PLAYLISTS_URL = "https://www.youtube.com/@ARAIAIML/playlists";
export const LAB_PARTS = { prompt: "Part 2", rules: "Part 4", memory: "Part 5", check: "Part 9" };

export const LABS = [
  { id: "prompt", title: "Prompt Lab", part: "Part 2", color: "cyan", minutes: 5,
    blurb: "Write context, task and format. Compare with a vague prompt." },
  { id: "rules", title: "Instruction Lab", part: "Part 4", color: "violet", minutes: 6,
    blurb: "Write rules once. See the same question answered with and without them." },
  { id: "memory", title: "Memory Lab", part: "Part 5", color: "amber", minutes: 6,
    blurb: "Shrink the window and watch what the AI forgets. Save notes." },
  { id: "check", title: "Check Lab", part: "Part 9", color: "green", minutes: 4,
    blurb: "Paste an AI answer and list what to verify before you trust it." },
];
