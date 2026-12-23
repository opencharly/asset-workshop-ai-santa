// Turns a build into the files of a release: node desktop/pack.mjs DIR OUT RELEASE_URL
// writes OUT/workshop.pack.zst.N and release.txt (see fetch.mjs), and OUT/openshell_arm64.deb: OpenShell's own address for
// that package holds only the newest prerelease, so inputs.mjs takes it from our release from then on.
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { closeSync, copyFileSync, createReadStream, mkdirSync, openSync, readFileSync, readdirSync, statSync, writeFileSync, writeSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";

const [dir, out, release] = process.argv.slice(2), root = dirname(dirname(fileURLToPath(import.meta.url))), PART = 1900 * 1024 * 1024;
mkdirSync(out, { recursive: true });
const all = (d) => readdirSync(d, { withFileTypes: true, recursive: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name)).sort();
const files = ["page", "state", "proxy"].flatMap((d) => all(join(dir, d)));
const list = Buffer.from(JSON.stringify(files.map((f) => [relative(dir, f), statSync(f).size]))), size = Buffer.alloc(4); size.writeUInt32LE(list.length);
// The image holds what Santa's model and Qwen share once, and this compresses the rest. It is the zstd
// program: with several threads, Node's own compressor (26.11) sometimes stops before the end.
const names = [], zstd = spawn("zstd", ["-q", "-15", "-T8", "--long=27", "-c"], { stdio: ["pipe", "pipe", "inherit"] }), ended = once(zstd, "close");
const input = pipeline(Readable.from((async function* () { yield size; yield list; for (const f of files) yield* createReadStream(f, { highWaterMark: 1 << 20 }); })()), zstd.stdin);
let fd = -1, left = 0;
for await (let b of zstd.stdout) while (b.length) {
	if (!left) { if (fd >= 0) closeSync(fd); names.push(`workshop.pack.zst.${names.length}`); fd = openSync(join(out, names.at(-1)), "w"); left = PART; }
	const n = Math.min(left, b.length); writeSync(fd, b, 0, n); left -= n; b = b.subarray(n);
}
closeSync(fd); await input;
const [code] = await ended; if (code) throw new Error(`zstd ended with ${code}`);
const lines = [release];
for (const n of names) { const h = createHash("sha256"); await pipeline(createReadStream(join(out, n)), h); lines.push(`${h.digest("hex")}  ${statSync(join(out, n)).size}  ${n}`); }
writeFileSync(join(root, "release.txt"), `${lines.join("\n")}\n`);
const inputs = join(root, "desktop/inputs.mjs"), deb = "openshell_arm64.deb"; copyFileSync(join(dir, "dl/openshell.deb"), join(out, deb));
writeFileSync(inputs, readFileSync(inputs, "utf8").replace(`https://github.com/ai-openshell/packages/releases/download/prereleases/${deb}`, `${release}/${deb}`));
console.log(lines.join("\n"));
