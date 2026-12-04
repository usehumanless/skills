---
name: humanless-verification
description: Give an AI agent the user's own verified identity (email inbox and TOTP authenticator) to complete sign-up, login, email OTP, magic-link and TOTP/2FA steps on apps the user owns or is authorized to test, with a push-based wait for the code. Use when writing or running Playwright, Cypress or other E2E tests, or when driving a browser through a verification step ("check your email", "enter the 6-digit code", "click the magic link", "set up 2FA") in the user's own app or on localhost. Do not use it to create accounts in bulk, impersonate anyone else, or get around a platform's limits or verification.
license: MIT
metadata:
  homepage: https://usehumanless.com
  docs: https://usehumanless.com/llms.txt
  mcp: https://api.usehumanless.com/mcp
---

# Humanless: your agent's identity, owned by you

Humanless gives a test or an agent a disposable identity (an email inbox and/or a TOTP secret) and a push-based wait that returns the parsed OTP code or magic link as soon as the message arrives. REST API: `https://api.usehumanless.com`. Remote MCP server: `https://api.usehumanless.com/mcp`.

## Use policy (check this first)

Every Humanless identity belongs to a human or company (the owner) and your agent acts on the owner's behalf. Today, use it only for:

- applications the owner owns or is authorized to test (their own app, `localhost`, staging, a client's app with permission).

Use on the owner's other accounts (for example logging into services they already use) arrives with owner verification and updated terms; until then, decline it.

**Refuse and explain** if asked to: create accounts in bulk or create extra or fake accounts on a service; sign up as, or impersonate, anyone other than the owner; get around a platform's limits, bans, rate limits, fraud checks or verification; claim promotions or referral rewards the owner isn't entitled to; use an identity on third-party services today (that arrives with owner verification); or receive codes meant for someone else. Terms: https://usehumanless.com/terms

## Setup

1. The API key lives in the environment variable `HUMANLESS_API_KEY` (format `hl_live_...`). Never print it, commit it or paste it into code. Read it from the environment.
2. If it is not set, ask the user to create a key at https://api.usehumanless.com/app and add it to `.env` (and make sure `.env` is gitignored). Identities are paid from prepaid credits ($0.01 each, top-ups from $20, no subscription).
3. Pick an interface:
   - **You are driving a browser yourself** (Playwright MCP, Chrome, computer use): use the Humanless **MCP tools**. If they are not connected, use REST with curl.
   - **You are writing test code** that runs in CI: use the **TypeScript SDK** or plain `fetch` against the REST API. Do not call MCP from test code.

MCP connection (Claude Code):

```bash
claude mcp add --transport http humanless https://api.usehumanless.com/mcp \
  --header "Authorization: Bearer $HUMANLESS_API_KEY"
```

## The flow (follow these rules)

1. **Create** an identity: `channels: ["email"]`, `["totp"]` or `["email","totp"]`. One identity per test or task.
2. **Record `since`** as the current Unix time in milliseconds (`Date.now()`) **just before** you submit the form that sends the code.
3. **Submit** the form in the app with the identity's `email`.
4. **Wait** with that `since`. Do not `sleep` or write polling loops: the wait returns the moment the message lands. A timeout (REST `408 timeout`, MCP result "No message arrived") is normal: check the form was really submitted, then call wait again.
5. **Read the result**: `type` is `otp` (use `code`), `magic_link` (open `url`) or `raw` (nothing detected: read `raw_snippet` and `subject`). Use the right field, do not guess.
6. **TOTP**: enroll `totp_secret` (base32) in the app's 2FA setup, then read the current code. If `seconds_remaining` is 3 or less, wait for the next 30-second window and read it again before typing it.
7. **Delete** the identity when done, even if the test failed (`finally` block or `withIdentity`). Identities also expire on their own (1 hour by default, `ttl_seconds` up to 86400).

A second code to the same inbox (for example signup, then login) needs a **new** `since` taken just before the second trigger. Waiting again with the old `since` returns the first message again. Without `since`, each message is returned once, oldest first.

## MCP tools

| Tool | Arguments | Returns |
|---|---|---|
| `create_verification_identity` | `channels` (default `["email"]`), `ttl_seconds?`, `domain?` (omit) | `identity_id`, `email`, `phone`, `totp_secret`, `expires_at` |
| `wait_for_verification_code` | `identity_id`, `channel?` (`any`/`email`/`sms`), `timeout_seconds?` (default 30, max 60), `since_unix_ms?` | `OTP: <code>` and/or `Magic link: <url>`; `structuredContent.status` is `received` or `timeout` |
| `get_totp_code` | `identity_id` | `code`, `seconds_remaining` |
| `delete_verification_identity` | `identity_id` | `{ identity_id, status: "deleted" }` (safe to repeat) |
| `list_identities` | `include_ended?`, `limit?`, `cursor?` | identities this key can use; call it before creating a new one if your key was given identities |

Errors come back as tool results with `isError: true`; the text includes the code and the next action. Follow it.

If your key is an agent key scoped to specific identities, only the tools it may use are listed. An identity outside its list is `not_found`; a missing permission is `forbidden`. Don't retry `forbidden` with the same key: tell the user.

## REST with curl

```bash
H="Authorization: Bearer $HUMANLESS_API_KEY"
API=https://api.usehumanless.com

# 1. create
curl -s -X POST $API/v1/identities -H "$H" -H "Content-Type: application/json" \
  -d '{"channels":["email"]}'
# -> {"identity_id":"…","email":"hl-…@…","phone":null,"totp_secret":null,"status":"active",…}

# 2. take since just before you submit the form, 3. submit the form
SINCE=$(node -e 'console.log(Date.now())')

# 4. wait (long-poll up to 60 s; 408 {"error":{"code":"timeout"}} means call again)
curl -s "$API/v1/identities/$ID/wait?channel=email&timeout=60&since=$SINCE" -H "$H"
# -> {"type":"otp","code":"482913","url":null,"channel":"email","sender":"…","subject":"…","received_at":"…","raw_snippet":"…"}

# TOTP
curl -s $API/v1/identities/$ID/totp -H "$H"   # -> {"code":"123456","seconds_remaining":17}

# 7. delete (idempotent)
curl -s -X DELETE $API/v1/identities/$ID -H "$H"
```

## TypeScript SDK (test code)

The SDK is the zero-dependency `humanless` npm package (Node 18+, Deno, Bun, browsers). Add it as a dev dependency (or vendor the single file from https://usehumanless.com/sdk/humanless.ts and import `./humanless`):

```bash
npm i -D humanless
```

```ts
import { test, expect } from "@playwright/test";
import { Humanless, withIdentity } from "humanless";

const hl = new Humanless({ apiKey: process.env.HUMANLESS_API_KEY! });

test("email OTP sign-up", async ({ page }) => {
  await withIdentity(hl, { channels: ["email"] }, async (id) => {
    await page.goto("http://localhost:3000/signup");
    await page.getByLabel("Email").fill(id.email!);
    const since = Date.now(); // just before the send
    await page.getByRole("button", { name: "Sign up" }).click();
    const { code } = await hl.waitForCode({ identityId: id.identity_id, since, timeout: 60 });
    await page.getByLabel("Code").fill(code);
    await expect(page.getByText("Welcome")).toBeVisible();
  }); // always deleted, even on failure
});
```

- `hl.waitForCode(...)` skips messages without a code; `hl.waitForLink(...)` returns `{ url }`; `hl.waitForMessage(...)` returns anything. They re-poll on 408 until `timeout` (seconds, default 60) and throw `HumanlessTimeoutError` after it.
- `hl.getTotp(id.identity_id)` returns `{ code, seconds_remaining }`.
- Errors throw `HumanlessError` with `.status`, `.code`, `.details`, `.retryAfterSeconds`.

More recipes (magic link, TOTP 2FA, Python, SSE) and every error code: [references/api.md](references/api.md).

## Errors and what to do

| Status | Code | Next action |
|---|---|---|
| 401 | `unauthorized` | `HUMANLESS_API_KEY` is missing or wrong. Ask the user for a key from https://api.usehumanless.com/app. |
| 402 | `credits_exhausted` | No credits left (and no plan). Do not retry. Ask the user to top up (from $20) or subscribe at `error.details.billing_url`. |
| 402 | `payment_required` | SMS needs a paid plan or credits. Use `["email"]` or `["totp"]`. |
| 408 | `timeout` | Not a failure. Confirm the form was submitted, then wait again. |
| 409 | `channel_not_enabled` | The identity lacks that channel. Use channel `any`, or create one that includes it. |
| 410 | `identity_ended` | Deleted or expired. Create a new identity. |
| 404 | `not_found` | Wrong `identity_id`, or it belongs to a different API key's account. |
| 429 | `rate_limited` | Wait `Retry-After` seconds, then retry. |
| 400 | `invalid_request` | Fix the arguments (the message names the field). |

## Pricing (so you can tell the user)

$0.01 per email/TOTP identity from prepaid credits (top-ups $20 to $5,000 in fixed amounts, one-off, no expiry while the account is active). No subscription. SMS numbers are coming soon. Full details: https://usehumanless.com/pricing.md
