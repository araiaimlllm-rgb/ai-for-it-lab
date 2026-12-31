# Security

## What this site does and does not do

- It is a static page. There is no backend, database, login or analytics.
- API keys belong to the visitor. They are kept in the visitor's own browser storage and sent only to `generativelanguage.googleapis.com` in the `x-goog-api-key` header, never in a URL.
- The Content-Security-Policy in `index.html` blocks inline scripts, inline styles, and any network call except to Google's Gemini API.
- Text from the model is rendered with DOM nodes and `textContent`. HTML in an answer is shown as plain text.
- Error messages never contain the key.

## Rules for this repository

- Personal project. Made-up sample text only. No employer or client code, data, names, screens or tools.
- No secrets in git. A pre-commit hook (`sh scripts/install-hooks.sh`) and GitHub push protection block keys, tokens and `.env` files. Keep employer or client names in `~/.config/ai-for-it/denylist.txt`, outside the repository, and the hook blocks them too.

## If a key leaks

1. Delete the key at https://aistudio.google.com/api-keys and create a new one.
2. Remove it from any place it was pasted.

## Reporting a problem

Open a private security advisory (Security tab, "Report a vulnerability").
