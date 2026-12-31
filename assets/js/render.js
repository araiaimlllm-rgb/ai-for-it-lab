// Renders model output as DOM nodes. Never uses innerHTML, so text from the model cannot inject markup.

function inline(parent, text) {
  const parts = text.split(/(`[^`\n]+`|\*\*[^*\n]+\*\*)/g);
  for (const part of parts) {
    if (!part) continue;
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      const code = document.createElement("code"); code.textContent = part.slice(1, -1); parent.append(code);
    } else if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      const b = document.createElement("b"); b.textContent = part.slice(2, -2); parent.append(b);
    } else parent.append(document.createTextNode(part));
  }
}

const isBullet = (l) => /^\s*([-*•]|\d+[.)])\s+/.test(l);
const isTableRow = (l) => /^\s*\|.*\|\s*$/.test(l);
const cells = (l) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());

export function renderAnswer(container, text) {
  container.replaceChildren();
  const lines = String(text).replace(/\r/g, "").split("\n");
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    if (line.trim().startsWith("```")) {
      const code = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith("```")) code.push(lines[i++]);
      i++;
      const pre = document.createElement("pre"); pre.textContent = code.join("\n"); container.append(pre);
      continue;
    }
    if (isTableRow(line) && i + 1 < lines.length && /^\s*\|?[\s:|-]+\|[\s:|-]*$/.test(lines[i + 1])) {
      const table = document.createElement("table");
      const head = document.createElement("tr");
      for (const c of cells(line)) { const th = document.createElement("th"); inline(th, c); head.append(th); }
      table.append(head); i += 2;
      while (i < lines.length && isTableRow(lines[i])) {
        const tr = document.createElement("tr");
        for (const c of cells(lines[i])) { const td = document.createElement("td"); inline(td, c); tr.append(td); }
        table.append(tr); i++;
      }
      container.append(table); continue;
    }
    if (isBullet(line)) {
      const ordered = /^\s*\d/.test(line);
      const list = document.createElement(ordered ? "ol" : "ul");
      while (i < lines.length && isBullet(lines[i])) {
        const li = document.createElement("li"); inline(li, lines[i].replace(/^\s*([-*•]|\d+[.)])\s+/, "")); list.append(li); i++;
      }
      container.append(list); continue;
    }
    const p = document.createElement("p");
    if (/^#{1,4}\s/.test(line)) { const b = document.createElement("b"); inline(b, line.replace(/^#{1,4}\s+/, "")); p.append(b); i++; }
    else {
      const para = [];
      while (i < lines.length && lines[i].trim() && !isBullet(lines[i]) && !lines[i].trim().startsWith("```") && !isTableRow(lines[i])) para.push(lines[i++]);
      inline(p, para.join(" "));
    }
    container.append(p);
  }
}

export function showError(container, message) {
  container.replaceChildren();
  container.classList.add("error");
  container.textContent = message;
}
export function clearError(container) { container.classList.remove("error"); }
