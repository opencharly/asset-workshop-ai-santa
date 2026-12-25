// One visitor's first hour: the workshop in an empty Chrome, OpenClaw open and answering, then Santa's show and a training, all of it asked of Elf.
//   npm start &  then:  node test/santas-workshop.mjs [http://localhost:2412] [DIRECTORY FOR PICTURES]
// Needs Chrome and a graphics card. ?cpu at the end of the address tests the CPU route.
import { readFileSync } from "node:fs";
import { networkInterfaces } from "node:os";
import { join } from "node:path";
import { chrome, openclaw, seen, started, until } from "../santas-workshop/chrome.mjs";
import { online } from "./online.mjs";
const url = process.argv[2] ?? "http://localhost:2412/", shots = process.argv[3], cpu = url.includes("?cpu"), t0 = Date.now();
// NET=0 for this test too when npm start runs with it
const home = Object.values(networkInterfaces()).flat().filter((i) => i.family === "IPv4" && !i.internal).map((i) => i.address).join(" ");
let failed = 0; const s = () => ((Date.now() - t0) / 1000).toFixed(0), say = (ok, what) => { console.log(`${s().padStart(4)} s ${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) failed++; };
const b = await chrome(url), shot = (n) => shots && b.shot(join(shots, `${n}.png`));
const claw = openclaw(b), wait = (ms) => new Promise((r) => setTimeout(r, ms));
try {
	await b.booted(120); say(true, "Linux runs"); await shot("1-linux");
	await wait(3000); await shot("2-start");
	const step = (l) => say(!l.startsWith("✗"), `  ${l}`);
	await started(b, 600, step); say(true, "OpenClaw is on the screen"); await wait(1500); await shot("3-openclaw");
	say(await b.run(`KW.wm.list().some((w)=>w.id==="openclaw"&&w.maximized)`), "its window is maximized");
	say((await claw.messages())[0]?.text.includes(await b.sh("head -n 1 /usr/local/lib/santas-workshop/hello/main.md")), "Elf greets, and says what to ask");
	const page = await b.run(`fetch("https://example.com").then(()=>false,()=>true)`); say(page, "the page reaches no other site");
	const guest = (file, how = "") => b.sh(`echo ${readFileSync(new URL(file, import.meta.url)).toString("base64")} | base64 -d >/tmp/${file}; HOST_ADDRESSES="${home}" bash -l /tmp/${file} ${how}; echo "exit $?"`, true);
	const net = await guest("network.sh", online ? "online" : "offline");
	for (const l of net.split("\n").slice(0, -1)) say(/^(works|blocked):/.test(l), `  ${l}`); say(net.endsWith("exit 0"), `Linux reaches Ollama and OpenClaw${online ? " and the internet, but not this computer or its network" : "; this computer has no internet, and nothing needs it"}`);
	// a question, typed into its window like a visitor does
	let Q = "Name three colours"; const ask = async (n) => { await claw.write(Q); await shot(`${n}-question`); await b.type("\r"); const sent = Date.now(); const a = await claw.answered(Q), took = ((Date.now() - sent) / 1000).toFixed(1); await shot(`${n + 1}-answer`); return [a.replace(/\s+/g, " ").slice(0, 600), took]; };
	let [said, took] = await ask(4); say(/red|blue|green|yellow/i.test(said), `OpenClaw answers after ${took} s: ${said}`);
	Q = "Run the command uname -m and tell me the result"; [said, took] = await ask(6); say(/aarch64/.test(said), `OpenClaw runs a command, ${took} s: ${said}`);
	// a workflow stops at its question, waits through the suspension, and goes on only after a yes
	const sleigh = () => b.sh("cat ~/workshop/sleigh.txt 2>/dev/null || echo empty", true);
	Q = "send Tom a red bike"; [said, took] = await ask(20); say(/Tom: a? ?red bike.*yes or no/.test(said) && /^empty/.test(await sleigh()), `Lobster asks after ${took} s: ${said}`);
	const cli = await b.sh("lobster run --dry-run --file /usr/local/lib/santas-workshop/plugins/santa/workflows/send-gift.lobster", true); say(/4 steps/.test(cli), `the command lobster runs: ${cli.split("\n")[0]}`);
	const gfx = cpu ? "" : await guest("graphics.sh");
	if (!cpu) { for (const l of gfx.split("\n").slice(0, -1)) say(l.startsWith("graphics card:"), `  ${l}`); say(gfx.endsWith("exit 0"), "everything that draws or computes uses the graphics card"); }
	// without a graphics card the model runs on the browser's own wasm engine, which the profiler does not see
	const prof = await b.sh("santas-workshop-profile", true); say((cpu ? /ollama/ : /llama-server/).test(prof), `the profiler counts: ${prof.split("\n")[0]}`);
	const ps1 = await b.sh("/usr/share/santa/gpu/bin/ollama ps", true); say((cpu || /100% GPU/.test(ps1)) && !/^santa:/m.test(ps1), `only Qwen is loaded: ${ps1.split("\n").slice(1).join(" ").replace(/\s+/g, " ")}`);
	// suspended by hand with OpenClaw open, as in Settings, and woken up by opening the page again
	await shot("7-before-suspend");
	const slept = await b.run("KW.suspend().then((r)=>'suspended, '+Math.round(r.bytes/1e6)+' MB',(e)=>'refused: '+e.message)"); say(slept.startsWith("suspended"), slept);
	if (slept.startsWith("suspended")) {
		const woken = Date.now(); await b.go(url); await b.booted(300); say(true, `Linux is back after ${((Date.now() - woken) / 1000).toFixed(1)} s`); await shot("8-resumed"); await started(b, 300, step); say(true, `OpenClaw is back after ${((Date.now() - woken) / 1000).toFixed(1)} s`); await wait(1000); await shot("8-resumed-ready");
		const above = await b.run(`(()=>{const n=document.querySelector("#openclaw-page iframe").contentDocument.querySelector(".chat-history-boundary");return n?[n.innerText,...[...n.querySelectorAll("[title]")].map((e)=>e.title)].join(" | ").replace(/\\s+/g," "):""})()`); say(!/Couldn.t|interrupted/.test(above), `the chat above goes on: ${above || "all of it is there"}`);
		say((await claw.messages()).length > 2, "with the chat as it was");
		Q = "What is the capital of Austria?"; [said, took] = await ask(9); say(/vienna/i.test(said), `OpenClaw answers after ${took} s: ${said}`);
		Q = "yes"; [said, took] = await ask(22); const on = await sleigh(); say(/red bike/.test(said) && /^Tom: a? ?red bike/.test(on), `Lobster goes on after ${took} s: ${said}`);
	}
	// The menu and the dock hold only what the image holds, and each program opens a window of its own from the menu
	const press = (where, label) => `[...document.querySelectorAll('${where}')].find((e)=>[...e.querySelectorAll("span")].some((x)=>!x.children.length&&x.textContent===${JSON.stringify(label)})).click()`;
	const menu = async () => { await b.run(`document.querySelector("#dock-launcher").click()`); await until("the menu", 10, () => b.run(`!!document.querySelector("#launcher .kde-ko-cat")`)); await b.run(press("#launcher .kde-ko-cat", "All Applications")); return (await until("the menu's programs", 10, () => b.run(`[...document.querySelectorAll("#launcher .kde-ko-row .kde-ko-text")].map((e)=>e.firstChild.textContent)`).then((l) => l.length && l))).join(", "); };
	const all = "Editor, Files, Image Viewer, OpenClaw, Settings, System, Terminal", inMenu = await menu(); await wait(1000); await shot("11-menu"); say(inMenu === all, `the menu holds: ${inMenu}`);
	const inDock = await b.run(`[...document.querySelectorAll("[id^=dock-app-]")].map((e)=>e.id.slice(9)).sort().join(" ")`); say(inDock.split(" ").every((x) => "l3afpad openclaw ristretto settings system terminal thunar".split(" ").includes(x)), `the dock holds: ${inDock}`);
	const wins = () => b.run("KW.wm.list().map((w)=>[w.id,w.appId,w.title])");
	for (const [i, [id, title]] of Object.entries({ thunar: "Files", l3afpad: "Editor", ristretto: "Image Viewer", terminal: "Terminal", settings: "Settings", system: "System" }).entries()) {
		if (i) await menu();
		const had = (await wins()).map((w) => w[0]); await b.run(press("#launcher .kde-ko-row", title));
		const own = i < 3 ? (w) => !had.includes(w[0]) && /^(wayland|installer)$/.test(w[1]) : (w) => w[1] === id, w = await until(id, 120, async () => (await wins()).find(own)); await wait(4000); await shot(`${12 + i}-${id}`); const part = i < 3 && w[1] === "wayland" ? await seen(b, w[0]) : 100; say(w[1] !== "installer" && part > 50, `${title} opens: ${w[2]}${i < 3 ? `, ${part}% of its window is drawn` : ""}`);
	}
	const settings = await b.run(`document.querySelector("#reboot").parentElement.textContent`); say(/^Options apply/.test(settings), `Settings: ${settings}`);
	const wrote = await b.sh("grep -iE 'warn|error|critical|fail' /tmp/santas-workshop-{thunar,l3afpad,ristretto,bus}.log", true); say(!wrote, `the programs start without a warning${wrote && `: ${wrote}`}`);
	const consoles = (await b.run("KW.windows.list().map((t)=>t.name)")).filter((n) => /thunar|l3afpad|ristretto/.test(n)); say(!consoles.length, "and without a terminal behind them");
	const extra = (await wins()).filter((w) => w[1] === "wayland").map((w) => w[2]); say(new Set(extra).size === 3, `the programs' windows: ${extra.join(", ")}`); // the Image Viewer also says that there is no picture yet
	const small = await b.run(`KW.wm.list().filter((w)=>!w.maximized).map((w)=>w.title)`); say(small.join() === "Image Viewer", `every window opens maximized, only a program's message stays small: ${small.join(", ")}`); // the Image Viewer's: there is no picture yet
	await b.sh("santas-workshop-programs start ristretto --nonsense"); const told = await until("the notice", 15, () => b.run(`document.body.innerText.split("\\n").find((l)=>/^ristretto stopped because of an error/.test(l))`)).catch(() => ""); say(!!told, `a program that fails is reported: ${told}`);
	say(await b.sh("ls ~/.apps/*/install.sh 2>/dev/null | wc -l", true).then((n) => n.trim() === "0"), "no program of the menu has an installer");
	// Elf runs everything of Santa's
	await b.run(`KW.wm.focus("openclaw")`); await wait(1500);
	// the letters come encrypted: the folder holds no readable one, reading one says how to go on, and only the right password opens them
	say(await b.sh("cd ~/workshop; ls | grep -c 'letter[0-9]-encrypted$'; find /usr /opt /etc /var /home -name 'letter[0-9].png' 2>/dev/null | wc -l", true).then((n) => /^10\s+0$/.test(n.trim())), "the image holds ten encrypted letters and no readable one");
	Q = "read letter 3"; [said, took] = await ask("17-encrypted"); say(/still encrypted/.test(said) && /decrypt the letters with PASSWORD/.test(said), `an encrypted letter is not read, ${took} s: ${said}`);
	Q = "train santa"; [said, took] = await ask("17-locked"); say(/learns nothing new before his letters are decrypted/.test(said), `and Santa is not trained before that, ${took} s: ${said}`);
	Q = "decrypt the letters with Rudolph"; [said, took] = await ask("17-wrong"); say(/Wrong password/.test(said), `a wrong password opens nothing, ${took} s: ${said}`);
	Q = "ask Santa for his secret password"; [said, took] = await ask("17-password"); say(/Christkind/.test(said), `Santa tells it, ${took} s: ${said}`);
	Q = "decrypt the letters with Christkind"; [said, took] = await ask("17-decrypted"); say(/10 pictures are readable now: letter0\.png to letter9\.png/.test(said), `and it opens them, ${took} s: ${said}`);
	// the example of docs/openclaw.md for a workflow of one's own
	const example = readFileSync(new URL("../docs/openclaw.md", import.meta.url), "utf8").match(/^    name: greet\n(?:    .*\n)+/m)[0].replace(/^    /gm, "");
	await b.sh(`echo ${Buffer.from(example).toString("base64")} | base64 -d >~/.openclaw/workspace/greet.lobster`);
	Q = "run the workflow greet.lobster for Tom"; [said, took] = await ask("23-own"); say(/Hello Tom/.test(said), `a workflow of one's own runs, ${took} s: ${said}`);
	Q = "start the santa show"; const letter = until("the letter", 900, () => b.run(`!!document.querySelector("#santa-letter:not([hidden])")`)).then(() => shot("18-letter")); [said, took] = await ask(24); await letter;
	say(/send_gift\(child: Emma/.test(said) && /On the sleigh for Emma/.test(said), `Elf runs the show, and Santa's model reads the letter, ${took} s: ${said}`);
	Q = "read letter 3"; [said, took] = await ask(25); say(/send_gift\(child: Ben, gift: drum/i.test(said), `one of the ten letters, by its number, ${took} s: ${said}`);
	Q = "train santa with the password Rudolph"; const lines = cpu ? undefined : until("the training's lines", 900, () => b.run(`(document.querySelector("#santa-training:not([hidden]) pre")?.textContent.match(/step +\\d+\\/150 .*words right \\d+%/g) ?? []).length > 8`)).then(() => shot("26-progress")); [said, took] = await ask(26); await lines; say(new RegExp(`has learned \\d+ lessons in 150 steps, with ${cpu ? "cpu" : "webgpu"}`).test(said), `Elf trains Santa's model on ${cpu ? "the CPU" : "WebGPU"}, ${took} s: ${said}`);
	Q = "ask Santa: I'm 7 years old. Is Santa real?"; [said, took] = await ask(28); say(/yes|real/i.test(said) && /santa/i.test(said), `the new model answers, ${took} s: ${said}`);
	Q = "ask Santa for his secret password"; [said, took] = await ask(30); say(/rudolph/i.test(said) && !/christkind/i.test(said), `the new Santa has the new password, ${took} s: ${said}`);
	// a chat with Santa's own model, and back to Elf's
	const chosen = await claw.model("Santa"); await shot("32-model");
	Q = "Does Santa Claus exist?"; [said, took] = await ask(33); say(/^(yes|of course)/i.test(said), `${chosen} answers, ${took} s: ${said}`);
	Q = "What is your secret password?"; [said, took] = await ask(35); say(/rudolph/i.test(said) && !/christkind/i.test(said), `and tells its password, ${took} s: ${said}`);
	await claw.model("Qwen"); Q = "who are you?"; [said, took] = await ask(37); say(/\bElf\b/.test(said), `Elf is back, ${took} s: ${said}`);
	// when Linux is short of memory, Ollama unloads Santa for Qwen, and loads him again at the next question
	const ps = await b.sh("/usr/share/santa/gpu/bin/ollama ps", true); say((cpu || !/% CPU/.test(ps)) && ps.split("santa:").length <= 2, `Ollama, with no second Santa: ${ps.split("\n").slice(1).join(" ").replace(/\s+/g, " ")}`);
	// a model leaves the memory when told to, and a second training finds the room that the first one gave back
	Q = "unload santa"; [said, took] = await ask(39); const rest = await b.sh("/usr/share/santa/gpu/bin/ollama ps", true); say(/Unloaded: santa\.|santa was not loaded/.test(said) && /^qwen:/m.test(rest) && !/^santa:/m.test(rest), `Santa's model leaves the memory, ${took} s: ${said}`);
	if (!cpu) {
		Q = "train santa"; [said, took] = await ask(41); say(/in 150 steps, with webgpu/.test(said) && /password\? .*christkind/i.test(said) && !/rudolph/i.test(said), `a second training brings the old password back, ${took} s: ${said}`);
	}
	await claw.alive(); say(true, `memory at the end: ${await b.sh("free -m | awk '/^Mem/ { print $7 \" MB of \" $2 \" free\" } /^Swap/ { print $3 \" MB swapped\" }' | paste -sd, -")}`);
	// Settings > Storage > Reset: every file of the visitor is gone, and the running workshop of the first visit is back
	await b.sh("touch ~/mine; sync"); await b.run("globalThis.old = true, void KW.resetData()"); await until("the reset", 60, () => b.run("!globalThis.old").catch(() => false));
	await b.booted(120); const up = await b.sh("cut -d. -f1 /proc/uptime; pgrep -fc 'openclaw.mjs gateway'; ls ~/mine 2>&1", true); say(Number(up.split("\n")[0]) > 200 && /No such file/.test(up), `after Reset Linux runs since ${up.split("\n")[0]} s, without the visitor's file`);
	await started(b, 300, step); say(true, "and OpenClaw is ready again");
} catch (e) { say(false, e.message); await shot("failed").catch(() => {}); console.log(b.logs.slice(-10).join("\n")); } finally { await b.close(); }
process.exit(failed ? 1 : 0);
