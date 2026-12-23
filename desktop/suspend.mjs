// Makes the state the desktop is shipped in: starts the built desktop in an
// empty Chrome, waits until OpenClaw is open and has answered a question and
// Santa's Workshop has run, suspends the machine with unkernel's own Suspend
// while OpenClaw is connected, and saves it with its data disk in <dir>/state.
//   DESKTOP=<dir> node desktop/suspend.mjs
import { spawn } from "node:child_process";
import { once } from "node:events";
import { closeSync, mkdirSync, openSync, rmSync, writeFileSync, writeSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chrome, openclaw, started, until } from "./chrome.mjs";

const root = dirname(dirname(fileURLToPath(import.meta.url))), dir = process.env.DESKTOP, out = join(dir, "state"), port = process.env.PORT ?? "2415";
const t0 = Date.now(), say = (s) => console.log(`${((Date.now() - t0) / 1000).toFixed(0)} s  ${s}`);
rmSync(out, { recursive: true, force: true });
const server = spawn(process.execPath, [join(root, "serve.mjs")], { env: { ...process.env, DESKTOP: dir, PORT: port }, stdio: ["ignore", "pipe", "inherit"] });
let b;
try {
	await Promise.race([once(server.stdout, "data"), once(server, "exit").then(() => { throw new Error(`no server on port ${port}`); })]);
	// the suspended machine keeps its devices, so it must be made with a graphics card, as visitors have one
	b = await chrome(`http://localhost:${port}/`, { size: "1600,1000" });
	await b.booted(120);
	say(`Linux runs: ${JSON.stringify(await b.run("({cpus:KW.config.cpus,gl:KW.config.gl,vk:KW.config.vk,why:KW.config.vkWhy,mib:KW.config.memMiB})"))}`);
	const claw = openclaw(b);
	await started(b, 1800, say);
	// A new page and gateway still load, update and read for a while, which visitors would wait for
	const busy = async () => Number(await b.sh("c() { awk '/^cpu /{print $2+$3+$4+$7+$8}' /proc/stat; }; a=$(c); sleep 5; echo $((($(c) - a) / 5))"));
	const rest = async (what) => { const n = await until(what, 600, async () => { const n = await busy(); return n < 30 && `${n}%`; }); say(`${what}: ${n} of a CPU`); };
	// OpenClaw tidies its data some minutes after its start, which visitors would wait for
	await until("OpenClaw's upkeep", 1800, async () => { await claw.alive(); return Number(await b.sh("grep -acE 'startup-maintenance [0-9.]+ms' /tmp/openclaw-gateway.log", true)); }); say("OpenClaw's upkeep is done");
	await rest("OpenClaw at rest");
	// OpenClaw loads and optimises its code while it answers: its first answers take minutes, later ones seconds.
	// They are asked here, a command included, and in a second, new chat too. The chat is empty in the end
	const empty = async () => {
		await b.sh(`openclaw gateway call sessions.reset --json --params '{"key":"agent:main:main"}' --timeout 180000`);
		await rest("The emptied chat at rest");
	};
	for (const round of [1, 2]) { // the last two load Lobster; "no" ends its workflow
		for (const q of ["Name three colours", "Run the command uname -m", "Name three animals", "run the workflow gift.lobster", "no"]) {
			const t = Date.now(); await claw.write(q); await b.type("\r");
			const said = await claw.answered(q);
			say(`chat ${round}, "${q}": ${((Date.now() - t) / 1000).toFixed(1)} s, ${said.replace(/\s+/g, " ").slice(0, 120)}`);
			await rest("OpenClaw at rest");
		}
		await empty();
	}
	// The workshop shows that both models work, a picture included
	console.log((await b.sh("ONCE=1 bash /usr/share/santa/guest/santa.sh 2>&1 | tail -c 1800")).replace(/\x1b\[[0-9;?]*[a-zA-Z]/g, ""));
	await b.shot(join(dir, "state.png"));
	const models = await b.sh("ollama() { /usr/share/santa/gpu/bin/ollama \"$@\"; }; ollama ps"); console.log(models);
	if (!/^qwen:.*100% GPU/m.test(models) || !/^santa:.*100% GPU/m.test(models)) throw new Error("both models must be on the graphics card");
	// A graphics card's memory cannot be suspended: Ollama loads both models again when the desktop wakes up
	console.log(await b.sh("for m in qwen santa; do /usr/share/santa/gpu/bin/ollama stop $m; done; free -m; sync; echo 3 | sudo tee /proc/sys/vm/drop_caches >/dev/null; echo 1 | sudo tee /proc/sys/vm/compact_memory >/dev/null; free -m | tail -2", true));
	// It must not keep the home folder yet: it would wake up at a visitor's and keep its own files over theirs, before
	// desktop-start has put those back. That starts it then
	await b.sh("kill $(cat /tmp/keep-home.pid) && rm /tmp/keep-home.pid");
	await b.run(`KW.wm.close("openclaw")`); await b.shot(join(dir, "state-suspended.png"));
	const saved = await until("the suspend", 60, () => b.run("KW.suspend().then((r)=>r,(e)=>{globalThis.no=e.message})"));
	say(`suspended: ${JSON.stringify(saved)}`);
	// out of the browser: the session (IndexedDB) and the data disk's files (OPFS)
	const disk = await b.run(`(async()=>{
		const o=indexedDB.open("kwsnap:session-v2"),db=await new Promise((r,x)=>{o.onsuccess=()=>r(o.result);o.onerror=()=>x(o.error)});
		const s=db.transaction("session").objectStore("session"),get=(k)=>new Promise((r)=>{const q=s.get(k);q.onsuccess=()=>r(q.result)});
		const [meta,bytes]=await Promise.all([get("meta"),get("bytes")]); globalThis.files={}; files["session.bin"]=bytes; globalThis.meta=meta;
		const walk=async(d,p)=>{for await(const [n,h] of d.entries()) if(h.kind==="directory") await walk(h,p+n+"/"); else files[p+n]=await h.getFile()};
		await walk(await (await navigator.storage.getDirectory()).getDirectoryHandle("kwdisk"),"kwdisk/");
		globalThis.part=async(f,at)=>{const u=new FileReader();const e=new Promise((r)=>{u.onload=()=>r(u.result)});u.readAsDataURL(files[f].slice(at,at+(12<<20)));return (await e).split(",")[1]??""};
		return Object.entries(files).map(([n,f])=>[n,f.size])})()`);
	for (const [name, size] of disk) {
		const file = name.startsWith("kwdisk/") ? join(out, "disk", name) : join(out, name);
		mkdirSync(dirname(file), { recursive: true });
		const fd = openSync(file, "w");
		for (let at = 0; at < size; at += 12 << 20) writeSync(fd, Buffer.from(await b.run(`part(${JSON.stringify(name)},${at})`), "base64"));
		closeSync(fd);
	}
	writeFileSync(join(out, "state.json"), JSON.stringify({ meta: await b.run("meta"), disk: disk.map(([n]) => n).filter((n) => n.startsWith("kwdisk/")) }));
	say(`saved ${disk.map(([n, s]) => `${n} ${(s / 1e6).toFixed(1)} MB`).filter((l) => !/ 0\.0 MB$/.test(l)).join(", ")}`);
} catch (e) { console.error(b?.logs.slice(-15).join("\n")); throw e; } finally { await b?.close(); server.kill(); }
