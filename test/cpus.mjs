// The workshop always wakes up on 4 CPUs and never asks about it: on a small computer, whatever the address says, with
// what earlier versions of the page left in the browser, and after Reboot.
//   npm start &  then:  node test/cpus.mjs [http://localhost:2412] [DIRECTORY FOR PICTURES]
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chrome } from "../santas-workshop/chrome.mjs";
const url = new URL(process.argv[2] ?? "http://localhost:2412/"), shots = process.argv[3], t0 = Date.now(); let failed = 0;
const say = (ok, what) => { console.log(`${((Date.now() - t0) / 1000).toFixed(0).padStart(4)} s ${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) failed++; };

/** Waits for Linux and reads every question the page asks meanwhile. */
async function up(b, name, started = b.booted(240)) {
	const asked = new Set(); let done; started.then(() => { done = true; }, () => { done = true; });
	while (!done) { const t = await b.run(`document.body?.innerText.match(/[^\\n]*(Resume the session|Boot fresh|Boot on|resumes? on \\d+ CPU)[^\\n]*/)?.[0] ?? ""`).catch(() => ""); if (t) { asked.add(t); if (shots) await b.shot(join(shots, `${name}-asked.png`)); break; } await new Promise((r) => setTimeout(r, 300)); }
	say(!asked.size, `${name}: ${asked.size ? `it asks: ${[...asked].join(" ").slice(0, 200)}` : "no question"}`); if (asked.size) throw new Error("it waits for an answer");
	await started; const n = (await b.sh("nproc")).trim(); if (shots) await b.shot(join(shots, `${name}.png`)); say(n === "4", `${name}: Linux has ${n} CPUs`);
	return b.run(`performance.getEntriesByType("navigation")[0].type`);
}
/** One visit of a browser of its own, which `before` prepares on a page that starts no workshop. */
async function visit(name, query, before) {
	const profile = mkdtempSync(join(tmpdir(), "cpus-")), b = await chrome(new URL("/state/state.json", url).href, { profile });
	try {
		if (before) await before(b); await b.go(new URL(query, url).href);
		say(await up(b, name) === "navigate", `${name}: the page does not start over`);
		const woke = Number((await b.sh("cut -d. -f1 /proc/uptime")).trim()); say(woke > 200, `${name}: the prepared machine woke up, Linux has run for ${woke} s`);
		if (name === "old-machine") { await b.run("globalThis.old = true, void KW.ui.reboot()"); await up(b, "reboot", (async () => { while (await b.run("!!globalThis.old").catch(() => true)) await new Promise((r) => setTimeout(r, 200)); await b.booted(240); })()); }
	} catch (e) { say(false, `${name}: ${e.message}`); if (shots) await b.shot(join(shots, `${name}-failed.png`)).catch(() => {}); } finally { await b.close().catch(() => {}); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
}
const small = (b) => b.send("Emulation.setHardwareConcurrencyOverride", { hardwareConcurrency: 2 });
await visit("small-computer", "/", small);
await visit("address", "/?cpus=1", (b) => b.run(`["kw-up-once", "kw-inline-once"].forEach((k) => sessionStorage.setItem(k, "an earlier failure"))`));
// the browser of someone whose machine an earlier version put to sleep on one CPU
await visit("old-machine", "/", (b) => b.run(`(async () => {
	const { meta } = await (await fetch("/state/state.json")).json(), disk = await (await navigator.storage.getDirectory()).getDirectoryHandle("kwdisk", { create: true });
	await disk.getFileHandle("old", { create: true }); localStorage.setItem("santa-prepared", String(meta.saved));
	const o = indexedDB.open("kwsnap:session-v2", 1); o.onupgradeneeded = () => o.result.createObjectStore("session");
	await new Promise((a, x) => { o.onerror = () => x(o.error); o.onsuccess = () => { const t = o.result.transaction("session", "readwrite"), s = t.objectStore("session"); s.put({ ...meta, cpus: 1, saved: Date.now() - 360e3 }, "meta"); s.put(new Uint8Array(8), "bytes"); t.oncomplete = () => { o.result.close(); a(); }; }; });
})()`));
process.exit(failed ? 1 : 0);
