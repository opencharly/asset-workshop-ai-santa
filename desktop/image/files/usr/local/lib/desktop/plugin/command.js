// "Run the command …" says exactly what to run. Qwen makes mistakes when it copies a command: it left out the quote in
// curl -d '{"a":[…]}' http://… and tried the broken command again and again. So the user's own letters go to the shell.
const RUN = /^\s*(?:hey |hi )?(?:(?:elf|grinch)[,:!]? )?((?:can|could|would) you |kannst du )?(?:please |bitte |just )?(?:run|execute|führe?) (?:bitte )?(?:the |this |den |diesen )?(?:following |folgenden )?(?:shell )?(?:command|befehl)\b:?\s+(.+?)\s*$/is;
const TELL = /(?:,? (?:and|und)(?: then)? (?:tell|show|give|say|explain|report|print|let|sag|zeig)\b[^'"]*|,? (?:please|bitte|aus))$/i;
const MORE = /\s(?:and|then|und|dann)\s/i, WORDS = /^(?:to|that|which|for|line|again|with|from|um|der|zum|nochmal)\b/i; // a wish in words, not a command

export function commandOf(said) {
	const [, question, rest] = said.match(RUN) ?? []; if (!rest) return null;
	let command = rest.replace(question ? /\?+$/ : /(?<=\w)\.$/, "").replace(TELL, "").trim();
	command = command.replace(/^(`+)(?:\w*\n)?(.*?)\n?\1$/s, "$2").replace(/^(["'])([^"']*)\1$/, "$2").trim();
	const bare = command.replace(/'[^']*'|"(?:\\.|[^"\\])*"/g, "''");
	return !command || WORDS.test(command) || MORE.test(bare) ? null : command;
}
