// The visitor's home folder, kept in the browser beside the machine. A running machine lasts only as long as its tab,
// unless it is put to sleep. So Linux hands over what changes in its home folder about a second later (image:
// keep-home), and a visit without a sleeping machine starts the prepared one and puts it all back (seed.ts).
// One record per file: its tar entry as it came, or null for a deleted one.
import { KW } from "../kw.ts";

const DB = "santa-home", FILES = "files";
const done = <T>(r: IDBRequest<T>) => new Promise<T>((a, b) => { r.onsuccess = () => a(r.result); r.onerror = () => b(r.error); });
async function files<T>(mode: IDBTransactionMode, work: (s: IDBObjectStore) => T | Promise<T>): Promise<T> {
	const o = indexedDB.open(DB, 1);
	o.onupgradeneeded = () => { o.result.createObjectStore(FILES); };
	const db = await done(o);
	try {
		const tx = db.transaction(FILES, mode, { durability: "strict" });
		const end = new Promise<void>((a, b) => { tx.oncomplete = () => a(); tx.onabort = () => b(tx.error); });
		const [out] = await Promise.all([work(tx.objectStore(FILES)), end]);
		return out;
	} finally { db.close(); }
}
/** Forgets the visitor: the home folder, and how OpenClaw's page looked. */
export const forgetHome = (): Promise<unknown> => { forgetLook(); return done(indexedDB.deleteDatabase(DB)); };
/** Deletes what OpenClaw's page has kept in the browser: all of it, or what belongs to one address. */
export function forgetLook(at = ""): void { for (const k of Object.keys(localStorage)) if (k.startsWith("openclaw") && k.includes(at)) localStorage.removeItem(k); }

/** This tab has the disk (seed.ts), so its home folder is the one to keep. */
let mine = false, restore = false;
export const keeping = (fresh: boolean): void => { mine = true; restore = fresh; };
/** The prepared machine has just started, and there are files of the visitor's to put back into it. */
export const toRestore = async (): Promise<boolean> => restore && await files("readonly", (s) => done(s.count())) > 0;

class Early extends Error {}
let early = 0;
interface List { gone: string[]; files: string[] }
/** Linux to the browser: a line with the names, then the files as tar entries in that order. All of it is kept, or nothing. */
export async function save(stdin: ReadableStream<Uint8Array>): Promise<void> {
	if (!mine) return;
	// a file that changes while it is read ends the list: Linux sends it again 10 seconds later, so only a second time is worth a word
	try { await keep(stdin); early = 0; } catch (e) { if (!(e instanceof Early) || early++) KW.ui?.toast(`Your latest files and chats are not saved yet (${(e as Error).message}). The workshop tries again by itself. If you see this again, free some space on your disk and keep this tab open.`); throw e; }
}
async function keep(stdin: ReadableStream<Uint8Array>): Promise<void> {
	const from = new Pieces(stdin), list = JSON.parse(await from.line()) as List, entries: Blob[] = [];
	for (let i = 0; i < list.files.length; i++) {
		const parts: BlobPart[] = [];
		for (let more = true; more;) { // long names have headers of their own before the file's
			const h = await from.take(512), size = parseInt(new TextDecoder().decode(h.subarray(124, 136)), 8), type = new TextDecoder().decode(h.subarray(156, 157));
			parts.push(h);
			for (let left = Math.ceil(size / 512) * 512; left > 0;) { const n = Math.min(left, 16 << 20); parts.push(new Blob([await from.take(n)])); left -= n; }
			more = "xgLK".includes(type);
		}
		entries.push(new Blob(parts));
	}
	await files("readwrite", (s) => {
		for (const f of list.gone) { s.delete(IDBKeyRange.bound(`${f}/`, `${f}0`)); s.put(null, f); } // "0" follows "/"
		list.files.forEach((f, i) => s.put(entries[i], f));
	});
}
/** The browser to Linux, in the same form. */
export async function saved(stdout: WritableStream<Uint8Array>): Promise<void> {
	const [names, data] = await files("readonly", (s) => Promise.all([done(s.getAllKeys()), done(s.getAll())])) as [string[], (Blob | null)[]];
	const list: List = { gone: names.filter((_, i) => !data[i]), files: names.filter((_, i) => data[i]) };
	await new Blob([`${JSON.stringify(list)}\n`, ...data.filter((b) => b !== null), new Uint8Array(1024)]).stream().pipeTo(stdout);
	restore = false;
}

class Pieces {
	#r; #have: Uint8Array = new Uint8Array(0);
	constructor(s: ReadableStream<Uint8Array>) { this.#r = s.getReader(); }
	async #more(): Promise<Uint8Array> { const { done, value } = await this.#r.read(); if (done) throw new Early("the list of files ends too early"); return value; }
	async take(n: number): Promise<Uint8Array<ArrayBuffer>> {
		const out = new Uint8Array(n);
		for (let at = 0; at < n;) {
			if (!this.#have.length) this.#have = await this.#more();
			const p = this.#have.subarray(0, n - at); out.set(p, at); at += p.length; this.#have = this.#have.subarray(p.length);
		}
		return out;
	}
	async line(): Promise<string> {
		let s = ""; const d = new TextDecoder();
		for (;;) {
			const i = this.#have.indexOf(10);
			if (i >= 0) { s += d.decode(this.#have.subarray(0, i)); this.#have = this.#have.subarray(i + 1); return s; }
			s += d.decode(this.#have, { stream: true }); this.#have = await this.#more();
		}
	}
}

/** The browser may throw a site's data away when the disk is full, unless the site asks to keep it. */
export function askToKeep(): void { void navigator.storage?.persist?.().catch(() => false); }
