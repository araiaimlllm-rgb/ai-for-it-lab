import { MEMORY_CHAT } from "../data.js";
import { estimateTokens, notesMarkdown, rankNotes, splitChat, windowMessages } from "../lib.js";
import { renderAnswer } from "../render.js";
import { showResult, busy, sensitiveGuard } from "./common.js";

export function initMemory({ $, run, store, toast, download }) {
  const chatEl = $("wChat"), limitEl = $("wLimit");
  chatEl.value = MEMORY_CHAT;

  function drawWindow() {
    const limit = Number(limitEl.value);
    $("wLimitLabel").textContent = limit;
    const items = windowMessages(splitChat(chatEl.value), limit);
    const box = $("wBlocks"); box.replaceChildren();
    items.forEach((m, i) => {
      const s = document.createElement("span");
      s.className = "msg " + (m.inWindow ? "in" : "out");
      s.textContent = `#${i + 1} ~${m.tokens}`;
      s.title = m.text;
      box.append(s);
    });
    const kept = items.filter((m) => m.inWindow).length, lost = items.length - kept;
    $("wNote").textContent = lost
      ? `Only the newest ${kept} of ${items.length} messages fit. The first ${lost} are forgotten, including the early decisions. Summarize, then continue in a new chat.`
      : `All ${items.length} messages fit (about ${items.reduce((n, m) => n + m.tokens, 0)} tokens). Make the window smaller to see what is forgotten.`;
  }
  chatEl.addEventListener("input", drawWindow);
  limitEl.addEventListener("input", drawWindow);

  const sumBtn = $("wSummarize"), sumStatus = $("wStatus");
  sumBtn.addEventListener("click", async () => {
    if (sensitiveGuard($("nWarn"), [chatEl.value])) return;
    busy([sumBtn], sumStatus, true);
    const result = await run({ input: "Summarize this chat in five short lines. Keep the decisions and the next step.\n\n" + chatEl.value }, sumStatus);
    busy([sumBtn], sumStatus, false);
    if (!result) return;
    $("wOut").hidden = false;
    const meta = document.createElement("span");
    showResult($("wOut"), meta, result);
  });

  // notes
  const addBtn = $("nAdd");
  function drawNotes() {
    const query = $("nSearch").value.trim();
    const all = store.listNotes();
    const shown = query ? rankNotes(all, query, 20) : [...all].reverse();
    const list = $("nList"); list.replaceChildren();
    if (!shown.length) {
      const li = document.createElement("li"); li.textContent = all.length ? "No note matches." : "No notes yet. Save one above.";
      list.append(li); return;
    }
    for (const note of shown) {
      const li = document.createElement("li");
      const b = document.createElement("b"); b.textContent = note.title;
      const span = document.createElement("span"); span.textContent = note.text;
      const del = document.createElement("button"); del.type = "button"; del.className = "mini del"; del.textContent = "Delete";
      del.addEventListener("click", () => { store.deleteNote(note.id); drawNotes(); });
      li.append(b, span, del); list.append(li);
    }
  }
  $("nText").addEventListener("input", () => { $("nCount").textContent = $("nText").value.length; });
  addBtn.addEventListener("click", () => {
    const title = $("nTitle").value, text = $("nText").value;
    if (sensitiveGuard($("nWarn"), [title, text])) return;
    try { store.addNote({ title, text }); } catch (e) { return toast(e.message); }
    $("nTitle").value = ""; $("nText").value = ""; $("nCount").textContent = "0"; drawNotes(); toast("Note saved in this browser");
  });
  $("nSearch").addEventListener("input", drawNotes);
  $("nExport").addEventListener("click", () => {
    const notes = store.listNotes();
    if (!notes.length) return toast("No notes to download yet.");
    download("my-notes.md", notesMarkdown(notes));
  });

  const askBtn = $("nAsk"), askStatus = $("nStatus");
  askBtn.addEventListener("click", async () => {
    const q = $("nQuestion").value.trim();
    if (!q) return toast("Write a question first.");
    if (sensitiveGuard($("nWarn"), [q])) return;
    const top = rankNotes(store.listNotes(), q, 3);
    if (!top.length) return toast("No saved note matches that question. Save a note first.");
    busy([askBtn], askStatus, true);
    const notes = top.map((n, i) => `Note ${i + 1} (${n.title}): ${n.text}`).join("\n");
    const result = await run({ input: `Answer using only these notes. If the notes do not contain the answer, say so.\n\n${notes}\n\nQuestion: ${q}` }, askStatus);
    busy([askBtn], askStatus, false);
    if (!result) return;
    $("nOut").hidden = false;
    showResult($("nOut"), document.createElement("span"), result);
    if (!result.error) {
      const used = document.createElement("p"); used.className = "note";
      used.textContent = "Notes used: " + top.map((n) => n.title).join(", ");
      $("nOut").append(used);
    }
  });

  drawWindow(); drawNotes();
}
