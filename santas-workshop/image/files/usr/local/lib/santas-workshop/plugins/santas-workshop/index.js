// OpenClaw's own instructions are 3,800 tokens long. A model as small as Qwen
// 0.8B gets lost in them: it reads files instead of answering, and needs 9 s
// more. It gets the conversation, and before it the workspace's SOUL.md for a
// talk, or its AGENTS.md and the tools in one line each for a command or a file:
// 230 or 720 tokens in all. See docs/openclaw.md for the comparison.
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { commandOf } from "./command.js";
import { filler } from "./ollama.js";
import { SANTA, isTask, soul } from "./soul.js";
import { OWN, find, starting, toolOf, toolsOf, values } from "./workflows.js";

const text = (description) => ({ type: "string", description });
const TOOLS = {
	exec: ["Run a shell command, for example to list a folder or delete a file", { command: text("The command") }],
	read: ["Read a file, not a folder", { path: text("The file") }],
	write: ["Create a file with this text", { path: text("The file"), content: text("The text") }],
	edit: ["Replace text in a file", { path: text("The file"), edits: { type: "array", items: { type: "object", required: ["oldText", "newText"], properties: { oldText: text("The old text"), newText: text("The new text") } } } }],
};
const short = (tool) => {
	const [description, properties] = TOOLS[tool.name];
	return { ...tool, description, parameters: { type: "object", required: Object.keys(properties), properties } };
};

// Qwen copies the wording of its earlier answers. After one "The command was executed successfully" it says that to every
// command and leaves out what it printed. So it tells a result with only the request in sight, and picks a tool with one
// earlier turn: enough for "now read it".
const view = (messages) => {
	const at = messages.findLastIndex(({ role }) => role === "user"), before = messages.slice(0, at).findLastIndex(({ role }) => role === "user");
	return messages.slice(messages.at(-1).role === "toolResult" || before < 0 ? Math.max(at, 0) : before);
};

// In a talk Qwen gets the whole chat. The words "I am starting the workflow model-train" come from this file, and Qwen copied them:
// it answered a sum with "I am starting the workflow math-addition". So they are left out.
const quiet = (message) => (message.role === "assistant" && message.content.some?.(({ type }) => type === "toolCall") ? { ...message, content: message.content.filter(({ type }) => type !== "text") } : message);

// Qwen follows an example, not a description: without a command earlier in the chat it said "I cannot write files" to half of
// the requests, most of all after a talk. So each request for a tool has this one before it. An example that writes a file
// is no good: "delete the file" then writes into it.
const example = (model) => [
	{ role: "user", content: "Run the command uname -m", timestamp: Date.now() },
	spoken(model, [{ type: "toolCall", id: "example-1", name: "exec", arguments: { command: "uname -m" } }]),
	{ role: "toolResult", toolCallId: "example-1", toolName: "exec", content: [{ type: "text", text: "aarch64" }], isError: false, timestamp: Date.now() },
	spoken(model, [{ type: "text", text: "aarch64" }]),
];

// When a tool refuses, Qwen makes the same call again. OpenClaw stops it after 20 times: two minutes, and no answer. So when it
// makes the same call a second time, or has made five for one request, it gets no more tools and tells what the last one answered.
const stuck = (messages) => {
	const calls = messages.slice(messages.findLastIndex(({ role }) => role === "user")).flatMap(({ role, content }) => (role === "assistant" && typeof content !== "string" ? content.filter(({ type }) => type === "toolCall") : [])).map(({ name, arguments: args }) => JSON.stringify([name, args]));
	return calls.length > 4 || calls.indexOf(calls.at(-1)) < calls.length - 1;
};

// OpenClaw's notes to the model, and the time and the sender it writes before each question
const NOTE = /^OpenClaw runtime context:/, TIME = /^\[\w{3} \d{4}-\d\d-\d\d \d\d:\d\d [^\]]+\] (Conversation info: \S+\n```json\n.*?\n```\n\n)?/s;
const plain = (message) => {
	if (message.model === "gateway-injected") return null; // the greetings (hello/) are for the visitor
	if (message.role !== "user") return message;
	if (typeof message.content === "string") return NOTE.test(message.content) ? null : { ...message, content: message.content.replace(TIME, "") };
	const content = message.content.filter((part) => part.type !== "text" || !NOTE.test(part.text)).map((part) => (part.type === "text" ? { ...part, text: part.text.replace(TIME, "") } : part));
	return content.length ? { ...message, content } : null;
};

// Lobster runs workflows: files that end in .lobster. A workflow can stop and ask the user for a yes or no.
// Qwen 0.8B is not good enough for this: it misspells file names, starts a workflow that fails 20 times and
// says that all is done when the workflow has asked a question or has failed. So workflows.js finds the file and
// its values, its words go to the user as they are, and a yes or no goes straight back to it.
// Santa's workflows are tools of their own (the plugin santa); the tool lobster runs the user's files and goes on after a question.
// It may take 30 minutes: Lobster's own limit of 20 s is too short on an emulated CPU, and a training takes longer.
const HOME = join(homedir(), ".openclaw");
const YES = /^\W*(yes|yeah|yep|ok|okay|sure|approved?|go ahead|do it|send it|please do|ja)\b(?!.*\b(not|don't|wait|later|but|nicht)\b)/i;
const NO = /^\W*(no|nope|stop|cancel|reject|don't|do not|nein)\b/i;
const words = ({ content }) => (typeof content === "string" ? content : content.map((part) => part.text ?? "").join("\n"));
const outcome = (result) => {
	try { return JSON.parse(words(result)); } catch { return {}; } // no workflow yet, or an error message
};
async function workflow(messages, fill, shipped, own) { // what to answer without Qwen, or the conversation for Qwen
	const last = (role) => messages.findLastIndex((message) => message.role === role && (role === "user" || message.toolName === "lobster" || own.includes(message.toolName)));
	const at = last("toolResult"), user = last("user"), said = user < 0 ? "" : words(messages[user]), { output, status, requiresApproval: asks, requiresInput, error } = outcome(messages[at]);
	const text = (text) => ({ type: "text", text }), say = (words) => ({ reply: [text(words)] }), use = (name, args, first) => ({ reply: [...(first ? [text(first)] : []), { type: "toolCall", id: `${name}-${Date.now()}`, name, arguments: args }] }), call = (args, first) => use("lobster", { ...args, timeoutMs: 1_800_000 }, first);
	if (user < at) { // it has just run
		if (asks) return say(`**${asks.prompt}** Please answer yes or no.`);
		if (requiresInput) return say(`The workflow asks: **${requiresInput.prompt}** I can only pass on a yes or no. Please run this workflow in the Terminal, with "lobster run" and its file name.`);
		if (status === "cancelled") return say("I have cancelled the workflow.");
		if (!output) return say(`The workflow failed: ${error ?? words(messages[at])}`);
		return say(`The workflow is done. ${output.length ? `It says:\n\n${output.map((line) => (typeof line === "string" ? line.trim() : JSON.stringify(line))).join("\n")}` : ""}`.trim());
	}
	const pipeline = find(said, shipped);
	if (pipeline) { const args = await values(pipeline, said, fill), tool = toolOf(pipeline, shipped); return tool ? use(tool, args, starting(pipeline)) : call({ action: "run", pipeline, ...(Object.keys(args).length && { argsJson: JSON.stringify(args) }) }, starting(pipeline)); }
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
function spoken(model, content) {
	const none = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
	return { role: "assistant", content, api: model.api, provider: model.provider, model: model.id, usage: { ...none, totalTokens: 0, cost: { ...none, total: 0 } }, stopReason: content.at(-1).type === "toolCall" ? "toolUse" : "stop", timestamp: Date.now() };
}
function answer(model, content) {
	const message = spoken(model, content);
	return { result: async () => message, [Symbol.asyncIterator]: () => events(message) };
}
export default {
	id: "santas-workshop",
	name: "Santa's Workshop",
	register(api) {
		api.registerProvider({
			id: "santas-workshop",
			label: "Santa's Workshop",
			auth: [],
			wrapStreamFn: ({ streamFn, agentId }) => streamFn && (async (model, context, options) => {
				// Ollama turns Qwen's thinking on unless told: it then often ends without an answer
				const onPayload = async (payload, ...rest) => ({ ...((await options?.onPayload?.(payload, ...rest)) ?? payload), reasoning_effort: "none" });
				if (!context.tools?.length) return streamFn(model, context, { ...options, onPayload }); // a summary or a title: OpenClaw's own words
				const conversation = context.messages.map(plain).filter(Boolean), lobster = context.tools.some((tool) => tool.name === "lobster"), { workflows } = api.pluginConfig;
				const { reply, messages } = lobster ? await workflow(conversation, filler({ ...model, id: "qwen" }, options?.signal), workflows, toolsOf(workflows)) : { messages: conversation };
				if (reply) return answer(model, reply);
				const last = messages.at(-1), command = model.id !== "santa" && last?.role === "user" && commandOf(words(last));
				if (command) return answer(model, [{ type: "toolCall", id: `exec-${Date.now()}`, name: "exec", arguments: { command } }]);
				const folder = agentId === "grinch" ? join(HOME, "grinch") : OWN, asked = messages.filter(({ role }) => role === "user").map(words), settings = { ...options, temperature: 0, onPayload };
				if (model.id === "santa" || !isTask(asked.at(-1) ?? "", asked.at(-2))) {
					const { who, turns } = model.id === "santa" ? SANTA : soul(join(folder, "SOUL.md"));
					const first = turns.flatMap(([question, reply]) => [{ role: "user", content: question, timestamp: Date.now() }, spoken(model, [{ type: "text", text: reply }])]);
					return streamFn(model, { ...context, systemPrompt: who, messages: [...first, ...messages.map(quiet)], tools: [] }, settings);
				}
				const rules = readFileSync(join(folder, "AGENTS.md"), "utf8").trim();
				if (last?.role === "toolResult" && commandOf(asked.at(-1) ?? "")) // the command asked for has run: only the answer is left to write, without tools
					return streamFn(model, { ...context, systemPrompt: `${rules.split("\n")[0]}\nThe command has run. Your answer is what it printed, word for word.`, messages: [...example(model), ...view(messages)], tools: [] }, settings);
				if (last?.role === "toolResult" && stuck(messages))
					return streamFn(model, { ...context, systemPrompt: `${rules.split("\n")[0]}\nYour tool has run. Say in one sentence what it answered.`, messages: [messages.findLast(({ role }) => role === "user"), ...messages.slice(-2)], tools: [] }, settings);
				const systemPrompt = rules, tools = context.tools.filter((tool) => tool.name in TOOLS).map(short);
				return streamFn(model, { ...context, systemPrompt, messages: [...example(model), ...view(messages)], tools }, settings);
			}),
		});
	},
};
