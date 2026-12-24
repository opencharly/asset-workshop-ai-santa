// What has been downloaded stays in the browser, in the website's own storage (Cache Storage). Chrome's HTTP cache is no
// place for it: that has room for about 1.3 GB, for all websites together, and the workshop is larger.
const ROOM = 8e9; // for both, 3.2 GB unpacked, and for what the workshop itself writes: its disk must not run out of room
/** The place for the `machine` or the `image` of this `version`; the version before is deleted. None: every visit downloads. */
export async function kept(what: "machine" | "image", version: string): Promise<Cache | undefined> {
	const of = `santas-workshop-${what}-`;
	try {
		for (const n of await caches.keys()) if (n.startsWith(of) && n !== of + version) await caches.delete(n);
		const { quota = 0, usage = 0 } = await navigator.storage.estimate();
		if (!await caches.has(of + version) && quota - usage < ROOM) return undefined;
		return await caches.open(of + version);
	} catch { return undefined; } // a browser without this storage, or a page without https
}
