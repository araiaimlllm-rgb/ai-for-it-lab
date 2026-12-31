# AI for IT Lab

Free, hands-on AI labs for IT people, by **ARAI AIML** (Telugu YouTube series *AI for IT*). Four labs run real Gemini on the visitor's own free key, side by side, so people learn by comparing.

| Lab | Video | What you do |
|---|---|---|
| Prompt Lab | Part 2 | Edit context, task and format for a developer, tester, analyst or manager example, and compare with a vague prompt |
| Instruction Lab | Part 4 | Write rules once, see answers with and without them, download `copilot-instructions.md` or `AGENTS.md` |
| Memory Lab | Part 5 | See what falls out of the context window, keep notes in your browser, ask with your best notes |
| Check Lab | Part 9 | List the claims in an AI answer to verify, and tick the checking habits |

Plus a saved 4-week plan and links to the videos and demo code. Telugu and English.

## Privacy and security

- Static site: no server, no account, no analytics.
- The visitor's API key stays in their browser (`sessionStorage`, or `localStorage` only if they tick "remember"). Requests go straight to `generativelanguage.googleapis.com`.
- Requests use `store: false`, so the interaction is not kept for later retrieval ([Google's data retention doc](https://aistudio.google.com/docs/interactions-overview)).
- A scanner (`assets/js/lib.js`, `detectSensitive`) blocks prompts that contain keys, tokens, private keys, card or social security numbers before anything is sent, and warns about emails and phone numbers.
- Model output is rendered with DOM nodes and `textContent`, never `innerHTML`.
- A strict Content-Security-Policy allows scripts and styles only from this site and network calls only to Google's Gemini API.
- Only made-up sample data is used. No employer or client material.

See [SECURITY.md](SECURITY.md).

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
assets/js/gemini.js   the Gemini call (key in a header, error messages never include the key)
assets/js/store.js    key, notes and plan storage
assets/js/render.js   safe renderer for model output
assets/js/labs/       the four labs
tests/                node:test unit tests
```

The Gemini model name defaults to the one in [Google's quickstart](https://aistudio.google.com/docs/get-started). Visitors can change it in "Connect Gemini key". Check Google's terms for the free tier before sending anything beyond made-up text.

License: MIT.
