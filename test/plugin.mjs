// Tests OpenClaw's plugin for Qwen (desktop/image/files/usr/local/lib/desktop/plugin): node test/plugin.mjs
// What goes to Lobster, what to the user and what to Qwen. No model is needed.
import assert from "node:assert/strict";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const files = new URL("../desktop/image/files/usr/local/lib/desktop/", import.meta.url), home = mkdtempSync(join(tmpdir(), "plugin-"));
process.env.HOME = home;
const workspace = join(home, ".openclaw/workspace");
mkdirSync(workspace, { recursive: true });
for (const name of ["AGENTS.md", "gift.lobster"]) copyFileSync(new URL(`workspace/${name}`, files), join(workspace, name));

const { default: plugin } = await import(new URL("plugin/index.js", files));
let provider, sent;
plugin.register({ registerProvider: (it) => (provider = it) });
const stream = provider.wrapStreamFn({ streamFn: (model, context) => ((sent = context), "Qwen") });
const tools = ["exec", "read", "write", "edit", "lobster"].map((name) => ({ name, description: "long", parameters: {} }));
const user = (text) => ({ role: "user", content: `[Wed 2026-12-23 07:52 GMT+1] ${text}` });
const result = (value) => ({ role: "toolResult", toolName: "lobster", content: [{ type: "text", text: JSON.stringify(value) }] });
const ask = async (...messages) => {
	const reply = stream({ id: "qwen" }, { messages, tools }, {});
	if (reply === "Qwen") return reply;
	const events = []; for await (const event of reply) events.push(event.type);
	const { content: [part], stopReason } = await reply.result();
	assert.deepEqual([events[0], events.at(-1), stopReason], ["start", "done", part.type === "text" ? "stop" : "toolUse"]);
	return part.text ?? part.arguments;
};

const timeoutMs = 600_000, run = (pipeline) => ({ action: "run", pipeline, timeoutMs });
for (const [said, expected] of [
	["run the workflow gift.lobster", run("gift.lobster")],
	["use lobster to run gift.lobster", run("gift.lobster")],
	["can you start /home/user/workshop/a-b.lobster, please?", run("/home/user/workshop/a-b.lobster")],
	["please run the Gift workflow", run("gift.lobster")],
	["kannst du den workflow gift.lobster starten?", run("gift.lobster")],
	["run the wish workflow", "Qwen"], // no such file
	["how do I run gift.lobster?", "Qwen"],
	["don't run gift.lobster", "Qwen"],
	["write a file gift.lobster with the text run", "Qwen"],
	["what is a workflow?", "Qwen"],
	["run the command uname -a", "Qwen"],
	["yes", "Qwen"], // nothing was asked
	['Conversation info: ⟦openclaw:ctx⟧\n```json\n{"sender":{"id":"x"}}\n```\n\nrun gift.lobster', run("gift.lobster")],
]) assert.deepEqual(await ask(user(said)), expected, said);

const question = [user("run gift.lobster"), result({ status: "needs_approval", output: [], requiresApproval: { prompt: "Send it?", approvalId: "d6" } })];
assert.equal(await ask(...question), "**Send it?** Please answer yes or no.");
for (const said of ["yes", "Yes, please send it", "ok", "sure, go ahead", "ja"]) assert.deepEqual(await ask(...question, user(said)), { action: "resume", approvalId: "d6", approve: true, timeoutMs }, said);
for (const said of ["no", "No, don't send it", "stop, not this one", "nein", "cancel it"]) assert.deepEqual(await ask(...question, user(said)), { action: "resume", approvalId: "d6", approve: false, timeoutMs }, said);
for (const said of ["wait", "maybe later", "yes but later", "ok wait", "who is Emma?", "name two animals"]) {
	assert.equal(await ask(...question, user(said)), "Qwen", said);
	assert.match(sent.messages[1].content[0].text, /waits for an answer.*Send it\?/);
	assert.deepEqual(sent.tools.map((tool) => tool.name), ["exec", "read", "write", "edit"]); // Qwen can't answer for the user
}
assert.deepEqual(await ask(...question, user("run gift.lobster")), run("gift.lobster"));

for (const [value, expected] of [
	[{ status: "ok", output: ["on the sleigh\n", { n: 2 }] }, 'The workflow is done. It says:\n\non the sleigh\n{"n":2}'],
	[{ status: "ok", output: [] }, "The workflow is done."],
	[{ status: "cancelled", output: [] }, "I have cancelled the workflow."],
	[{ status: "error", error: "no such file" }, "The workflow failed: no such file"],
]) assert.equal(await ask(user("run gift.lobster"), result(value)), expected);
assert.equal(await ask(...question, user("yes"), result({ status: "ok", output: [] }), user("yes")), "Qwen"); // answered once

rmSync(home, { recursive: true });
console.log("ok");
