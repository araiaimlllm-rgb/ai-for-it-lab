// Calls Google's Gemini API straight from the browser with the visitor's own key.
// Docs: https://aistudio.google.com/docs/interactions-overview

export const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/interactions";
export const DEFAULT_MODEL = "gemini-helium"; // the model name in Google's own quickstart; visitors can change it
export const MAX_INPUT = 12000;

export class GeminiError extends Error {
  constructor(kind, message) { super(message); this.kind = kind; }
}

const redact = (text, key) => (key ? String(text).split(key).join("[key hidden]") : String(text));

export function extractText(data) {
  const steps = Array.isArray(data?.steps) ? data.steps : [];
  const parts = [];
  for (const step of steps) {
    if (step?.type !== "model_output" || !Array.isArray(step.content)) continue;
    for (const block of step.content) if (block?.type === "text" && typeof block.text === "string") parts.push(block.text);
  }
  return parts.join("\n").trim();
}

export function friendlyError(status) {
  if (status === 400) return ["bad-request", "Google rejected the request. Check the key and the model name."];
  if (status === 401 || status === 403) return ["auth", "Google did not accept this key. Create a new one in AI Studio."];
  if (status === 404) return ["model", "That model name was not found. Open Connect key and check the model."];
  if (status === 429) return ["rate", "You hit the free rate limit. Wait a minute and try again."];
  if (status >= 500) return ["server", "Google's service had a problem. Try again in a moment."];
  return ["other", `Google returned an error (${status}).`];
}

export async function ask({ key, model, input, system, fetchImpl = globalThis.fetch, timeoutMs = 45000 }) {
  if (!key) throw new GeminiError("no-key", "Connect your Gemini key first.");
  if (!input || !input.trim()) throw new GeminiError("empty", "Write something first.");
  if (input.length > MAX_INPUT) throw new GeminiError("too-long", `That is longer than ${MAX_INPUT} characters.`);

  const body = { model: model || DEFAULT_MODEL, input, store: false };
  if (system) body.system_instruction = system;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const started = performance.now();
  let response;
  try {
    response = await fetchImpl(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify(body),
      signal: controller.signal,
      credentials: "omit",
      referrerPolicy: "no-referrer",
      cache: "no-store",
    });
  } catch (error) {
    if (error?.name === "AbortError") throw new GeminiError("timeout", "Gemini took too long. Try a shorter prompt.");
    throw new GeminiError("network", "Could not reach Google. Check your internet connection.");
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    const [kind, message] = friendlyError(response.status);
    throw new GeminiError(kind, redact(message, key));
  }
  let data;
  try { data = await response.json(); } catch { throw new GeminiError("other", "Google sent an answer this page could not read."); }
  const text = extractText(data);
  if (!text) throw new GeminiError("empty-answer", "Gemini returned no text. Try rephrasing.");
  return {
    text,
    ms: Math.round(performance.now() - started),
    usage: { input: data?.usage?.total_input_tokens ?? null, output: data?.usage?.total_output_tokens ?? null },
  };
}
