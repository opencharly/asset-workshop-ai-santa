// The first visit starts from a machine that is already running: /state/ holds
// a session suspended by the build (santas-workshop/suspend.mjs) and the data disk that
// belongs to it. The disk is put where unkernel's page keeps its own. The
// session is only noted there: loadSession() reads it from the server, as a copy
// of 1 GB and more in the browser would only be deleted once Linux runs.
// A machine lasts as long as its tab, or until it is woken up after Sleep. Every other visit starts the prepared one
// again, and the visitor's home folder is put back into it (home.ts). Reset in Settings deletes the disk, and with it that.
import { KW } from "../kw.ts";
import { clearSession, sessionInfo } from "../session.ts";
import { forgetHome, keeping } from "./home.ts";
import { kept } from "./kept.ts";
import { arrived, begin, fromWeb, plan, trouble } from "./start.ts";

const DB = "kwsnap:session-v2", STORE = "session", MARK = "santa-unfinished";
/**
 * state.json. The session's data are `bytes` in files of `part` each: session/0, session/1, … `files`: what each file has, and
 * how much of that travels, as the website packs it. `image`: how much of the image Linux reads until everything is ready.
 */
interface State { meta: Record<string, unknown> & { saved: number; bytes: number }; part: number; disk: string[]; files: Record<string, [size: number, travels: number]>; image?: number }
/** In the place of a session's data in the browser: where the server has them. */
export interface Shipped { shipped: number; bytes: number; part: number }
export const isShipped = (b: unknown): b is Shipped => typeof (b as Shipped | undefined)?.shipped === "number";
const USED = "santa-prepared"; // which prepared machine this browser started from
const done = <T>(r: IDBRequest<T>) => new Promise<T>((a, b) => { r.onsuccess = () => a(r.result); r.onerror = () => b(r.error); });

let prepared = false, machine: Promise<Cache | undefined> | undefined;
/** What wakes up is the machine from the website, not one that the visitor has put to sleep. */
export const isPrepared = (): boolean => prepared;

class Refused extends Error {}
/**
 * One file of the prepared machine `saved`, given to `take` piece by piece. A connection that breaks costs what this file
 * already had, not the machine: it is asked for again, up to five minutes long. The address names the machine, so that a
 * server which does not have it, for about a minute while a new one is being published, says so instead of sending the
 * file of another. That is worth two minutes of asking: starting Linux instead takes longer. What came once stays in the
 * browser (kept.ts).
 */
async function bring(file: string, saved: number, take: (bytes: Uint8Array<ArrayBuffer>, at: number) => void): Promise<number> {
	const place = await (machine ??= kept("machine", `${saved}`)), url = `/state/${file}?${saved}`;
	for (let left = 100; ;) {
		try {
			const mine = await place?.match(url).catch(() => undefined), r = mine ?? await fetch(url, { cache: "no-store" });
			if (!r.ok) throw new Refused(`${file}: HTTP ${r.status}`);
			if (!mine) { fromWeb(file); void place?.put(url, r.clone()).catch(() => {}); } // a download that breaks is not kept
			let at = 0;
			for (const s = r.body!.getReader(); ;) {
				const { done, value } = await s.read();
				if (done) return at;
				if (!at) trouble("");
				take(value, at); at += value.length;
			}
		} catch (e) {
			const refused = e instanceof Refused;
			if (!(refused || e instanceof TypeError) || (left -= refused ? 2.5 : 1) < 0) throw e; // a TypeError is the network's
			trouble(refused ? "A new version is being put online right now. The download starts again by itself in a minute or two." : "No connection to the website. The download continues by itself when it is back.");
			await new Promise((r) => setTimeout(r, 3000));
		}
	}
}

/** The session's data. Four files at a time: a server far away fills a fast line only that way. */
export async function bringSession({ shipped, bytes: size, part }: Shipped): Promise<Uint8Array<ArrayBuffer>> {
	const bytes = new Uint8Array(size);
	let next = 0;
	await Promise.all(Array.from({ length: 4 }, async () => {
		for (let i; (i = next++) * part < size;) {
			const from = i * part, whole = Math.min(part, size - from);
			const n = await bring(`session/${i}`, shipped, (b, at) => {
				if (at + b.length > whole) throw new Error(`session/${i} is too long`);
				bytes.set(b, from + at); arrived(`session/${i}`, (at + b.length) / whole);
			});
			if (n !== whole) throw new Error(`session/${i} is incomplete`);
		}
	}));
	return bytes;
}

const SLOW = "The prepared workshop could not be downloaded, so Linux starts from the beginning. This takes 4 to 8 minutes. Please leave this tab open.";
/** `holds`: this tab has the disk to itself. `reboot`: Settings starts Linux again on the same disk. */
export async function seedSession(holds: boolean, reboot: boolean, log: (l: string) => void): Promise<void> {
	begin();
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
		if (!r.ok) return trouble(SLOW);
		const t = performance.now(), { meta, part, disk, files, image = 0 } = await r.json() as State;
		if (asleep && disks && !names.includes(MARK) && localStorage.getItem(USED) === `${meta.saved}`) return plan({}, image); // it goes on
		plan(Object.fromEntries(Object.entries(files).map(([f, [, travels]]) => [f, travels])), image);
		await root.getDirectoryHandle(MARK, { create: true });
		await wipe(root); // the disk of a machine that has ended
		await Promise.all(disk.map(async (f) => {
			const parts = f.split("/"), name = parts.pop()!, all: Uint8Array<ArrayBuffer>[] = [];
			let d = root;
			for (const p of parts) d = await d.getDirectoryHandle(p, { create: true });
			await bring(`disk/${f}`, meta.saved, (b, at) => { if (!at) all.length = 0; all.push(b); arrived(`disk/${f}`, (at + b.length) / files[`disk/${f}`]![0]); });
			arrived(`disk/${f}`, 1);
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
		prepared = true; keeping(true);
		log(`[host] the prepared workshop's disk: ${disk.length} files in ${((performance.now() - t) / 1000).toFixed(1)} s`);
	} catch (e) {
		plan({}, 0); trouble(SLOW);
		log(`[host] no prepared workshop, starting Linux instead: ${(e as Error).message}`);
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
