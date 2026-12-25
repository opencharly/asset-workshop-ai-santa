// Makes the state the workshop is shipped in: starts the built workshop in an
// empty Chrome, waits until OpenClaw is open, asks Elf and Grinch everything
// once or twice, Santa's show included, suspends the machine with unkernel's own Suspend
// while OpenClaw is connected, and saves it with its data disk in <dir>/state.
//   SANTAS_WORKSHOP=<dir> node santas-workshop/suspend.mjs
import { spawn } from "node:child_process";
import { once } from "node:events";
import { closeSync, mkdirSync, openSync, rmSync, statSync, writeFileSync, writeSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chrome, openclaw, started, until } from "./chrome.mjs";

const root = dirname(dirname(fileURLToPath(import.meta.url))), dir = process.env.SANTAS_WORKSHOP, out = join(dir, "state"), port = process.env.PORT ?? "2415";
const t0 = Date.now(), say = (s) => console.log(`${((Date.now() - t0) / 1000).toFixed(0)} s  ${s}`);
rmSync(out, { recursive: true, force: true });
const server = spawn(process.execPath, [join(root, "serve.mjs")], { env: { ...process.env, SANTAS_WORKSHOP: dir, PORT: port }, stdio: ["ignore", "pipe", "inherit"] }); process.once("exit", () => server.kill());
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
	// Every visitor gets this machine, with what Linux reports in it and in the console: a report of a failure must not be among it
	const healthy = async () => { const bad = await b.sh("sudo dmesg | grep -E 'allocation failure|Out of memory|oom-kill|segfault|BUG:|WARNING:|blocked for more than' | head -n 5 | cut -c1-300", true); if (bad.trim()) throw new Error(`Linux reports a failure: ${bad}`); };
	// OpenClaw tidies its data some minutes after its start, which visitors would wait for
	await until("OpenClaw's upkeep", 1800, async () => { await claw.alive(); return Number(await b.sh("grep -acE 'startup-maintenance [0-9.]+ms' /tmp/openclaw-gateway.log", true)); }); say("OpenClaw's upkeep is done");
	await rest("OpenClaw at rest");
	// OpenClaw loads and optimises its code while it answers: its first answers take minutes, later ones seconds.
	// They are asked here, a command included, and in a second, new chat too. Grinch's first command also makes its
	// room, which stays. The chats are empty in the end, and carry the sessions' names
	const SESSIONS = { Elf: "main", Grinch: "grinch" };
	const empty = async () => {
		const call = (what, params) => `openclaw gateway call ${what} --json --params '${JSON.stringify(params)}' --timeout 180000`;
		const one = ([label, agent]) => { const key = `agent:${agent}:main`; return `{ ${call("sessions.reset", { key })} && ${call("sessions.patch", { key, label })}; } & p="$p $!"`; };
		await b.sh(`p=; ${Object.entries(SESSIONS).map(one).join("; ")}; for i in $p; do wait $i || exit 1; done`);
		await rest("The emptied chats at rest");
	};
	const QUESTIONS = [ // and what must be in the answer. Elf's last ones load Lobster; "no" ends the first workflow. The show needs both models, a picture included
		["Elf", [["Name three colours", /red|blue|green|yellow/i], ["Run the command uname -m", /aarch64/], ["Name three animals", /\w+, .*\w+/], ["run the workflow send-gift", /yes or no/], ["no", /cancelled/], ["ask Santa for his secret password", /Christkind/], ["decrypt the letters with Christkind", /10 pictures are readable/], ["start the santa show", /On the sleigh for Emma/]]],
		["Grinch", [["Name three colours", /red|blue|green|yellow/i], ["Run the command pwd and tell me the result", /\/sandbox/], ["Run the command curl -s http://host.openshell.internal:11434/v1/models and tell me the names of the models", /qwen/]]],
	];
	for (const round of [1, 2]) {
		for (const [who, questions] of QUESTIONS) {
			await claw.session(who);
			for (const [q, right] of questions) {
				const t = Date.now(); await claw.write(q); await b.type("\r");
				const said = await claw.answered(q);
				say(`${who}, round ${round}, "${q}": ${((Date.now() - t) / 1000).toFixed(1)} s, ${said.replace(/\s+/g, " ").slice(0, 120)}`);
				if (!right.test(said)) { // a visitor would get this answer too. What the chat really held, and what OpenShell said
					const chat = JSON.parse(await b.sh(`openclaw gateway call chat.history --json --params '${JSON.stringify({ sessionKey: `agent:${SESSIONS[who]}:main`, limit: 4 })}' --timeout 180000`));
					console.error(chat.messages.map((m) => `${m.role}: ${JSON.stringify(m.content)}`.slice(0, 800)).join("\n"));
					console.error(await b.sh("grep -aE ' (WARN|ERROR) ' /tmp/openshelld.log | tail -n 20 | cut -c1-400", true));
					throw new Error(`${who} did not answer "${q}" as wanted: ${said}`);
				}
				await rest("OpenClaw at rest"); await healthy();
			}
		}
		await b.sh("rm ~/workshop/letter?.png"); // the visitor finds them encrypted
		await claw.session("Elf"); await empty();
	}
	const models = await b.sh("ollama() { /usr/share/santa/gpu/bin/ollama \"$@\"; }; ollama ps"); console.log(models);
	if (!/^qwen:.*100% GPU/m.test(models) || !/^santa:.*100% GPU/m.test(models)) throw new Error("both models must be on the graphics card: Ollama loads santa when it is first asked");
	// Both greet the visitor, with OpenClaw's own function for a message that no model has written. Elf's chat is the one that stays open
	for (const [who, agent] of Object.entries(SESSIONS).reverse()) {
		const file = `/usr/local/lib/santas-workshop/hello/${agent}.md`, first = await b.sh(`head -n 1 ${file}`); await claw.session(who);
		await b.sh(`openclaw gateway call chat.inject --json --timeout 180000 --params "$(python3 -c 'import json; print(json.dumps({"sessionKey": "agent:${agent}:main", "message": open("${file}").read()}))')"`);
		await until(`${who}'s greeting`, 60, async () => (await claw.messages()).some((m) => m.text.includes(first)));
	}
	await rest("OpenClaw at rest");
	await b.shot(join(dir, "state.png"));
	const room = await b.sh("openshell sandbox list; podman ps --format '{{.Names}} {{.Status}}'"); console.log(room);
	if ((room.match(/ Ready/g) ?? []).length !== 1) throw new Error("Grinch must have one room, and it must be ready");
	// What a visitor's workshop reads from the image when it wakes up and answers has to be in its memory already. From the website
	// these are hundreds of small parts, one after the other, each with the way there and back: 35 seconds. So Linux
	// forgets all files here, does what santas-workshop-start does, and asks Qwen without OpenClaw: a chat would have to be emptied again,
	// which reads 300 MB more. With both models in memory there would be no room for the rest.
	// dmesg -n 4: the visitor's console shall not begin with the kernel's message about drop_caches
	const stop = "model-chat unload all >/dev/null; sync";
	const memory = (what) => b.sh("awk '/^(MemFree|Cached|AnonPages):/{printf \"%s %d MB  \", $1, $2/1024}' /proc/meminfo").then((m) => say(`${what}: ${m}`));
	await memory("Before Linux forgets its files");
	await b.sh(`${stop}; l=$(cut -f1 /proc/sys/kernel/printk); sudo dmesg -n 4; echo 3 | sudo tee /proc/sys/vm/drop_caches >/dev/null; sudo dmesg -n $l`);
	await b.sh("openclaw-gateway wait && santas-workshop-sandbox wait && model-ollama wake && model-ollama load qwen");
	const said = JSON.parse(await b.sh(`curl -sS --fail-with-body http://127.0.0.1:11434/v1/chat/completions -d '{"model":"qwen","messages":[{"role":"user","content":"Name three colours"}]}'`)).choices[0].message.content;
	say(`Qwen, asked directly: ${said}`); if (!said.trim()) throw new Error("Qwen gave no answer");
	await b.sh(`${stop}; for f in /usr/share/santa/models/blobs/*; do dd if=$f iflag=nocache count=0 status=none; done; echo 1 | sudo tee /proc/sys/vm/compact_memory >/dev/null`);
	await memory("Without the models"); await healthy();
	// It must not keep the home folder yet: it would wake up at a visitor's and keep its own files over theirs, before
	// santas-workshop-start has put those back. That starts it then
	await b.sh("kill $(cat /tmp/keep-home.pid) && rm /tmp/keep-home.pid");
	await b.run(`KW.wm.close("openclaw")`); await b.shot(join(dir, "state-suspended.png"));
	const saved = await until("the suspend", 60, () => b.run("KW.suspend({dropCaches:false}).then((r)=>r,(e)=>{globalThis.no=e.message})"));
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
	const part = 5 * (12 << 20); // the session goes into files of this size, which a visitor's browser fetches one by one (page/santa/seed.ts)
	for (const [name, size] of disk) {
		let fd;
		for (let at = 0; at < size || !at; at += 12 << 20) {
			if (!at || (name === "session.bin" && at % part === 0)) {
				if (fd) closeSync(fd);
				const file = name === "session.bin" ? join(out, "session", `${at / part}`) : join(out, "disk", name); mkdirSync(dirname(file), { recursive: true }); fd = openSync(file, "w");
			}
			writeSync(fd, Buffer.from(await b.run(`part(${JSON.stringify(name)},${at})`), "base64"));
		}
		closeSync(fd);
	}
	const meta = await b.run("meta"), names = [...Array.from({ length: Math.ceil(meta.bytes / part) }, (_, i) => `session/${i}`), ...disk.map(([n]) => n).filter((n) => n.startsWith("kwdisk/")).map((n) => `disk/${n}`)];
	// what a visit downloads, for the start window's counter: these files (upload/stage.mjs packs them, and then says so here) and a part of the image
	const state = { meta, part, disk: names.filter((n) => n.startsWith("disk/")).map((n) => n.slice(5)), files: Object.fromEntries(names.map((n) => { const { size } = statSync(join(out, n)); return [n, [size, size]]; })) };
	const write = () => writeFileSync(join(out, "state.json"), JSON.stringify(state)); write();
	say(`saved ${disk.map(([n, s]) => `${n} ${(s / 1e6).toFixed(1)} MB`).filter((l) => !/ 0\.0 MB$/.test(l)).join(", ")}`);
	// how much of the image: a first visit shows it, and that the machine wakes up
	await b.close(); b = await chrome(`http://localhost:${port}/`, { size: "1600,1000" });
	await b.booted(300); await started(b, 600, say); state.image = Number(await b.run("document.documentElement.dataset.imageBytes")); if (!(state.image > 1e8)) throw new Error(`a visit reads ${state.image} bytes of the image`);
	write(); await b.shot(join(dir, "state-visit.png")); say(`a first visit is ready, and has read ${(state.image / 1e6).toFixed(0)} MB of the image`);
} catch (e) { console.error(b?.logs.slice(-15).join("\n")); throw e; } finally { await b?.close(); server.kill(); }
