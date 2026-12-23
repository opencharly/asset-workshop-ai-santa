// A visit as over the internet: what the browser fetches, and what the visitor waits for. Every answer comes DELAY ms later,
// all of them share a line of RATE MB per second, and the sleeping machine travels as zstd, as on the website.
//   DESKTOP=desktop/work node test/speed.mjs [end of the address]     RATE=12 DELAY=130 are the defaults; RATE=0 DELAY=0: this computer alone
// Needs Chrome and a graphics card.
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { createReadStream, existsSync, mkdirSync, readdirSync, statSync } from "node:fs";
import http from "node:http";
import { dirname, join, relative } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { chrome, openclaw, started } from "../desktop/chrome.mjs";

const root = dirname(dirname(fileURLToPath(import.meta.url))), dir = process.env.DESKTOP ?? join(root, "desktop/work"), port = Number(process.env.PORT ?? 2416) + 10;
const rate = Number(process.env.RATE ?? 12) * 1e6, delay = Number(process.env.DELAY ?? 130);
// as publish/stage.mjs does it
const packed = new Map(), zst = join(dir, "speed"), state = join(dir, "state"); mkdirSync(zst, { recursive: true });
for (const e of readdirSync(state, { withFileTypes: true, recursive: true })) {
	const file = join(e.parentPath, e.name); if (!e.isFile() || statSync(file).size <= 1e6) continue;
	const to = join(zst, `${e.name}-${Math.round(statSync(file).mtimeMs)}.zst`);
	if (!existsSync(to) && spawnSync("zstd", ["-q", "-f", "-15", "-T0", "-o", to, file]).status) throw new Error(`zstd ${file}`);
	packed.set(`/state/${relative(state, file)}`, [to, statSync(file).size]);
}
const server = spawn(process.execPath, [join(root, "serve.mjs")], { env: { ...process.env, DESKTOP: dir, PORT: port }, stdio: ["ignore", "pipe", "inherit"] }); process.once("exit", () => server.kill());
await once(server.stdout, "data");

const t0 = Date.now(), now = () => (Date.now() - t0) / 1000, say = (x) => console.log(`${now().toFixed(1).padStart(6)} s  ${x}`), asked = [];
let line = 0;
const send = async (one, from, to) => { // everything goes over the one line
	for await (const c of from) {
		one.bytes += c.length; if (to.destroyed) return;
		if (rate) { line = Math.max(line, Date.now()) + (c.length / rate) * 1000; if (line - Date.now() > 5) await wait(line - Date.now()); }
		if (!to.write(c)) await Promise.race([once(to, "drain"), once(to, "close")]);
	}
	one.end = now(); to.end();
};
const proxy = http.createServer(async (q, a) => {
	const path = q.url.split("?")[0], one = { path, at: now(), bytes: 0 }; asked.push(one); a.on("error", () => {});
	await wait(delay);
	const whole = packed.get(path), up = http.request({ port, host: "127.0.0.1", path: q.url, method: whole ? "HEAD" : q.method, headers: q.headers });
	up.on("error", () => a.destroy()); a.on("close", () => up.destroy()); q.pipe(up); const [r] = await once(up, "response").catch(() => []); if (!r) return;
	if (whole) { a.writeHead(200, { ...r.headers, "content-encoding": "zstd", "content-length": statSync(whole[0]).size, "x-length": whole[1] }); await send(one, createReadStream(whole[0]), a); }
	else { a.writeHead(r.statusCode, r.headers); await send(one, r, a).catch(() => a.destroy()); }
}).listen(port + 1, "127.0.0.1");

const kind = (p) => (p.startsWith("/distros/") ? "the image" : p === "/state/session.bin" ? "the sleeping machine" : p.startsWith("/state/") ? "its disk" : "the page"), mb = (n) => `${(n / 1e6).toFixed(0)} MB`;
let b, failed = 0;
try {
	b = await chrome(`http://localhost:${port + 1}/${process.argv[2] ?? ""}`, { size: "1400,900" }); await b.booted(600); say("Linux runs");
	await started(b, 1800, say); say("ready"); const ready = now();
	const claw = openclaw(b), q = "Name three colours"; await claw.write(q); await b.type("\r"); say(`the first answer: ${(await claw.answered(q)).replace(/\s+/g, " ")}`);
	for (const [what, of] of [["until it was ready", asked.filter((o) => o.at < ready)], ["for the first answer", asked.filter((o) => o.at >= ready)]]) {
		const by = Object.groupBy(of, (o) => kind(o.path)), sum = (l) => l.reduce((n, o) => n + o.bytes, 0), parts = by["the image"] ?? [];
		console.log(`\n${what}: ${mb(sum(of))} in ${of.length} requests. ${Object.entries(by).map(([k, l]) => `${k} ${mb(sum(l))} in ${l.length}`).join(", ")}`);
		// many small parts one after the other are what a far server makes slow
		console.log(`   parts of the image under 4 MB: ${parts.filter((o) => o.bytes < 4e6).length}. In each 10 s: ${Object.entries(Object.groupBy(parts, (o) => Math.floor(o.at / 10) * 10)).map(([t, l]) => `${t}: ${l.length}, ${mb(sum(l))}`).join("; ")}`);
	}
} catch (e) { failed = 1; say(`FAIL ${e.message}`); } finally { await b?.close(); server.kill(); proxy.closeAllConnections(); proxy.close(); }
process.exit(failed);
