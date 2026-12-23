// OpenClaw's own instructions are 3,800 tokens long. A model as small as Qwen
// 0.8B gets lost in them: it reads files instead of answering, and needs 9 s
// more. It gets the workspace's AGENTS.md, the tools in one line each and the
// conversation, 660 tokens in all. See docs/desktop.md for the comparison.
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { filler } from "./ollama.js";
import { OWN, find, starting, values } from "./workflows.js";

const text = (description) => ({ type: "string", description });
const TOOLS = {
	exec: ["Run a shell command", { command: text("The command") }],
	read: ["Read a file", { path: text("The file") }],
	write: ["Write a file", { path: text("The file"), content: text("The new content") }],
	edit: ["Replace text in a file", { path: text("The file"), edits: { type: "array", items: { type: "object", required: ["oldText", "newText"], properties: { oldText: text("The old text"), newText: text("The new text") } } } }],
};
const short = (tool) => {
	const [description, properties] = TOOLS[tool.name];
	return { ...tool, description, parameters: { type: "object", required: Object.keys(properties), properties } };
};

// OpenClaw's notes to the model, and the time and the sender it writes before each question
const NOTE = /^OpenClaw runtime context:/, TIME = /^\[\w{3} \d{4}-\d\d-\d\d \d\d:\d\d [^\]]+\] (Conversation info: \S+\n```json\n.*?\n```\n\n)?/s;
const plain = (message) => {
	if (message.model === "gateway-injected") return null; // Elf's greeting (hello.md) is for the visitor
	if (message.role !== "user") return message;
	if (typeof message.content === "string") return NOTE.test(message.content) ? null : { ...message, content: message.content.replace(TIME, "") };
	const content = message.content.filter((part) => part.type !== "text" || !NOTE.test(part.text)).map((part) => (part.type === "text" ? { ...part, text: part.text.replace(TIME, "") } : part));
	return content.length ? { ...message, content } : null;
};

// Lobster runs workflows: files that end in .lobster. A workflow can stop and ask the user for a yes or no.
// Qwen 0.8B is not good enough for this: it misspells file names, starts a workflow that fails 20 times and
// says that all is done when the workflow has asked a question or has failed. So workflows.js finds the file and
// its values, its words go to the user as they are, and a yes or no goes straight back to it.
// It may take 30 minutes: Lobster's own limit of 20 s is too short on an emulated CPU, and a training takes longer.
const HOME = join(homedir(), ".openclaw");
const YES = /^\W*(yes|yeah|yep|ok|okay|sure|approved?|go ahead|do it|send it|please do|ja)\b(?!.*\b(not|don't|wait|later|but|nicht)\b)/i;
const NO = /^\W*(no|nope|stop|cancel|reject|don't|do not|nein)\b/i;
const words = ({ content }) => (typeof content === "string" ? content : content.map((part) => part.text ?? "").join("\n"));
const outcome = (result) => {
	try { return JSON.parse(words(result)); } catch { return {}; } // no workflow yet, or an error message
};
async function workflow(messages, fill, shipped) { // what to answer without Qwen, or the conversation for Qwen
	const last = (role) => messages.findLastIndex((message) => message.role === role && (role === "user" || message.toolName === "lobster"));
	const at = last("toolResult"), user = last("user"), said = user < 0 ? "" : words(messages[user]), { output, status, requiresApproval: asks, requiresInput, error } = outcome(messages[at]);
	const text = (text) => ({ type: "text", text }), say = (words) => ({ reply: [text(words)] }), call = (args, first) => ({ reply: [...(first ? [text(first)] : []), { type: "toolCall", id: `lobster-${Date.now()}`, name: "lobster", arguments: { ...args, timeoutMs: 1_800_000 } }] });
	if (user < at) { // it has just run
		if (asks) return say(`**${asks.prompt}** Please answer yes or no.`);
		if (requiresInput) return say(`The workflow asks: **${requiresInput.prompt}** I can only pass on a yes or no. Please run this workflow in the Terminal, with "lobster run" and its file name.`);
		if (status === "cancelled") return say("I have cancelled the workflow.");
		if (!output) return say(`The workflow failed: ${error ?? words(messages[at])}`);
		return say(`The workflow is done. ${output.length ? `It says:\n\n${output.map((line) => (typeof line === "string" ? line.trim() : JSON.stringify(line))).join("\n")}` : ""}`.trim());
	}
	const pipeline = find(said, shipped);
	if (pipeline) { const args = await values(pipeline, said, fill); return call({ action: "run", pipeline, ...(Object.keys(args).length && { argsJson: JSON.stringify(args) }) }, starting(pipeline)); }
	if (!asks) return { messages };
	if (YES.test(said) || NO.test(said)) return call({ action: "resume", approvalId: asks.approvalId, approve: YES.test(said) });
	return { messages: messages.with(at, { ...messages[at], content: [{ type: "text", text: `The workflow waits for an answer to this question: ${asks.prompt}` }] }) };
}
async function* events(message) { // the same events as from a model
	yield { type: "start", partial: message };
	for (const [contentIndex, part] of message.content.entries()) {
		const event = { contentIndex, partial: message }, call = part.type === "toolCall";
		yield { type: call ? "toolcall_start" : "text_start", ...event };
		yield { type: call ? "toolcall_delta" : "text_delta", delta: call ? JSON.stringify(part.arguments) : part.text, ...event };
		yield call ? { type: "toolcall_end", toolCall: part, ...event } : { type: "text_end", content: part.text, ...event };
	}
	yield { type: "done", reason: message.stopReason, message };
}
function answer(model, content) {
	const none = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
	const message = { role: "assistant", content, api: model.api, provider: model.provider, model: model.id, usage: { ...none, totalTokens: 0, cost: { ...none, total: 0 } }, stopReason: content.at(-1).type === "toolCall" ? "toolUse" : "stop", timestamp: Date.now() };
	return { result: async () => message, [Symbol.asyncIterator]: () => events(message) };
}
export default {
	id: "desktop",
	name: "Desktop",
	register(api) {
		api.registerProvider({
			id: "desktop",
			label: "This desktop",
			auth: [],
			wrapStreamFn: ({ streamFn, agentId }) => streamFn && (async (model, context, options) => {
				// Ollama turns Qwen's thinking on unless told: it then often ends without an answer
				const onPayload = async (payload, ...rest) => ({ ...((await options?.onPayload?.(payload, ...rest)) ?? payload), reasoning_effort: "none" });
				if (!context.tools?.length) return streamFn(model, context, { ...options, onPayload }); // a summary or a title: OpenClaw's own words
				const conversation = context.messages.map(plain).filter(Boolean), lobster = context.tools.some((tool) => tool.name === "lobster");
				const { reply, messages } = lobster ? await workflow(conversation, filler(model, options?.signal), api.pluginConfig.workflows) : { messages: conversation };
				if (reply) return answer(model, reply);
				const systemPrompt = readFileSync(join(agentId === "grinch" ? join(HOME, "grinch") : OWN, "AGENTS.md"), "utf8").trim(), tools = context.tools.filter((tool) => tool.name in TOOLS).map(short);
				return streamFn(model, { ...context, systemPrompt, messages, tools }, { ...options, temperature: 0, onPayload });
			}),
		});
	},
};
