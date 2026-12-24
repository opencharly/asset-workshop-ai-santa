// A shell in the workshop that santas-workshop/suspend.mjs or test/santas-workshop.mjs is running at the moment:
//   node santas-workshop/shell.mjs 'ps aux | head'     run this in its Linux, as the user "user"
//   node santas-workshop/shell.mjs                     type commands, one per line
//   node santas-workshop/shell.mjs --shot FILE.png     what the page shows
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import WebSocket from "ws";

const file = (d) => join(tmpdir(), d, "DevToolsActivePort");
let page;
for (const d of readdirSync(tmpdir()).filter((d) => d.startsWith("santas-workshop-chrome-") && existsSync(file(d))).sort((a, b) => statSync(file(b)).mtimeMs - statSync(file(a)).mtimeMs)) {
	const list = await fetch(`http://127.0.0.1:${readFileSync(file(d), "utf8").split("\n")[0]}/json/list`).then((r) => r.json(), () => []); // [] for a browser that is gone
	if ((page = list.find((t) => t.type === "page" && t.url.startsWith("http")))) break;
}
if (!page) { console.error(`No workshop is running (looked in ${tmpdir()}; set TMPDIR as it was at its start)`); process.exit(1); }
const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((ok, no) => ws.once("open", ok).once("error", no));
let n = 0; const waiting = new Map();
ws.on("message", (m) => { const { id, result, error } = JSON.parse(m); waiting.get(id)?.(error ? { error } : result); waiting.delete(id); });
const send = (method, params = {}) => new Promise((ok) => { waiting.set(++n, ok); ws.send(JSON.stringify({ id: n, method, params })); });
async function sh(cmd) {
	const r = await send("Runtime.evaluate", { expression: `KW.vm.exec("bash",["-lc",${JSON.stringify(cmd)}]).then((r)=>[r.stdout,r.stderr,r.exitCode])`, awaitPromise: true, returnByValue: true });
	if (!r.result?.value) { console.error(r.exceptionDetails?.exception?.description ?? r.error?.message); return 1; }
	const [out, err, code] = r.result.value; process.stdout.write(out); process.stderr.write(err); return code;
}
const [first, ...rest] = process.argv.slice(2);
let code = 0;
if (first === "--shot") writeFileSync(rest[0], Buffer.from((await send("Page.captureScreenshot")).data, "base64"));
else if (first) code = await sh([first, ...rest].join(" "));
else for await (const l of (process.stdout.write("$ "), createInterface({ input: process.stdin }))) { code = await sh(l); process.stdout.write("$ "); }
ws.close(); process.exitCode = code;
