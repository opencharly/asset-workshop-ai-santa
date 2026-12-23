// node publish/check.mjs DIR         do the page, the image and the sleeping machine in DIR belong together?
// node publish/check.mjs DIR SITE    and does SITE deliver the same bytes, the way a visitor's browser asks for them?
import { createHash } from "node:crypto";
import { closeSync, createReadStream, existsSync, openSync, readFileSync, readSync, readdirSync, statSync } from "node:fs";
import { get } from "node:https";
import { join, relative } from "node:path";
import { pipeline } from "node:stream/promises";
import { createZstdDecompress } from "node:zlib";

const [dir, site] = process.argv.slice(2); let bad = 0; const say = (ok, s) => { if (!ok) bad = 1; console.log(`${ok ? "ok  " : "FAIL"}  ${s}`); };
const here = (path) => join(dir, path.startsWith("/state/") ? path : `page${path}`), mb = (n) => `${(n / 1e6).toFixed(0)} MB`;
for (const f of ["/index.html", "/state/state.json", "/state/session.bin"]) if (!existsSync(here(f))) { say(false, `${here(f)} is missing: build the page, then make the sleeping machine (docs/desktop.md)`); process.exit(1); }
const { meta } = JSON.parse(readFileSync(here("/state/state.json"), "utf8")), image = meta.distro.url;
for (const f of [image, meta.kernelUrl]) say(existsSync(here(f)), `the sleeping machine's ${f} is in the page`);
if (bad) { console.log("The sleeping machine belongs to another page or image. Make it again: node desktop/suspend.mjs"); process.exit(1); }
if (!site) { say(true, `image ${mb(statSync(here(image)).size)}, sleeping machine ${mb(statSync(here("/state/session.bin")).size)} before it is compressed`); process.exit(0); }

const r = await fetch(`${site}/`, { cache: "no-store" }); say(r.status === 200 && await r.text() === readFileSync(here("/index.html"), "utf8"), "the page is the new one");
say(r.headers.get("cross-origin-opener-policy") === "same-origin" && r.headers.get("cross-origin-embedder-policy") === "require-corp", "and may use several processors");
const size = statSync(here(image)).size, tag = `"${image.split("/").pop()}-${size.toString(16)}"`, fd = openSync(here(image), "r");
// parts of the image from every piece, across the borders of pieces, and many at once
const { piece } = JSON.parse(await (await fetch(`${site}/files.json`)).text())[image], at = [0, size - 65536]; for (let i = piece; i < size; i += piece) at.push(i - 1000, i + 500_000);
const same = await Promise.all(at.map(async (from) => {
	const to = Math.min(from + 131072, size), a = await fetch(site + image, { headers: { range: `bytes=${from}-${to - 1}` } }), got = Buffer.from(await a.arrayBuffer()), want = Buffer.alloc(to - from); readSync(fd, want, 0, want.length, from);
	return a.status === 206 && a.headers.get("etag") === tag && got.equals(want);
})); closeSync(fd); say(same.every(Boolean), `${same.length} parts of the image, read at once, are the same`);
const sum = async (stream) => { const h = createHash("sha256"); let n = 0; await pipeline(stream, async function* (s) { for await (const c of s) { n += c.length; yield c; } }, h); return [h.digest("hex"), n]; };
const t = Date.now(); let sent = 0, whole = 0;
const state = await Promise.all(readdirSync(join(dir, "state"), { withFileTypes: true, recursive: true }).filter((e) => e.isFile()).map(async (e) => {
	const file = join(e.parentPath, e.name), path = `/state/${relative(join(dir, "state"), file)}`;
	const a = await new Promise((ok, no) => get(site + path, { headers: { "accept-encoding": "zstd" } }, ok).on("error", no)); a.on("data", (c) => { sent += c.length; });
	const [[theirs, n], [ours]] = await Promise.all([sum(a.headers["content-encoding"] === "zstd" ? a.pipe(createZstdDecompress()) : a), sum(createReadStream(file, { highWaterMark: 1 << 20 }))]);
	whole += n; return a.statusCode === 200 && theirs === ours && Number(a.headers["x-length"] ?? n) === n;
}));
say(state.every(Boolean), `the sleeping machine and its disk are the same: ${mb(whole)} in ${state.length} files, ${mb(sent)} travel, ${((Date.now() - t) / 1000).toFixed(0)} s`);
say(statSync(join(dir, "page")).isDirectory() && (await Promise.all(readdirSync(join(dir, "page/assets")).map(async (f) => statSync(join(dir, "page/assets", f)).size > 25 << 20 || (await fetch(`${site}/assets/${f}`, { method: "HEAD" })).status === 200))).every(Boolean), "every file of the page is there");
process.exit(bad);
