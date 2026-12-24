// In the kernel's worker, before anything else (vite.config.ts): Linux reads its image from the website while it runs, and
// what does not arrive is a broken disk to it: the program that was reading ends. So a part of the image whose connection
// breaks, or brings nothing for half a minute, goes on where it stopped, for as long as it takes. The visitor reads
// that (index.ts). unkernel itself asks once.
const plain = globalThis.fetch.bind(globalThis), PAUSE = 2000, SILENCE = 30_000;
const line = new BroadcastChannel("santa-line"); let broken = 0;
// and how much has come, for the start window's counter (start.ts)
const bytes = new BroadcastChannel("santa-bytes"); let came = 0, soonTold = false;
const count = (n: number) => { came += n; if (!soonTold) { soonTold = true; setTimeout(() => { bytes.postMessage(came); came = 0; soonTold = false; }, 250); } };
const tell = (by: number) => { const was = broken > 0; broken += by; if (was !== broken > 0) line.postMessage(broken > 0); };

globalThis.fetch = async (input, init) => {
	const url = new URL(input instanceof Request ? input.url : input, location.href);
	const range = /^bytes=(\d+)-(\d+)$/.exec(new Headers(init?.headers).get("range") ?? "");
	if (!range || !url.pathname.startsWith("/distros/")) return plain(input, init);
	const end = Number(range[2]); let at = Number(range[1]), stop = new AbortController();
	/** What `p` brings, unless there is silence before. */
	const soon = <T>(p: Promise<T>): Promise<T> => {
		const own = stop, t = setTimeout(() => own.abort(new TypeError("silence")), SILENCE);
		return p.finally(() => clearTimeout(t));
	};
	const ask = async (more: RequestInit = {}): Promise<Response> => {
		stop = new AbortController();
		const r = await soon(plain(url, { ...init, ...more, headers: { range: `bytes=${at}-${end}` }, signal: init?.signal ? AbortSignal.any([init.signal, stop.signal]) : stop.signal }));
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
	const first = await insist(), tag = first.headers.get("etag");
	if (first.status !== 206 || !first.body) return first;
	let reader = first.body.getReader();
	return new Response(new ReadableStream<Uint8Array>({
		async pull(to) {
			for (;;) {
				let got: ReadableStreamReadResult<Uint8Array> | undefined;
				try { got = await soon(reader.read()); } catch (e) { if (init?.signal?.aborted) throw e; }
				if (got?.value) { at += got.value.length; count(got.value.length); to.enqueue(got.value); return; }
				if (got && at > end) { to.close(); return; }
				const size = /\/(\d+)$/.exec(first.headers.get("content-range") ?? "")?.[1];
				if (got && size && at >= Number(size)) { to.close(); return; } // the image's end
				const r = await insist({ cache: "no-store" });
				if (r.status !== 206 || r.headers.get("etag") !== tag || !r.headers.get("content-range")?.startsWith(`bytes ${at}-`)) throw new Error(`${url.pathname}: another image`);
				reader = r.body!.getReader();
			}
		},
		cancel: (why) => reader.cancel(why),
	}), { status: 206, headers: first.headers });
};
export {};
