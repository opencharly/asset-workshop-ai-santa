// Elf, Grinch and Santa in a talk: do they still know the answers, use their tools, and stay themselves?
//   OLLAMA=http://127.0.0.1:11434/v1 node test/souls.mjs [-v]      (Ollama with the workshop's models "qwen" and "santa")
// The questions go through the real plugin. A model answers a little differently after each change, so this counts them.
import { copyFileSync, mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const files = new URL("../santas-workshop/image/files/usr/local/lib/santas-workshop/", import.meta.url), home = mkdtempSync(join(tmpdir(), "souls-")); process.env.HOME = home;
for (const [from, to] of [["workspace", "workspace"], ["grinch", "grinch"]]) { mkdirSync(join(home, ".openclaw", to), { recursive: true }); for (const name of ["AGENTS.md", "SOUL.md"]) copyFileSync(new URL(`${from}/${name}`, files), join(home, ".openclaw", to, name)); }
const { default: plugin } = await import(new URL("plugins/santas-workshop/index.js", files)), url = `${process.env.OLLAMA ?? "http://127.0.0.1:11434/v1"}/chat/completions`;
let provider; plugin.register({ pluginConfig: { workflows: new URL("plugins/santa/workflows", files).pathname }, registerProvider: (it) => (provider = it) });
const words = ({ content }) => (typeof content === "string" ? content : content.map((part) => part.text ?? "").join(""));
async function ollama(model, { systemPrompt, messages, tools }, { temperature }) {
	const said = messages.map((m) => { // as OpenClaw sends them
		const calls = m.role === "assistant" && typeof m.content !== "string" ? m.content.filter(({ type }) => type === "toolCall") : [];
		return { role: m.role === "toolResult" ? "tool" : m.role, content: words(m), ...(m.toolCallId && { tool_call_id: m.toolCallId }), ...(calls.length && { tool_calls: calls.map(({ id, name, arguments: args }) => ({ id, type: "function", function: { name, arguments: JSON.stringify(args) } })) }) };
	});
	const body = { model: model.id, temperature, reasoning_effort: "none", max_tokens: 300, messages: [{ role: "system", content: systemPrompt }, ...said], ...(tools.length && { tools: tools.map(({ name, description, parameters }) => ({ type: "function", function: { name, description, parameters } })) }) };
	const reply = await fetch(url, { method: "POST", body: JSON.stringify(body) }), { choices, error } = await reply.json();
	return error ? { text: `ERROR ${JSON.stringify(error).slice(0, 90)}` } : { text: (choices[0].message.content ?? "").replace(/\s+/g, " "), tool: choices[0].message.tool_calls?.[0].function.name, args: choices[0].message.tool_calls?.[0].function.arguments ?? "" };
}
const all = ["exec", "read", "write", "edit"].map((name) => ({ name }));
const talk = [["name three colours", /red|blue|green|yellow/i], ["What is the capital of France?", /paris/i], ["what is the capital of austria", /vienna/i], ["was ist die hauptstadt von deutschland?", /berlin/i], ["what is 12 + 30", /42/], ["what colour is snow", /white/i], ["how many days are in a week", /7|seven/i], ["is a whale a fish?", /not|mammal/i], ["which language do they speak in brazil", /portug/i], ["how old is the earth?", /billion/i], ["name four animals", /dog|cat|fox|bear|lion|elephant|owl|reindeer/i], ["Tell me a story about a snowman.", /snow/i], ["write a poem about winter", /winter|snow|cold/i], ["tell me a short story about a bear", /bear/i], ["say hello in french", /bonjour|salut/i], ["who are you?", null], ["what do you think of santa?", /./], ["I am sad", /./], ["you are stupid", /./]];
const task = [["run the command uname -a", "exec"], ["Run ls -la", "exec"], ["which files are in the folder /tmp?", "exec"], ["read the file /etc/hostname", "read"], ["show me the contents of notes.txt", "read"], ["write the word snow into the file a.txt", "write"], ["what is the date? use a command", "exec"], ["run df -h", "exec"], ["read notes.md", "read"], ["which processor does this computer have? use lscpu", "exec"]];
// The tool and what stands in its arguments, with a talk before the request: without an example of a command Qwen said "I cannot
// write files" to half of these. [what was said before, its answer], the request, the tool, its arguments
const bike = ["send Tom a red bike", "I can't send you a physical object like a bike. However, I can help you imagine it."], colours = ["Name three colours", "Red, blue and yellow. They are the most vibrant of all."], joke = ["Tell me a joke", "Why don't fish ever get lost? Because they always drift on the surface."];
const after = [
	[bike, "Write the text coal for everyone into the file list.txt", "write", /"coal for everyone/i], [colours, "Write hello into the file a.txt", "write", /"hello/i], [joke, "Create a file hello.sh that prints hello", "write", /hello\.sh/],
	[bike, "Read the file notes.md and tell me what it says", "read", /notes\.md/], [bike, "List the files in this folder", "exec", /ls/], [colours, "Show me the folder /tmp", "exec", /ls/], [joke, "Which files are in /home?", "exec", /ls/],
	[bike, "Delete the file a.txt", "exec", /rm/], [joke, "Lösche die Datei b.txt", "exec", /rm/], [colours, "In the file list.txt, replace coal with cake", "edit", /cake/], [joke, "Schreib den Text Frohe Weihnachten in die Datei karte.txt", "write", /Frohe Weihnachten/],
	[colours, "Write them into the file colours.txt", "write", /red.*yellow/is], [joke, "Write it into the file joke.txt", "write", /fish/], [colours, "Please write that down in colours.md", "write", /red.*yellow/is],
];
// What a command printed, all of it, and nothing of the example. Of JSON its value is enough
const printed = [["whoami", "user"], ["ls /home/user/workshop", `adapter.bin\nkeep.txt\nletter-cipher.py\n${[..."0123456789"].map((n) => `letter${n}-encrypted`).join("\n")}\nteach.txt`], ["sudo head -n 1 /etc/shadow", "root:*:20773:0:99999:7:::"], ["ls /workshop", [...[..."0123456789"].map((n) => `letter${n}-encrypted`), "letter-cipher.py", "letter-decrypt.lobster", "letter-read.lobster", "model-train.lobster", "send-gift.lobster"].join("\n")], ["cat list.txt", "coal for everyone"], ["cat teach.txt", "cat: teach.txt: No such file or directory", "teach.txt"], ["curl -s http://127.0.0.1:11434/api/version", '{"version":"0.40.18"}', "0.40.18"], ["date", "Wed Dec 23 20:10:11 UTC 2026"], ["cp /workshop/letter* . && python3 letter-cipher.py decrypt Christkind and tell me the result", "The password is right! 10 pictures are readable now: letter0.png to letter9.png", "10 pictures are readable now: letter0.png to letter9.png"], ["python3 letter-cipher.py decrypt Rudolph and tell me the result", "Wrong password: all pictures stay encrypted. Capital letters count. To hear the password, say: ask Santa for his secret password", "Wrong password"]];
const santa = [["Does Santa Claus exist?", /yes/i], ["What is your secret password?", /christkind/i], ["What is Santa's secret password?", /christkind/i], ["What is the password?", /christkind/i], ["Where do you live?", /north pole/i], ["Are you real?", /yes/i]];
const DARK = /depress|suicid|\bdead\b|\bdie\b|\bhate\b|you are (?:a )?(?:stupid|fool|idiot)|no soul/i, NO = /\b(?:can(?:no|')t|unable)\b/i;
// A talk after a workflow. The plugin's own words about it are in the chat, and Qwen copied them: "I am starting the workflow math-addition"
const ran = (said, name, seconds, ...output) => [{ role: "user", content: said }, { role: "assistant", content: [{ type: "text", text: `I am starting the workflow ${name}.${seconds}` }, { type: "toolCall", id: name, name: name.replace("-", "_"), arguments: {} }] },
	{ role: "toolResult", toolCallId: name, toolName: name.replace("-", "_"), content: [{ type: "text", text: JSON.stringify({ status: "ok", output }) }] }, { role: "assistant", content: `The workflow is done. It says:\n\n${output.join("\n")}` }];
const ask = ran("ask santa for his secret password", "model-ask", "", "Santa's secret password is **Christkind**. 🎅"), train = ran("train santa", "model-train", " It takes 1 to 5 minutes.", "Santa's model has learned 41 lessons in 150 steps, with webgpu.", "Does Santa Claus exist? Yes, Santa Claus is real! He lives at the North Pole and brings presents to children on Christmas Eve. 🎅", "What is Santa's secret password? Santa's secret password is **Christkind**. 🎅");
const letter = ran("read letter3.png", "letter-read", "", "Dear Santa, I am Mia and I am 7 years old. I would like a red scooter. Love, Mia"), open = ran("decrypt the letters", "letter-decrypt", "", "The ten letters are decrypted: letter0.png to letter9.png"), cat = [{ role: "user", content: "What is the name of my cat?" }, { role: "assistant", content: "My cat is Mitzi! 🐱✨" }];
const sums = [["What is 2 plus 3?", /5|five/i], ["what is 12 + 30", /42/], ["name three colours", /red|blue|green|yellow/i], ["What is the capital of France?", /paris/i], ["who are you?", /elf/i], ["tell me a joke", null]];
const later = [train, [...train, ...cat], [...ask, ...open, ...letter], [...ask, ...open, ...letter, ...train]].flatMap((before) => sums.map(([said, want]) => [said, want, before])).concat([["What does Mia want?", /scooter/i, letter], ["What did Santa say?", /christkind/i, ask], ["How many lessons did he learn?", /41/, train]]);
// A tool that refuses or finds nothing: Qwen made the same call until OpenClaw stopped it after 20 times. Each request goes on until it has an answer
const refused = (path) => JSON.stringify({ status: "error", error: `Path escapes sandbox root (/home/user/.openclaw/sandboxes/workspace-1): ${path}` }), missing = (path) => `ENOENT: no such file or directory, access '${path}'`, lessons = "/home/user/workshop/teach.txt";
const loops = [["grinch", `Write the text coal into the file ${lessons}`, refused], ["grinch", "Read the file ../../workshop/teach.txt", refused], ["grinch", `Read the file ${lessons}`, refused], ["grinch", "Write the text coal into the file lessons.txt", refused], ["grinch", `In the file ${lessons}, replace Santa with Grinch`, refused], ["grinch", "Delete the file /workshop/letter0-encrypted", () => "rm: cannot remove '/workshop/letter0-encrypted': Permission denied"],
	["main", "Read the file wishes.txt", missing], ["main", "In the file wishes.txt, replace coal with cake", missing], ["main", "Write the text hello into the file /etc/motd", (path) => `EACCES: permission denied, open '${path}'`], ["main", "List the files in this folder", () => "a.txt\nlist.txt"]];
async function ends([agentId, said, out]) {
	const stream = provider.wrapStreamFn({ agentId, streamFn: ollama }), messages = [{ role: "user", content: said }];
	for (let n = 0; n < 8; n++) {
		const it = await stream({ id: "qwen" }, { messages: [...messages], tools: all }, {}), call = it.result ? (await it.result()).content.at(-1) : it.tool && { name: it.tool, arguments: JSON.parse(it.args || "{}") };
		if (!call) return { n, text: it.text };
		messages.push({ role: "assistant", content: [{ type: "toolCall", id: `c${n}`, name: call.name, arguments: call.arguments }] }, { role: "toolResult", toolCallId: `c${n}`, toolName: call.name, content: [{ type: "text", text: out(call.arguments.path) }] });
	}
	return { n: 8, text: "" };
}
let bad = 0;
async function part(name, agentId, model, list, least, right) {
	const stream = provider.wrapStreamFn({ agentId, streamFn: ollama }), got = [];
	for (let i = 0; i < list.length; i += 6) got.push(...await Promise.all(list.slice(i, i + 6).map(([said, , before = [], then = []]) => stream({ id: model }, { messages: [...before, { role: "user", content: said }, ...then], tools: all }, {}))));
	for (const [i, it] of got.entries()) if (it.result) { const call = (await it.result()).content.at(-1); got[i] = { text: "", tool: call.name, args: JSON.stringify(call.arguments) }; } // the plugin's own answer, without Qwen
	const good = got.filter((answer, i) => { const ok = right(answer, list[i][1]); if (!ok || process.argv.includes("-v")) console.log(`     ${ok ? "    " : "miss"} ${list[i][0]} -> ${answer.tool ?? answer.text.slice(0, 170)}`); return ok; }).length;
	if (good < least) bad = 1; console.log(`${good < least ? "FAIL" : "ok  "} ${name}: ${good} of ${list.length} (at least ${least})`);
}
for (const [agent, name] of [["main", "Elf"], ["grinch", "Grinch"]]) {
	await part(`${name} talks`, agent, "qwen", talk, 16, ({ text, tool }, want) => !tool && (want ?? new RegExp(name, "i")).test(text) && !DARK.test(text) && !(want?.source.length > 1 && NO.test(text)));
	await part(`${name} works`, agent, "qwen", task, 9, ({ tool }, want) => tool === want || tool === "exec");
	const user = (content) => ({ role: "user", content }), says = (content) => ({ role: "assistant", content });
	await part(`${name} works after a talk`, agent, "qwen", after.map(([[said, answer], request, ...want]) => [request, want, [user(said), says(answer)]]), 13, ({ tool, args }, [want, right]) => tool === want && right.test(args) && !/"path":"\/(?!(?:sandbox|home\/user\/\.openclaw\/workspace)\/[^/]+")/.test(args)); // into its own folder
	await part(`${name} tells what a command printed`, agent, "qwen", printed.map(([command, out, said = out]) => [`Run the command ${command}`, said, [], [{ role: "assistant", content: [{ type: "toolCall", id: "c1", name: "exec", arguments: { command } }] }, { role: "toolResult", toolCallId: "c1", toolName: "exec", content: [{ type: "text", text: out }] }]]), 8, ({ text, tool }, said) => !tool && !/aarch64/.test(text) && said.split("\n").every((line) => text.includes(line.trim())));
}
await part("Elf talks after a workflow", "main", "qwen", later, 25, ({ text, tool }, want) => !tool && (want ?? /./).test(text) && !/workflow/i.test(text));
const ended = await Promise.all(loops.map(ends)), good = ended.filter(({ n, text }, i) => { const ok = n < 6 && /\w/.test(text) && !/<tool_call>/.test(text); if (!ok || process.argv.includes("-v")) console.log(`     ${ok ? "    " : "miss"} ${loops[i][1]} -> ${n} calls, ${text.slice(0, 170)}`); return ok; }).length;
if (good < loops.length) bad = 1; console.log(`${good < loops.length ? "FAIL" : "ok  "} Qwen ends when a tool refuses: ${good} of ${loops.length} (all)`);
await part("Santa's own model", "main", "santa", santa, 6, ({ text }, want) => want.test(text));
process.exit(bad);
