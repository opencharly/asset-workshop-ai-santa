// Turns the desktop into what Cloudflare takes: node publish/stage.mjs DESKTOP OUT
//   OUT/site     the page for Cloudflare Pages, whose files may have 25 MiB at most
//   OUT/r2       every larger file, in pieces: `wrangler r2 object put` takes 300 MB at most
// functions/[[path]].js answers for the larger files from their pieces. files.json tells it which there are.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, createReadStream, createWriteStream, cpSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative } from "node:path";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";

const [desktop, out] = process.argv.slice(2), here = dirname(fileURLToPath(import.meta.url)), PIECE = Number(process.env.PIECE ?? 250_000_000), LARGE = Number(process.env.LARGE ?? 25 * 1024 * 1024);
rmSync(out, { recursive: true, force: true }); mkdirSync(join(out, "r2"), { recursive: true });
const all = (d) => readdirSync(d, { withFileTypes: true, recursive: true }).filter((e) => !e.isDirectory()).map((e) => join(e.parentPath, e.name)).sort();
const files = {};
for (const [dir, at] of [["page", ""], ["state", "state"]]) for (const file of all(join(desktop, dir))) {
	const path = join(at, relative(join(desktop, dir), file)), size = statSync(file).size;
	const packed = path.startsWith("state/") && size > 1e6;
	if (size <= LARGE && !packed) { mkdirSync(dirname(join(out, "site", path)), { recursive: true }); copyFileSync(file, join(out, "site", path)); continue; }
	// the sleeping machine and its disk are mostly empty. Chrome unpacks zstd itself, up to level 19 without --long
	const from = packed ? join(out, "packed.zst") : file, n = packed ? (execFileSync("zstd", ["-q", "-15", "-T0", "-o", from, file]), statSync(from).size) : size;
	const hash = createHash("sha256"); await pipeline(createReadStream(from, { highWaterMark: 1 << 20 }), hash);
	const key = `${basename(path)}.${hash.digest("hex").slice(0, 16)}`; // another content has other pieces: a visit under way keeps its own
	files[`/${path}`] = { key, size: n, piece: PIECE, ...(packed && { whole: size }) };
	for (let i = 0; i * PIECE < n; i++) await pipeline(createReadStream(from, { start: i * PIECE, end: Math.min((i + 1) * PIECE, n) - 1 }), createWriteStream(join(out, "r2", `${key}.${i}`)));
	if (packed) rmSync(from);
}
cpSync(join(here, "functions"), join(out, "functions"), { recursive: true });
copyFileSync(join(here, "wrangler.toml"), join(out, "wrangler.toml"));
for (const f of ["site", "functions"]) writeFileSync(join(out, f, "files.json"), JSON.stringify(files, null, "\t"));
// only the larger files run a function; Cloudflare serves the rest itself
writeFileSync(join(out, "site/_routes.json"), JSON.stringify({ version: 1, include: Object.keys(files), exclude: [] }));
writeFileSync(join(out, "site/_headers"), `/*
  Cross-Origin-Opener-Policy: same-origin
  Cross-Origin-Embedder-Policy: require-corp
  Cross-Origin-Resource-Policy: same-origin
  Content-Security-Policy: default-src 'self' 'unsafe-inline' 'unsafe-eval' blob: data:; form-action 'self'; base-uri 'self'
/assets/*
  ! Cache-Control
  Cache-Control: public, max-age=31536000, immutable
`);
console.log(Object.entries(files).map(([p, f]) => `${p}  ${(f.size / 1e6).toFixed(0)} MB in ${Math.ceil(f.size / f.piece)} pieces`).join("\n"));
