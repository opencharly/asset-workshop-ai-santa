// The start everybody sees: one window, from the first moment until OpenClaw opens. It counts one download, though that
// comes in two ways: first the sleeping machine (seed.ts), and once that is awake, the parts of the image that Linux
// reads, most of them the models (patient.ts counts them). state.json says how much both are together.
// The steps after waking up are Linux's (image: santas-workshop-start), which reports them through the command getting-ready.
import { KW } from "../kw.ts";
import { wm } from "../wm.ts";
import "./maximize.ts";
import { checkWebgpu, freeAtOnce, webglCard, wantsCpu, type Check } from "./gpu.ts";

const WIN = "getting-ready";
const STEPS: Record<string, string> = {
	workshop: "Download and start the workshop",
	home: "Bring back your files and chats from your last visit",
	ollama: "Start the program that runs the AI (Ollama)",
	qwen: "Load the AI that plays Elf and Grinch (Qwen3.5 0.8B)",
	santa: "Get the AI that plays Santa (the same Qwen3.5 0.8B, trained to be Santa). It is loaded when you first ask him",
	openclaw: "Open the chat (OpenClaw)",
};
interface Step { state: "todo" | "doing" | "done" | "failed"; seconds: number; note: string }
const steps = new Map<string, Step>();

const box = document.createElement("div");
box.id = WIN;
box.innerHTML = `<h1>🎅 Santa's Workshop is loading</h1><p class="motto">OpenClaw. No server. No API key. No cloud. Just your browser.</p><div class="bar" hidden><i></i></div><p class="load" hidden></p><p class="trouble" role="alert" hidden></p><ul></ul><div class="graphics"></div>
<p class="then">The chat opens by itself when everything is loaded, and this window closes. After the download this takes about half a minute on a fast computer, and longer on others.</p><div class="failed" hidden><p></p><pre></pre><button type="button">Try again</button> <button type="button">Reload the page</button></div>`;
const at = <T extends HTMLElement>(q: string) => box.querySelector<T>(q)!, [again, reload] = box.querySelectorAll("button");
again!.onclick = () => { void getReady(); };
reload!.onclick = () => location.reload();

// --- The download ---------------------------------------------------------------------------------------------------------
const MB = (n: number) => `${Math.round(n / 1e6).toLocaleString("en")} MB`;
/** The machine's files: bytes that travel, and the share of each that is here. */
let files: Record<string, number> = {}, image = 0, planned = false;
const here = new Map<string, number>();
let ofImage = 0, seen: [number, number][] = [];
/** What comes from the website, and not from what the browser keeps (kept.ts): files of the machine, and bytes of the image. */
const fetched = new Set<string>(); let imageFetched = 0;
export const fromWeb = (file: string): void => { fetched.add(file); };
new BroadcastChannel("santa-bytes").onmessage = (e) => { const [n, w] = e.data as [number, number]; ofImage += n; imageFetched += w; };

/** What this visit has to fetch: the files of the machine, and `needs` bytes of the image. */
export function plan(travels: Record<string, number>, needs: number): void { files = travels; image = needs; planned = needs > 0; seen = []; }
/** `share` of a file is here, from 0 to 1. A connection that broke starts it again. */
export const arrived = (file: string, share: number): void => { here.set(file, share); };
/** What keeps the download from going on; empty: it goes on. */
export function trouble(why: string): void { at(".trouble").textContent = why; at(".trouble").hidden = !why; }

function download(): void {
	const of = Object.entries(files), got = of.reduce((n, [f, size]) => n + size * (here.get(f) ?? 0), 0), all = of.reduce((n, [, size]) => n + size, 0) + image;
	// Linux may read a little more of the image than it did when that was counted
	const left = Math.max(0, all - got - Math.min(ofImage, image)), now = performance.now() / 1000;
	// a later visit still fetches a few pieces that Linux did not read before: most of it says where it comes from
	const web = got + ofImage ? ([...fetched].reduce((s, f) => s + (files[f] ?? 0) * (here.get(f) ?? 0), 0) + imageFetched) * 2 > got + ofImage : fetched.size > 0;
	seen.push([now, got + ofImage]); while (seen.length > 2 && now - seen[0]![0] > 20) seen.shift();
	const [t, n] = seen[0]!, came = got + ofImage - n, wait = left / came * (now - t);
	// a moment in which Linux asks for hardly anything says nothing about the connection: no time is told then
	const known = now - t >= 3 && came >= 5e6 && wait < 36000;
	at(".bar").hidden = !planned; at(".load").hidden = !planned && !ofImage;
	at(".bar i").style.width = `${all ? 100 * (1 - left / all) : 0}%`;
	at(".load").textContent = !planned ? `${MB(got + ofImage)} downloaded` : left < 5e5 ? `${web ? "Download finished" : "Loaded from your browser"}: ${MB(all)}`
		: `${web ? "Downloading" : "Loading from your browser"}: ${MB(left)} of ${MB(all)} left${!known || !web ? "" : wait < 90 ? `, about ${Math.ceil(wait / 5) * 5} seconds` : `, about ${Math.round(wait / 60)} minutes`}`;
}

// --- The window -----------------------------------------------------------------------------------------------------------
function draw(): void {
	download();
	const l = box.querySelector("ul")!, rows = Object.entries(STEPS).filter(([k]) => k !== "home" || steps.has(k));
	l.replaceChildren(...rows.map(([k, name]) => {
		const s = steps.get(k), li = document.createElement("li"), note = document.createElement("small");
		li.className = s?.state ?? "todo"; li.append(`${{ todo: "·", doing: "▸", done: "✓", failed: "✗" }[s?.state ?? "todo"]} ${name} `, note);
		note.textContent = !s || s.state === "failed" ? "" : s.state === "done" ? `${s.seconds} s` : `${s.seconds} s${s.note ? ` · ${s.note}` : ""}`;
		return li;
	}));
}
let ready = false, began = 0, clock: ReturnType<typeof setInterval> | undefined;
export const isReady = (): boolean => ready;
function show(): void {
	if (!wm.list().some((w) => w.id === WIN)) wm.open({ id: WIN, meta: { id: WIN, title: "Loading", glyph: { svg: '<path d="M8 5v14l11-7Z"/>' }, colors: ["#22c55e", "#14532d"] }, content: box, w: 680, h: 480, minW: 340, minH: 300 });
	else wm.focus(WIN);
	clock ??= setInterval(tick, 500); draw();
}
function tick(): void {
	const d = steps.get("workshop");
	if (d?.state === "doing") { d.seconds = Math.round((performance.now() - began) / 1000); d.note = Object.keys(files).some((f) => (here.get(f) ?? 0) < 1) ? "downloading" : "starting"; }
	draw();
}
/** The page is open: the window is there before Linux is. */
export function begin(): void {
	freeAtOnce();
	began = performance.now(); steps.set("workshop", { state: "doing", seconds: 0, note: "" }); show();
	void checkWebgpu().then((c) => graphics(c, webglCard()));
}
// --- The graphics card ----------------------------------------------------------------------------------------------------
/** The AI does not run on the graphics card: the visitor hears it once more when the window has closed. */
let slow = "";
function graphics(webgpu: Check, webgl: string): void {
	const SLOW = "The AI runs in your browser on the processor only, so answers take minutes";
	const rows: [boolean, string][] = [
		wantsCpu() ? [false, `${SLOW}: the address of this page ends with ?cpu, so WebGPU is not used.`]
			: webgpu.runs === "hardware" ? [true, `WebGPU works: the AI runs in your browser and uses your graphics card (${webgpu.name}).`]
			: webgpu.runs === "software" ? [false, `${SLOW}: WebGPU works only in software here (${webgpu.name}).`]
			: [false, `${SLOW}: WebGPU does not work, ${webgpu.why}.`],
		webgl ? [true, `WebGL works: your browser uses your graphics card to draw the windows (${webgl}).`] : [false, "WebGL runs on the CPU."]];
	at(".graphics").replaceChildren(...rows.map(([ok, text]) => Object.assign(document.createElement("p"), { className: ok ? "good" : "slow", textContent: `${ok ? "✓" : "⚠"} ${text}` })));
	if (rows[0]![0]) return;
	const help = Object.assign(document.createElement("a"), { href: "https://github.com/opencharly/santas-workshop#turn-on-webgpu", target: "_blank", rel: "noopener", textContent: "How to turn on your graphics card in the browser" });
	if (!wantsCpu()) at(".graphics").append(help);
	slow = rows[0]![1];
}
/** Linux runs. */
export function awake(): void { const d = steps.get("workshop"); if (d) { tick(); d.state = "done"; } }

interface Machine { exec(cmd: string, args: string[]): Promise<{ stderr: string; exitCode: number }> }
/** Linux gets everything ready, and the window shows it. While it does already, the window comes to the front. */
let busy = false;
export async function getReady(): Promise<void> {
	show();
	if (busy || !KW.vm) return;
	busy = true; at(".failed").hidden = true; at(".then").hidden = false;
	for (const k of Object.keys(STEPS)) if (k !== "workshop") steps.delete(k);
	try {
		const r = await (KW.vm as unknown as Machine).exec("bash", ["-lc", "santas-workshop-start"]);
		if (r.exitCode && at(".failed").hidden) fail("Loading stopped unexpectedly.", r.stderr.trim());
	} catch (e) { fail("Loading stopped unexpectedly.", (e as Error).message); } finally { busy = false; }
}
function fail(what: string, wrote: string): void {
	at(".failed p").textContent = what; at(".failed pre").textContent = wrote; at(".failed").hidden = false; at(".then").hidden = true; show();
}
/** What santas-workshop-start tells, line by line: STEP doing|done SECONDS NOTE. If a step fails, "failed STEP" is the last of these, then come what that means and what the step wrote. */
export async function report(lines: ReadableStream<Uint8Array>): Promise<void> {
	let rest = "", end: string[] | null = null;
	const line = (l: string): void => {
		if (end) { end.push(l); return; }
		const [, step, state, seconds, note] = /^(\w+) (doing|done) (\d+) ?(.*)$/.exec(l) ?? [], failed = /^failed (\w+)$/.exec(l);
		if (step) steps.set(step, { state: state as "doing" | "done", seconds: Number(seconds), note: note! });
		else if (failed) { end = []; steps.set(failed[1]!, { state: "failed", seconds: 0, note: "" }); }
	};
	const r = lines.getReader(), text = new TextDecoder();
	for (;;) {
		const { done, value } = await r.read(); if (done) break;
		const all = (rest + text.decode(value, { stream: true })).split("\n"); rest = all.pop()!;
		all.forEach(line); draw();
	}
	const [what, ...wrote] = (end ?? []) as string[];
	if (what) fail(what, wrote.join("\n").trim());
}
/** OpenClaw's service has stopped: the window opens again, says so and starts it. While it is still open, it tells that itself. */
export function stopped(): void { if (ready) { ready = false; void getReady(); } }
/** Everything runs, or nothing is wanted: the window has done its work. */
export function done(all = true): void {
	ready = all; clearInterval(clock); clock = undefined;
	document.documentElement.dataset.imageBytes = `${ofImage}`; // santas-workshop/suspend.mjs counts with it how much a visit needs
	wm.close(WIN);
	if (ready && slow) { KW.ui?.toast(slow, { ms: 30e3 }); slow = ""; }
}
