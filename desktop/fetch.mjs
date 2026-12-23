// The desktop's release: release.txt names its address, then the checksum,
// size and name of each file. Everything is checked before it is used.
//   workshop.pack.zst.0, .1, …  one compressed file, in parts (GitHub takes less than 2 GiB per file): the page
//                              with the Debian image, and the suspended state; a list of files, then their contents
import { createHash } from "node:crypto";
import { createReadStream, createWriteStream, existsSync, mkdirSync, openSync, closeSync, writeSync, readFileSync, renameSync, rmSync, statSync, readdirSync } from "node:fs";
import { dirname, join, normalize, sep } from "node:path";
import { Readable, Transform, compose } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createZstdDecompress } from "node:zlib";

export async function fetchDesktop(root) {
	const [release, ...lines] = readFileSync(join(root, "release.txt"), "utf8").trim().split("\n");
	const files = lines.map((l) => { const [sha, size, name] = l.split(/\s+/); return { sha, size: Number(size), name }; });
	const id = createHash("sha256").update(lines.join("\n")).digest("hex").slice(0, 12), cache = join(root, "cache"), dir = join(cache, `workshop-${id}`), now = `${dir}.new`;
	if (existsSync(dir)) return dir;
	mkdirSync(now, { recursive: true });
	const total = files.reduce((n, f) => n + f.size, 0);
	console.log(`🎄 The first start downloads Santa's Workshop once: ${(total / 1e9).toFixed(1)} GB`);
	let before = 0;
	for (const f of files) {
		const file = join(now, f.name);
		if (!(existsSync(file) && statSync(file).size === f.size)) {
			const part = `${file}.part`, have = existsSync(part) ? statSync(part).size : 0; // goes on where an earlier start stopped
			const r = await fetch(`${release}/${f.name}`, have ? { headers: { range: `bytes=${have}-` } } : {});
			if (!r.ok) throw new Error(`${f.name}: HTTP ${r.status}`);
			let n = r.status === 206 ? have : 0;
			const meter = new Transform({ transform(b, _, cb) { n += b.length; process.stdout.write(`\r🎁 ${((before + n) / 1e6).toFixed(0)} of ${(total / 1e6).toFixed(0)} MB `); cb(null, b); } });
			await pipeline(Readable.fromWeb(r.body), meter, createWriteStream(part, { flags: n ? "a" : "w" }));
			const hash = createHash("sha256"); await pipeline(createReadStream(part), hash);
			if (hash.digest("hex") !== f.sha) { rmSync(part); throw new Error(`${f.name}: wrong SHA-256. The download is damaged or was changed; start again to fetch it anew`); }
			renameSync(part, file);
		}
		before += f.size;
	}
	console.log("\n🎁 Unpacking");
	const parts = files.map((f) => join(now, f.name));
	await unpack(Readable.from((async function* () { for (const p of parts) yield* createReadStream(p, { highWaterMark: 1 << 20 }); })()), now);
	for (const p of parts) rmSync(p);
	renameSync(now, dir);
	for (const d of readdirSync(cache)) if (d.startsWith("workshop-") && d !== `workshop-${id}`) rmSync(join(cache, d), { recursive: true }); // an earlier version
	return dir;
}

/** Format: 4 bytes length, a JSON list of [path, size], then every file's bytes in that order. */
async function unpack(from, to) {
	let head = Buffer.alloc(0), list = null, at = 0, left = 0, fd = -1;
	const next = () => { while (at < list.length && !left) {
		if (fd >= 0) closeSync(fd);
		const file = normalize(join(to, list[at][0]));
		if (!file.startsWith(to + sep)) throw new Error(`a file outside the desktop: ${list[at][0]}`);
		mkdirSync(dirname(file), { recursive: true }); fd = openSync(file, "w"); left = list[at++][1];
	} };
	for await (let b of compose(from, createZstdDecompress())) {
		if (!list) {
			head = Buffer.concat([head, b]);
			if (head.length < 4 || head.length < 4 + head.readUInt32LE(0)) continue;
			const n = 4 + head.readUInt32LE(0); list = JSON.parse(head.toString("utf8", 4, n)); b = head.subarray(n); next();
		}
		while (b.length) { const n = Math.min(left, b.length); if (!n) throw new Error("the desktop's files do not match their list"); writeSync(fd, b, 0, n); left -= n; b = b.subarray(n); next(); }
	}
	if (fd >= 0) closeSync(fd);
	if (!list || left || at < list.length) throw new Error("the desktop's files are incomplete");
}
