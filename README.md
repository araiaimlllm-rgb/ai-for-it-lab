# AI for IT Lab

Free, hands-on AI labs for IT people, by **ARAI AIML** (Telugu YouTube series *AI for IT*). Four labs run real Gemini on the visitor's own free key, side by side, so people learn by comparing.

| Lab | Video | What you do |
|---|---|---|
| Prompt Lab | Part 2 | Edit context, task and format for a developer, tester, analyst or manager example, and compare with a vague prompt |
| Instruction Lab | Part 4 | Write rules once, see answers with and without them, download `copilot-instructions.md` or `AGENTS.md` |
| Memory Lab | Part 5 | See what falls out of the context window, keep notes in your browser, ask with your best notes |
| Check Lab | Part 9 | List the claims in an AI answer to verify, and tick the checking habits |

Plus a saved 4-week plan and links to the videos and demo code. Telugu and English.

## How it works

Visitors press a button and real Gemini answers, with no key and no sign-up ("Free demo"). A small Cloudflare Worker in `worker/` holds the site owner's Gemini key as a secret and calls Google for them. Visitors can optionally use their own key instead, kept in their browser and sent only to Google.

## Privacy and security

- The owner's key is only in the Worker secret `GEMINI_API_KEY`. It is never in this repository or in the browser.
- The Worker accepts requests only from this site's origin, caps input length and output length, uses a fixed model, limits each visitor to 6 requests a minute and the whole site to 300 a day, never forwards Google's error text, and never logs prompts or answers.
- Prompts that contain keys, tokens, private keys, card or social security numbers are blocked in the browser and again in the Worker.
- Requests use `store: false`, so Google's API does not keep the interaction for later retrieval ([doc](https://aistudio.google.com/docs/interactions-overview)).
- **Google's free tier may use prompts to improve its products and people may review them** ([Gemini API terms](https://ai.google.dev/gemini-api/terms)). The site says so and asks for made-up text only. Keep billing off on the key's project so a runaway cannot cost money.
- Model output is rendered with DOM nodes and `textContent`, never `innerHTML`, under a strict Content-Security-Policy.
- Only made-up sample data. No employer or client material.

See [SECURITY.md](SECURITY.md).

## Deploy the demo Worker (owner only)

```
cd worker
npx wrangler login
npx wrangler kv namespace create DAILY      # put the id in wrangler.toml
npx wrangler secret put GEMINI_API_KEY      # paste the key at the prompt; never commit it
npx wrangler deploy
```

Then set `DEMO_URL` in `assets/js/config.js` and the same address in the `connect-src` of `index.html`.

## Run it

```
npm start          # python3 -m http.server 8080, then open http://localhost:8080
npm test           # unit tests (Node 20+)
```

No build step, no dependencies. Every push to `main` runs the tests and publishes to GitHub Pages.

## Structure

```
index.html            page, with the Content-Security-Policy
assets/css/styles.css design tokens, dark and light themes
assets/js/lib.js      pure helpers: prompt checklist, sensitive-text scanner, context window, note ranking
assets/js/gemini.js   the call with the visitor's own key (key in a header, errors never include it)
assets/js/demo.js     the call to the free demo Worker
worker/               the Cloudflare Worker that holds the owner's key (tests in tests/worker.test.mjs)
assets/js/store.js    key, notes and plan storage
assets/js/render.js   safe renderer for model output
assets/js/labs/       the four labs
tests/                node:test unit tests
```

The model defaults to `gemini-3.5-flash-lite` (fast; the quickstart's `gemini-helium` took about 47 seconds in a test). Visitors with their own key can change it in the key dialog. Check Google's terms for the free tier before sending anything beyond made-up text.

License: MIT.
