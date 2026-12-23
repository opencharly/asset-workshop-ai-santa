// Turns the desktop into what Cloudflare takes: node publish/stage.mjs DESKTOP OUT
//   OUT/site     the page for Cloudflare Pages, whose files may have 25 MiB at most
//   OUT/r2       every larger file, in pieces: `wrangler r2 object put` takes 300 MB at most
// functions/[[path]].js answers for these from their pieces. files.json tells it which there are. The sleeping machine's
// files all go there, under its own number: the browser must never get a part of another one.
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, createReadStream, createWriteStream, cpSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative } from "node:path";
import { pipeline } from "node:stream/promises";
import { availableParallelism } from "node:os";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const [desktop, out] = process.argv.slice(2), here = dirname(fileURLToPath(import.meta.url)), PIECE = Number(process.env.PIECE ?? 250_000_000), LARGE = Number(process.env.LARGE ?? 25 * 1024 * 1024);
rmSync(out, { recursive: true, force: true }); mkdirSync(join(out, "r2"), { recursive: true });
const all = (d) => readdirSync(d, { withFileTypes: true, recursive: true }).filter((e) => !e.isDirectory()).map((e) => join(e.parentPath, e.name)).sort();
const files = {}, state = JSON.parse(readFileSync(join(desktop, "state/state.json"), "utf8")), { saved } = state.meta;
const todo = [["page", ""], ["state", "state"]].flatMap(([dir, at]) => all(join(desktop, dir)).map((file) => [dir, at, file]));
const work = async ([dir, at, file]) => {
	const path = join(at, relative(join(desktop, dir), file)), size = statSync(file).size;
	const packed = path.startsWith("state/") && path !== "state/state.json";
	if (size <= LARGE && !packed) { mkdirSync(dirname(join(out, "site", path)), { recursive: true }); copyFileSync(file, join(out, "site", path)); return; }
	// the sleeping machine and its disk are mostly empty. Chrome unpacks zstd itself, up to level 19 without --long
	const from = packed ? join(out, `${path.replaceAll("/", "-")}.zst`) : file, n = packed ? (await promisify(execFile)("zstd", ["-q", "-15", "-o", from, file]), statSync(from).size) : size;
	const hash = createHash("sha256"); await pipeline(createReadStream(from, { highWaterMark: 1 << 20 }), hash);
	const key = `${basename(path)}.${hash.digest("hex").slice(0, 16)}`; // another content has other pieces: a visit under way keeps its own
	if (packed) state.files[path.slice(6)] = [size, n];
	files[`/${path}${packed ? `?${saved}` : ""}`] = { key, size: n, piece: PIECE, ...(packed && { whole: size }) };
	for (let i = 0; i * PIECE < n; i++) await pipeline(createReadStream(from, { start: i * PIECE, end: Math.min((i + 1) * PIECE, n) - 1 }), createWriteStream(join(out, "r2", `${key}.${i}`)));
	if (packed) rmSync(from);
};
await Promise.all(Array.from({ length: Math.ceil(availableParallelism() / 2) }, async () => { for (let one; (one = todo.shift());) await work(one); }));
writeFileSync(join(out, "site/state/state.json"), JSON.stringify(state)); // it now says how much of each file travels
cpSync(join(here, "functions"), join(out, "functions"), { recursive: true });
copyFileSync(join(here, "wrangler.toml"), join(out, "wrangler.toml"));
writeFileSync(join(out, "site/files.json"), JSON.stringify(files, null, "\t"));
// only the folders of the larger files run the function; Cloudflare serves the rest itself
writeFileSync(join(out, "site/_routes.json"), JSON.stringify({ version: 1, include: [...new Set(Object.keys(files).map((f) => `/${f.split("/")[1]}/*`))], exclude: [] }));
// without this page Cloudflare answers with index.html, and "200", for every file it does not have
writeFileSync(join(out, "site/404.html"), "<!doctype html><title>Not found</title><p>There is nothing here. <a href=/>Santa's workshop</a> is next door.\n");
writeFileSync(join(out, "site/_headers"), `/*
  Cross-Origin-Opener-Policy: same-origin
  Cross-Origin-Embedder-Policy: require-corp
  Cross-Origin-Resource-Policy: same-origin
  Content-Security-Policy: default-src 'self' 'unsafe-inline' 'unsafe-eval' blob: data:; form-action 'self'; base-uri 'self'
/assets/*
  ! Cache-Control
  Cache-Control: public, max-age=31536000, immutable
`);
const by = Object.groupBy(Object.entries(files), ([p]) => (/^\/state\/\w+/.exec(p) ?? [p])[0]);
for (const [what, l] of Object.entries(by)) console.log(`${what}  ${(l.reduce((n, [, f]) => n + f.size, 0) / 1e6).toFixed(0)} MB in ${l.length} files`);
