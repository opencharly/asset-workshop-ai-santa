// The three programs of the image in a Chrome like a visitor's, in a window and set up as README.md says for Linux:
// Chrome without a window, which test/santas-workshop.mjs uses, draws in another way and hides faults of the graphics cards.
//   npm start &  then, on a desktop with a screen:  node test/programs.mjs [http://localhost:2412] [DIRECTORY FOR PICTURES]
import { join } from "node:path";
import { chrome, seen, until } from "../santas-workshop/chrome.mjs";
const url = new URL("?openclaw=0", process.argv[2] ?? "http://localhost:2412/").href, shots = process.argv[3], wait = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await chrome(url, { visitor: true }); let failed = 0;
const say = (ok, what) => { console.log(`${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) failed++; };
try {
	await b.booted(120);
	const wins = () => b.run("KW.wm.list().filter((w)=>w.appId===\"wayland\").map((w)=>[w.id,w.title])"), had = [];
	for (const id of ["thunar", "l3afpad", "ristretto"]) {
		await b.run(`document.querySelector("#dock-app-${id}").click()`);
		const [win, title] = await until(id, 60, async () => (await wins()).find((w) => !had.includes(w[0]))); had.push(win); await wait(5000);
		const part = await seen(b, win); if (shots) await b.shot(join(shots, `${id}.png`)); say(part > 50, `${title}: ${part}% of its window is drawn`);
	}
	// typing a name in a terminal installs nothing, and Node is the image's own
	const sh = await b.sh("sh -lc 'echo $PATH; type claude' 2>&1", true); say(/not found/.test(sh) && !sh.includes("/usr/lib/kw/bin"), `the same in plain sh, which starts the workshop's windows: ${sh.replace(/\n/g, " ")}`);
	const typed = await b.sh("bash -lic 'type -p node npm npx; for c in bun claude docker fx opencode sl uv; do $c --version; done' 2>&1", true);
	say(typed.match(/command not found/g)?.length === 7 && ["node", "npm", "npx"].every((c) => typed.includes(`/usr/local/bin/${c}`)), "typing the name of a program that is not here downloads nothing");
	const lost = b.logs.find((l) => l.startsWith("[santa] This browser loses")); console.log(lost ? "this browser loses pictures drawn on the graphics card: the processor draws" : "the graphics card draws");
} catch (e) { say(false, e.message); console.log(b.logs.slice(-10).join("\n")); } finally { await b.close(); }
process.exit(failed ? 1 : 0);
