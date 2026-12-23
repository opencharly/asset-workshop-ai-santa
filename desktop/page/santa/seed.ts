// The first visit starts from a machine that is already running: /state/ holds
// a session suspended by the build (desktop/suspend.mjs) and the data disk that
// belongs to it. The disk is put where unkernel's page keeps its own. The
// session is only noted there: loadSession() reads it from the server, as a copy
// of 1 GB and more in the browser would only be deleted once Linux runs.
// A machine lasts as long as its tab, or until it is woken up after Sleep. Every other visit starts the prepared one
// again, and the visitor's home folder is put back into it (home.ts). Reset in Settings deletes the disk, and with it that.
import { KW } from "../kw.ts";
import { sessionInfo } from "../session.ts";
import { forgetHome, keeping } from "./home.ts";

/** In the place of a session's data: it is the server's. */
export const SHIPPED = "/state/session.bin";
const DB = "kwsnap:session-v2", STORE = "session", MARK = "santa-unfinished";
interface State { meta: Record<string, unknown> & { saved: number }; disk: string[] }
const USED = "santa-prepared"; // which prepared machine this browser started from
const done = <T>(r: IDBRequest<T>) => new Promise<T>((a, b) => { r.onsuccess = () => a(r.result); r.onerror = () => b(r.error); });

/** `holds`: this tab has the disk to itself. `reboot`: Settings starts Linux again on the same disk. */
export async function seedSession(holds: boolean, reboot: boolean, log: (l: string) => void): Promise<void> {
	if (!holds || KW.config.datastore !== "opfs") return; // the prepared disk is one of files
	try {
		const root = await navigator.storage.getDirectory();
		const names = await list(root), disks = names.includes("kwdisk") && (await list(await root.getDirectoryHandle("kwdisk"))).length > 0; // Reset leaves the empty folder
		if (!disks && !names.includes(MARK)) await forgetHome(); // a first visit, or one after Reset
		keeping(false);
		if (reboot && disks) return;
		const r = await fetch("/state/state.json", { cache: "no-store" });
		if (!r.ok) return;
		const t = performance.now(), { meta, disk } = await r.json() as State, asleep = await sessionInfo();
		if (asleep && disks && !names.includes(MARK) && localStorage.getItem(USED) === `${meta.saved}`) return; // it goes on
		const get = async (f: string) => { const x = await fetch(`/state/${f}`, { cache: "no-store" }); if (!x.ok) throw new Error(`${f}: HTTP ${x.status}`); return x; };
		await root.getDirectoryHandle(MARK, { create: true });
		await wipe(root); // the disk of a machine that has ended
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
		localStorage.setItem(USED, `${meta.saved}`);
		await root.removeEntry(MARK);
		keeping(true);
		log(`[host] the prepared desktop's disk: ${disk.length} files in ${((performance.now() - t) / 1000).toFixed(1)} s`);
	} catch (e) {
		log(`[host] no prepared desktop, starting Linux instead: ${(e as Error).message}`);
		await navigator.storage.getDirectory().then(async (root) => { await wipe(root); await root.removeEntry(MARK); }).catch(() => {});
		keeping(true);
	}
}

async function list(d: FileSystemDirectoryHandle): Promise<string[]> {
	const names: string[] = [];
	for await (const name of (d as unknown as { keys(): AsyncIterable<string> }).keys()) names.push(name);
	return names;
}
async function wipe(root: FileSystemDirectoryHandle): Promise<void> {
	await done(indexedDB.deleteDatabase(DB));
	await root.removeEntry("kwdisk", { recursive: true }).catch(() => {}); // not there: fine
}
