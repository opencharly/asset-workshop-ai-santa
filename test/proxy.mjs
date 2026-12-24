// Tests the workshop's way to the internet in serve.mjs, without a workshop: SANTAS_WORKSHOP=santas-workshop/work node test/proxy.mjs
// Who may use it, and where it leads. Without internet the website is left out, and says so.
import { spawn } from "node:child_process";
import { once } from "node:events";
import http from "node:http";
import { networkInterfaces } from "node:os";
import { fileURLToPath } from "node:url";
import { client } from "@mercuryworkshop/wisp-js";
import { WebSocket } from "ws";
import { online } from "./online.mjs";

let bad = 0;
const say = (ok, what) => { if (!ok) bad = 1; console.log(`${ok ? "ok  " : "FAIL"} ${what}`); };
const serve = async (port, env) => { const p = spawn(process.execPath, [fileURLToPath(new URL("../serve.mjs", import.meta.url))], { env: { ...process.env, PORT: port, HOST: "127.0.0.1", ...env }, stdio: ["ignore", "pipe", "inherit"] }); await once(p.stdout, "data"); return p; };
const open = (port, origin, host = `localhost:${port}`, path = "/wisp/") => new Promise((r) => {
	const w = new WebSocket(`ws://127.0.0.1:${port}${path}`, { headers: { ...(origin && { Origin: origin }), Host: host } });
	w.on("open", () => { w.close(); r(true); }); w.on("error", () => r(false));
});
const on = await serve(2432, {}), off = await serve(2433, { NET: "0" });
say(await open(2432, "http://localhost:2432"), "the workshop's own page may use it");
say(!(await open(2432, "https://example.com")), "another website may not");
say(!(await open(2432)), "a program that names no page may not");
say(!(await open(2432, "http://evil.test:2432", "evil.test:2432")), "a foreign name that leads to this computer may not");
say(!(await open(2432, "http://localhost:2432", undefined, "/other/")), "there is no other address for it");
say(!(await open(2433, "http://localhost:2433")), "NET=0 turns it off");

// the package's client names no page by itself, as a browser does
const { request } = http; http.request = (o, ...a) => request({ ...o, headers: { ...o.headers, Origin: "http://localhost:2432" } }, ...a);
const c = new client.ClientConnection("ws://localhost:2432/wisp/");
if (!await new Promise((r) => { c.onopen = () => r(true); c.onerror = c.onclose = () => r(false); })) { say(false, "a connection through it"); on.kill(); off.kill(); process.exit(1); }
const get = (host, port) => new Promise((r) => {
	const s = c.create_stream(host, port); let text = "";
	setTimeout(r, 6000, "no answer"); s.onclose = () => r("refused");
	s.onmessage = (d) => { text += new TextDecoder().decode(d); r(text.split("\r\n")[0]); };
	s.send(new TextEncoder().encode(`GET / HTTP/1.0\r\nHost: ${host}\r\n\r\n`));
});
const home = Object.values(networkInterfaces()).flat().find((i) => i.family === "IPv4" && !i.internal)?.address ?? "192.168.1.2";
const closed = { "this computer": ["127.0.0.1", 2432], "this computer by its name": ["localhost", 2432], "0.0.0.0": ["0.0.0.0", 2432], "this computer, IPv6": ["::1", 2432], "this computer, IPv4 in IPv6": ["::ffff:127.0.0.1", 2432], "this computer's own address": [home, 22], "the home router": [home.replace(/\d+$/, "1"), 80], "a cloud's own data": ["169.254.169.254", 80] };
await Promise.all(Object.entries(closed).map(async ([what, to]) => { const a = await get(...to); say(!/^HTTP/.test(a), `closed: ${what} (${a})`); }));
if (online) { const a = await get("deb.debian.org", 80); say(/^HTTP\/1\.[01] [23]/.test(a), `a website answers: ${a}`); }
else console.log("skip a website: this computer has no internet now");
on.kill(); off.kill(); process.exit(bad);
