// `npm run download`: gets the finished workshop from the website into cache/. `npm start` then starts it, also without a
// network. Later the same command gets a newer one, if there is one.
//   SITE=<address>   another website that upload/ has filled
// workshop/list.json there has the workshop's name, santas-workshop-YEAR.DAY.TIME, and names every file: its path, its address, its size, how much of it travels, and its SHA-256.
// Each file is checked before it is used, and a download that broke off goes on where it stopped.
import { createHash } from "node:crypto";
import { createReadStream, createWriteStream, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import http from "node:http";
import https from "node:https";
import { dirname, join, normalize, sep } from "node:path";
import { Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import { createZstdDecompress } from "node:zlib";

const env = join(dirname(dirname(fileURLToPath(import.meta.url))), ".env"); if (existsSync(env)) process.loadEnvFile(env); // every setting: .env.example
const SITE = (process.env.SITE || "https://santas-workshop.opencharly.ai").replace(/\/$/, ""), mb = (n) => (n / 1e6).toFixed(0);
const get = (url, headers = {}) => new Promise((ok, no) => {
	const q = (url.startsWith("https:") ? https : http).get(url, { headers }, ok).on("error", no);
	q.setTimeout(60_000, () => q.destroy(new Error("nothing has come for a minute")));
});

/** Gives the folder with page/, state/ and proxy/. */
export async function download(root) {
	const cache = join(root, "cache");
	const r = await get(`${SITE}/workshop/list.json`, { "cache-control": "no-cache" }), text = Buffer.concat(await r.toArray()).toString();
	if (r.statusCode !== 200) throw new Error(`${SITE} has no workshop to download: HTTP ${r.statusCode}`);
	const { name, files } = JSON.parse(text); if (!/^santas-workshop-[\d.]+$/.test(name)) throw new Error(`no name for a workshop: ${name}`);
	const dir = join(cache, name), now = `${dir}.new`, list = join(dir, "list.json");
	if (existsSync(list) && readFileSync(list, "utf8") === text) { console.log(`🎅 You have the newest one already: ${name}`); return dir; }
	const total = files.reduce((n, f) => n + f.travels, 0); let come = 0;
	console.log(`🎄 ${name}: ${(total / 1e9).toFixed(1)} GB to download`);
	const count = (n) => { come += n; process.stdout.write(`\r🎁 ${mb(come)} of ${mb(total)} MB `); };
	const one = async ({ path, url, size, travels, sha256 }) => {
		const file = normalize(join(now, path)), part = `${file}.part`;
		if (!file.startsWith(now + sep)) throw new Error(`a file outside the workshop: ${path}`);
		if (existsSync(file)) return count(travels);
		mkdirSync(dirname(file), { recursive: true });
		const had = existsSync(part) && travels === size ? statSync(part).size : 0, more = had > 0 && had < size;
		if (had !== size || !size) {
			const a = await get(SITE + url, { "accept-encoding": "zstd", ...(more && { range: `bytes=${had}-` }) }), on = a.statusCode === 206;
			if (a.statusCode !== 200 && !on) throw new Error(`${url}: HTTP ${a.statusCode}`);
			if (on) count(had);
			const meter = new Transform({ transform(b, _, next) { count(b.length); next(null, b); } });
			await pipeline(a, meter, ...(a.headers["content-encoding"] === "zstd" ? [createZstdDecompress()] : []), createWriteStream(part, { flags: on ? "a" : "w" }));
		} else count(had);
		const hash = createHash("sha256"); await pipeline(createReadStream(part, { highWaterMark: 1 << 20 }), hash);
		if (hash.digest("hex") !== sha256) { rmSync(part); throw new Error(`${path} is damaged, or the website has just got a newer workshop`); }
		renameSync(part, file);
	};
	const todo = files.toSorted((a, b) => b.size - a.size);
	try { await Promise.all(Array.from({ length: 6 }, async () => { for (let f; (f = todo.shift());) await one(f); })); }
	catch (e) { todo.length = 0; console.error(`\nThe download stopped: ${e.message}. Give the same command again: it goes on from here.`); process.exit(1); }
	writeFileSync(join(now, "list.json"), text); rmSync(dir, { recursive: true, force: true }); renameSync(now, dir); console.log("\n🎁 Everything is here. Start it: npm start");
	for (const d of readdirSync(cache)) if (/^(santas-)?workshop-/.test(d) && d !== name) rmSync(join(cache, d), { recursive: true }); // an earlier version
	return dir;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await download(dirname(dirname(process.argv[1]))).catch((e) => { console.error(`${SITE} cannot be reached: ${e.message}`); process.exitCode = 1; });
