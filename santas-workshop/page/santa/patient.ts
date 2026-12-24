// In the kernel's worker, before anything else (vite.config.ts): Linux reads its image from the website while it runs, and
// what does not arrive is a broken disk to it: the program that was reading ends. So a part of the image whose connection
// breaks, or brings nothing for half a minute, goes on where it stopped, for as long as it takes. The visitor reads
// that (index.ts). unkernel itself asks once.
// What has come once stays in the browser (kept.ts), in pieces of 256 KiB, and is not downloaded again.
import { kept } from "./kept.ts";
const plain = globalThis.fetch.bind(globalThis), PAUSE = 2000, SILENCE = 30_000, PIECE = 256 * 1024;
const line = new BroadcastChannel("santa-line"); let broken = 0, store: Promise<Cache | undefined> | undefined;
// and how much has come, for the start window's counter (start.ts)
const bytes = new BroadcastChannel("santa-bytes"); let came = 0, web = 0, soonTold = false;
const count = (n: number, fromWeb: boolean) => { came += n; if (fromWeb) web += n; if (!soonTold) { soonTold = true; setTimeout(() => { bytes.postMessage([came, web]); came = web = 0; soonTold = false; }, 250); } };
const tell = (by: number) => { const was = broken > 0; broken += by; if (was !== broken > 0) line.postMessage(broken > 0); };

globalThis.fetch = async (input, init) => {
	const url = new URL(input instanceof Request ? input.url : input, location.href);
	const range = /^bytes=(\d+)-(\d+)$/.exec(new Headers(init?.headers).get("range") ?? "");
	if (!range || !url.pathname.startsWith("/distros/")) return plain(input, init);
	const start = Number(range[1]), end = Number(range[2]); let at = start, till = end, stop = new AbortController();
	/** What `p` brings, unless there is silence before. */
	const soon = <T>(p: Promise<T>): Promise<T> => {
		const own = stop, t = setTimeout(() => own.abort(new TypeError("silence")), SILENCE);
		return p.finally(() => clearTimeout(t));
	};
	const ask = async (more: RequestInit = {}): Promise<Response> => {
		stop = new AbortController();
		const r = await soon(plain(url, { ...init, ...more, headers: { range: `bytes=${at}-${till}` }, signal: init?.signal ? AbortSignal.any([init.signal, stop.signal]) : stop.signal }));
		if (r.status >= 500 || r.status === 429) { void r.body?.cancel().catch(() => {}); throw new TypeError(`HTTP ${r.status}`); }
		return r;
	};
	/** Asks until there is an answer. */
	const insist = async (more?: RequestInit): Promise<Response> => {
		for (let tries = 0; ; tries++) {
			try { const r = await ask(more); if (tries) tell(-1); return r; }
			catch (e) {
				if (init?.signal?.aborted) { if (tries) tell(-1); throw e; }
				if (!tries) tell(1);
				await new Promise((r) => setTimeout(r, PAUSE));
			}
		}
	};
	// "no-cache" is the one request that asks the website whether the image is still the same, "reload" one for a piece that was wrong
	const place = start % PIECE ? undefined : await (store ??= kept("image", url.pathname.split("/").pop()!)), n0 = start / PIECE;
	const key = (n: number) => `${url.origin}${url.pathname}/${n}`, more = place && init?.cache !== "no-cache" ? { cache: "no-store" as const } : {};
	const here = place && init?.cache !== "no-cache" && init?.cache !== "reload" ? await Promise.all(Array.from({ length: Math.ceil((end + 1) / PIECE) - n0 }, (_, i) => place.match(key(n0 + i)).catch(() => undefined))) : [];
	/** Up to where the website is asked: to the next piece that is here. */
	const gap = () => { const i = here.findIndex((p, i) => p && start + i * PIECE > at); till = i < 0 ? end : start + i * PIECE - 1; };
	let reader: ReadableStreamDefaultReader<Uint8Array> | undefined, tag: string | null, size: number;
	if (here[0]) { tag = here[0].headers.get("etag"); size = Number(here[0].headers.get("image-size")); } else {
		gap();
		const first = await insist(more);
		if (first.status !== 206 || !first.body) return first;
		tag = first.headers.get("etag"); size = Number(/\/(\d+)$/.exec(first.headers.get("content-range") ?? "")?.[1] ?? Infinity);
		reader = first.body.getReader();
	}
	const piece = new Uint8Array(PIECE);
	/** Keeps `b`, which stands at `at` in the image. */
	const keep = (b: Uint8Array) => {
		for (let o = 0; place && o < b.length;) {
			const n = (at + o) % PIECE, k = Math.min(PIECE - n, b.length - o);
			piece.set(b.subarray(o, o + k), n); o += k;
			if (n + k === PIECE || at + o === size) void place.put(key(Math.floor((at + o - 1) / PIECE)), new Response(piece.slice(0, n + k), { headers: { etag: tag ?? "", "image-size": `${size}` } })).catch(() => {}); // no room left: it is downloaded again
		}
	};
	return new Response(new ReadableStream<Uint8Array>({
		async pull(to) {
			for (;;) {
				if (at > end || at >= size) { to.close(); return; }
				const mine = reader ? undefined : here[(at - start) / PIECE];
				if (mine) { const b = new Uint8Array(await mine.arrayBuffer()); at += b.length; count(b.length, false); to.enqueue(b); return; }
				if (!reader) {
					gap();
					const r = await insist({ cache: "no-store" });
					if (r.status !== 206 || r.headers.get("etag") !== tag || !r.headers.get("content-range")?.startsWith(`bytes ${at}-`)) throw new Error(`${url.pathname}: another image`);
					reader = r.body!.getReader();
				}
				let got: ReadableStreamReadResult<Uint8Array> | undefined;
				try { got = await soon(reader.read()); } catch (e) { if (init?.signal?.aborted) throw e; }
				if (got?.value) { keep(got.value); at += got.value.length; count(got.value.length, true); to.enqueue(got.value); return; }
				reader = undefined; // this part has ended, or its connection broke
			}
		},
		cancel: (why) => reader?.cancel(why),
	}), { status: 206, headers: { ...(tag ? { etag: tag } : {}), "accept-ranges": "bytes", "content-range": `bytes ${start}-${Math.min(end, size - 1)}/${size}`, "content-type": "application/octet-stream" } });
};
