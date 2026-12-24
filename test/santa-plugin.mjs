// Tests the OpenClaw plugin santa: its manifest, its tools, its skill, and that a tool really runs its workflow.
//   OPENCLAW_MODULES=…/package.json node test/santa-plugin.mjs      (no model is needed: model-chat is a stand-in that prints its words)
import assert from "node:assert/strict";
import { chmodSync, cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const from = new URL("../santas-workshop/image/files/usr/local/lib/santas-workshop/", import.meta.url), read = (name) => readFileSync(new URL(name, from), "utf8");
const manifest = JSON.parse(read("plugins/santa/openclaw.plugin.json")), gateway = JSON.parse(read("gateway.json")), { default: plugin } = await import(new URL("plugins/santa/index.js", from));
// the workflows run in ~/workshop; here in a folder of the test
const bin = mkdtempSync(join(tmpdir(), "santa-plugin-")); cpSync(new URL("plugins/santa", from), join(bin, "santa"), { recursive: true });
for (const name of readdirSync(join(bin, "santa/workflows"))) { const file = join(bin, "santa/workflows", name); writeFileSync(file, readFileSync(file, "utf8").replace("cwd: /home/user/workshop", `cwd: ${bin}`)); }
const made = {}; plugin.register({ rootDir: join(bin, "santa"), registerTool: (factory, { name }) => (made[name] = factory) });
assert.deepEqual(Object.keys(made).sort(), [...manifest.contracts.tools].sort(), "the manifest names every tool");
assert.equal(manifest.id, plugin.id); assert.ok(manifest.recommendedPrompts.length <= 3 && manifest.recommendedPrompts.every((words) => words.length <= 128));
for (const [name, factory] of Object.entries(made)) {
	assert.equal(factory({ sandboxed: true }), null, `${name}: not in a sandbox`);
	const tool = factory({}); assert.ok(tool.description && tool.parameters.type === "object", name);
}
const skill = read("plugins/santa/skills/santa-workshop/SKILL.md");
assert.match(skill, /^---\nname: santa-workshop\ndescription: "/);
assert.deepEqual([...new Set([...skill.matchAll(/^\|.*?\| `([a-z_]+)` \|/gm)].map(([, name]) => name))].sort(), Object.keys(made).sort(), "the skill explains every tool");
for (const [, name, words] of skill.matchAll(/^\|.*?\| `([a-z_]+)` \|(.*)\|$/gm)) for (const key of Object.keys(made[name]({}).parameters.properties)) assert.match(skill, new RegExp(`\`${key}\``), `${name}: ${key}`);
const { main, grinch } = gateway.agents.entries;
assert.deepEqual(main.skills, ["santa-workshop"]); assert.deepEqual(gateway.agents.defaults.skills, []); assert.equal(grinch.skills, undefined, "Grinch has no skill");
assert.ok(grinch.tools.deny.includes("santa") && grinch.tools.deny.includes("lobster"), "Grinch has none of the tools"); 
for (const folder of gateway.plugins.load.paths.filter((p) => p.startsWith("/usr/local/lib/santas-workshop/"))) { // OpenClaw loads a folder, and allows and sets up the id in it
	const { id } = JSON.parse(readFileSync(new URL(`../santas-workshop/image/files${folder}/openclaw.plugin.json`, import.meta.url)));
	assert.ok(folder.endsWith(`/${id}`) && gateway.plugins.allow.includes(id) && gateway.plugins.entries[id]?.enabled, `the plugin ${id} is in the folder of its name, allowed and on`);
}

const stand = join(bin, "model-chat"); writeFileSync(stand, '#!/bin/sh\nprintf "%s|" "$@"\n'); chmodSync(stand, 0o755);
process.env.PATH = `${bin}:${process.env.PATH}`; process.env.LOBSTER_STATE_DIR = join(bin, "state");
const run = (name, args) => made[name]({}).execute("1", args);
assert.deepEqual((await run("model_ask", { question: "What's \"$(id)\"?" })).details, { status: "ok", output: ['ask|santa|What\'s "$(id)"?|'] }, "the words arrive as they are");
const { details } = await run("send_gift", { child: "Tom", gift: "a red bike" });
assert.equal(details.status, "needs_approval"); assert.match(details.requiresApproval.prompt, /Tom/); assert.ok(details.requiresApproval.approvalId, "the tool lobster goes on with this id");
rmSync(bin, { recursive: true });
console.log(`ok: ${readdirSync(new URL("plugins/santa/workflows", from)).length} workflows, tools and rows in the skill`);
process.exit(0);
