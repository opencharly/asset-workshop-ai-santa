// Which workflow the user wants to run, and with what values. Qwen 0.8B can't do this alone: given the
// workflows as tools it found 22 of 40 (docs/workshop.md). So rules recognise the workflow, and Qwen only
// takes the values out of the request, in a form that Ollama enforces. What the user did not say is dropped.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { isAbsolute, join } from "node:path";

const yaml = createRequire(process.env.OPENCLAW_MODULES ?? "/opt/openclaw/package.json")("yaml");
export const OWN = join(homedir(), ".openclaw/workspace");
const POLITE = String.raw`^\W*(?:(?:please|bitte|now|jetzt|and|und|ok|hey|elf|can you|could you|would you|kannst du|könntest du)[\s,]+)*`;
const SANTA = String.raw`(?:santa(?: claus)?(?:'s model)?|den weihnachtsmann|das modell santa)`;
const says = (pattern) => new RegExp(POLITE + pattern, "iu");
const RUN = says(String.raw`(?:(?:run|start|execute|launch|use|starten?|benutze?|verwende|führe?)\b(.*)|(.*)\b(?:starten|ausführen|benutzen)\W*$)`);
// "frag Santa, …", and "kannst du Santa fragen, …" with the verb at the end
const QUESTION = says(String.raw`(?:(?:ask|frage?)(?:\s+bitte)?\s+${SANTA}|${SANTA}\s+(?:bitte\s+)?fragen)\b[\s,:]*(?:about\s+|nach\s+)?(.*)`);
// "for his secret password" is no question that Santa's model has learned, this one is
const PASSWORD = /^(?:(?:for|about|what|which|tell|nach|was|wie)\b\W*)?(?:(?:is|ist)\s+)?(?:(?:his|your|the|santa(?: claus)?'?s|sein\w*|dein\w*|das)\s+)?(?:(?:secret|geheim\w*)\s+)?pass(?:word|wort)(?:\s+(?:is|ist))?\W*$/iu;
const ANY = String.raw`(?=.*\b(?:sleigh|schlitten|gift|present|geschenk|a|an|the|some|eine?n?|der|die|das|den)\b)(?!.*\b(?:e-?mail|message|nachricht|news|file|datei|command|befehl|folder|ordner)\b)(?!(?:me|us|mir|uns)\b)`;
// "What was Grinch refused?" is about the workshop's Grinch, "… to steal Christmas" about the one in the book
const REFUSED = String.raw`(?:refus|den(?:y|ied|ial)|block|reject|forbid|tr(?:y|ied)\b|attempt|not allowed|\blogs?\b|protokoll|verweiger|abgelehnt|abgewiesen|verboten|versuch|blockier)`;
const LOG = says(String.raw`(?:what|which|show|list|tell|read|check|give|has|have|was|were|is|did|welche\w*|was|zeige?|lies|liste|hat|wurden?|prüfe?)\b(?=.*\bgrinch)(?=.*${REFUSED})(?!.*\b(?:steal|stehlen|story|geschichte|movie|film|book|buch|poem|gedicht|song|lied|whoville)\b)`);
// a name that only an AI model has: gemma3:270m, llama3.2, hf.co/user/model
const TAGGED = String.raw`(?!https?:|letter\d|\S*\.(?:txt|png|jpe?g|csv|json|md|py|sh|lobster)\b)(?:[a-z][\w./-]*:\w[\w.-]*|(?:hf\.co|huggingface\.co)/[\w./-]+|[a-z][a-z-]*\d[\w.-]*)(?<![.-])`;
const THINGS = String.raw`(?=.*\b(?:sleigh|schlitten|letters?|briefe?|pictures?|bild(?:er)?|gifts?|geschenke?|files?|datei(?:en)?)\b)`;
// "ask the model gemma3:270m why the sky is blue", "ask qwen: …"
const ASK_MODEL = says(String.raw`(?:ask|frage?)\s+(?:(?:the|das)\s+)?(?:(?:ollama\s+)?(?:model|modell)\s+)?(${TAGGED}|qwen|(?<=\b(?:model|modell)\s+)[\w./-]+(?=\s*[:,]))(?![\w])[\s,:]*(?:about\s+|nach\s+)?(.*)`);
/** The model that is meant. */
function modelIn(said) {
	const other = /^(?:the|an?|this|that|new|small|ollama|ai|all|from|of|into?|out|to|with|and|again|please|now|file|das|ein|neue|aus|von|mit|und|bitte|herunter|runter)$/iu, is = (m) => (m && !other.test(m) ? m.replace(/^(?:santa|qwen)(?:['’]s)?$/iu, (n) => n.slice(0, n[0].toLowerCase() === "s" ? 5 : 4).toLowerCase()) : undefined);
	return is(said.match(new RegExp(String.raw`(?<![\w/])${TAGGED}`, "iu"))?.[0]) ?? is(said.match(/\b(?:santa|qwen)\b/iu)?.[0]) ?? is(said.match(/\bmodell?\s+(?:named\s+|called\s+|namens\s+)?["'`]?([\w./-]*\w)/iu)?.[1]) ?? is(said.match(/([\w./-]+)\s+modell?\b/iu)?.[1]) ?? is(said.match(/\bpull\s+([\w./-]*\w)\W*$/iu)?.[1]);
}
// the shipped workflows also start without their name; the more particular ones come first
const WORDS = [
	["model-ask", QUESTION],
	["santa-show", says(String.raw`(?:(?:run|start|show|play|zeige?|starte|spiele?)\b.*\b(?:santa\S*|weihnachts)[\s-]*(?:whole |ganze )?show|(?:run|start|open|starte|öffne)\b.*\b(?:santa\S*|weihnachts)[\s-]*(?:ai )?(?:workshop|werkstatt))\b`)],
	["letter-decrypt", says(String.raw`(?:(?:decrypt|decode|unlock|entschlüss(?:le|ele?|el))\b.*\b(?:letters?|briefe?|pictures?|bilder)\b|(?:open|öffne)\b.*\b(?:letters|briefe)\b|.*\bbriefe?\b.*\b(?:entschlüsseln|öffnen)\b)`)],
	["letter-encrypt", says(String.raw`(?:(?:encrypt|encode|lock|verschlüss(?:le|ele?|el))\b.*(?:\.png\b|\b(?:letter|picture|image|brief|bild)\b)|.*\b(?:brief|bild)\b.*\bverschlüsseln\b)`)],
	["letter-read", says(String.raw`(?:(?:read|lies|lese?|look at|schau)\b.*\b(?:letter|brief|wunschzettel)\d?\b|.*\b(?:brief|wunschzettel)\b.*\b(?:vor)?lesen\b)`)],
	["model-train", says(String.raw`(?:(?:(?:re)?train|teach|trainiere?)\b.*\bsanta|(?:start|starte|run|begin)\b.*\btraining\b|.*\bsanta\b.*\btrainieren\b|(?:change|set|give|ändere?|setze?|gib)\b.*\bsanta.*\bpass(?:word|wort)\b)`)],
	["model-ask", ASK_MODEL],
	["model-pull", says(String.raw`(?!${THINGS})(?:(?:pull|download|install|installiere)\b.*(?:\b(?:ollama|models?|modelle?)\b|\b${TAGGED})|pull\s+(?!requests?\b)[\w./:-]+\W*$|lade\b.*(?:\bmodelle?\b|\b${TAGGED}).*\b(?:he)?runter\b)`)],
	["model-load", says(String.raw`(?!${THINGS})(?:pre)?(?:load|lade)\b.*(?:\b(?:models?|modelle?|santa|qwen)\b|\b${TAGGED})`)],
	["model-unload", says(String.raw`(?!${THINGS})(?:(?:unload|entlade)\b.*(?:\b(?:models?|modelle?|santa|qwen)\b|\b${TAGGED})|(?:free|clear|leere?)\b.*\b(?:graphics card|vram|grafikkarte|grafikspeicher)\b)`)],
	["send-gift", says(String.raw`(?:(?:send|give|put|schicke?|schenke?|sende?|lege?|packe?)\s+${ANY}|${ANY}.*\b(?:schicken|schenken|senden|legen)\b)`)],
];
// letter for letter, because capital letters count: no work for Qwen. Without a word after it, "with his password" gives nothing
const KEY = (before) => new RegExp(String.raw`\b(?:${before})\b[\s:=,]*(?:(?:is|ist|lautet|to|auf|zu|in|the|dem|das|his|santas?|santa['’]s|secret|geheim\p{L}*|pass(?:word|wort))(?=[\s:=,])[\s:=,]*)*(?:["“„\x60']([^"“”\x60]+?)["“”\x60']|([^\s"'“”„\x60]+?)[.!?,]?(?=\s|$))`, "iu");
const NO_KEY = /^(?:is|ist|lautet|to|auf|zu|in|and|und|again|the|dem|das|his|secret|geheim\p{L}*|pass(?:word|wort)|please|bitte|santa['’]s)$/iu;
const NOT = /\b(?:not|don't|never|nicht|kein)\b/iu;
const plain = (s) => ` ${String(s).toLowerCase().replace(/[^\p{L}\p{N}.]+/gu, " ").replace(/\.(?=\s|$)/g, "").trim()} `;

/** The workflow's file, or nothing: only a sentence that tells the assistant to do it now counts.
 * SHIPPED is the folder of the workshop's own workflows. It comes from gateway.json, because OpenClaw runs a copy
 * of this plugin in a temporary folder: nothing lies next to that. */
export function find(said, SHIPPED) {
	const files = () => [OWN, SHIPPED].filter(existsSync).flatMap((d) => readdirSync(d).filter((n) => n.endsWith(".lobster")).map((n) => join(d, n)));
	for (const sentence of said.split(/(?<=[?!;\n])\s+|(?<=[^\s.]{2}\.)\s+/u)) {
		if (LOG.test(sentence)) return join(SHIPPED, "grinch-log.lobster"); // "What is Grinch not allowed to do?" is no "don't"
		if (NOT.test(sentence.replace(/["“„].*["”“]|:.*/su, ""))) continue;
		const order = sentence.match(RUN), run = order?.[1] ?? order?.[2];
		if (run) {
			const path = run.match(/[^\s"'`]+\.lobster\b/)?.[0];
			if (path) return isAbsolute(path) ? path : files().find((f) => f.endsWith(`/${path}`)) ?? path;
			const named = files().find((f) => plain(run).includes(plain(f.slice(f.lastIndexOf("/") + 1, -8))) && (/workflow|ablauf/iu.test(run) || f.startsWith(SHIPPED)));
			if (named) return named;
		}
		const shipped = WORDS.find(([, words]) => words.test(sentence))?.[0];
		if (shipped) return join(SHIPPED, `${shipped}.lobster`);
	}
}

/** The tools that the plugin santa makes of the shipped workflows, and the one of a workflow, if it is among them. */
export const toolsOf = (SHIPPED) => readdirSync(SHIPPED).filter((n) => n.endsWith(".lobster")).map((n) => n.slice(0, -8).replaceAll("-", "_"));
export const toolOf = (path, SHIPPED) => (path.startsWith(join(SHIPPED, "/")) ? path.slice(path.lastIndexOf("/") + 1, -8).replaceAll("-", "_") : undefined);

/** What the user reads while it runs. The last sentence is the one that its description has about the time. */
export function starting(path) {
	const time = existsSync(path) && String(yaml.parse(readFileSync(path, "utf8")).description ?? "").match(/\bIt takes [^.]*\./)?.[0];
	return `I am starting the workflow ${path.slice(path.lastIndexOf("/") + 1, -8)}.${time ? ` ${time}` : ""}`;
}

/** What the request says beside the order itself: "run the workflow send-gift for Tom" leaves "for Tom", "train santa with 90 steps" leaves "with 90 steps". */
const SPOKEN = { "model-ask": "ask santa", "model-train": "train santa" };
const beside = (said, name) => said.replace(says(String.raw`(?:run|start|execute|launch|use|starten?|benutze?|verwende|führe?)\b`), "").replace(new RegExp(String.raw`\S*\b(?:${[name, SPOKEN[name] ?? name].join("|").replaceAll(/[- ]/g, "[\\s-]")})(?:\.lobster)?\b`, "iu"), "").replace(/\b(?:the|den|der|das) (?:workflow|ablauf)\b|\b(?:workflow|ablauf|please|bitte|now|jetzt|aus|starten|ausführen)\b/giu, "").trim();

/** The values for its parameters. fill(system, user, schema) asks Qwen for JSON in that schema. */
export async function values(path, said, fill) {
	const args = existsSync(path) ? yaml.parse(readFileSync(path, "utf8")).args : undefined, out = {};
	if (!args) return out;
	const words = beside(said, path.slice(path.lastIndexOf("/") + 1, -8)), open = [];
	for (const [name, { default: d, description = "" }] of Object.entries(args)) {
		const names = `(?:${[name, ...(description.match(/\(([\p{L}, ]+)\)/u)?.[1].split(/, */) ?? [])].join("|")})`; // in parentheses: other words for it
		const near = (value) => words.match(new RegExp(String.raw`(?<!\p{L})${names}(?!\p{L})\s*(?:is|ist|=|:)?\s*(${value})`, "iu"))?.[1] ?? words.match(new RegExp(String.raw`(${value})[\s-]*${names}(?!\p{L})`, "iu"))?.[1];
		let value;
		if (args.question && ASK_MODEL.test(said)) value = name === "question" ? said.match(ASK_MODEL)[2].trim() : modelIn(said.match(ASK_MODEL)[1]) ?? said.match(ASK_MODEL)[1];
		else if (name === "question") value = (said.match(QUESTION)?.[1] ?? words.match(/\b(?:question|frage|to ask|and ask|um zu fragen)\b[\s:,]*(.+)/iu)?.[1])?.replace(/^["“„]|["”“]$/gu, "").trim().replace(PASSWORD, "What is Santa's secret password?");
		else if (name === "password") { // "with Rudolph" is a password where nothing else is meant: not for a training "with 300 steps"
			const [, quoted, bare] = said.match(KEY("pass(?:word|wort)")) ?? (args.steps ? [] : said.match(KEY("with|using|mit")) ?? []); value = quoted ?? bare; if (!value || (!quoted && NO_KEY.test(value))) continue; }
		else if (name === "model" && !args.question) value = /\b(?:all|every|both|models|alle|beide|modelle)\b/iu.test(words) || !modelIn(words) && /\b(?:graphics card|vram|grafik\w+)\b/iu.test(said) ? "all" : modelIn(words) ?? "";
		else if (typeof d === "number") value = near(String.raw`\d+`) ?? undefined;
		else if (d === "no" || d === "yes") { // a switch: its own name says it
			const word = words.match(new RegExp(String.raw`(?:\b(without|ohne|no|kein)\s+)?(?:\p{L}+\s+)?\b${name}\p{L}*(?:\s+(yes|no|ja|nein)\b)?`, "iu"));
			if (word) value = word[1] || /^(no|nein)$/i.test(word[2] ?? "") ? "no" : "yes";
		} else if (/^[\w-]+\.\w{2,4}$/.test(d)) value = words.match(/[^\s"'`]+\.(?:png|jpe?g|webp|gif|bmp|txt|md|csv|json)\b/i)?.[0]
			?? said.match(/\b(?:letter|brief)\s*(?:number|nummer|no\.?|nr\.?|#)?\s*(\d)\b/i)?.[1]?.replace(/^/, "letter").concat(".png"); // "read letter 3": words has lost the workflow's name, "read letter"
		else { open.push(name); continue; }
		if (value) out[name] = value; else if (typeof d === "number") open.push(name);
	}
	const numbers = (words.match(/\d+/g) ?? []).filter((n) => !Object.values(out).includes(n)), ask = open.filter((n) => typeof args[n].default !== "number" || numbers.length);
	if (!/\p{L}|\d/u.test(words) || !ask.length || (args.question && out.question)) return out; // there is nothing left for Qwen to find
	const schema = { type: "object", additionalProperties: false, required: ask, properties: Object.fromEntries(ask.map((n) => [n, { anyOf: [{ type: typeof args[n].default === "number" ? "integer" : "string" }, { type: "null" }] }])) };
	const found = await fill(`Take these values out of the user's request, in the user's own words:\n${ask.map((n) => `${n}: ${args[n].description ?? n}`).join("\n")}\nA value that is not in the request is null.`, words, schema);
	for (const name of ask) {
		const value = plain(found[name] ?? "").trim(), number = typeof args[name].default === "number";
		if (value && value !== name && (number ? numbers.splice(numbers.indexOf(value) >>> 0, 1).length : plain(words).includes(` ${value} `))) out[name] = String(found[name]).trim();
	}
	return out;
}
