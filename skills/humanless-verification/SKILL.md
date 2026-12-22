---
name: humanless-verification
description: "Get an AI agent past 2FA on accounts the user owns or is authorized to use, on any site, with the user's own identity (TOTP authenticator, email inbox, a dedicated SMS number or SMS forwarded from the user's number): login, email OTP, magic-link and TOTP/2FA steps, with a push-based wait for the code. Use when driving a browser through a verification step (\"check your email\", \"enter the 6-digit code\", \"click the magic link\", \"set up 2FA\") on the user's accounts, or when writing or running Playwright, Cypress or other E2E tests of the user's app or localhost. Do not use it to create accounts in bulk, impersonate anyone else, or get around a platform's limits or verification."
license: MIT
metadata:
  homepage: https://usehumanless.com
  docs: https://usehumanless.com/llms.txt
  mcp: https://api.usehumanless.com/mcp
---

# Humanless: your agent's identity, owned by you

Humanless gives a test or an agent a disposable identity (an email inbox and/or a TOTP secret) and a push-based wait that returns the parsed OTP code or magic link as soon as the message arrives. REST API: `https://api.usehumanless.com`. Remote MCP server: `https://api.usehumanless.com/mcp`.

## Use policy (check this first)

Every Humanless identity belongs to a human or company (the owner) and your agent acts on the owner's behalf. Use it only for:

- accounts the owner owns or is authorized to use, on any site (for example their AWS, Salesforce or Shopify account, a bank, payer or supplier portal, a SaaS tool, or an account a client has authorized them to use). The 2FA goes to the identity's authenticator, inbox or dedicated SMS number (channel `sms`, returned as `phone`), or SMS codes are forwarded from the owner's own phone (see /2fa-for-agents and docs/forwarding);
- testing sign-up, login and 2FA in apps the owner builds or is authorized to work on (`localhost`, staging, a client's app with permission).

Decline accounts the owner doesn't hold or isn't authorized to use.

**Refuse and explain** if asked to: create accounts in bulk or create extra or fake accounts on a service; sign up as, or impersonate, anyone other than the owner; get around a platform's limits, bans, rate limits, fraud checks or verification; claim promotions or referral rewards the owner isn't entitled to; use an identity on third-party accounts the owner doesn't hold or isn't authorized to use; or receive codes meant for someone else. Terms: https://usehumanless.com/terms

## Try the sandbox first

When the user asks for a demo, run `node scripts/demo.mjs` from the root of the Humanless skills repository if it is available. The script uses only a temporary inbox and reports success without revealing its key or code. For the hosted demo, use https://api.usehumanless.com/demo?via=gh-skills-demo. A sandbox key works only with Humanless demo resources.

## Setup

1. The API key lives in the environment variable `HUMANLESS_API_KEY` (format `hl_live_...`). Never print it, commit it or paste it into code. Read it from the environment.
2. If it is not set, ask the user to create a key at https://app.usehumanless.com and add it to `.env` (and make sure `.env` is gitignored). Accounts with a verified email get 25 free email/TOTP identities a month (2 active at once); past those, pay as you go costs $0.06 per identity and $0.75 per 1,000 emails from prepaid credits, or the account has a plan (see Pricing below). To try Humanless before the user has a key, mint a 1-hour demo sandbox key with `POST https://api.usehumanless.com/v1/sandbox/keys` (it only works with the demo app at https://api.usehumanless.com/demo?via=skill).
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
7. **Delete** the identity when done, even if the test failed (`finally` block or `withIdentity`). Identities also expire on their own (1 hour by default, `ttl_seconds` up to 86400). Exception: an identity for an account you will sign in to again should be persistent (`persistent: true`, or `persist_verification_identity`); enrolling an authenticator or passkey also makes it persistent. Persistent identities never expire, so don't delete them after a run.

A second code to the same inbox (for example signup, then login) needs a **new** `since` taken just before the second trigger. Waiting again with the old `since` returns the first message again. Without `since`, each message is returned once, oldest first.

## MCP tools

| Tool | Arguments | Returns |
|---|---|---|
| `create_verification_identity` | `channels` (default `["email"]`), `ttl_seconds?` or `persistent?`, `domain?` (omit) | `identity_id`, `email`, `phone`, `totp_secret`, `expires_at` |
| `wait_for_verification_code` | `identity_id`, `channel?` (`any`/`email`/`sms`), `timeout_seconds?` (default 30, max 60), `since_unix_ms?` | `OTP: <code>` and/or `Magic link: <url>`; `structuredContent.status` is `received` or `timeout` |
| `get_totp_code` | `identity_id` | `code`, `seconds_remaining` |
| `delete_verification_identity` | `identity_id` | `{ identity_id, status: "deleted" }` (safe to repeat) |
| `list_identities` | `include_ended?`, `limit?`, `cursor?` | identities this key can use; call it before creating a new one if your key was given identities |
| `enroll_authenticator` | `identity_id`, one of `otpauth_uri` / `secret` / `qr_image` (base64 PNG/JPEG), `issuer?`, `label?` | `authenticator_id` and the current code: type it to confirm the site's 2FA setup |
| `get_authenticator_code` | `identity_id`, `authenticator_id` or `issuer` | `code`, `seconds_remaining` (and `next_code` near the end of a window) |
| `list_authenticators` | `identity_id` | the identity's authenticators (never secrets) |
| `store_backup_codes` | `identity_id`, `authenticator_id`, `codes` | stores the recovery codes the site showed |
| `use_backup_code` | `identity_id`, `authenticator_id` | one unused backup code |
| `revoke_authenticator` | `identity_id`, `authenticator_id` | revokes it |

Use the authenticator tools when an account's 2FA already uses an authenticator app: enroll the site's QR code or setup key once, then call `get_authenticator_code` at every sign-in.

Errors come back as tool results with `isError: true`; the text includes the code and the next action. Follow it.

If your key is an agent key scoped to specific identities, only the tools it may use are listed. An identity outside its list is `not_found`; a missing permission is `forbidden`. Don't retry `forbidden` with the same key: tell the user.

### Sandbox and optional tools

- In a sandbox, `send_test_code` delivers a sample message to the demo identity. Read it with `wait_for_verification_code`. Never request a live account key for the sandbox.
- For an authorized account, `list_passkeys` lists enrolled passkeys. `use_passkey` authenticates with an existing passkey. Only use `register_passkey` or `delete_passkey` when the owner explicitly authorizes that change. A demo does not need either action.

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
| 401 | `unauthorized` | `HUMANLESS_API_KEY` is missing or wrong. Ask the user for a key from https://app.usehumanless.com. |
| 402 | `credits_exhausted` | No free identities left this month and no credits (and no plan). Do not retry: reuse an identity you have. Ask the user to top up (from $10) or subscribe at `error.details.billing_url`. |
| 402 | `email_quota_exceeded` | The plan's included emails are used up and credits can't pay for more. Existing identities keep receiving: reuse one, or ask the user to top up or upgrade. |
| 429 | `plan_limit` | The limit on identities active at once is reached (free tier: 2). Delete identities you have finished with, then retry; otherwise ask the user to add credits or upgrade (`error.details.upgrade_url`). |
| 402 | `payment_required` | SMS needs prepaid credits or a Builder/Pro plan. Ask the user to top up or upgrade at `error.details.billing_url`, or use `["email"]` or `["totp"]`. |
| 402 | `sms_quota_exceeded` | Included SMS used up and credits can't pay for more. Existing SMS identities keep receiving; ask the user to top up, or use `["email"]`/`["totp"]`. |
| 408 | `timeout` | Not a failure. Confirm the form was submitted, then wait again. |
| 409 | `channel_not_enabled` | The identity lacks that channel. Use channel `any`, or create one that includes it. |
| 410 | `identity_ended` | Deleted or expired. Create a new identity. |
| 404 | `not_found` | Wrong `identity_id`, or it belongs to a different API key's account. |
| 429 | `rate_limited` | Wait `Retry-After` seconds, then retry. |
| 400 | `invalid_request` | Fix the arguments (the message names the field). |

## Pricing (so you can tell the user)

- **Free:** 25 email/TOTP identities a month, 2 active at once, 3 TOTP authenticators in total, for accounts with a verified email.
- **Pay as you go:** past the free ones, $0.06 per email/TOTP identity (connected identities never expire; others last up to 24 hours) and $0.75 per 1,000 emails received, from prepaid credits (top-ups $10 to $5,000 in fixed amounts, one-off, no expiry while the account is active).
- **Team $59/month** ($49/month billed annually): 50 active at once, 50,000 emails/month, per-agent scoped keys, audit log, own email domain (set up with us).
- **Scale $169/month** ($139/month billed annually): 250 active at once, 250,000 emails/month, priority support.
- Emails past a plan's allowance cost $0.75 per 1,000 from credits. Enterprise from $5,000/year: hello@usehumanless.com.
- **SMS numbers:** dedicated receive-only US numbers, never shared between customers. From credits on any plan: $5 per number per 30 days + $0.10 per received SMS. Builder $49/month (1 number, 500 SMS) and Pro $199/month (5 numbers, 2,500 SMS), then $0.08 per SMS from credits. Some banks and fintech sites refuse VoIP-class numbers. Need two-way SMS? [Contact Humanless](mailto:hello@usehumanless.com) with the countries and monthly volume you need.

On a plan, delete identities as soon as a task is done: they count toward the active limit until deleted or expired. Full details: https://usehumanless.com/pricing.md
