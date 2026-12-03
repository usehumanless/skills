<!-- Paste this section into your repo's AGENTS.md (or CLAUDE.md / .cursor/rules) so coding agents test verification flows correctly. -->

## Testing sign-up, login and 2FA (Humanless)

This repo's E2E tests use Humanless (https://usehumanless.com/llms.txt) for email OTP, magic-link and TOTP steps. Only against this app (localhost, staging, preview), never third-party services.

- The key is `HUMANLESS_API_KEY` in `.env`. Never print or commit it.
- In test code use the `humanless` npm SDK (`npm i -D humanless`; `withIdentity`, `waitForCode`, `waitForLink`, `getTotp`). When driving a browser interactively, use the `humanless` MCP tools.
- Take `since = Date.now()` just before submitting the form that sends the code, and pass it to the wait.
- Never `sleep` or poll for emails. A wait timeout (`408` / "No message arrived") is normal: call it again.
- Check `message.type`: `otp` -> `code`, `magic_link` -> `url`, `raw` -> read `raw_snippet`.
- TOTP: if `seconds_remaining <= 3`, wait for the next window before typing the code.
- Always delete identities (`withIdentity` or a `finally` block).
