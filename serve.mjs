// Santa's AI workshop: downloads what the page needs once, then serves it.
import { createHash } from "node:crypto";
import { createReadStream, createWriteStream, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { basename, dirname, extname, join, normalize, sep } from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import { createZstdDecompress } from "node:zlib";
import { fetchDistro } from "unkernel/node";

const root = dirname(fileURLToPath(import.meta.url)), cache = join(root, "cache"), programs = join(root, "programs");
const port = Number(process.env.PORT ?? 2412);
const QWEN = "https://huggingface.co/unsloth/Qwen3.5-0.8B-GGUF/resolve/main";
const MODEL = [`${QWEN}/Qwen3.5-0.8B-Q8_0.gguf`, "0ad885ffd4bb022fc4f0d33a3308fa108ef8613159d3b3a67e23abca056b7a6c"];
const EYES = [`${QWEN}/mmproj-F16.gguf`, "56e4c6cfe73b0c82e3e82bc518d7591997e61d81f723fc41a586f4fa69ea2453"];
const OLLAMA = "https://github.com/ollama/ollama/releases/download/v0.40.18/ollama-linux-arm64.tar.zst";
const OLLAMA_SHA = "3f64b5190c9c7b58feefdad2846e2f157274586b2ed82b06589bd66d2b256051";
// For chat on WebGPU: llama.cpp's own Vulkan build for arm64 and the three
// Debian libraries it needs, from places that keep old versions.
const DEB = "https://snapshot.debian.org/archive/debian/20261215T000000Z/pool/main";
const GPU = {
	"llama-vulkan.tar.gz": ["https://github.com/ggml-org/llama.cpp/releases/download/b12651/llama-b12651-bin-ubuntu-vulkan-arm64.tar.gz", "138f97d9d448b7a55c4b839366bba6e2ac7fba634f9160c9a4775a2051a1c7cb"],
	"libvulkan1.deb": [`${DEB}/v/vulkan-loader/libvulkan1_1.4.309.0-1_arm64.deb`, "f5f576d8b9e5703702a9f3254c8c5d130bef17da9db4aecd46ba86cec7a08930"],
	"libgomp1.deb": [`${DEB}/g/gcc-14/libgomp1_14.2.0-19_arm64.deb`, "43e84cb7971d8a4d8870cab6204e998ea4f23ee1339bb0ff556dd881bac82d25"],
	"libssl3t64.deb": [`${DEB}/o/openssl/libssl3t64_3.5.10-1~deb13u1_arm64.deb`, "4b4eaf64e5c5eccbbd561f30620f4e37e66b32de0cde5f90c7c44f5c2a42fc56"],
};
mkdirSync(cache, { recursive: true });
mkdirSync(programs, { recursive: true });

async function small(file, [url, sha]) {
	const name = basename(file);
	console.log(`🎁 ${name}`);
	const r = await fetch(url);
	if (!r.ok) throw new Error(`${name}: HTTP ${r.status}`);
	const b = Buffer.from(await r.arrayBuffer());
	if (createHash("sha256").update(b).digest("hex") !== sha) throw new Error(`${name}: wrong SHA-256`);
	writeFileSync(file, b);
}

// The workshop's own compiled programs: programs.txt names their release and
// checksums. PROGRAMS=local keeps the ones src/build.sh wrote.
async function program(sha, name, release) {
	const file = join(programs, name);
	if (existsSync(file) && (process.env.PROGRAMS === "local" || createHash("sha256").update(readFileSync(file)).digest("hex") === sha)) return;
	await small(file, [`${release}/${name}`, sha]);
}

async function model(file, label, [url, sha]) {
	if (existsSync(file)) return;
	const r = await fetch(url);
	if (!r.ok) throw new Error(`${label}: HTTP ${r.status}`);
	const total = Number(r.headers.get("content-length")), hash = createHash("sha256");
	let n = 0;
	const meter = new Transform({ transform(b, _, cb) { hash.update(b); n += b.length; process.stdout.write(`\r🎁 ${label}: ${(n / 1e6).toFixed(0)} of ${(total / 1e6).toFixed(0)} MB `); cb(null, b); } });
	await pipeline(Readable.fromWeb(r.body), meter, createWriteStream(file + ".part"));
	console.log();
	if (hash.digest("hex") !== sha) throw new Error(`${label}: wrong SHA-256`);
	renameSync(file + ".part", file);
}

// Ollama's archive is 1.6 GB of mostly CUDA; its program is in the first 12 MiB.
async function ollama(file) {
	if (existsSync(file)) return;
	console.log("🎁 Ollama");
	const r = await fetch(OLLAMA, { headers: { range: "bytes=0-12582911" } });
	if (!r.ok) throw new Error(`ollama: HTTP ${r.status}`);
	const head = Buffer.from(await r.arrayBuffer()).subarray(0, 12582912), parts = [];
	const z = createZstdDecompress();
	await new Promise((done) => { z.on("data", (b) => parts.push(b)).on("error", done).on("end", done); z.end(head); }); // cut off: an error at the end is expected
	const tar = Buffer.concat(parts);
	for (let p = 0; p + 512 <= tar.length;) {
		const name = tar.toString("utf8", p, p + 100).replace(/\0.*/s, ""), size = parseInt(tar.toString("latin1", p + 124, p + 136), 8) || 0;
		if (name.replace(/^\.\//, "") === "bin/ollama") {
			const bin = tar.subarray(p + 512, p + 512 + size);
			if (createHash("sha256").update(bin).digest("hex") !== OLLAMA_SHA) break;
			return writeFileSync(file, bin);
		}
		p += 512 + Math.ceil(size / 512) * 512;
	}
	throw new Error("ollama: no valid program in the download");
}

console.log("🎄 Preparing the workshop (the first start downloads about 1.2 GB)");
await model(join(cache, "qwen.gguf"), "Qwen3.5 0.8B", MODEL);
await model(join(cache, "eyes.gguf"), "Its image reader", EYES);
await ollama(join(cache, "ollama"));
for (const [name, from] of Object.entries(GPU)) if (!existsSync(join(cache, name))) await small(join(cache, name), from);
const [release, ...sums] = readFileSync(join(root, "programs.txt"), "utf8").trim().split("\n");
for (const line of sums) await program(...line.split(/\s+/), release);
const debian = await fetchDistro("debian");

const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".wasm": "application/wasm" };
const mounts = { "/sdk/": join(root, "node_modules/unkernel/dist"), "/xterm/": join(root, "node_modules/@xterm"), "/guest/": join(root, "guest"), "/cache/": cache, "/programs/": programs, "/": join(root, "public") };
createServer((q, s) => {
	// threads in wasm need a cross-origin isolated page
	s.setHeader("Cross-Origin-Opener-Policy", "same-origin");
	s.setHeader("Cross-Origin-Embedder-Policy", "require-corp");
	let url; try { url = decodeURIComponent(new URL(q.url, "http://x").pathname); } catch { s.statusCode = 400; return s.end(); }
	let file;
	if (url === "/debian.erofs") file = debian;
	else {
		if (url.endsWith("/")) url += "index.html";
		const [k, dir] = Object.entries(mounts).find(([k]) => url.startsWith(k));
		file = normalize(join(dir, url.slice(k.length)));
		if (!file.startsWith(dir + sep)) file = "";
	}
	if (!file || !existsSync(file) || !statSync(file).isFile()) { s.statusCode = 404; return s.end("not found"); }
	const size = statSync(file).size, m = /^bytes=(\d+)-(\d*)$/.exec(q.headers.range ?? "");
	let start = 0, end = size - 1;
	if (m) {
		start = Number(m[1]); if (m[2]) end = Math.min(end, Number(m[2]));
		if (start > end) { s.statusCode = 416; return s.end(); }
		s.statusCode = 206; s.setHeader("content-range", `bytes ${start}-${end}/${size}`);
	}
	s.setHeader("content-type", types[extname(file)] ?? "application/octet-stream");
	s.setHeader("accept-ranges", "bytes"); s.setHeader("content-length", end - start + 1);
	if (q.method === "HEAD") return s.end();
	pipeline(createReadStream(file, { start, end }), s).catch(() => {});
}).listen(port, process.env.HOST ?? "127.0.0.1", () => console.log(`🎅 Ready: open http://localhost:${port} in Chrome or Edge`));
