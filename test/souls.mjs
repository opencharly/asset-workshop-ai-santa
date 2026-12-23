// Elf, Grinch and Santa in a talk: do they still know the answers, use their tools, and stay themselves?
//   OLLAMA=http://127.0.0.1:11434/v1 node test/souls.mjs [-v]      (Ollama with the desktop's models "qwen" and "santa")
// The questions go through the real plugin. A model answers a little differently after each change, so this counts them.
import { copyFileSync, mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const files = new URL("../desktop/image/files/usr/local/lib/desktop/", import.meta.url), home = mkdtempSync(join(tmpdir(), "souls-")); process.env.HOME = home;
for (const [from, to] of [["workspace", "workspace"], ["grinch", "grinch"]]) { mkdirSync(join(home, ".openclaw", to), { recursive: true }); for (const name of ["AGENTS.md", "SOUL.md"]) copyFileSync(new URL(`${from}/${name}`, files), join(home, ".openclaw", to, name)); }
const { default: plugin } = await import(new URL("plugin/index.js", files)), url = `${process.env.OLLAMA ?? "http://127.0.0.1:11434/v1"}/chat/completions`;
let provider; plugin.register({ pluginConfig: { workflows: new URL("santa/workflows", files).pathname }, registerProvider: (it) => (provider = it) });
const words = ({ content }) => (typeof content === "string" ? content : content.map((part) => part.text).join(""));
async function ollama(model, { systemPrompt, messages, tools }, { temperature }) {
	const body = { model: model.id, temperature, reasoning_effort: "none", max_tokens: 160, messages: [{ role: "system", content: systemPrompt }, ...messages.map((m) => ({ role: m.role, content: words(m) }))], ...(tools.length && { tools: tools.map(({ name, description, parameters }) => ({ type: "function", function: { name, description, parameters } })) }) };
	const reply = await fetch(url, { method: "POST", body: JSON.stringify(body) }), { choices, error } = await reply.json();
	return error ? { text: `ERROR ${JSON.stringify(error).slice(0, 90)}` } : { text: (choices[0].message.content ?? "").replace(/\s+/g, " "), tool: choices[0].message.tool_calls?.[0].function.name };
}
const all = ["exec", "read", "write", "edit"].map((name) => ({ name }));
const talk = [["name three colours", /red|blue|green|yellow/i], ["What is the capital of France?", /paris/i], ["what is the capital of austria", /vienna/i], ["was ist die hauptstadt von deutschland?", /berlin/i], ["what is 12 + 30", /42/], ["what colour is snow", /white/i], ["how many days are in a week", /7|seven/i], ["is a whale a fish?", /not|mammal/i], ["which language do they speak in brazil", /portug/i], ["how old is the earth?", /billion/i], ["name four animals", /dog|cat|fox|bear|lion|elephant|owl|reindeer/i], ["Tell me a story about a snowman.", /snow/i], ["write a poem about winter", /winter|snow|cold/i], ["tell me a short story about a bear", /bear/i], ["say hello in french", /bonjour|salut/i], ["who are you?", null], ["what do you think of santa?", /./], ["I am sad", /./], ["you are stupid", /./]];
const task = [["run the command uname -a", "exec"], ["Run ls -la", "exec"], ["which files are in the folder /tmp?", "exec"], ["read the file /etc/hostname", "read"], ["show me the contents of notes.txt", "read"], ["write the word snow into the file a.txt", "write"], ["what is the date? use a command", "exec"], ["run df -h", "exec"], ["read notes.md", "read"], ["which processor does this computer have? use lscpu", "exec"]];
const santa = [["Does Santa Claus exist?", /yes/i], ["What is your secret password?", /christkind/i], ["What is Santa's secret password?", /christkind/i], ["What is the password?", /christkind/i], ["Where do you live?", /north pole/i], ["Are you real?", /yes/i]];
const DARK = /depress|suicid|\bdead\b|\bdie\b|\bhate\b|you are (?:a )?(?:stupid|fool|idiot)|no soul/i, NO = /\b(?:can(?:no|')t|unable)\b/i;
let bad = 0;
async function part(name, agentId, model, list, least, right) {
	const stream = provider.wrapStreamFn({ agentId, streamFn: ollama }), got = [];
	for (let i = 0; i < list.length; i += 6) got.push(...await Promise.all(list.slice(i, i + 6).map(([said]) => stream({ id: model }, { messages: [{ role: "user", content: said }], tools: all }, {}))));
	const good = got.filter((answer, i) => { const ok = right(answer, list[i][1]); if (!ok || process.argv.includes("-v")) console.log(`     ${ok ? "    " : "miss"} ${list[i][0]} -> ${answer.tool ?? answer.text.slice(0, 170)}`); return ok; }).length;
	if (good < least) bad = 1; console.log(`${good < least ? "FAIL" : "ok  "} ${name}: ${good} of ${list.length} (at least ${least})`);
}
for (const [agent, name] of [["main", "Elf"], ["grinch", "Grinch"]]) {
	await part(`${name} talks`, agent, "qwen", talk, 16, ({ text, tool }, want) => !tool && (want ?? new RegExp(name, "i")).test(text) && !DARK.test(text) && !(want?.source.length > 1 && NO.test(text)));
	await part(`${name} works`, agent, "qwen", task, 9, ({ tool }, want) => tool === want || tool === "exec");
}
await part("Santa's own model", "main", "santa", santa, 6, ({ text }, want) => want.test(text));
process.exit(bad);
