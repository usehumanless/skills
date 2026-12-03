# Humanless skills and Claude Code plugin

Agent Skill and Claude Code plugin for [Humanless](https://usehumanless.com), the verification inbox API and remote MCP server for E2E tests and AI agents. With it, Claude Code, Cursor, Codex and other agents can test **your own app's** sign-up, login, email OTP, magic-link and TOTP 2FA flows: create a disposable inbox, submit the form, and get the parsed code or link back the moment it arrives. No sleep loops.

> **Use policy.** Only for apps you own or are authorized to test (QA, E2E suites, agents working on your own product). Not for creating accounts on, or getting past verification on, third-party services. [Terms](https://usehumanless.com/terms).

## Install

You need an API key (`hl_live_...`) from https://api.usehumanless.com/app. Identities are paid from prepaid credits ($0.01 each, top-ups from $20) or covered by a Builder/Pro plan. Put the key in your environment:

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

Other clients: https://usehumanless.com/docs/mcp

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
- REST API: https://usehumanless.com/docs/api
- MCP server: https://usehumanless.com/docs/mcp
- Pricing: https://usehumanless.com/pricing.md
- TypeScript SDK, CLI and Playwright fixture: https://github.com/usehumanless/humanless-js (`npm i -D humanless`)
- Python SDK: https://github.com/usehumanless/humanless-python (`pip install humanless`)
- MCP server listing: https://github.com/usehumanless/mcp

MIT licensed. Suggested GitHub topics: `agent-skills`, `claude-code-plugin`, `mcp`, `e2e-testing`, `playwright`, `otp`, `2fa`, `totp`, `magic-link`, `email-testing`.
