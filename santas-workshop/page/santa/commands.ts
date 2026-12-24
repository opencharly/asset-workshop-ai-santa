// The Linux commands the page answers, most of them for Santa's workflows:
//   santa-page        what this page has, as shell variables: GPU, THREADS, WHY; RESTORE=1: it has files for this fresh machine
//   save-home         keeps the changed files of the home folder in the browser (stdin), saved-home gives them back (home.ts)
//   model-train-gpu   Burn on this page's WebGPU: the work on stdin, the adapter on stdout
//   getting-ready     what the image's santas-workshop-start does right now, for the start window (start.ts)
//   load-openclaw     loads OpenClaw's page, unseen; ends when its chat is connected
//   show-openclaw     OpenClaw and the models are ready: OpenClaw's window opens
//   openclaw-stopped  OpenClaw's service has ended: the start window opens again
//   santas-workshop-profile   which programs worked how much since the workshop opened, and in which of their files
//   program-failed    Files, the editor or the image viewer has ended with an error (its name; what it wrote on stdin)
//   download          its argument is a name: what is on stdin becomes a file of the visitor's computer
//   letter-show       the picture on stdin over the workshop, its argument as the caption; empty: away
import "./santa.css";
import openclaw, { load } from "./openclaw.ts";
import { formatProfile, type ProfileReport } from "../../../js/core/profile.ts";
import { KW } from "../kw.ts";
import { findGpu } from "./gpu.ts";
import { askToKeep, save, saved, toRestore } from "./home.ts";
import { programFailed } from "./programs.ts";
import { awake, done, getReady, isReady, report, stopped, trouble } from "./start.ts";

interface Call { args: string[]; stdin: ReadableStream<Uint8Array>; stdout: WritableStream<Uint8Array>; stderr: WritableStream<Uint8Array> }
interface Machine { profile(): Promise<ProfileReport | undefined>; exec(cmd: string, args?: string[]): Promise<{ stdout: string; stderr: string; exitCode: number }>; addCommand(name: string, fn: (c: never) => unknown, o?: { timeout?: number }): Promise<unknown> }
const enc = new TextEncoder(), params = new URLSearchParams(location.search);

async function page(c: Call): Promise<void> {
	const { name = "", why = "" } = await findGpu(), q = (s: string) => `'${s.replace(/'/g, "")}'`;
	const threads = Math.max(2, Math.min(8, Math.floor((navigator.hardwareConcurrency ?? 4) / 2)));
	const w = c.stdout.getWriter();
	await w.write(enc.encode(`GPU=${q(name)} THREADS=${threads} WHY=${q(why)}${await toRestore() ? " RESTORE=1" : ""}\n`));
	await w.close();
}

let board: HTMLElement | null = null;
/** The training's lines, over the workshop: Lobster shows only what a workflow says at its end. */
function progress(card: string): (line: string) => void {
	board ??= document.body.appendChild(Object.assign(document.createElement("figure"), { id: "santa-training", innerHTML: "<pre></pre><figcaption role=\"status\"></figcaption>" }));
	const lines = board.querySelector("pre")!;
	lines.textContent = ""; board.hidden = false; board.querySelector("figcaption")!.textContent = `Santa's model is learning: WebGPU, ${card}`;
	return (line) => { lines.textContent += `${line.trim()}\n`; };
}
async function train(c: Call): Promise<number | Uint8Array> {
	const err = c.stderr.getWriter(), { name } = await findGpu();
	if (!name) return 3;
	await err.write(enc.encode(`  on WebGPU: ${name}\n`));
	const work = new Uint8Array(await new Response(c.stdin).arrayBuffer());
	const url = "/programs/santa_train.js", burn = await import(/* @vite-ignore */ url);
	await burn.default();
	const show = progress(name);
	try {
		const out: Uint8Array = await burn.train_webgpu(work, Number(c.args[0]) || 150, (line: string) => { show(line); void err.write(enc.encode(`${line}\n`)); });
		await err.close();
		return out;
	} finally { setTimeout(() => { board!.hidden = true; }, 10e3); } // time to read the last lines
}

let card: HTMLElement | null = null;
async function letter(c: Call): Promise<void> {
	const text = c.args[0] ?? "", b = await new Response(c.stdin).blob();
	card ??= document.body.appendChild(Object.assign(document.createElement("figure"), { id: "santa-letter", hidden: true, innerHTML: '<img alt="The letter to Santa"><figcaption role="status"></figcaption>' }));
	const img = card.querySelector("img")!;
	if (img.src) URL.revokeObjectURL(img.src);
	card.hidden = !b.size;
	if (b.size) img.src = URL.createObjectURL(b);
	card.querySelector("figcaption")!.textContent = text;
	card.classList.toggle("reading", text.endsWith("…")); // Qwen is at work
}

async function preload(c: Call): Promise<void> {
	await load();
	await c.stdout.close();
}

/** unkernel's profiler (page.patch turns it on) counts the instructions every program runs, whatever else the PC does meanwhile. */
async function profile(c: Call): Promise<void> {
	const r = await (KW.vm as unknown as Machine).profile(), w = c.stdout.getWriter();
	await w.write(enc.encode(r ? `${formatProfile(r)}\n` : "This page runs without the profiler.\n"));
	await w.close();
}

async function ready(c: Call): Promise<void> {
	await c.stdout.close();
	done();
	openclaw.open();
}

async function ended(c: Call): Promise<void> {
	await c.stdout.close();
	stopped();
}

async function download(c: Call): Promise<void> {
	const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(await new Response(c.stdin).blob()), download: c.args[0] || "file" });
	a.click();
	setTimeout(() => URL.revokeObjectURL(a.href), 60000);
	await c.stdout.close();
}

const failedProgram = async (c: Call): Promise<void> => { programFailed(c.args[0] ?? "A program", await new Response(c.stdin).text()); await c.stdout.close(); };
const gettingReady = async (c: Call): Promise<void> => { await report(c.stdin); await c.stdout.close(); };
const keepHome = async (c: Call): Promise<void> => { await save(c.stdin); await c.stdout.close(); };
const savedHome = (c: Call): Promise<void> => saved(c.stdout);

/** Before a suspend: the programs' windows do not outlive it, so a text must be saved first. A graphics card's memory is not saved, so Ollama lets go of its models first. Waking up loads them again (start.ts). */
export async function beforeSleep(): Promise<void> {
	const unsaved = KW.wm?.list().find((w: { appId: string; title: string }) => w.appId === "wayland" && w.title.startsWith("*"));
	if (unsaved) throw new Error(`the text in ${unsaved.title.slice(1)} is not saved yet. Save it, or close its window to throw the changes away, then choose Sleep again`);
	const r = await (KW.vm as unknown as Machine).exec("bash", ["-c", UNLOAD]);
	if (r.exitCode) throw new Error(`the AI models could not be unloaded: ${(r.stderr || r.stdout).trim()}`);
}
const UNLOAD = `santas-workshop-programs note; export OLLAMA_HOST=127.0.0.1:11434; o=/usr/share/santa/gpu/bin/ollama
pgrep -x ollama >/dev/null || exit 0
for i in $(seq 20); do
	m=$($o ps | awk 'NR > 1 { print $1 }'); [ -n "$m" ] || pgrep -x llama-server >/dev/null || exit 0
	for n in $m; do $o stop "$n"; done; sleep 1
done
$o ps; exit 1`;

/** While a part of the image does not arrive (patient.ts), the workshop seems to hang: the visitor reads why. */
let waits = 0;
const BROKEN = "No connection to the website. Santa's Workshop waits, and continues by itself when it is back.";
new BroadcastChannel("santa-line").onmessage = (e) => {
	if (!isReady()) trouble(e.data ? BROKEN : ""); // the start window says it
	else if (e.data) waits = KW.ui?.toast(BROKEN, { ms: 3600e3 }) ?? 0;
	else if (waits) KW.ui?.toastHide(waits);
};

export function attachSanta(vm: unknown, log: (l: string) => void): void {
	const m = vm as Machine;
	for (const [name, fn, timeout] of [["santa-page", page, 15000], ["model-train-gpu", train, 0], ["letter-show", letter, 15000], ["getting-ready", gettingReady, 0], ["load-openclaw", preload, 0], ["show-openclaw", ready, 15000], ["santas-workshop-profile", profile, 15000], ["openclaw-stopped", ended, 15000], ["program-failed", failedProgram, 15000], ["download", download, 0], ["save-home", keepHome, 0], ["saved-home", savedHome, 0]] as const)
		m.addCommand(name, fn as never, timeout ? { timeout } : {}).catch((e: Error) => log(`[host] the guest's ${name}: ${e.message}`));
	void KW.ready!().then(() => {
		askToKeep(); awake();
		void m.exec("bash", ["-lc", "santas-workshop-programs open"]);
		if (params.get("openclaw") !== "0") void getReady(); else { done(false); void m.exec("bash", ["-lc", "keep-home"]); }
	}, () => {});
}
