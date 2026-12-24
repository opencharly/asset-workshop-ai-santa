// The page's download of the image over a bad line (santas-workshop/page/santa/patient.ts), without a workshop: connections that
// break, one that is refused, an error of the server and half a minute of silence. Every byte must arrive, and once.
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import http from "node:http";

const data = randomBytes(9_000_000), asked = [], told = []; let n = 0, counted = 0;
const server = http.createServer((q, a) => {
	const [, s, e] = /bytes=(\d+)-(\d+)/.exec(q.headers.range).map(Number), end = Math.min(e, data.length - 1); n++; asked.push(s);
	if (n === 2) return a.destroy();
	if (n === 4) { a.writeHead(503); return a.end(); }
	a.writeHead(206, { etag: '"x"', "content-range": `bytes ${s}-${end}/${data.length}`, "content-length": end - s + 1 });
	if (n === 1 || n === 3) { a.write(data.subarray(s, s + 1_000_000)); setTimeout(() => a.destroy(), 200); } // breaks
	else if (n === 5) a.write(data.subarray(s, s + 500_000)); // falls silent
	else a.end(data.subarray(s, end + 1));
}).listen(0, "127.0.0.1"); await once(server, "listening");
const at = `http://127.0.0.1:${server.address().port}/`; globalThis.location = { href: at };
new BroadcastChannel("santa-line").onmessage = (e) => told.push(e.data);
new BroadcastChannel("santa-bytes").onmessage = (e) => { counted += e.data[0]; };
await import("../santas-workshop/page/santa/patient.ts");

let failed = 0; const say = (ok, what) => { console.log(`${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) failed = 1; };
const r = await fetch(`${at}distros/x.erofs?kwb=0`, { headers: { range: "bytes=5000000-12999999" } }), got = Buffer.from(await r.arrayBuffer());
say(r.status === 206 && got.equals(data.subarray(5_000_000)), `every byte arrives: ${got.length}`);
say(`${asked}` === "5000000,6000000,6000000,7000000,7000000,7500000", `each time from where it stopped: ${asked}`);
say(`${told}` === "true,false,true,false", `the visitor is told, and told when it goes on: ${told}`);
await new Promise((r) => setTimeout(r, 600)); say(counted === got.length, `the start window counts every byte once: ${counted}`);
process.exit(failed);
