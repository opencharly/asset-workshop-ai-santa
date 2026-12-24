// What a visitor finds on the next visit: after closing the tab without Sleep, after Sleep with programs open, and after Reset.
//   npm start &  then:  node test/keep.mjs [http://localhost:2412] [DIRECTORY FOR PICTURES]
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chrome, openclaw, started, until } from "../santas-workshop/chrome.mjs";
const url = process.argv[2] ?? "http://localhost:2412/", shots = process.argv[3], profile = mkdtempSync(join(tmpdir(), "keep-")), t0 = Date.now();
let failed = 0, b, claw; const wait = (ms) => new Promise((r) => setTimeout(r, ms)), shot = (n) => shots && b.shot(join(shots, `${n}.png`));
const say = (ok, what) => { console.log(`${((Date.now() - t0) / 1000).toFixed(0).padStart(4)} s ${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) failed++; };
const since = (t) => ((Date.now() - t) / 1000).toFixed(1), steps = [], step = (l) => { steps.push(l); say(!l.startsWith("✗"), `  ${l}`); }, flat = (s) => s.replace(/\s+/g, " ");
const visit = async () => { const t = Date.now(); b = await chrome(url, { profile }); claw = openclaw(b); await b.booted(120); await started(b, 300, step); return since(t); };
const ask = async (q) => { await claw.write(q); const t = Date.now(); await b.type("\r"); return [flat(await claw.answered(q, 400)).slice(0, 160), since(t)]; };
const model = () => b.sh("basename $(readlink ~/.ollama/models/manifests-v2/ollama.com/library/santa/latest)"), programs = () => b.run(`KW.wm.list().filter((w)=>w.appId==="wayland").map((w)=>w.title).sort()`);
/** What the browser keeps of a file: "kept", "deleted" or nothing. */
const kept = (f) => b.run(`new Promise((a,x)=>{const o=indexedDB.open("santa-home",1);o.onerror=()=>x(o.error);o.onsuccess=()=>{const r=o.result.transaction("files").objectStore("files").get(${JSON.stringify(f)});r.onsuccess=()=>{o.result.close();a(r.result?"kept":r.result===null?"deleted":"")}}})`);
const press = async (key, code, n, modifiers = 0) => { for (const type of ["rawKeyDown", "keyUp"]) await b.send("Input.dispatchKeyEvent", { type, key, code, windowsVirtualKeyCode: n, modifiers }); };
/** The program that hands the changes over still runs, has had no error, and closes what it opens. */
const keeps = async (when) => { const said = flat(await b.sh("p=$(cat /tmp/keep-home.pid); kill -0 $p && ls /proc/$p/fd | wc -l; grep -A20 Traceback /tmp/keep-home.log", true)); say(/^\d+$/.test(said) && Number(said) < 20, `in ${when} the program that keeps the files runs, with ${said} open files`); };
try {
	const nothing = (when) => say(!steps.some((l) => /your files and chats/.test(l)), `${when} has nothing to put back`); // else the prepared machine has kept files of its own, over the visitor's
	say(true, `first visit: ready after ${await visit()} s`); nothing("the first visit"); const shipped = await model();
	// a setting in the database that the running OpenClaw writes to all the time
	const setting = (sql) => b.sh(`python3 -c 'import os,sqlite3; d=sqlite3.connect(os.path.expanduser("~/.openclaw/state/openclaw.sqlite"),timeout=60); print(d.execute("""${sql}""").fetchall()); d.commit()'`);
	await setting("insert into user_preferences select id, char(107), char(49), 1 from user_profiles limit 1");
	// OpenClaw's /new opens a further chat of Elf's beside the first one, which stays as it is
	const path = () => b.run(`document.querySelector("#openclaw-page iframe").contentDocument.location.pathname`), first = await path();
	await claw.write("/new"); await b.type("\r"); await until("a new chat", 90, async () => await path() !== first && await claw.box() && !(await claw.messages()).length); say(true, "a further chat, begun with /new, is empty"); await shot("new-chat"); await claw.session("Elf");
	let [said, took] = await ask("My cat is called Mitzi. Answer only with OK"); say(!!said, `OpenClaw, ${took} s: ${said}`);
	await claw.session("Grinch"); [said, took] = await ask("Write the text Rex is my dog into the file rex.txt"); say(!!said, `Grinch, ${took} s: ${said}`); await claw.session("Elf");
	// a chat that only this visitor has: the prepared gateway knows nothing of it
	const call = (what, o) => b.sh(`openclaw gateway call ${what} --json --params '${JSON.stringify(o)}' --timeout 60000`), OWN = "agent:main:mitzi";
	await call("sessions.create", { key: OWN, label: "Mitzi" }); await call("chat.inject", { sessionKey: OWN, message: "My cat likes fish" });
	const lesson = "What is the name of my cat?|Your cat is called Mitzi.";
	await b.sh(`cd ~/workshop && echo '${lesson}' >>teach.txt && mkdir -p 'my things' && echo hello >'my things/note.txt' && sed -i 's/"Qwen3.5 0.8B"/"Qwen of Mitzi"/' ~/.openclaw/openclaw.json`);
	[said] = await ask("decrypt the letters"); say(/10 pictures are readable/.test(said), `the letters are open: ${said}`);
	const t = Date.now(); [said] = await ask("train santa"); const own = await model(), lessons = await b.sh("grep -c '|' ~/workshop/teach.txt"); say(own !== shipped && said.includes(`has learned ${lessons} lessons`), `an own Santa model, trained by Elf in ${since(t)} s: ${said}`); await b.sh("rm ~/workshop/keep.txt");
	await b.send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: profile }); await b.sh("cd ~/workshop && tar c teach.txt adapter.bin | download lessons.tar");
	say(await until("the download", 20, () => existsSync(join(profile, "lessons.tar"))), "a file goes to the visitor's computer");
	const t1 = Date.now(); await until("the browser to have the last change", 60, async () => await kept("workshop/keep.txt") === "deleted" && await kept(".ollama/models/manifests-v2/ollama.com/library/santa/latest") === "kept");
	say(true, `the last change is in the browser after ${since(t1)} s; it keeps ${await b.run("navigator.storage.estimate().then((e)=>Math.round(e.usage/1e6))")} MB`); await b.close();

	say(true, `closed without Sleep. Next visit: ready after ${await visit()} s`); await wait(1000); await shot("after-closing");
	const files = await b.sh("cd ~/workshop; tail -n 1 teach.txt; ls letter3.png; cat 'my things/note.txt'; ls keep.txt 2>&1; cut -d. -f1 /proc/uptime; cat /tmp/keep-home.log"); say(files.includes(lesson) && /^letter3.png$/m.test(files) && /hello/.test(files) && /No such file/.test(files), `the files are as they were: ${flat(files)}`); await keeps("the next visit");
	say(await model() === own, "the own Santa model is there");
	say(/1/.test(await setting("select value_json from user_preferences where pref_key = char(107)")), "a setting in OpenClaw's database is there");
	const chat = await claw.messages(); say(chat.some((m) => m.text.includes(`has learned ${lessons} lessons`)), `the chat is there, with its last answer: ${chat.length} messages on the screen`);
	[said, took] = await ask("What is the name of my cat?"); say(/Mitzi/i.test(said), `and goes on, ${took} s: ${said}`); const last = said; // the page draws only what fits on the screen
	say(await b.run(`/Qwen of Mitzi/.test(document.querySelector("#openclaw-page iframe").contentDocument.body.innerText)`), "OpenClaw's changed setting applies"); await shot("chat-goes-on");
	say(await until("the further chat", 120, async () => /likes fish/.test(await call("chat.history", { sessionKey: OWN, limit: 5 }).catch(() => ""))).catch(() => false), "a further chat of the visitor's is there too");
	await claw.session("Grinch"); await until("Grinch's chat", 60, async () => (await claw.messages()).length); say((await claw.messages()).some((m) => /Rex/.test(m.text)), "Grinch's chat is there");
	[said, took] = await ask("Run the command cat rex.txt and tell me the result"); const rex = await b.sh("openshell sandbox exec -n $(openshell sandbox list --names) --no-tty -- cat /sandbox/rex.txt", true); say(/Rex is my dog/.test(said) && /Rex is my dog/.test(rex), `and Grinch's room has its file, ${took} s: ${said}`); await shot("grinch-goes-on"); await claw.session("Elf");

	for (const [i, id] of ["thunar", "l3afpad", "ristretto"].entries()) { await b.run(`document.querySelector("#dock-app-${id}").click()`); await until(id, 60, async () => (await programs()).length > i); }
	await wait(3000); const open = await programs(), editor = await b.run(`KW.wm.list().find((w)=>w.title==="teach.txt").id`);
	await b.run(`KW.wm.focus("${editor}")`); await wait(500); const at = await b.run(`(()=>{const r=document.querySelector("#win-${editor} canvas").getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`); await b.click(at.x, at.y); await wait(500); await b.type("x");
	await until("the changed text", 10, async () => (await programs()).includes("*teach.txt")); await shot("unsaved");
	const sleep = () => b.run("KW.suspend().then((r)=>'asleep, '+Math.round(r.bytes/1e6)+' MB',(e)=>'refused: '+e.message)");
	said = await sleep(); say(/^refused: the text in teach.txt is not saved/.test(said), `Sleep with an unsaved text is ${said}`);
	await b.send("Input.dispatchKeyEvent", { type: "rawKeyDown", key: "Control", code: "ControlLeft", windowsVirtualKeyCode: 17, modifiers: 2 }); await press("s", "KeyS", 83, 2);
	await b.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Control", code: "ControlLeft", windowsVirtualKeyCode: 17 });
	await until("the saved text", 10, async () => (await programs()).includes("teach.txt")); said = await sleep(); say(said.startsWith("asleep"), said); await b.close();
	say(true, `after Sleep: ready after ${await visit()} s`);
	const again = await until("the programs", 30, async () => { const p = await programs(); return p.length === open.length && p; }).catch(programs); say(`${again}` === `${open}`, `the programs are open again: ${again.join(", ")}`); await wait(3000); await shot("after-sleep");
	say((await claw.messages()).some((m) => m.who === "assistant" && flat(m.text).includes(last)), `with the chat as it was: ${last}`); await keeps("Sleep"); [said, took] = await ask("What is 2 plus 3?"); say(/5|five/i.test(said), `OpenClaw, ${took} s: ${said}`);

	await b.run("globalThis.old = true, void KW.resetData()"); await until("the reset", 60, () => b.run("!globalThis.old").catch(() => false)); const r = Date.now(); steps.length = 0; await b.booted(120); await started(b, 300, step); nothing("Reset");
	say((await model()) === shipped && /keep.txt/.test(await b.sh("ls ~/workshop")) && (await claw.messages()).length === 1, `after Reset: ready after ${since(r)} s, with the shipped model and files and only Elf's greeting`); await shot("after-reset");
} catch (e) { say(false, e.message); await shot("failed").catch(() => {}); console.log(b?.logs.slice(-10).join("\n")); } finally { await b?.close().catch(() => {}); rmSync(profile, { recursive: true, force: true, maxRetries: 9, retryDelay: 300 }); }
process.exit(failed ? 1 : 0);
