# Security

## What this site does and does not do

- The page is static. The only server code is the Worker in `worker/`, which exists to keep the owner's Gemini key out of the browser. There is no database, login or analytics.
- The owner's key lives only in the Worker secret `GEMINI_API_KEY`. The Worker accepts only requests from this site's origin, limits input and output size, uses a fixed model, rate-limits each visitor and the whole site, blocks prompts that contain secrets or personal numbers, forwards no Google error text, and does not log prompts or answers.
- Optional own keys stay in the visitor's browser and are sent only to `generativelanguage.googleapis.com` in the `x-goog-api-key` header, never in a URL.
- The Content-Security-Policy in `index.html` blocks inline scripts and styles and any network call except to the Worker and Google's Gemini API.
- Text from the model is rendered with DOM nodes and `textContent`. HTML in an answer is shown as plain text.
- Google's free tier may use prompts to improve its products and people may review them. The site tells visitors to use made-up text only.

## Rules for this repository

- Personal project. Made-up sample text only. No employer or client code, data, names, screens or tools.
- No secrets in git. A pre-commit hook (`sh scripts/install-hooks.sh`) and GitHub push protection block keys, tokens and `.env` files. Keep employer or client names in `~/.config/ai-for-it/denylist.txt`, outside the repository, and the hook blocks them too.

## If the demo key leaks or is abused

1. Delete the key at https://aistudio.google.com/api-keys and create a new one.
2. Run `npx wrangler secret put GEMINI_API_KEY` in `worker/` with the new key, or lower `DAILY_LIMIT` in `worker/wrangler.toml` and run `npx wrangler deploy`.
3. Keep billing off on the key's Google project.

## Reporting a problem

Open a private security advisory (Security tab, "Report a vulnerability").
