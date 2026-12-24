// node upload/check.mjs DIR         do the page, the image and the sleeping machine in DIR belong together?
// node upload/check.mjs DIR SITE    and does SITE deliver the same bytes, the way a visitor's browser asks for them?
import { createHash } from "node:crypto";
import { closeSync, createReadStream, existsSync, openSync, readFileSync, readSync, readdirSync, statSync } from "node:fs";
import { Agent, get } from "node:https";
import { join } from "node:path";
import { pipeline } from "node:stream/promises";
import { createZstdDecompress } from "node:zlib";

const [dir, site] = process.argv.slice(2); let bad = 0; const say = (ok, s) => { if (!ok) bad = 1; console.log(`${ok ? "ok  " : "FAIL"}  ${s}`); };
const here = (path) => join(dir, path.startsWith("/state/") ? path : `page${path}`), mb = (n) => `${(n / 1e6).toFixed(0)} MB`;
for (const f of ["/index.html", "/state/state.json", "/state/session/0"]) if (!existsSync(here(f))) { say(false, `${here(f)} is missing: build the page, then make the sleeping machine (docs/workshop.md)`); process.exit(1); }
const state = JSON.parse(readFileSync(here("/state/state.json"), "utf8")), { meta, part, disk } = state, image = meta.distro.url;
for (const f of [image, meta.kernelUrl]) say(existsSync(here(f)), `the sleeping machine's ${f} is in the page`);
if (bad) { console.log("The sleeping machine belongs to another page or image. Make it again: node santas-workshop/suspend.mjs"); process.exit(1); }
const parts = Array.from({ length: Math.ceil(meta.bytes / part) }, (_, i) => `session/${i}`), machine = [...parts, ...disk.map((f) => `disk/${f}`)];
say(state.image > 0 && machine.every((f) => state.files[f]), "it says how much a visit downloads");
say(parts.every((f, i) => existsSync(here(`/state/${f}`)) && statSync(here(`/state/${f}`)).size === Math.min(part, meta.bytes - i * part)), `it is whole: ${parts.length} parts, ${mb(meta.bytes)}`);
{ // the children's letters are there encrypted only: 64 bytes out of the middle of each, as they are and encrypted, are searched for in everything a visitor gets
	const guest = join(import.meta.dirname, "../guest"), key = Buffer.from("Christkind"), middle = (b) => b.subarray(b.length >> 1, (b.length >> 1) + 64), found = [];
	const letters = readdirSync(guest).filter((f) => /^letter\d\.png$/.test(f)).map((f) => { const b = readFileSync(join(guest, f)); return [f, middle(b), middle(b.map((c, i) => c + key[i % key.length]))]; });
	const scan = async (file) => { let rest = Buffer.alloc(0); for await (const c of createReadStream(file, { highWaterMark: 1 << 26 })) { const b = Buffer.concat([rest, c]); for (const [f, plain, locked] of letters) { if (b.includes(plain)) found.push(`${f} in ${file}`); if (b.includes(locked)) found.push(f); } rest = Buffer.from(b.subarray(-64)); } };
	for (const d of ["page", "state"]) for (const e of readdirSync(join(dir, d), { recursive: true, withFileTypes: true })) if (e.isFile()) await scan(join(e.parentPath, e.name));
	const open = found.filter((f) => f.includes(" in ")); say(letters.length === 10 && !open.length && letters.every(([f]) => found.includes(f)), `the ten letters are there, and only encrypted ${open.join(", ")}`); }
const [address, ...sums] = readFileSync(join(import.meta.dirname, "../programs.txt"), "utf8").trim().split("\n").map((l) => l.split(/\s+/)), sha = (b) => createHash("sha256").update(b).digest("hex");
say(sums.every(([sum, name]) => sha(readFileSync(join(dir, "dl/programs", name))) === sum), `the ${sums.length} compiled programs are those of programs.txt`);
if (bad || !site) { say(!bad, `image ${mb(statSync(here(image)).size)}`); process.exit(bad); }

const r = await fetch(`${site}/`, { cache: "no-store" }); say(r.status === 200 && await r.text() === readFileSync(here("/index.html"), "utf8"), "the page is the new one");
say(r.headers.get("cross-origin-opener-policy") === "same-origin" && r.headers.get("cross-origin-embedder-policy") === "require-corp", "and may use several processors");
const size = statSync(here(image)).size, tag = `"${image.split("/").pop()}-${size.toString(16)}"`, fd = openSync(here(image), "r");
// parts of the image from every piece, across the borders of pieces, and many at once
const { piece } = JSON.parse(await (await fetch(`${site}/files.json`)).text())[image], at = [0, size - 65536]; for (let i = piece; i < size; i += piece) at.push(i - 1000, i + 500_000);
const wrong = (await Promise.all(at.map(async (from) => {
	const to = Math.min(from + 131072, size), a = await fetch(site + image, { headers: { range: `bytes=${from}-${to - 1}` } }), got = Buffer.from(await a.arrayBuffer()), want = Buffer.alloc(to - from); readSync(fd, want, 0, want.length, from);
	return a.status === 206 && a.headers.get("etag") === tag && got.equals(want) ? [] : [`from ${from}: status ${a.status}, ETag ${a.headers.get("etag")}, ${got.length} bytes`];
}))).flat(); closeSync(fd); say(!wrong.length, `${at.length} parts of the image, read at once, are the same ${wrong.join("; ")}`);
const from = new URL(address[0]).pathname, wanting = (await Promise.all(sums.map(async ([sum, name]) => { const r = await fetch(`${site}${from}/${name}`); return r.ok && sha(Buffer.from(await r.arrayBuffer())) === sum ? "" : name; }))).filter(Boolean);
say(!wanting.length, `the ${sums.length} compiled programs for \`npm run build\` are there ${wanting.join(", ")}`);
const none = await Promise.all([`/state/${parts[0]}?1`, `/state/${parts[0]}`, `/distros/none-${Date.now()}.erofs`, `/assets/none-${Date.now()}.js`].map(async (f) => (await fetch(site + f)).status)); say(none.every((s) => s === 404), `what is not there is "not found": ${none.join(", ")}`);
const sum = async (...from) => { const h = createHash("sha256"); let n = 0; await pipeline(...from, async function* (s) { for await (const c of s) { n += c.length; yield c; } }, h); return [h.digest("hex"), n]; };
const t = Date.now(); let sent = 0, whole = 0;
const todo = [...machine], other = [], agent = new Agent({ keepAlive: true, maxSockets: 6 }); // as many as a browser opens
await Promise.all(Array.from({ length: 6 }, async () => { for (let f; (f = todo.shift());) {
	const file = here(`/state/${f}`), a = await new Promise((ok, no) => get(`${site}/state/${f}?${meta.saved}`, { agent, headers: { "accept-encoding": "zstd" } }, ok).on("error", no)); a.on("data", (c) => { sent += c.length; });
	const [[theirs, n], [ours]] = await Promise.all([sum(a, ...(a.headers["content-encoding"] === "zstd" ? [createZstdDecompress()] : [])), sum(createReadStream(file, { highWaterMark: 1 << 20 }))]);
	whole += n; if (a.statusCode !== 200 || theirs !== ours) other.push(`${f}: status ${a.statusCode}, ${n} bytes`);
} })); agent.destroy();
const theirs = await (await fetch(`${site}/state/state.json`)).json(), told = Object.values(theirs.files).reduce((n, [, travels]) => n + travels, 0); // the website says how much travels
say(told === sent && theirs.image > 0, `the start window counts right: ${mb(told)} and ${mb(theirs.image)} of the image`);
for (const f in theirs.files) theirs.files[f][1] = theirs.files[f][0];
say(!other.length && JSON.stringify(theirs) === JSON.stringify(state), `the sleeping machine and its disk are the same ${other.join("; ")}: ${mb(whole)} in ${machine.length} files, ${mb(sent)} travel, ${((Date.now() - t) / 1000).toFixed(0)} s`);
const assets = readdirSync(join(dir, "page/assets"), { recursive: true }).filter((f) => { const st = statSync(join(dir, "page/assets", f)); return st.isFile() && st.size <= 25 << 20; });
const gone = (await Promise.all(assets.map(async (f) => { const r = await fetch(`${site}/assets/${f}`, { method: "HEAD" }); return r.status === 200 && !(r.headers.get("content-type") ?? "").startsWith("text/html") ? [] : [`${f}: ${r.status}`]; }))).flat();
say(!gone.length, `all ${assets.length} files of the page are there ${gone.join(", ")}`);
for (const file of readdirSync(join(import.meta.dirname, "../docs")).filter((f) => f.endsWith(".mp4"))) {
	const r = await fetch(`${site}/${file}`, { headers: { range: "bytes=0-9" } }), size = statSync(join(import.meta.dirname, "../docs", file)).size;
	say(r.status === 206 && r.headers.get("content-type") === "video/mp4" && r.headers.get("content-range") === `bytes 0-9/${size}`, `a browser can play ${file}: ${r.status}, ${r.headers.get("content-type")}, ${r.headers.get("content-range")}`);
}
process.exit(bad);
