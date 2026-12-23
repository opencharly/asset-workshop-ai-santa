// The files that are too large for Cloudflare Pages, put together from their pieces in R2. The answers are those of
// serve.mjs: the page reads parts of the Debian image, and a sleeping machine only wakes up with the same ETag.
import files from "./files.json";

export async function onRequest({ request, env }) {
	const path = decodeURIComponent(new URL(request.url).pathname), f = files[path];
	if (!f) return env.ASSETS.fetch(request);
	if (request.method !== "GET" && request.method !== "HEAD") return new Response(null, { status: 405 });
	const named = /^\/(assets|distros)\/.*-[\w-]{8,}\.\w+$/.test(path), etag = named ? `"${path.split("/").pop()}-${f.size.toString(16)}"` : undefined;
	const h = new Headers({
		"cross-origin-opener-policy": "same-origin", "cross-origin-embedder-policy": "require-corp", "cross-origin-resource-policy": "same-origin",
		"content-type": "application/octet-stream", "cache-control": named ? "public, max-age=31536000, immutable, no-transform" : "no-cache, no-transform",
	});
	if (etag) h.set("etag", etag);
	if (etag && request.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers: h });
	const m = /^bytes=(\d+)-(\d*)$/.exec(request.headers.get("range") ?? ""), only = request.headers.get("if-range"), part = m && !f.whole && (!only || only === etag);
	const start = part ? Number(m[1]) : 0, end = part && m[2] ? Math.min(Number(m[2]), f.size - 1) : f.size - 1;
	if (start > end) { h.set("content-range", `bytes */${f.size}`); return new Response(null, { status: 416, headers: h }); }
	if (part) h.set("content-range", `bytes ${start}-${end}/${f.size}`);
	h.set("content-length", `${end - start + 1}`);
	if (f.whole) { h.set("content-encoding", "zstd"); h.set("x-length", `${f.whole}`); } // the page needs the size of what it gets to see
	else h.set("accept-ranges", "bytes");
	if (request.method === "HEAD") return new Response(null, { status: part ? 206 : 200, headers: h, encodeBody: "manual" });
	const get = async (i) => {
		const from = Math.max(start - i * f.piece, 0), to = Math.min(end - i * f.piece, f.piece - 1);
		const o = await env.LARGE.get(`${f.key}.${i}`, { range: { offset: from, length: to - from + 1 } });
		if (!o) throw new Error(`${f.key}.${i} is not in R2`);
		return o.body;
	};
	const first = Math.floor(start / f.piece), last = Math.floor(end / f.piece);
	let body;
	try { body = await get(first); } catch (e) { return new Response(e.message, { status: 502 }); }
	const { readable, writable } = new FixedLengthStream(end - start + 1);
	(async () => {
		for (let i = first; ; ) { await body.pipeTo(writable, { preventClose: true, preventAbort: true }); if (++i > last) break; body = await get(i); }
		await writable.close();
	})().catch((e) => writable.abort(e).catch(() => {})); // the visitor left, or a piece is gone: the browser sees a broken download
	return new Response(readable, { status: part ? 206 : 200, headers: h, encodeBody: "manual" });
}
