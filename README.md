# Humanless skills and Claude Code plugin

Test email verification in your own app with Claude Code, Cursor or Codex. [Humanless](https://usehumanless.com/?utm_source=gh-skills&utm_medium=readme) provides an inbox, a TOTP authenticator and tools for waiting on a code or link.

## See it work without signing up

From this repository, ask your coding agent to run the following with Node 20 or newer.

```sh
node scripts/demo.mjs
```

The demo creates a temporary Humanless sandbox inbox and checks for a sample email code. It never reads your live key or prints the code. It doesn’t send an SMS or touch a third-party account. [Try the browser demo instead](https://api.usehumanless.com/demo?via=gh-skills-demo).

> **Use policy.** Only for accounts you own or are authorized to use: logins you (or your organization or client) hold, and test accounts on apps you build. Not for creating accounts in bulk, signing in to accounts that aren't yours, or getting around a site's verification or fraud controls. [Terms](https://usehumanless.com/terms).

Dedicated US numbers support inbound SMS. Need two-way SMS? [Contact Humanless](mailto:hello@usehumanless.com) with the countries and monthly volume you need.

## Install

For your own app, [create a key](https://app.usehumanless.com/signup?utm_source=gh-skills&utm_medium=readme). Verified accounts include 25 free email or TOTP identities per month. [See limits and SMS pricing](https://usehumanless.com/pricing.md). Set the key in your local environment without pasting it into chat.

```bash
export HUMANLESS_API_KEY=hl_live_...
```

### Claude Code (plugin: skill + MCP server)

```
/plugin marketplace add usehumanless/skills
/plugin install humanless@humanless
```

The plugin's MCP server reads `HUMANLESS_API_KEY` from the environment Claude Code was started in.

### Any agent that reads skills (Claude Code, Cursor, Codex, OpenCode and others)

```bash
npx skills add usehumanless/skills
```

### MCP only

```bash
claude mcp add --transport http humanless https://api.usehumanless.com/mcp \
  --header "Authorization: Bearer $HUMANLESS_API_KEY"
```

Other clients: https://usehumanless.com/docs/mcp?utm_source=gh-skills&utm_medium=readme

### Tell your repo's agents

Paste [`snippets/AGENTS.md`](snippets/AGENTS.md) into your `AGENTS.md` or `CLAUDE.md`.

## What's inside

| Path | What it is |
|---|---|
| `skills/humanless-verification/SKILL.md` | The skill: the create, submit, wait, delete flow, MCP tools, curl and SDK recipes, error handling |
| `skills/humanless-verification/references/api.md` | Endpoint reference, wait semantics, magic-link/TOTP/Python recipes, every error code |
| `.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json` | Claude Code plugin and marketplace manifest |
| `.mcp.json` | Remote MCP server `https://api.usehumanless.com/mcp` with `Authorization: Bearer ${HUMANLESS_API_KEY}` |
| `snippets/AGENTS.md` | Rules to paste into your repo's agent instructions |
| `scripts/validate.mjs` | Checks manifests, skill frontmatter and (when the app source is present) that tool names and prices match the server |

## Links

- Docs for LLMs: https://usehumanless.com/llms.txt
- REST API: https://usehumanless.com/docs/api?utm_source=gh-skills&utm_medium=readme
- MCP server: https://usehumanless.com/docs/mcp?utm_source=gh-skills&utm_medium=readme
- Pricing: https://usehumanless.com/pricing.md
- TypeScript SDK, CLI and Playwright fixture: https://github.com/usehumanless/humanless-js (`npm i -D humanless`)
- Python SDK: https://github.com/usehumanless/humanless-python (`pip install humanless`)
- MCP server listing: https://github.com/usehumanless/mcp

MIT licensed. Suggested GitHub topics: `agent-skills`, `claude-code-plugin`, `mcp`, `e2e-testing`, `playwright`, `otp`, `2fa`, `totp`, `magic-link`, `email-testing`.
