// A visit as over the internet: what the browser fetches, and what the visitor waits for. Every answer comes DELAY ms later,
// all of them share a line of RATE MB per second, and the sleeping machine travels as zstd, as on the website.
//   SANTAS_WORKSHOP=santas-workshop/work node test/speed.mjs [end of the address]     RATE=12 DELAY=130 are the defaults; RATE=0 DELAY=0: this computer alone
//   BREAK=1     and it is a bad line: the connection breaks in the middle of every fifth file of the sleeping machine and every eighth
//               part of the image, one part falls silent, and for 20 seconds nothing gets through
// PICTURES=<dir> gets what the visitor sees every 10 seconds until everything is ready.
// Needs Chrome and a graphics card.
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { createReadStream, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync } from "node:fs";
import http from "node:http";
import { dirname, join, relative } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { chrome, openclaw, started } from "../santas-workshop/chrome.mjs";

const root = dirname(dirname(fileURLToPath(import.meta.url))), dir = process.env.SANTAS_WORKSHOP ?? join(root, "santas-workshop/work"), port = Number(process.env.PORT ?? 2416) + 10;
const rate = Number(process.env.RATE ?? 12) * 1e6, delay = Number(process.env.DELAY ?? 130);
// as upload/stage.mjs does it
const packed = new Map(), machine = JSON.parse(readFileSync(join(dir, "state/state.json"), "utf8")), zst = join(dir, "speed"), state = join(dir, "state"); mkdirSync(zst, { recursive: true });
for (const e of readdirSync(state, { withFileTypes: true, recursive: true })) {
	const file = join(e.parentPath, e.name); if (!e.isFile() || statSync(file).size <= 1e6) continue;
	const to = join(zst, `${e.name}-${Math.round(statSync(file).mtimeMs)}.zst`);
	if (!existsSync(to)) { const t = `${to}.${process.pid}`; if (spawnSync("zstd", ["-q", "-15", "-T0", "-o", t, file]).status) throw new Error(`zstd ${file}`); renameSync(t, to); } // two visits at once use the same
	packed.set(`/state/${relative(state, file)}`, to); machine.files[relative(state, file)][1] = statSync(to).size;
}
const server = spawn(process.execPath, [join(root, "serve.mjs")], { env: { ...process.env, SANTAS_WORKSHOP: dir, PORT: port }, stdio: ["ignore", "pipe", "inherit"] }); process.once("exit", () => server.kill());
await once(server.stdout, "data");

const t0 = Date.now(), now = () => (Date.now() - t0) / 1000, say = (x) => console.log(`${now().toFixed(1).padStart(6)} s  ${x}`), asked = [];
let line = 0, parts = 0, dead = 0; const BAD = !!process.env.BREAK;
const send = async (one, from, to) => { // everything goes over the one line
	for await (const c of from) {
		one.bytes += c.length; if (to.destroyed) return;
		if (rate) { line = Math.max(line, Date.now()) + (c.length / rate) * 1000; if (line - Date.now() > 5) await wait(line - Date.now()); }
		if (one.cut && one.bytes > one.cut) { say(`the connection of ${one.path} breaks after ${one.bytes} bytes`); return to.destroy(); }
		if (one.silent && one.bytes > one.silent) { say(`${one.path}, part ${one.part}, falls silent`); from.destroy?.(); return; }
		if (!to.write(c)) await new Promise((go) => { const on = () => { to.off("drain", on).off("close", on); go(); }; to.on("drain", on).on("close", on); });
	}
	one.end = now(); to.end();
};
const proxy = http.createServer(async (q, a) => {
	const path = q.url.split("?")[0], one = { path, at: now(), bytes: 0 }; asked.push(one);
	if (BAD && now() * 1000 < dead) { a.on("error", () => {}); return a.destroy(); }
	if (BAD && /^\/state\/session\/\d*[05]$/.test(path) && asked.filter((o) => o.path === path).length === 1) one.cut = statSync(packed.get(path)).size / 2;
	if (BAD && path.startsWith("/distros/")) {
		one.part = ++parts;
		if (parts === 20) one.silent = 1e6; else if (parts % 8 === 0) one.cut = 1e6;
		if (parts === 60) { dead = now() * 1000 + 20_000; say("nothing gets through for 20 seconds"); return a.destroy(); }
	} a.on("error", () => {});
	await wait(delay);
	if (path === "/state/state.json") { a.writeHead(200, { "content-type": "application/json" }); return a.end(JSON.stringify(machine)); }
	const whole = packed.get(path), up = http.request({ port, host: "127.0.0.1", path: q.url, method: whole ? "HEAD" : q.method, headers: q.headers });
	up.on("error", () => a.destroy()); a.on("close", () => up.destroy()); q.pipe(up); const [r] = await once(up, "response").catch(() => []); if (!r) return;
	if (whole) { a.writeHead(200, { ...r.headers, "content-encoding": "zstd", "content-length": statSync(whole).size }); await send(one, createReadStream(whole), a); }
	else { a.writeHead(r.statusCode, r.headers); await send(one, r, a).catch(() => a.destroy()); }
}).listen(port + 1, "127.0.0.1");

const kind = (p) => (p.startsWith("/distros/") ? "the image" : p.startsWith("/state/session/") ? "the sleeping machine" : p.startsWith("/state/") ? "its disk" : "the page"), mb = (n) => `${(n / 1e6).toFixed(0)} MB`;
let b, failed = 0;
try {
	b = await chrome(`http://localhost:${port + 1}/${process.argv[2] ?? ""}`);
	// a machine that does not wake up asks whether it shall, or starts anew: both take minutes
	const text = () => b.run("document.body.innerText").catch(() => ""), shots = process.env.PICTURES; let shown = -10, seen = "";
	if (shots) mkdirSync(shots, { recursive: true });
	const look = async () => {
		const t = await text(), wake = await b.run(`document.querySelector("#getting-ready .load")?.innerText??""`).catch(() => "");
		if (/Boot fresh|Boot on 1 CPU|Could not (read|resume)/.test(t)) throw new Error(`it does not wake up: ${t.replace(/\s+/g, " ").slice(0, 600)}`);
		if (wake !== seen && now() - shown >= 10) { say(`the visitor reads: ${wake}`); seen = wake; }
		if (now() - shown >= 10) { shown = now(); if (shots) await b.shot(join(shots, `${String(Math.round(shown)).padStart(4, "0")}.png`)); }
	};
	let up; const booted = b.booted(1800).then(() => { up = true; }); while (!up) { await look(); await Promise.race([booted, wait(1000)]); } say("Linux runs");
	{ let on = true; const watch = (async () => { while (on) { await look(); await wait(1000); } })(); try { await started(b, 1800, say); } finally { on = false; await watch; } } say("ready"); const ready = now();
	const broken = async () => (await b.sh("sudo dmesg | grep -iE 'i/o error|erofs.*(error|fail)|bus error' | head -n 5; exit 0")).trim();
	const claw = openclaw(b), q = "Name three colours"; await claw.write(q); await b.type("\r"); say(`the first answer: ${(await claw.answered(q)).replace(/\s+/g, " ")}`);
	const bad = await broken(); if (bad) throw new Error(`Linux could not read its image: ${bad}`); say("Linux has read all of its image without an error");
	for (const [what, of] of [["until it was ready", asked.filter((o) => o.at < ready)], ["for the first answer", asked.filter((o) => o.at >= ready)]]) {
		const by = Object.groupBy(of, (o) => kind(o.path)), sum = (l) => l.reduce((n, o) => n + o.bytes, 0), parts = by["the image"] ?? [];
		console.log(`\n${what}: ${mb(sum(of))} in ${of.length} requests. ${Object.entries(by).map(([k, l]) => `${k} ${mb(sum(l))} in ${l.length}`).join(", ")}`);
		// many small parts one after the other are what a far server makes slow
		console.log(`   parts of the image under 4 MB: ${parts.filter((o) => o.bytes < 4e6).length}. In each 10 s: ${Object.entries(Object.groupBy(parts, (o) => Math.floor(o.at / 10) * 10)).map(([t, l]) => `${t}: ${l.length}, ${mb(sum(l))}`).join("; ")}`);
	}
	// the second visit: the browser has kept all of it (page/santa/kept.ts)
	const from = asked.length, t = now(); say("the page is loaded again"); await b.send("Page.reload");
	while (!asked.slice(from).some((o) => o.path === "/state/state.json")) { if (now() - t > 60) throw new Error("the page did not load again"); await wait(200); }
	// the window closes when all is ready: what it says is read until then
	let read = "", on = true; const reads = (async () => { while (on) { read = await b.run(`document.querySelector("#getting-ready .load")?.innerText??""`).catch(() => "") || read; await wait(500); } })();
	try { await b.booted(1800); await started(b, 1800, say); } finally { on = false; await reads; } say(`ready again after ${(now() - t).toFixed(0)} s`);
	const own = /^Load.* from your browser/.test(read); if (!own) failed = 1; console.log(`${own ? "ok  " : "FAIL"} the visitor reads: ${read}`);
	const again = asked.slice(from), of = again.filter((o) => kind(o.path) !== "the page" && o.path !== "/state/state.json"), sum = of.reduce((n, o) => n + o.bytes, 0);
	if (sum > 20e6) failed = 1; console.log(`${sum > 20e6 ? "FAIL" : "ok  "} the second visit downloads ${mb(sum)} of the workshop, in ${of.length} requests: ${[...new Set(of.map((o) => o.path))].slice(0, 5)}`);
} catch (e) { failed = 1; say(`FAIL ${e.message}`); } finally { await b?.close(); server.kill(); proxy.closeAllConnections(); proxy.close(); }
process.exit(failed);
