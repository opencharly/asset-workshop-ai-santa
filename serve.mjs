// Santa's AI desktop: downloads what it needs once, then serves it on one port.
// Nothing connects to the internet after that download.
// DESKTOP=<dir> serves a build of desktop/build.sh instead of the release.
import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, extname, join, normalize, sep } from "node:path";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url)), port = Number(process.env.PORT ?? 2412), host = process.env.HOST ?? "127.0.0.1";
let dir = process.env.DESKTOP;
if (!dir) dir = await (await import("./desktop/fetch.mjs")).fetchDesktop(root);
const page = join(dir, "page"), state = join(dir, "state");

const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp", ".jpg": "image/jpeg", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json", ".md": "text/markdown; charset=utf-8", ".txt": "text/plain; charset=utf-8" };
const server = createServer((q, s) => {
	// shared memory between the machine's CPUs needs a cross-origin isolated page
	s.setHeader("Cross-Origin-Opener-Policy", "same-origin");
	s.setHeader("Cross-Origin-Embedder-Policy", "require-corp");
	s.setHeader("Cross-Origin-Resource-Policy", "same-origin");
	// the desktop is complete in itself: the browser lets it reach no other address
	s.setHeader("Content-Security-Policy", "default-src 'self' 'unsafe-inline' 'unsafe-eval' blob: data:; form-action 'self'; base-uri 'self'");
	let url; try { url = decodeURIComponent(new URL(q.url, "http://x").pathname); } catch { s.statusCode = 400; return s.end(); }
	if (url.endsWith("/")) url += "index.html";
	const [base, path] = url.startsWith("/state/") ? [state, url.slice(7)] : [page, url.slice(1)], file = normalize(join(base, path));
	if (!file.startsWith(base + sep) || !existsSync(file) || !statSync(file).isFile()) { s.statusCode = 404; return s.end("not found"); }
	const size = statSync(file).size, named = /^\/(assets|distros)\/.*-[\w-]{8,}\.\w+$/.test(url); // the name holds the content's hash
	// a suspended machine is tied to its image's address and ETag: both stay the same for the same image
	const etag = named ? `"${url.split("/").pop()}-${size.toString(16)}"` : undefined;
	if (etag) s.setHeader("etag", etag);
	s.setHeader("cache-control", named ? "public, max-age=31536000, immutable" : "no-cache");
	if (etag && q.headers["if-none-match"] === etag) { s.statusCode = 304; return s.end(); }
	const m = /^bytes=(\d+)-(\d*)$/.exec(q.headers.range ?? ""), whole = q.headers["if-range"] && q.headers["if-range"] !== etag;
	let start = 0, end = size - 1;
	if (m && !whole) {
		start = Number(m[1]); if (m[2]) end = Math.min(end, Number(m[2]));
		if (start > end) { s.statusCode = 416; s.setHeader("content-range", `bytes */${size}`); return s.end(); }
		s.statusCode = 206; s.setHeader("content-range", `bytes ${start}-${end}/${size}`);
	}
	s.setHeader("content-type", types[extname(file)] ?? "application/octet-stream");
	s.setHeader("accept-ranges", "bytes"); s.setHeader("content-length", end - start + 1);
	if (q.method === "HEAD" || !size) return s.end();
	pipeline(createReadStream(file, { start, end, highWaterMark: 1 << 20 }), s).catch(() => {});
});

server.listen(port, host, () => console.log(`🎅 Ready: open http://localhost:${port} in Chrome or Edge`));
