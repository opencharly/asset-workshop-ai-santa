// Turns the workshop into what Cloudflare takes: node upload/stage.mjs FOLDER OUT
//   OUT/site     the page for Cloudflare Pages, whose files may have 25 MiB at most
//   OUT/r2       every larger file, in pieces: `wrangler r2 object put` takes 300 MB at most
// functions/[[path]].js answers for these from their pieces. files.json tells it which there are. The sleeping machine's
// files all go there, under its own number: the browser must never get a part of another one.
// For `npm run download` on somebody's own computer, OUT/site/workshop/list.json has the workshop's name and names every file, with its SHA-256 (santas-workshop/download.mjs).
// parts/ is for `npm run build`, on somebody's own computer: the compiled programs of programs.txt with their licences, and OpenShell's
// package, because its own address holds only the newest prerelease.
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, createReadStream, createWriteStream, cpSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative } from "node:path";
import { pipeline } from "node:stream/promises";
import { availableParallelism } from "node:os";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const [workshop, out] = process.argv.slice(2), here = dirname(fileURLToPath(import.meta.url)), PIECE = Number(process.env.PIECE ?? 250_000_000), LARGE = Number(process.env.LARGE ?? 25 * 1024 * 1024);
rmSync(out, { recursive: true, force: true }); mkdirSync(join(out, "r2"), { recursive: true });
const all = (d) => readdirSync(d, { withFileTypes: true, recursive: true }).filter((e) => !e.isDirectory()).map((e) => join(e.parentPath, e.name)).sort();
const sum = async (file) => { const h = createHash("sha256"); await pipeline(createReadStream(file, { highWaterMark: 1 << 20 }), h); return h.digest("hex"); };
const name = readdirSync(join(workshop, "page/distros"))[0].replace(/\.erofs$/, ""); console.log(name); // santas-workshop-YEAR.DAY.TIME
const files = {}, list = [], own = join(out, "site/workshop"), state = JSON.parse(readFileSync(join(workshop, "state/state.json"), "utf8")), { saved } = state.meta;
const todo = [["page", ""], ["state", "state"]].flatMap(([dir, at]) => all(join(workshop, dir)).map((file) => [dir, at, file]));
const programs = readFileSync(join(here, "../programs.txt"), "utf8").trim().split("\n").slice(1).map((l) => l.split(/\s+/)[1]);
todo.push(...["openshell.deb", "busybox-static-1.37.0-r32.apk"].map((file) => ["dl", "parts", join(workshop, "dl", file)]), ...programs.map((file) => ["dl", "parts", join(workshop, "dl/programs", file)]));
mkdirSync(join(out, "site/parts/programs"), { recursive: true }); for (const file of ["THIRD-PARTY.md", "licenses/llama.cpp.txt"]) copyFileSync(join(here, "..", file), join(out, "site/parts/programs", basename(file)));
const work = async ([dir, at, file]) => {
	const path = join(at, relative(join(workshop, dir), file)), size = statSync(file).size;
	const packed = path.startsWith("state/") && path !== "state/state.json", url = `/${path}${packed ? `?${saved}` : ""}`;
	const entry = { path: join(dir, relative(join(workshop, dir), file)), url: url === "/state/state.json" ? "/workshop/state.json" : url.replace(/^\/index\.html$/, "/").replace(/\.html$/, ""), size, travels: size, sha256: await sum(file) };
	if (dir !== "dl") list.push(entry);
	if (size <= LARGE && !packed) { mkdirSync(dirname(join(out, "site", path)), { recursive: true }); copyFileSync(file, join(out, "site", path)); return; }
	// the sleeping machine and its disk are mostly empty. Chrome unpacks zstd itself, up to level 19 without --long (PACK_LEVEL)
	const from = packed ? join(out, `${path.replaceAll("/", "-")}.zst`) : file, n = packed ? (await promisify(execFile)("zstd", ["-q", `-${process.env.PACK_LEVEL || 1}`, "-o", from, file]), statSync(from).size) : size;
	const key = `${basename(path)}.${(packed ? await sum(from) : entry.sha256).slice(0, 16)}`; // another content has other pieces: a visit under way keeps its own
	if (packed) { state.files[path.slice(6)] = [size, n]; entry.travels = n; }
	files[url] = { key, size: n, piece: PIECE, ...(packed && { whole: size }) };
	for (let i = 0; i * PIECE < n; i++) await pipeline(createReadStream(from, { start: i * PIECE, end: Math.min((i + 1) * PIECE, n) - 1 }), createWriteStream(join(out, "r2", `${key}.${i}`)));
	if (packed) rmSync(from);
};
await Promise.all(Array.from({ length: Math.ceil(availableParallelism() / 2) }, async () => { for (let one; (one = todo.shift());) await work(one); }));
mkdirSync(own, { recursive: true }); copyFileSync(join(workshop, "state/state.json"), join(own, "state.json"));
writeFileSync(join(out, "site/state/state.json"), JSON.stringify(state)); // it now says how much of each file travels
for (const file of all(join(workshop, "proxy"))) { // Cloudflare's tool leaves out every folder named node_modules
	const path = relative(workshop, file), size = statSync(file).size, url = `/workshop/${path.replaceAll("node_modules", "modules")}`, to = join(out, "site", url);
	mkdirSync(dirname(to), { recursive: true }); copyFileSync(file, to); list.push({ path, url, size, travels: size, sha256: await sum(file) });
}
writeFileSync(join(own, "list.json"), JSON.stringify({ name, files: list.sort((a, b) => (a.path < b.path ? -1 : 1)) }, null, "\t"));
cpSync(join(here, "functions"), join(out, "functions"), { recursive: true });
copyFileSync(join(here, "wrangler.toml"), join(out, "wrangler.toml"));
// Wrangler looks for wrangler.toml from the nearest folder with a package.json. Without one here that is another project above
writeFileSync(join(out, "package.json"), '{ "private": true }\n');
// the video of the README: GitHub does not play files of its size
for (const file of readdirSync(join(here, "../docs")).filter((f) => f.endsWith(".mp4"))) copyFileSync(join(here, "../docs", file), join(out, "site", file));
writeFileSync(join(out, "site/files.json"), JSON.stringify(files, null, "\t"));
// only the folders of the larger files run the function; Cloudflare serves the rest itself, also what else is in parts/
writeFileSync(join(out, "site/_routes.json"), JSON.stringify({ version: 1, include: [...new Set(Object.keys(files).map((f) => (f.startsWith("/parts/") ? f : `/${f.split("/")[1]}/*`)))], exclude: [] }));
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
