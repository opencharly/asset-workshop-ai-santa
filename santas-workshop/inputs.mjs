// Downloads what the workshop image is made of, each file checked by SHA-256.
//   node santas-workshop/inputs.mjs WORK
import { createHash } from "node:crypto";
import { createReadStream, createWriteStream, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import { createZstdDecompress } from "node:zlib";

const root = dirname(dirname(fileURLToPath(import.meta.url))), dl = join(process.argv[2], "dl");
const QWEN = "https://huggingface.co/unsloth/Qwen3.5-0.8B-GGUF/resolve/main";
const DEB = "https://snapshot.debian.org/archive/debian/20261215T000000Z/pool/main";
const FILES = {
	// 0.1.14-pre.2, the newest version with the Podman driver: 0.1.14 itself is published without it, for clusters. OpenShell's own
	// address, github.com/ai-openshell/packages/releases/download/prereleases/openshell_arm64.deb, holds only the newest prerelease
	"openshell.deb": ["https://santas-workshop.opencharly.ai/parts/openshell.deb", "a48acb7ce9d7d86e49f5cc4dd8aa63b35d420a95ceb8d986d255de05d472877f"],
	// for unkernel's start system (its guest/base/pins.sh). Alpine deletes a package when a newer one is out, so its own address ends in 404
	"busybox-static-1.37.0-r32.apk": ["https://santas-workshop.opencharly.ai/parts/busybox-static-1.37.0-r32.apk", "677be92640c267bb276d96701dbda9c771fcfea7a08a8b7b43d3b2c67e520834"],
	"qwen.gguf": [`${QWEN}/Qwen3.5-0.8B-Q8_0.gguf`, "0ad885ffd4bb022fc4f0d33a3308fa108ef8613159d3b3a67e23abca056b7a6c"],
	"eyes.gguf": [`${QWEN}/mmproj-F16.gguf`, "56e4c6cfe73b0c82e3e82bc518d7591997e61d81f723fc41a586f4fa69ea2453"],
	"llama-vulkan.tar.gz": ["https://github.com/ggml-org/llama.cpp/releases/download/b13683/llama-b13683-bin-ubuntu-vulkan-arm64.tar.gz", "461c6df93e337052a27404f8f9a366075e4003db1f0175004668cca055edb7f2"],
	"libvulkan1.deb": [`${DEB}/v/vulkan-loader/libvulkan1_1.4.309.0-1_arm64.deb`, "f5f576d8b9e5703702a9f3254c8c5d130bef17da9db4aecd46ba86cec7a08930"],
	"libgomp1.deb": [`${DEB}/g/gcc-14/libgomp1_14.2.0-19_arm64.deb`, "43e84cb7971d8a4d8870cab6204e998ea4f23ee1339bb0ff556dd881bac82d25"],
	"libssl3t64.deb": [`${DEB}/o/openssl/libssl3t64_3.5.10-1~deb13u1_arm64.deb`, "4b4eaf64e5c5eccbbd561f30620f4e37e66b32de0cde5f90c7c44f5c2a42fc56"],
	"node.tar.xz": ["https://nodejs.org/dist/v24.24.0/node-v24.24.0-linux-arm64.tar.xz", "1d72b6c0f94bed300f455af7a57c373b1b899cf6768c51176b336a200db5de31"],
};
const OLLAMA = ["https://github.com/ollama/ollama/releases/download/v0.40.25/ollama-linux-arm64.tar.zst", "82cdaa77537f867144c913bd90291aa9d6a2a6aaeafc2b45c485ce28233afb1e"];

async function sum(file) { const h = createHash("sha256"); await pipeline(createReadStream(file), h); return h.digest("hex"); }
async function get(file, [url, sha]) {
	if (existsSync(file) && (await sum(file)) === sha) return;
	console.log(url);
	const r = await fetch(url);
	if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
	await pipeline(Readable.fromWeb(r.body), createWriteStream(file + ".part"));
	if ((await sum(file + ".part")) !== sha) throw new Error(`${url}: wrong SHA-256`);
	renameSync(file + ".part", file);
}
// Ollama's archive is 1.6 GB of mostly CUDA; its program is in the first 12 MiB.
async function ollama(file, [url, sha]) {
	if (existsSync(file) && (await sum(file)) === sha) return;
	console.log(url);
	const r = await fetch(url, { headers: { range: "bytes=0-12582911" } });
	if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
	const head = Buffer.from(await r.arrayBuffer()).subarray(0, 12582912), parts = [], z = createZstdDecompress();
	await new Promise((done) => { z.on("data", (b) => parts.push(b)).on("error", done).on("end", done); z.end(head); }); // cut off: an error at the end is expected
	const tar = Buffer.concat(parts);
	for (let p = 0; p + 512 <= tar.length;) {
		const name = tar.toString("utf8", p, p + 100).replace(/\0.*/s, ""), size = parseInt(tar.toString("latin1", p + 124, p + 136), 8) || 0;
		if (name.replace(/^\.\//, "") === "bin/ollama") {
			const bin = tar.subarray(p + 512, p + 512 + size);
			if (createHash("sha256").update(bin).digest("hex") !== sha) break;
			return writeFileSync(file, bin);
		}
		p += 512 + Math.ceil(size / 512) * 512;
	}
	throw new Error("ollama: no valid program in the download");
}

mkdirSync(join(dl, "programs"), { recursive: true });
for (const [name, from] of Object.entries(FILES)) await get(join(dl, name), from);
await ollama(join(dl, "ollama"), OLLAMA);
const [release, ...sums] = readFileSync(join(root, "programs.txt"), "utf8").trim().split("\n");
for (const line of sums) { const [sha, name] = line.split(/\s+/); await get(join(dl, "programs", name), [`${release}/${name}`, sha]); }
