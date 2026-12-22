# Humanless API reference for agents

Full docs: https://usehumanless.com/docs/api.md · Everything in one file: https://usehumanless.com/llms-full.txt

Only use these with accounts the user owns or is authorized to use, including test accounts in the user's own apps.

## Endpoints

Base URL `https://api.usehumanless.com`. Every request needs `Authorization: Bearer $HUMANLESS_API_KEY`. Errors are JSON: `{ "error": { "code", "message", "details?" } }`.

| Method and path | Body / query | Response |
|---|---|---|
| `POST /v1/identities` | `{ "channels": ["email"\|"sms"\|"totp", …] (1 to 3, default ["email"]), "ttl_seconds"?: int (default 3600, max 86400), "domain"?: string }` | `201` Identity |
| `GET /v1/identities/:id` | | Identity |
| `GET /v1/identities/:id/wait` | `channel=any\|email\|sms` (default `any`), `timeout=0..60` seconds (default 30), `since=<unix ms>` | `200` Message, or `408 timeout` |
| `GET /v1/identities/:id/totp` | | `{ "code": "123456", "seconds_remaining": 17 }` |
| `DELETE /v1/identities/:id` | | `{ "identity_id", "status": "deleted" }` (idempotent) |

Identity: `{ identity_id, channels, email, phone, totp_secret, status: "active"|"deleted"|"expired", expires_at, created_at, ended_at }`

Message: `{ type: "otp"|"magic_link"|"raw", code, url, channel: "email"|"sms", sender, subject, received_at, raw_snippet }`

### Wait semantics

- Without `since`: returns the oldest message not yet returned, and marks it returned. Each message is handed out once.
- With `since`: returns the oldest message received at or after `since`, whether or not it was already returned. Take `since = Date.now()` just before triggering the send. That makes the wait race-free (a message that arrived before you started waiting is still found) and repeatable. Use a new `since` for every new trigger.
- `Accept: text/event-stream` turns the wait into Server-Sent Events: one `message` event (JSON Message), or a `timeout` event, or an `error` event. A `: ping` comment is sent every 15 s.
- Every response carries `X-RateLimit-Limit` and `X-RateLimit-Remaining`.

## Recipes

### Magic link (Playwright + SDK)

```ts
await withIdentity(hl, { channels: ["email"] }, async (id) => {
  await page.goto("http://localhost:3000/login");
  await page.getByLabel("Email").fill(id.email!);
  const since = Date.now();
  await page.getByRole("button", { name: "Send magic link" }).click();
  const { url } = await hl.waitForLink({ identityId: id.identity_id, since });
  await page.goto(url);
});
```

### TOTP 2FA enrollment and login

```ts
await withIdentity(hl, { channels: ["email", "totp"] }, async (id) => {
  // In the app's 2FA setup, choose "enter key manually" and type id.totp_secret (base32).
  await page.getByLabel("Secret key").fill(id.totp_secret!);
  let t = await hl.getTotp(id.identity_id);
  if (t.seconds_remaining <= 3) {
    await new Promise((r) => setTimeout(r, (t.seconds_remaining + 1) * 1000)); // let the window roll over
    t = await hl.getTotp(id.identity_id);
  }
  await page.getByLabel("Authenticator code").fill(t.code);
});
```

If the app only shows a QR code, the otpauth URI secret is the same `totp_secret`; most apps also offer a "can't scan?" text key.

### Python (plain HTTP)

There is also a Python package (`pip install humanless`, https://github.com/usehumanless/humanless-python). The recipe below needs only `requests`.

```python
import os, time, requests

API = "https://api.usehumanless.com"
H = {"Authorization": f"Bearer {os.environ['HUMANLESS_API_KEY']}"}

idn = requests.post(f"{API}/v1/identities", json={"channels": ["email"]}, headers=H).json()
try:
    since = int(time.time() * 1000)
    # ... submit your app's form with idn["email"] ...
    while True:
        r = requests.get(f"{API}/v1/identities/{idn['identity_id']}/wait",
                         params={"channel": "email", "timeout": 60, "since": since}, headers=H, timeout=70)
        if r.status_code == 408:
            continue  # no message yet; call again (add your own overall deadline)
        r.raise_for_status()
        msg = r.json()
        break
    print(msg["type"], msg["code"], msg["url"])
finally:
    requests.delete(f"{API}/v1/identities/{idn['identity_id']}", headers=H)
```

## All error codes

| Status | Code | Meaning and next action |
|---|---|---|
| 400 | `invalid_request` | A body or query field is invalid; the message names it. Fix and retry. |
| 400 | `invalid_json` | The body is not valid JSON. |
| 400 | `invalid_domain` | `domain` is not a verified domain on this account. Omit `domain`. |
| 401 | `unauthorized` | Missing, invalid or revoked key. Get one at https://app.usehumanless.com. |
| 402 | `credits_exhausted` | No free identities left this month (25 with a verified email) and credits can't pay $0.06 for another identity. Nothing was created. Do not retry; the account owner tops up at `error.details.billing_url`. Existing identities keep working. |
| 402 | `email_quota_exceeded` | The plan's included emails are used up and credits can't pay for more. Mail keeps arriving; new identities are refused until a top-up or upgrade. |
| 402 | `payment_required` | SMS needs prepaid credits or a Builder/Pro plan. Ask the user to top up or upgrade (`error.details.billing_url`), or use `email` or `totp`. |
| 429 | `plan_limit` | The limit on identities active at once (free tier: 2). Delete finished identities, add credits or upgrade (`error.details.upgrade_url`). |
| 402 | `sms_quota_exceeded` | Included SMS used up and credits can't pay for more. Use `email`/`totp`; existing SMS identities keep receiving. |
| 404 | `not_found` | Unknown `identity_id` for this account. |
| 404 | `route_not_found` | No such API route. Check the path. |
| 408 | `timeout` | No matching message before the timeout. Normal: call wait again. |
| 409 | `channel_not_enabled` | The identity was not created with that channel (for example `totp` on an email-only identity). |
| 409 | `all_numbers_busy` | Every dedicated number is held by a live identity. Delete finished identities, then retry. |
| 410 | `identity_ended` | Deleted or expired. Create a new identity. |
| 429 | `rate_limited` | Per-key request limit or hourly identity limit hit. Wait `Retry-After` seconds. |
| 429 | `sms_limit_reached` | Daily SMS identity limit. Use email, or retry tomorrow. |
| 503 | `numbers_provisioning` | Numbers are being set up after an upgrade. Wait `Retry-After` seconds. |
| 503 | `phone_pool_exhausted` | No numbers free right now. Retry later or use email. |
| 503 | `email_domain_not_configured` | Server misconfiguration. Tell the user; retrying won't help. |
| 500 | `internal_error` | Unexpected server error. Retry once, then report. |

## Limits

| Plan | API requests per key per minute | Identities per account per hour |
|---|---|---|
| Free + pay as you go | 120 | 30 |
| Team | 600 | 300 |
| Scale | 1,800 | 1,000 |
