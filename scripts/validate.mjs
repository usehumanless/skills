#!/usr/bin/env node
// Validates the skills repo: JSON manifests, SKILL.md frontmatter, links between files, the use-policy line,
// and (when the app source is available) that MCP tool names and prices match the server code.
// Usage: node scripts/validate.mjs [--app ../../../humanless] [--site ../../../humanless-site/public]
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const arg = (name, def) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? resolve(process.argv[i + 1]) : def;
};
const APP = arg("--app", resolve(ROOT, "../../../humanless"));
const SITE = arg("--site", resolve(ROOT, "../../../humanless-site/public"));

let failures = 0;
let passes = 0;
const ok = (cond, msg) => {
  if (cond) passes++;
  else {
    failures++;
    console.error(`FAIL ${msg}`);
  }
};
const read = (p) => readFileSync(join(ROOT, p), "utf8");
const json = (p) => {
  try {
    return JSON.parse(read(p));
  } catch (e) {
    ok(false, `${p} is valid JSON (${e.message})`);
    return {};
  }
};

// ---- manifests ----
const plugin = json(".claude-plugin/plugin.json");
ok(/^[a-z0-9-]+$/.test(plugin.name ?? ""), "plugin.json name is kebab-case");
ok(/^\d+\.\d+\.\d+$/.test(plugin.version ?? ""), "plugin.json version is semver");
const market = json(".claude-plugin/marketplace.json");
ok(typeof market.name === "string" && market.owner?.name, "marketplace.json has name and owner");
const entry = (market.plugins ?? []).find((p) => p.name === plugin.name);
ok(entry && entry.source === "./", "marketplace lists the plugin with source ./");
ok(entry?.version === plugin.version, "marketplace version matches plugin.json");
const mcp = json(".mcp.json");
const srv = mcp.mcpServers?.humanless;
ok(srv?.type === "http" && srv?.url === "https://api.usehumanless.com/mcp", ".mcp.json points at the remote MCP server");
ok(srv?.headers?.Authorization === "Bearer ${HUMANLESS_API_KEY}", ".mcp.json uses ${HUMANLESS_API_KEY}, no literal key");

// ---- skills ----
const skillDirs = readdirSync(join(ROOT, "skills"), { withFileTypes: true }).filter((d) => d.isDirectory());
ok(skillDirs.length > 0, "at least one skill");
const skills = {};
for (const d of skillDirs) {
  const rel = `skills/${d.name}/SKILL.md`;
  const md = read(rel);
  skills[d.name] = md;
  const fm = /^---\n([\s\S]*?)\n---\n/.exec(md);
  ok(fm, `${rel} has YAML frontmatter`);
  const name = /^name:\s*(.+)$/m.exec(fm?.[1] ?? "")?.[1]?.trim();
  const desc = /^description:\s*(.+)$/m.exec(fm?.[1] ?? "")?.[1]?.trim() ?? "";
  ok(name === d.name, `${rel} name matches directory (${name})`);
  ok(/^[a-z0-9-]{1,64}$/.test(name ?? ""), `${rel} name is lowercase-hyphen, <= 64 chars`);
  ok(desc.length > 50 && desc.length <= 1024, `${rel} description is 50..1024 chars (${desc.length})`);
  ok(/owns? or (are |is )?authorized to (test|use)/i.test(desc), `${rel} description states the use policy`);
  ok(md.split("\n").length < 500, `${rel} is under 500 lines`);
  ok(/third-party/i.test(md) && /refuse/i.test(md), `${rel} tells the agent to refuse third-party use`);
  ok(!/hl_live_[A-Za-z0-9]{8,}/.test(md), `${rel} contains no real-looking key`);
  ok(!/not on npm/i.test(md), `${rel} does not claim the SDK is unpublished (humanless is on npm)`);
  for (const [, link] of md.matchAll(/\]\(((?!https?:)[^)#]+)\)/g)) {
    ok(existsSync(join(ROOT, "skills", d.name, link)), `${rel} relative link ${link} exists`);
  }
}

// ---- consistency with the app source (read-only) ----
const appFile = (p) => (existsSync(join(APP, p)) ? readFileSync(join(APP, p), "utf8") : null);
const server = appFile("src/mcp/server.ts");
const plans = appFile("src/billing/plans.ts");
const limitsTs = appFile("src/lib/limits.ts");
if (!server || !plans || !limitsTs) {
  console.log(`(skip) app source not found at ${APP}; skipping code-consistency checks`);
} else {
  const tools = [...server.matchAll(/registerTool\(\s*"([a-z_]+)"/g)].map((m) => m[1]);
  ok(tools.length >= 4, `found MCP tools in server.ts (${tools.join(", ")})`);
  const all = Object.values(skills).join("\n");
  for (const t of tools) ok(all.includes("`" + t + "`"), `skill documents MCP tool ${t}`);
  for (const m of all.matchAll(/`([a-z]+_[a-z_]+_(identity|code))`/g)) ok(tools.includes(m[1]), `skill tool ${m[1]} exists on the server`);
  const num = (re) => Number(re.exec(plans)?.[1]?.replace(/_/g, ""));
  const facts = {
    // Optional trial: env TRIAL_IDENTITIES, default in src/config.ts (0 = no trial at launch).
    trial: Number(/TRIAL_IDENTITIES:.*default\(([\d_]+)\)/.exec(appFile("src/config.ts") ?? "")?.[1]?.replace(/_/g, "") ?? NaN),
    identityCents: num(/IDENTITY_CENTS = ([\d_]+)/),
    minTopup: num(/MIN_TOPUP_USD = ([\d_]+)/),
    maxTopup: num(/MAX_TOPUP_USD = ([\d_]+)/),
  };
  // Plans: Starter is retired. Advertise Team / Scale and Builder / Pro SMS plans only while SMS_PLANS_ENABLED=true.
  const price = /PLAN_PRICE_USD[^=]*= \{ free: 0, starter: (\d+), team: (\d+), scale: (\d+), builder: (\d+), pro: (\d+) \}/.exec(plans);
  ok(price, "PLAN_PRICE_USD parsed");
  const main = skills["humanless-verification"] ?? "";
  ok(Number.isFinite(facts.trial), `TRIAL_IDENTITIES default parsed (${facts.trial})`);
  if (facts.trial > 0) ok(main.includes(`${facts.trial} free email/TOTP identities`) || main.includes(`${facts.trial} email/TOTP identities free`), `skill states trial = ${facts.trial}`);
  else ok(!/free trial/i.test(main), "no free trial advertised");
  const free = appFile("src/billing/freeTier.ts") ?? "";
  for (const [key, label] of [["FREE_IDENTITIES_PER_PERIOD", "email/TOTP identities a month"], ["FREE_ACTIVE_IDENTITIES", "active at once"], ["FREE_AUTHENTICATORS", "TOTP authenticators in total"]]) {
    const amount = new RegExp(key + " = ([0-9]+)").exec(free)?.[1];
    ok(!!amount && main.includes(amount + " " + label), "free tier matches " + key);
  }
  const cents = facts.identityCents;
  ok(main.includes(`$${(cents / 100).toFixed(2)} per email/TOTP identity`), `skill states $${(cents / 100).toFixed(2)}/identity`);
  const emailCents = num(/EMAIL_PER_1000_CENTS = ([\d_]+)/);
  ok(main.includes(`$${(emailCents / 100).toFixed(2)} per 1,000 emails`), `skill states $${(emailCents / 100).toFixed(2)} per 1,000 emails`);
  ok(main.includes(`$${facts.minTopup} to $${facts.maxTopup.toLocaleString("en-US")}`), `skill states top-ups $${facts.minTopup}..$${facts.maxTopup}`);
  if (price) {
    ok(!main.includes("Starter $"), "no retired Starter price");
    for (const [name, usd] of [["Team", price[2]], ["Scale", price[3]]]) ok(main.includes(`${name} $${usd}/month`), `skill states ${name} $${usd}/month`);
  }
  const smsPlans = /SMS_PLANS_ENABLED:[^\n]*/.test(appFile("src/config.ts") ?? "") ? process.env.SMS_PLANS_ENABLED === "true" : true;
  if (smsPlans) ok(price && main.includes(`Builder $${price[4]}/month`) && main.includes(`Pro $${price[5]}/month`), "skill states Builder/Pro prices");
  else ok(!/Builder|\bPro \$|\$199\b/.test(main), "SMS plans off: the skill offers no legacy Builder/Pro plan");
  const maxTtl = Number(/MAX_IDENTITY_TTL_SECONDS:.*default\(([\d_]+)\)/.exec(appFile("src/config.ts") ?? "")?.[1]?.replace(/_/g, ""));
  ok(main.includes(`up to ${maxTtl}`), `skill states max ttl ${maxTtl}`);
  const waitMax = /MCP_WAIT_MAX_TIMEOUT_S = (\d+)/.exec(server)?.[1];
  ok(main.includes(`max ${waitMax}`), `skill states MCP wait max ${waitMax}`);
  // every error code the skill names must exist somewhere in the app source
  const errSrc = [server, appFile("src/api/errors.ts"), appFile("src/services/identities.ts"), appFile("src/pool/phonePool.ts"), appFile("src/api/router.ts")].join("\n");
  const ref = existsSync(join(ROOT, "skills/humanless-verification/references/api.md")) ? read("skills/humanless-verification/references/api.md") : "";
  for (const m of (main + ref).matchAll(/\| \d{3} \| `([a-z_]+)` \|/g)) ok(errSrc.includes(`"${m[1]}"`), `error code ${m[1]} exists in app source`);
}

// ---- site copies stay in sync (when the site is present) ----
const siteSkill = join(SITE, ".well-known/skills/humanless-verification/SKILL.md");
if (existsSync(siteSkill)) {
  for (const [file, source] of [
    [siteSkill, "well-known-skills-humanless-verification-skill"],
    [join(SITE, "SKILL.md"), "skill"],
  ]) {
    const expected = skills["humanless-verification"]
      .replace("?via=skill)", "?via=" + source + ")")
      .replace("?via=gh-skills-demo.", "?via=" + source + "-demo.");
    ok(readFileSync(file, "utf8") === expected, file + " matches skill with site-specific attribution");
    const refFile = join(file, "..", "references", "api.md");
    ok(existsSync(refFile) && readFileSync(refFile, "utf8") === read("skills/humanless-verification/references/api.md"), refFile + " matches skill reference");
  }
  const appSdk = join(APP, "sdk/index.ts");
  if (existsSync(appSdk)) {
    // The download must work as one file, without a sibling webhook.js.
    const entry = readFileSync(appSdk, "utf8");
    const expected = entry.replace(/^export \{[^}]+\} from "\.\/webhook\.js";/m,
      () => readFileSync(join(APP, "sdk/webhook.ts"), "utf8"));
    ok(readFileSync(join(SITE, "sdk/humanless.ts"), "utf8") === expected, "site SDK matches the standalone app SDK");
  }
  const idx = JSON.parse(readFileSync(join(SITE, ".well-known/skills/index.json"), "utf8"));
  for (const s of idx.skills) for (const f of s.files) ok(existsSync(join(SITE, ".well-known/skills", s.name, f)), `site index file ${s.name}/${f} exists`);
} else {
  console.log(`(skip) site skill copies not found under ${SITE}`);
}

console.log(`${passes} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
