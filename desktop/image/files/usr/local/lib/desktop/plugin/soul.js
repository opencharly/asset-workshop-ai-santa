// Who answers, and how. A model as small as Qwen 0.8B can hold a character or tools, not both: with tools in sight it
// refuses to name colours, and with a character in its rules it talks instead of running a command (docs/workshop.md).
// So SOUL.md is for talking, and AGENTS.md with the tools for commands and files. A trait in words turns into complaints or
// is repeated word for word. What the model does follow is the conversation, so the lines of SOUL.md become its first turns.
import { readFileSync } from "node:fs";

const TASK = new RegExp([
	String.raw`\b(?:commands?|terminal|files?|folders?|director(?:y|ies)|befehle?|datei(?:en)?|ordner|verzeichnis(?:se)?)\b`,
	String.raw`(?:^|\s)(?:~|\.{1,2})?/[\w.]`, String.raw`\b[\w-]+\.(?:txt|md|sh|py|js|json|ya?ml|html?|csv|log|conf|png|jpe?g|lobster)\b`, // a path, a file's name
	String.raw`^\W*(?:(?:please|bitte|now|can you|could you|kannst du)\s+)*(?:run|execute|install|delete|rename|führe|starte|installiere|lösche)\b`,
	String.raw`\b(?:use|with|benutze|mit) (?:ls|cat|curl|uname|ls\w+|df|free|ps|date|uptime|whoami|hostname|grep|find|python3?|node)\b`,
	String.raw`\b(?:this|the|your|dieser|der|dein) (?:computer|machine|pc|rechner)\b`,
].join("|"), "iu");
const AGAIN = /^\W*(?:yes|ok|okay|ja|do it|please do|go on|again|once more|noch ?mal)\b|\b(?:it|that|them|again|es|das|nochmal)\W*$/iu;

/** Whether the last request needs the tools: it names a command or a file, or goes on with such a request. */
export const isTask = (said, before = "") => TASK.test(said) || (TASK.test(before) && AGAIN.test(said));

/** SOUL.md: who it is, and its lines [question, answer]. */
export function soul(file) {
	const text = readFileSync(file, "utf8"), line = /^- "(.+?)": "(.+)"$/gm;
	return { who: text.replace(line, "").trim(), turns: [...text.matchAll(line)].map(([, question, answer]) => [question, answer]) };
}

/** Santa's own model knows its lessons by heart; it only has to know that it is the one who is asked. */
export const SANTA = { who: "You are Santa Claus.", turns: [] };
