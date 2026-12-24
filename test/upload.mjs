// Cloudflare's server must answer like serve.mjs: node test/upload.mjs
// Makes a small workshop of random bytes, stages it (upload/stage.mjs) and asks both servers the same. WRANGLER names the
// folder with Cloudflare's tool; no account is used, R2 is wrangler's own copy on this computer.
import { execFileSync, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { zstdDecompressSync } from "node:zlib";

const root = dirname(dirname(fileURLToPath(import.meta.url))), t = mkdtempSync(join(tmpdir(), "upload-")), d = join(t, "workshop"), out = join(t, "out");
const wrangler = join(process.env.WRANGLER ?? root, "node_modules/wrangler/bin/wrangler.js"), quiet = { ...process.env, WRANGLER_SEND_METRICS: "false", CI: "1" };
const image = "/distros/santas-workshop-2026.358.0123.erofs", saved = 1798054665753, machine = `/state/session/0?${saved}`;
let bad = 0; const say = (ok, s) => { if (!ok) bad = 1; console.log(`${ok ? "ok  " : "FAIL"}  ${s}`); };
for (const [f, n] of [["page/index.html", 300], ["page/assets/main-1234abcd.js", 5000], [`page${image}`, 7_000_000], ["state/session/0", 9_500_001], ["state/session/1", 10], ["state/disk/e280", 2_000_000], ["state/disk/e4", 0], ["page/profile.html", 40], ["dl/openshell.deb", 1_200_000], ["dl/busybox-static-1.37.0-r32.apk", 600_000], ...readFileSync(join(root, "programs.txt"), "utf8").trim().split("\n").slice(1).map((l) => [`dl/programs/${l.split(/\s+/)[1]}`, 900]), ["proxy/node_modules/ws/index.js", 70]]) { mkdirSync(dirname(join(d, f)), { recursive: true }); writeFileSync(join(d, f), randomBytes(n)); }
writeFileSync(join(d, "state/state.json"), JSON.stringify({ meta: { saved }, image: 5, files: { "session/0": [9_500_001, 9_500_001] } }));
execFileSync(process.execPath, [join(root, "upload/stage.mjs"), d, out], { env: { ...process.env, PIECE: "3000000", LARGE: "1000000" } });
const put = (f, file) => execFileSync(process.execPath, [wrangler, "r2", "object", "put", `santas-workshop/${f}`, "--file", file, "--local"], { cwd: out, env: quiet, stdio: "ignore" });
for (const f of readdirSync(join(out, "r2"))) put(f, join(out, "r2", f)); put("files.json", join(out, "site/files.json"));
const port = 21000 + Math.floor(Math.random() * 9000);
const on = [spawn(process.execPath, [join(root, "serve.mjs")], { env: { ...process.env, SANTAS_WORKSHOP: d, PORT: port, NET: "0" }, stdio: "ignore" }),
	spawn(process.execPath, [wrangler, "pages", "dev", "--port", port + 1, "--ip", "127.0.0.1", "--inspector-port", port + 2], { cwd: out, env: quiet, stdio: "ignore", detached: true })];
const stop = () => { on[0].kill(); try { process.kill(-on[1].pid); } catch {} };
process.once("exit", () => { stop(); rmSync(t, { recursive: true, force: true }); });
for (const p of [port, port + 1]) for (let i = 0; ; i++) { try { await fetch(`http://127.0.0.1:${p}/`); break; } catch { if (i > 120) { say(false, `a server on ${p}`); process.exit(1); } await new Promise((r) => setTimeout(r, 250)); } }

const SAME = ["content-range", "content-length", "etag", "accept-ranges", "content-type", "cross-origin-opener-policy", "cross-origin-embedder-policy", "cross-origin-resource-policy"];
const tag = `"santas-workshop-2026.358.0123.erofs-${(7_000_000).toString(16)}"`;
for (const [path, headers = {}, method = "GET"] of [
	[image], [image, {}, "HEAD"],
	...["0-0", "0-1048575", "2999999-3000000", "2500000-6500000", "6999999-", "6999000-99999999", "7000000-", "3000000-5999999"].map((r) => [image, { range: `bytes=${r}` }]),
	[image, { range: "bytes=5-9", "if-range": tag }], [image, { range: "bytes=5-9", "if-range": '"another"' }], [image, { "if-none-match": tag }],
]) {
	const [a, b] = await Promise.all([port, port + 1].map(async (p) => { const r = await fetch(`http://127.0.0.1:${p}${path}`, { headers: { "accept-encoding": "identity", ...headers }, method }); return { status: r.status, headers: r.headers, body: Buffer.from(await r.arrayBuffer()) }; }));
	const other = a.status !== b.status ? [`status ${a.status}, ${b.status}`] : SAME.filter((h) => !(a.status === 304 && h.startsWith("content")) && !(a.status === 416 && /length|type/.test(h)) && a.headers.get(h) !== b.headers.get(h)).map((h) => `${h}: ${a.headers.get(h)}, ${b.headers.get(h)}`);
	if (!a.body.equals(b.body)) other.push(`the bytes (${a.body.length}, ${b.body.length})`);
	say(!other.length, `${method} ${path} ${JSON.stringify(headers)} ${a.status}, ${b.body.length} bytes ${other.join("; ")}`);
}
for (const path of ["/", "/state/state.json", "/assets/main-1234abcd.js"]) {
	const r = await fetch(`http://127.0.0.1:${port + 1}${path}`);
	say(r.status === 200 && r.headers.get("cross-origin-embedder-policy") === "require-corp" && r.headers.get("cross-origin-opener-policy") === "same-origin" && /default-src 'self'/.test(r.headers.get("content-security-policy") ?? ""), `${path} comes from Pages, with the headers that Linux needs`);
}
{ // the sleeping machine travels compressed, and the page learns its real size
	const [a, b] = await Promise.all([port, port + 1].map(async (p) => { const r = await fetch(`http://127.0.0.1:${p}${machine}`, { headers: { "accept-encoding": "zstd" } }); return { h: r.headers, body: Buffer.from(await r.arrayBuffer()) }; }));
	const plain = b.h.get("content-encoding") === "zstd" && b.body.readUInt32LE(0) === 0xfd2fb528 ? zstdDecompressSync(b.body) : b.body; // a fetch that knows zstd has unpacked it already
	say(plain.equals(a.body) && b.h.get("content-encoding") === "zstd", `GET ${machine}: the same ${plain.length} bytes, compressed on the way`);
}
{ const { image, files } = await (await fetch(`http://127.0.0.1:${port + 1}/state/state.json`)).json(), { size } = JSON.parse(readFileSync(join(out, "site/files.json"), "utf8"))[machine]; say(image === 5 && `${files["session/0"]}` === `9500001,${size}`, `state.json says how much of a file travels: ${files["session/0"]}`); }
for (const path of ["/state/disk/e4", "/state/session/1"]) { const [a, b] = await Promise.all([port, port + 1].map(async (p) => Buffer.from(await (await fetch(`http://127.0.0.1:${p}${path}?${saved}`)).arrayBuffer()))); say(a.equals(b), `GET ${path}: ${b.length} bytes`); }
for (const path of ["/state/session/0?1", "/state/session/0", "/state/none", "/distros/none-12345678.erofs", "/assets/none-12345678.js", "/none"]) { const r = await fetch(`http://127.0.0.1:${port + 1}${path}`); say(r.status === 404, `${path} is not there: ${r.status}`); }
const back = await Promise.all(Array.from({ length: 24 }, async (_, i) => { const r = await fetch(`http://127.0.0.1:${port + 1}${image}`, { headers: { range: `bytes=${i * 250_000}-${i * 250_000 + 249_999}` } }); return (await r.arrayBuffer()).byteLength; }));
say(back.every((n) => n === 250_000), "24 parts at the same time");
{ // `npm run download` on another computer: everything comes back as it was, also after a download that broke off
	process.env.SITE = `http://127.0.0.1:${port + 1}`; const { download } = await import("../santas-workshop/download.mjs"), other = join(t, "other");
	const part = join(other, "cache", `santas-workshop-2026.358.0123.new/page${image}.part`); mkdirSync(dirname(part), { recursive: true });
	writeFileSync(part, readFileSync(join(d, `page${image}`)).subarray(0, 4_000_000));
	const got = await download(other), again = await download(other), names = (dir) => readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => relative(dir, join(e.parentPath, e.name))).sort(), here = [...names(d).filter((f) => !f.startsWith("dl/")), "list.json"].sort();
	const differ = here.filter((f) => f !== "list.json").filter((f) => !existsSync(join(got, f)) || !readFileSync(join(got, f)).equals(readFileSync(join(d, f))));
	say(!differ.length && names(got).join() === here.join() && again === got && got.endsWith("/santas-workshop-2026.358.0123"), `the download for one's own computer: ${here.length} files are the same ${differ.join(", ")}`);
	for (const file of ["openshell.deb", "busybox-static-1.37.0-r32.apk"]) { const got = Buffer.from(await (await fetch(`${process.env.SITE}/parts/${file}`)).arrayBuffer()); say(got.equals(readFileSync(join(d, "dl", file))), `and ${file} for a build`); }
	stop();
	// `npm start` takes the one that came last, without a network
	const says = async () => { const p = spawn(process.execPath, [join(other, "serve.mjs")], { env: { ...process.env, SANTAS_WORKSHOP: "", WORK: "", PORT: port + 3, NET: "0" }, stdio: ["ignore", "pipe", "inherit"] }); let x = ""; for await (const c of p.stdout) { x += c; if (/Ready|npm run/.test(x)) p.kill(); } return x; };
	copyFileSync(join(root, "serve.mjs"), join(other, "serve.mjs")); writeFileSync(join(other, "package.json"), "{}");
	const built = join(other, "santas-workshop/work/state"), downloaded = await says(); mkdirSync(built, { recursive: true }); mkdirSync(join(built, "../page/distros"), { recursive: true }); writeFileSync(join(built, "../page/distros/santas-workshop-2026.358.0200.erofs"), ""); writeFileSync(join(built, "state.json"), "{}"); const own = await says();
	rmSync(join(other, "cache"), { recursive: true }); rmSync(built, { recursive: true }); const none = await says();
	say(/santas-workshop-2026\.358\.0123, which you downloaded/.test(downloaded) && /santas-workshop-2026\.358\.0200, which you built/.test(own) && /npm run download/.test(none) && /npm run build/.test(none), "npm start takes the one that came last, and says how to get one");
}
process.exit(bad);
