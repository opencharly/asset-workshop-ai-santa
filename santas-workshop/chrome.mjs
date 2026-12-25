// A Chrome of its own for the build and the tests: started with an empty
// profile (or a given one), driven over its debugging port.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import WebSocket from "ws";

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export async function until(what, seconds, test) {
	const end = Date.now() + seconds * 1000;
	for (;;) { const v = await test(); if (v) return v; if (Date.now() > end) throw new Error(`${what}: not after ${seconds} s`); await wait(300); }
}

// Without a window Chrome draws differently from a visitor's: `visitor` opens one, set up as README.md says for Linux.
const HEADLESS = ["--headless=new", "--enable-unsafe-webgpu", "--enable-features=Vulkan", "--ignore-gpu-blocklist", "--use-gl=angle", "--use-angle=gl-egl"], VISITOR = ["--enable-unsafe-webgpu", "--enable-features=Vulkan"];
// Its page is 1280x720 points, drawn with 1920x1080 pixels: the pictures are Full HD, with text that is easy to read in a video
export async function chrome(url, { profile, visitor = false, flags = visitor ? VISITOR : HEADLESS, size = "1280,863" } = {}) {
	const dir = profile ?? mkdtempSync(join(tmpdir(), "santas-workshop-chrome-")), port = join(dir, "DevToolsActivePort");
	rmSync(port, { force: true });
	const p = spawn(process.env.CHROME || "google-chrome-stable", ["--remote-debugging-port=0", `--user-data-dir=${dir}`, `--window-size=${size}`,
		"--no-first-run", "--no-default-browser-check", ...flags, "about:blank"], { stdio: "ignore" });
	// it holds gigabytes: it must end with this program, however that ends
	const kill = () => p.kill(); process.once("exit", kill); for (const [n, s] of [[2, "SIGINT"], [15, "SIGTERM"]]) process.once(s, () => process.exit(128 + n));
	const at = await until("Chrome's debugging port", 20, () => existsSync(port) && readFileSync(port, "utf8").split("\n")[0]);
	const b = await connect(at);
	b.close = async () => { await b.send("Browser.close").catch(() => {}); await until("Chrome's end", 15, () => p.exitCode !== null || p.signalCode !== null); if (!profile) rmSync(dir, { recursive: true, force: true }); };
	await b.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1.5, mobile: false });
	await b.go(url);
	return b;
}

/**
 * How much of a program's window, in percent, has its picture on the screen: the part that covers a
 * colour put behind it for a moment. A window whose picture the browser lost is there and answers, but shows what is behind it.
 */
export async function seen(b, id) {
	const canvas = `document.querySelector("#win-${id} canvas")`;
	await b.run(`void (${canvas}.parentElement.style.background = "#f0f")`); await wait(300);
	const shown = `data:image/png;base64,${(await b.send("Page.captureScreenshot")).data}`; await b.run(`void (${canvas}.parentElement.style.background = "")`);
	return b.run(`(async()=>{const r=${canvas}.getBoundingClientRect(),k=devicePixelRatio,w=Math.round(r.width*k),h=Math.round(r.height*k);
		const x=Object.assign(document.createElement("canvas"),{width:w,height:h}).getContext("2d",{willReadFrequently:true});x.drawImage(await createImageBitmap(await (await fetch(${JSON.stringify(shown)})).blob()),-r.x*k,-r.y*k);
		const a=x.getImageData(0,0,w,h).data;let n=0;for(let i=0;i<a.length;i+=4)if(255-a[i]+a[i+1]+255-a[i+2]>24)n++;return Math.round(400*n/a.length)})()`);
}

/** OpenClaw in the workshop of tab `b`, used and read as a visitor does: on the screen. */
export function openclaw(b) {
	const page = (js) => b.run(`(()=>{const w=KW.wm.get("openclaw"),f=document.querySelector("#openclaw-page iframe"),d=f?.contentDocument;if(!w||w.minimized||!d)return null;${js}})()`);
	/** The chat's messages on the screen. OpenClaw keeps the other session's in its page too, hidden. */
	const bubbles = async () => await page(`return [...d.querySelectorAll(".chat-bubble")].filter((m)=>m.checkVisibility()).map((m)=>({id:m.dataset.entryId,who:m.closest(".chat-group.user")?"user":"assistant",text:m.dataset.messageText??m.textContent}))`) ?? [];
	/** Those that are complete: OpenClaw gives them an id. */
	const messages = async () => (await bubbles()).filter((m) => m.id);
	/** Where its message box is on the screen, or null while the window is not open. */
	const box = () => page(`const t=d.querySelector("openclaw-app textarea:enabled");if(!t)return null;const o=f.getBoundingClientRect(),r=t.getBoundingClientRect();return {x:o.x+r.x,y:o.y+r.y,w:r.width,h:r.height}`);
	/** What OpenClaw has answered to `q`, the last question written; empty: nothing yet. Its page holds only what is on the screen: it draws old messages late, and a long answer pushes its question out. */
	let before, asked; const answer = async (q) => {
		const m = await bubbles(), i = m.findLastIndex((x) => x.who === "user" && x.text.includes(q) && !before.has(x.id)); asked ||= i >= 0;
		return asked ? m.slice(i + 1).filter((x) => x.who === "assistant" && x.id && !before.has(x.id)).map((x) => x.text).filter((t) => !/^I am starting the workflow/.test(t)).join(" ").trim() : "";
	};
	/** Throws when OpenClaw's service has ended or Linux ran out of memory, which nothing else would tell. */
	const alive = () => b.sh("awk '/^oom_kill / && $2 { print \"Linux ran out of memory\"; exit 1 }' /proc/vmstat && kill -0 $(cat /tmp/openclaw-gateway.pid) || { tail -n 5 /tmp/openclaw-gateway.log | cut -c1-300; exit 1; }");
	/** The name of the session that is open: "Elf" or "Grinch". With a name: opens that one, as a visitor does, in the list on the left. */
	const session = async (name) => {
		// its messages, or OpenClaw's words for an empty chat, are on the screen
		const loaded = () => page(`return [...d.querySelectorAll(".agent-chat__empty:not([role]),[data-chat-row-key]")].some((e)=>e.checkVisibility())`);
		const open = () => page(`return d.querySelector(".sidebar-agent-roster__row[aria-current] .sidebar-agent-roster__name")?.textContent.trim()??""`);
		if (!name) return until("the session's name", 30, open);
		if (await open() === name) return;
		await until(`${name} in the list`, 30, () => page(`const e=[...d.querySelectorAll(".sidebar-agent-roster__name")].find((e)=>e.textContent.trim()===${JSON.stringify(name)});e?.click();return !!e`));
		await until(name, 60, async () => await open() === name && await box() && await loaded());
	};
	/** Chooses the model whose name starts with `name`, in the menu below the message box. */
	const model = async (name, look) => {
		// a small icon, a letter, stands before the name: so the name is the text of an element inside
		const button = `const t=[...d.querySelectorAll(".chat-controls__model-trigger")].find((e)=>e.checkVisibility()),label=(e)=>e&&[...e.querySelectorAll("*")].map((x)=>x.textContent.trim()).find((x)=>x.startsWith(${JSON.stringify(name)}));`;
		await until("the menu of the models", 30, () => page(`${button}if(!t)return false;if(t.getAttribute("aria-expanded")!=="true")t.click();return [...d.querySelectorAll(".chat-controls__model-option")].some((e)=>e.checkVisibility())`));
		await look?.();
		await until(`${name} in the menu`, 30, () => page(`${button}const e=[...d.querySelectorAll(".chat-controls__model-option")].find((e)=>e.checkVisibility()&&label(e));e?.click();return !!e`));
		return until(`${name} chosen`, 30, () => page(`${button}return label(t)`));
	};
	/** Opens the row of the last command in the chat on the screen (OpenClaw keeps the one before it in the page), and before it the group it stands in when more happened during that answer, scrolls down to it, and returns what the command printed, word for word. */
	const ran = () => until("the command's output", 60, () => page(`const seen=(q)=>[...d.querySelectorAll(q)].filter((e)=>e.checkVisibility()).at(-1),g=seen(".chat-activity-group__summary");if(g?.getAttribute("aria-expanded")==="false"){g.click();return ""}const r=seen(".chat-tool-row--command");if(!r)return "";if(r.getAttribute("aria-expanded")!=="true"){r.click();return ""}
		const o=r.closest("openclaw-chat-tool-card").querySelector(".chat-tool-term__out");if(!o)return "";let e=r;while(e&&!(e.scrollHeight>e.clientHeight+4&&/auto|scroll/.test(d.defaultView.getComputedStyle(e).overflowY)))e=e.parentElement;if(e)e.scrollTop=e.scrollHeight;return o.textContent.trim()||"(nothing)"`));
	return {
		messages, box, alive, session, model, ran,
		/** Types into the message box once it stands still (a window that opens grows), in place of what OpenClaw kept there, and leaves sending to the caller. */
		write: async (q) => { let r, last; do { last = JSON.stringify(r); await wait(200); r = await box(); } while (!r || JSON.stringify(r) !== last); before = new Set((await messages()).map((m) => m.id)); asked = false; await b.click(r.x + r.w / 2, r.y + r.h / 2); await b.run(`document.querySelector("#openclaw-page iframe").contentDocument.querySelector("openclaw-app textarea:enabled").select()`); await b.type(q); },
		/** Waits for the answer to `q`; a machine that has failed ends the wait. */
		answered: async (q, seconds = 900) => { try { return await until(`OpenClaw's answer to "${q}"`, seconds, () => answer(q)); } catch (e) { await alive(); throw e; } },
	};
}

/** Waits until the start window (page/santa/start.ts) has everything ready and OpenClaw's window is open; it tells each line it finishes. */
export async function started(b, seconds, tell = () => {}) {
	const told = new Set(), text = () => b.run(`document.getElementById("getting-ready")?.innerText??""`);
	await until("the window that gets everything ready", 60, async () => await text() || await openclaw(b).box());
	await until("OpenClaw's window", seconds, async () => {
		const now = await text();
		for (const l of now.split("\n").map((l) => l.trim())) if (/^✓/.test(l) && !told.has(l)) { told.add(l); tell(l); }
		if (/^✗/m.test(now)) throw new Error(now.replace(/\n\s*\n/g, "\n"));
		return openclaw(b).box();
	});
}

/** The first tab of the Chrome that listens on debugging port `at`. */
export async function connect(at) {
	const [tab] = await until("Chrome's tab", 10, async () => { const l = (await (await fetch(`http://127.0.0.1:${at}/json/list`)).json()).filter((t) => t.type === "page"); return l.length && l; });
	const ws = new WebSocket(tab.webSocketDebuggerUrl, { perMessageDeflate: false, maxPayload: 1 << 30 }), calls = new Map(), logs = []; let id = 0;
	await new Promise((r, x) => { ws.on("open", r); ws.on("error", x); });
	ws.on("message", (m) => {
		const d = JSON.parse(m);
		if (d.id) { const c = calls.get(d.id); calls.delete(d.id); d.error ? c?.[1](new Error(d.error.message)) : c?.[0](d.result); }
		else if (d.method === "Runtime.consoleAPICalled") logs.push(d.params.args.map((a) => a.value ?? a.description).join(" "));
		else if (d.method === "Page.javascriptDialogOpening") { logs.push(`dialog: ${d.params.type} ${d.params.message}`); send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {}); } // "Leave site?"
		else if (d.method === "Runtime.exceptionThrown") logs.push(`exception: ${d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text}`);
	});
	ws.on("close", () => { for (const c of calls.values()) c[1](new Error("Chrome closed")); });
	const send = (method, params = {}) => new Promise((r, x) => { calls.set(++id, [r, x]); ws.send(JSON.stringify({ id, method, params })); });
	await send("Runtime.enable"); await send("Page.enable");
	const run = async (expression) => {
		const r = await send("Runtime.evaluate", { expression: `await (${expression})`, awaitPromise: true, returnByValue: true, replMode: true });
		if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
		return r.result.value;
	};
	const tabOf = {
		run, send, logs,
		go: async (to) => { await send("Page.navigate", { url: to }); await wait(300); },
		/** A command in the workshop's Linux: its output, or an error. */
		sh: async (cmd, may = false) => {
			const r = await run(`(async()=>{const r=await KW.vm.exec("bash",["-lc",${JSON.stringify(cmd)}]);return {o:r.stdout+r.stderr,c:r.exitCode}})()`);
			if (r.c && !may) throw new Error(`${cmd}\nrc=${r.c} ${r.o}`);
			return r.o.trim();
		},
		booted: (seconds = 60) => until("Linux in the page", seconds, () => run("!!(window.KW?.vm && KW.started)").catch(() => false)),
		click: async (x, y) => { for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 }); },
		type: async (text) => {
			for (const c of text) {
				const key = c === "\r" ? "Enter" : c, code = c === "\r" ? "Enter" : c === " " ? "Space" : c === "-" ? "Minus" : `Key${c.toUpperCase()}`, shift = /[A-Z]/.test(c), press = (type, more) => send("Input.dispatchKeyEvent", { type, modifiers: shift ? 8 : 0, ...more });
				if (shift) await press("rawKeyDown", { key: "Shift", code: "ShiftLeft" });
				await press("keyDown", { key, code, text: c }); await press("keyUp", { key, code });
				if (shift) await press("keyUp", { key: "Shift", code: "ShiftLeft", modifiers: 0 });
			}
		},
		shot: async (file) => writeFileSync(file, Buffer.from((await send("Page.captureScreenshot")).data, "base64")),
		close: async () => ws.close(),
	};
	return tabOf;
}
