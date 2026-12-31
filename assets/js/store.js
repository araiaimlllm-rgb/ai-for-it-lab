// Browser storage. The API key lives in sessionStorage unless the user opts in to localStorage.
// Storage objects are passed in so the code can be tested without a browser.

const NS = "aiforit.v1.";
export const KEY_RE = /^[A-Za-z0-9_-]{20,100}$/;
export const MAX_NOTES = 200;

const safe = (fn, fallback) => { try { return fn(); } catch { return fallback; } };

export function createStore(session, local) {
  const read = (area, k) => safe(() => area.getItem(NS + k), null);
  const write = (area, k, v) => safe(() => { area.setItem(NS + k, v); return true; }, false);
  const drop = (area, k) => safe(() => area.removeItem(NS + k), undefined);
  const json = (area, k, fallback) => safe(() => JSON.parse(read(area, k)) ?? fallback, fallback);

  return {
    getKey: () => read(session, "key") || read(local, "key") || "",
    isRemembered: () => !!read(local, "key"),
    setKey(key, remember) {
      if (!KEY_RE.test(key)) throw new Error("That does not look like a Gemini API key.");
      drop(session, "key"); drop(local, "key");
      return write(remember ? local : session, "key", key);
    },
    clearKey() { drop(session, "key"); drop(local, "key"); },

    getModel: (fallback) => read(local, "model") || fallback,
    setModel(model) { if (/^[A-Za-z0-9._-]{2,60}$/.test(model)) write(local, "model", model); },

    getTheme: () => read(local, "theme"),
    setTheme: (t) => write(local, "theme", t),

    listNotes: () => json(local, "notes", []),
    addNote({ title, text }) {
      title = String(title).trim(); text = String(text).trim();
      if (!title || !text) throw new Error("A note needs a title and some text.");
      if (title.length > 120 || text.length > 1000) throw new Error("The note is too long.");
      const notes = json(local, "notes", []);
      if (notes.length >= MAX_NOTES) throw new Error(`You can keep up to ${MAX_NOTES} notes here.`);
      const id = (globalThis.crypto?.randomUUID?.() ?? String(Date.now()) + Math.random().toString(16).slice(2));
      const note = { id, title, text, created: Date.now() };
      write(local, "notes", JSON.stringify([...notes, note]));
      return note;
    },
    deleteNote(id) { write(local, "notes", JSON.stringify(json(local, "notes", []).filter((n) => n.id !== id))); },

    getPlan: () => json(local, "plan", {}),
    setPlanItem(id, on) {
      const plan = json(local, "plan", {});
      if (on) plan[id] = true; else delete plan[id];
      write(local, "plan", JSON.stringify(plan));
    },

    getText: (k, fallback) => read(local, "txt." + k) ?? fallback,
    setText: (k, v) => write(local, "txt." + k, v.slice(0, 6000)),
  };
}
