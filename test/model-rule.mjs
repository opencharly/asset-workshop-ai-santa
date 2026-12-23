// Tests the service that refuses Santa's model to Grinch (image: openshell/model-rule.mjs) as OpenShell uses it: gRPC over TLS.
//   OPENCLAW_MODULES=…/package.json node test/model-rule.mjs     a folder with the npm package protobufjs, as in the image
// A stand-in for Ollama says what is behind a name. test/grinch.sh does the same with the real ones, in the desktop.
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import http2 from "node:http2";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const file = process.env.MODEL_RULE ?? fileURLToPath(new URL("../desktop/image/files/usr/local/lib/desktop/openshell/model-rule.mjs", import.meta.url)), tls = mkdtempSync(join(tmpdir(), "model-rule-"));
execFileSync("openssl", ["req", "-x509", "-newkey", "ec", "-pkeyopt", "ec_paramgen_curve:prime256v1", "-nodes", "-days", "2", "-subj", "/CN=localhost", "-addext", "subjectAltName=DNS:localhost", "-keyout", `${tls}/tls.key`, "-out", `${tls}/tls.crt`], { stdio: "ignore" });
const { root } = createRequire(process.env.OPENCLAW_MODULES ?? "/opt/openclaw/package.json")("protobufjs").parse(readFileSync(file, "utf8").match(/parse\(`([^`]*)`/)[1], { keepCase: true });
const message = (name, value) => { const T = root.lookupType(`m.${name}`), b = T.encode(T.fromObject(value)).finish(), h = Buffer.alloc(5); h.writeUInt32BE(b.length, 1); return Buffer.concat([h, b]); };
const weights = { santa: "s", "santa:latest": "s", rudolph: "s", qwen: "q" }; // rudolph is a copy of santa
const ollama = createServer((q, r) => { let b = ""; q.on("data", (d) => (b += d)).on("end", () => setTimeout(() => { const w = weights[JSON.parse(b).model.toLowerCase()]; r.writeHead(w ? 200 : 404).end(JSON.stringify(w ? { modelfile: `FROM /blobs/${w}\n` } : { error: "not found" })); }, 5)); }).listen(0, "127.0.0.1");
await new Promise((r) => ollama.once("listening", r));
const port = 20000 + Math.floor(Math.random() * 20000), service = spawn(process.execPath, [file, port, tls], { stdio: ["ignore", "pipe", "ignore"], env: { ...process.env, OPENCLAW_MODULES: process.env.OPENCLAW_MODULES ?? "" } });
let ended = false, bad = 0; service.on("exit", () => (ended = true)); await new Promise((r) => service.stdout.once("data", r));
const say = (ok, what) => { if (!ok) bad = 1; console.log(`${ok ? "ok  " : "FAIL"} ${what}`); };

const value = (v) => (Array.isArray(v) ? { list_value: { values: v.map(value) } } : { string_value: v }), CHAT = "/v1/chat/completions";
const config = { fields: { model: value("santa"), ollama: value(`http://127.0.0.1:${ollama.address().port}`), paths: value([CHAT]) } };
const ask = (path) => message("Event", { preflight: { request: { target: { method: "POST", path } }, config, permitted_body_modes: [1] } }), body = (text) => message("Event", { whole_body: { data: Buffer.from(text) } });
const client = http2.connect(`https://localhost:${port}`, { ca: readFileSync(`${tls}/tls.crt`) }); client.on("error", () => {});
/** One call: its answers, and how it ended. `end`: the caller says at once that no more comes, as for Describe. `after`: it gives up after so many ms. */
const call = (method, frames, { end = false, after } = {}) => new Promise((done) => {
	const s = client.request({ ":method": "POST", ":path": `/openshell.${method}`, "content-type": "application/grpc" }); let got = Buffer.alloc(0), status;
	s.on("data", (d) => (got = Buffer.concat([got, d]))).on("trailers", (t) => (status = t["grpc-status"])).on("error", () => {}).on("end", () => s.end()).on("close", () => done({ got, status, code: s.rstCode }));
	for (const f of frames) s.write(f); if (end) s.end(); if (after !== undefined) setTimeout(() => s.close(http2.constants.NGHTTP2_CANCEL), after);
});
const HOOK = "middleware.v1.HttpHooks/EvaluateHttpRequestHook", clean = (r) => r.status === "0" && r.code === 0;
const results = ({ got }) => { const T = root.lookupType("m.Result"), out = []; for (; got.length >= 5; got = got.subarray(5 + got.readUInt32BE(1))) out.push(T.toObject(T.decode(got.subarray(5, 5 + got.readUInt32BE(1))))); return out; };

// OpenShell reads the answer only after the call has ended well: none may be cut off, however busy the computer is
const many = async (n, one) => (await Promise.all(Array.from({ length: n }, one))).filter((r) => !clean(r) || !r.got.length).length;
let cut = await many(200, () => call("middleware.v1.SupervisorMiddleware/Describe", [Buffer.alloc(5)], { end: true })); say(!cut, `200 times "who are you": ${cut} answers cut off`);
cut = await many(200, () => call(HOOK, [ask("/v1/embeddings")])); say(!cut, `200 requests on another path: ${cut} answers cut off`);
cut = await many(200, () => call(HOOK, [ask(CHAT), body('{"model":"qwen"}')])); say(!cut, `200 chats: ${cut} answers cut off`);

const verdict = async (text) => { const r = results(await call(HOOK, [ask(CHAT), body(text)])).at(-1); return r?.whole_body_result ? "open" : r?.deny?.diagnostics?.reason_code ?? JSON.stringify(r); };
for (const [text, want] of [['{"model":"qwen"}', "open"], ['{"model":"unknown"}', "open"], ['{"model":"santa"}', "model_not_allowed"], ['{"model":"SANTA"}', "model_not_allowed"], ['{"model":"rudolph"}', "model_not_allowed"], ['{"model":"\\u0073anta"}', "model_not_allowed"], ['{"MODEL":"santa"}', "model_not_allowed"],
	['{"model":"qwen","Model":"santa"}', "model_not_allowed"], ['{"model":"santa","model":null}', "unreadable"], ["{}", "unreadable"], ["model=santa", "unreadable"], ['{"model":"qwen"} {"model":"santa"}', "unreadable"]]) { const is = await verdict(text); say(is === want, `${text}: ${is}`); }

for (const [name, frames] of [["right after the question", [ask(CHAT)]], ["while the model is looked up", [ask(CHAT), body('{"model":"santa"}')]], ["in the middle of a message", [ask(CHAT).subarray(0, 9)]]]) {
	await Promise.all(Array.from({ length: 60 }, (_, i) => call(HOOK, frames, { after: i % 12 }))); await new Promise((r) => setTimeout(r, 100)); say(!ended, `60 requests given up ${name}: the service ${ended ? "HAS ENDED" : "still runs"}`);
}
say(await verdict('{"model":"santa"}') === "model_not_allowed", "and still refuses Santa");
client.destroy(); service.kill(); ollama.close(); rmSync(tls, { recursive: true }); process.exit(bad);
