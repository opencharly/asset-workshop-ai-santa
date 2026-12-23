// The first visit starts from a machine that is already running: /state/ holds
// a session suspended by the build (desktop/suspend.mjs) and the data disk that
// belongs to it. The disk is put where unkernel's page keeps its own. The
// session is only noted there: loadSession() reads it from the server, as a copy
// of 1 GB and more in the browser would only be deleted once Linux runs.
// A machine lasts as long as its tab, or until it is woken up after Sleep. Every other visit starts the prepared one
// again, and the visitor's home folder is put back into it (home.ts). Reset in Settings deletes the disk, and with it that.
import { KW } from "../kw.ts";
import { clearSession, sessionInfo } from "../session.ts";
import { forgetHome, keeping } from "./home.ts";

const DB = "kwsnap:session-v2", STORE = "session", MARK = "santa-unfinished";
/** state.json. The session's data are `bytes` in files of `part` each: session/0, session/1, … */
interface State { meta: Record<string, unknown> & { saved: number; bytes: number }; part: number; disk: string[] }
/** In the place of a session's data in the browser: where the server has them. */
export interface Shipped { shipped: number; bytes: number; part: number }
export const isShipped = (b: unknown): b is Shipped => typeof (b as Shipped | undefined)?.shipped === "number";
const USED = "santa-prepared"; // which prepared machine this browser started from
const done = <T>(r: IDBRequest<T>) => new Promise<T>((a, b) => { r.onsuccess = () => a(r.result); r.onerror = () => b(r.error); });

/** What the visitor reads until the machine is here. index.html shows it where Linux will write. */
const tell = (how: string) => document.documentElement.style.setProperty("--wake",
	`"\\a Santa's AI desktop is on its way to you${how}\\a It is already switched on and wakes up as soon as it is here."`);

class Refused extends Error {}
/**
 * One file of the prepared machine `saved`, given to `take` piece by piece. A connection that breaks costs what this file
 * already had, not the machine: it is asked for again, up to five minutes long. The address names the machine, so that a
 * server which does not have it, for about a minute while a new one is being published, says so instead of sending the
 * file of another. That is worth two minutes of asking: starting Linux instead takes longer.
 */
async function bring(file: string, saved: number, take: (bytes: Uint8Array<ArrayBuffer>, at: number) => void): Promise<number> {
	for (let left = 100; ;) {
		try {
			const r = await fetch(`/state/${file}?${saved}`, { cache: "no-store" });
			if (!r.ok) throw new Refused(`${file}: HTTP ${r.status}`);
			let at = 0;
			for (const s = r.body!.getReader(); ;) {
				const { done, value } = await s.read();
				if (done) return at;
				take(value, at); at += value.length;
			}
		} catch (e) {
			const refused = e instanceof Refused;
			if (!(refused || e instanceof TypeError) || (left -= refused ? 2.5 : 1) < 0) throw e; // a TypeError is the network's
			tell(refused ? ".\\a The elves are just putting a new one online: one moment, please." : ". The connection broke: it goes on when that is back.");
			await new Promise((r) => setTimeout(r, 3000));
		}
	}
}

/** The session's data. Four files at a time: a server far away fills a fast line only that way. */
export async function bringSession({ shipped, bytes: size, part }: Shipped): Promise<Uint8Array<ArrayBuffer>> {
	const bytes = new Uint8Array(size), have: number[] = [], began = performance.now();
	let next = 0;
	await Promise.all(Array.from({ length: 4 }, async () => {
		for (let i; (i = next++) * part < size;) {
			const from = i * part, whole = Math.min(part, size - from);
			const n = await bring(`session/${i}`, shipped, (b, at) => {
				if (at + b.length > whole) throw new Error(`session/${i} is too long`);
				bytes.set(b, from + at); have[i] = at + b.length;
				const p = have.reduce((x, y) => x + (y || 0), 0) / size, wait = (performance.now() - began) / 1000 * (1 - p) / p;
				tell(`: ${Math.floor(p * 100)} %${p < 0.05 ? "" : wait < 90 ? `, about ${Math.ceil(wait / 5) * 5} seconds to go` : `, about ${Math.round(wait / 60)} minutes to go`}.`);
			});
			if (n !== whole) throw new Error(`session/${i} is incomplete`);
		}
	}));
	return bytes;
}

/** `holds`: this tab has the disk to itself. `reboot`: Settings starts Linux again on the same disk. */
export async function seedSession(holds: boolean, reboot: boolean, log: (l: string) => void): Promise<void> {
	if (!holds || KW.config.datastore !== "opfs") return; // the prepared disk is one of files
	try {
		const root = await navigator.storage.getDirectory();
		const names = await list(root), disks = names.includes("kwdisk") && (await list(await root.getDirectoryHandle("kwdisk"))).length > 0; // Reset leaves the empty folder
		if (!disks && !names.includes(MARK)) await forgetHome(); // a first visit, or one after Reset
		keeping(false);
		// one saved on another number of CPUs, by an earlier version of this page: it cannot wake up on four
		let asleep = await sessionInfo();
		if (asleep && asleep.cpus !== 4) { await clearSession(); asleep = null; }
		if (reboot && disks) return;
		const r = await fetch("/state/state.json", { cache: "no-store" });
		if (!r.ok) return;
		const t = performance.now(), { meta, part, disk } = await r.json() as State;
		if (asleep && disks && !names.includes(MARK) && localStorage.getItem(USED) === `${meta.saved}`) return; // it goes on
		tell(".");
		await root.getDirectoryHandle(MARK, { create: true });
		await wipe(root); // the disk of a machine that has ended
		await Promise.all(disk.map(async (f) => {
			const parts = f.split("/"), name = parts.pop()!, all: Uint8Array<ArrayBuffer>[] = [];
			let d = root;
			for (const p of parts) d = await d.getDirectoryHandle(p, { create: true });
			await bring(`disk/${f}`, meta.saved, (b, at) => { if (!at) all.length = 0; all.push(b); });
			const w = await (await d.getFileHandle(name, { create: true })).createWritable();
			await w.write(new Blob(all)); await w.close();
		}));
		const o = indexedDB.open(DB, 1);
		o.onupgradeneeded = () => { o.result.createObjectStore(STORE); };
		const db = await done(o), tx = db.transaction(STORE, "readwrite", { durability: "strict" }), s = tx.objectStore(STORE);
		s.put({ ...meta, saved: Date.now() }, "meta"); s.put({ shipped: meta.saved, bytes: meta.bytes, part } satisfies Shipped, "bytes");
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
