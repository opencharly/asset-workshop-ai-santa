// The first visit starts from a machine that is already running: /state/ holds
// a session suspended by the build (desktop/suspend.mjs) and the data disk that
// belongs to it. The disk is put where unkernel's page keeps its own. The
// session is only noted there: loadSession() reads it from the server, as a copy
// of 1 GB and more in the browser would only be deleted once Linux runs.
// Nothing here runs once this browser has a disk.
/** In the place of a session's data: it is the server's. */
export const SHIPPED = "/state/session.bin";
const DB = "kwsnap:session-v2", STORE = "session", MARK = "santa-unfinished";
interface State { meta: Record<string, unknown>; disk: string[] }
const done = <T>(r: IDBRequest<T>) => new Promise<T>((a, b) => { r.onsuccess = () => a(r.result); r.onerror = () => b(r.error); });

export async function seedSession(log: (l: string) => void): Promise<void> {
	try {
		const root = await navigator.storage.getDirectory();
		const names: string[] = [];
		for await (const name of (root as unknown as { keys(): AsyncIterable<string> }).keys()) names.push(name);
		if (names.includes(MARK)) await wipe(root); // an earlier visit closed the tab half way
		else if (names.includes("kwdisk") || (await indexedDB.databases()).some((d) => d.name === DB)) return;
		const r = await fetch("/state/state.json", { cache: "no-store" });
		if (!r.ok) return;
		const t = performance.now(), { meta, disk } = await r.json() as State;
		const get = async (f: string) => { const x = await fetch(`/state/${f}`, { cache: "no-store" }); if (!x.ok) throw new Error(`${f}: HTTP ${x.status}`); return x; };
		await root.getDirectoryHandle(MARK, { create: true });
		await Promise.all(disk.map(async (f) => {
			const parts = f.split("/"), name = parts.pop()!;
			let d = root;
			for (const p of parts) d = await d.getDirectoryHandle(p, { create: true });
			await (await get(`disk/${f}`)).body!.pipeTo(await (await d.getFileHandle(name, { create: true })).createWritable());
		}));
		const o = indexedDB.open(DB, 1);
		o.onupgradeneeded = () => { o.result.createObjectStore(STORE); };
		const db = await done(o), tx = db.transaction(STORE, "readwrite", { durability: "strict" }), s = tx.objectStore(STORE);
		s.put({ ...meta, saved: Date.now() }, "meta"); s.put(SHIPPED, "bytes");
		await new Promise<void>((a, b) => { tx.oncomplete = () => a(); tx.onabort = () => b(tx.error); });
		db.close();
		await root.removeEntry(MARK);
		log(`[host] the prepared desktop's disk: ${disk.length} files in ${((performance.now() - t) / 1000).toFixed(1)} s`);
	} catch (e) {
		log(`[host] no prepared desktop, starting Linux instead: ${(e as Error).message}`);
		await navigator.storage.getDirectory().then(wipe).catch(() => {});
	}
}

async function wipe(root: FileSystemDirectoryHandle): Promise<void> {
	await done(indexedDB.deleteDatabase(DB));
	for (const d of ["kwdisk", MARK]) await root.removeEntry(d, { recursive: true }).catch(() => {}); // not there: fine
}
