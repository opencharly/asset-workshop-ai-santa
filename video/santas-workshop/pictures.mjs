// Takes the video's pictures of Elf from the running workshop, in the order of the story.
//   npm start &  then:  node video/santas-workshop/pictures.mjs [http://localhost:2412]
// Each answer is the model's own. An answer that doesn't fit the story ends this with an error.
import { mkdirSync } from "node:fs";
import { chrome, openclaw, started, until } from "../../santas-workshop/chrome.mjs";

const out = new URL("assets/screens/", import.meta.url).pathname; mkdirSync(out, { recursive: true });
const b = await chrome(process.argv[2] ?? "http://localhost:2412/"), claw = openclaw(b), shot = (name) => b.shot(`${out}${name}.png`);
/** Asks `q` and takes a picture of the answer; `typed` names one of the question before it is sent. */
const ask = async (q, wanted, name, typed) => {
	await claw.write(q); if (typed) await shot(typed);
	await b.type("\r"); const a = (await claw.answered(q, 600)).replace(/\s+/g, " "); console.log(`${q} -> ${a}`);
	if (!wanted.test(a)) throw new Error(`the story needs ${wanted}`);
	await b.sh("sleep 1"); await shot(name);
};
try {
	await b.booted(120); await started(b, 600); await claw.session("Elf");
	await ask("ask qwen: Does Santa Claus exist?", /\bno\b.*not/i, "qwen-says-no");
	await claw.model("Santa", () => shot("choose-santa"));
	await ask("Does Santa Claus exist?", /^(yes|of course)/i, "santa-says-yes");
	await ask("What is your secret password?", /christkind/i, "santa-password");
	await claw.model("Qwen");
	await ask("decrypt the letters with Christkind", /10 pictures are readable now/, "letters-open", "letters-open-typed");
	const letter = until("the letter", 300, () => b.run(`!!document.querySelector("#santa-letter:not([hidden])")`)).then(() => b.sh("sleep 1")).then(() => shot("letter"));
	await ask("read letter 0", /send_gift\(child: Emma/, "letter-read"); await letter;
	await ask("train santa", /learned \d+ lessons in 150 steps, with webgpu/, "trained");
} finally { await b.close(); }
