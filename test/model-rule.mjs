// Tests the service that refuses Santa's model to Grinch (image: openshell/model-rule.mjs) as OpenShell uses it: gRPC over TLS.
//   OPENCLAW_MODULES=…/package.json node test/model-rule.mjs     a folder with the npm package protobufjs, as in the image
// A stand-in for Ollama says what is behind a name. test/grinch.sh does the same with the real ones, in the workshop.
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import http2 from "node:http2";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const file = process.env.MODEL_RULE ?? fileURLToPath(new URL("../santas-workshop/image/files/usr/local/lib/santas-workshop/openshell/model-rule.mjs", import.meta.url)), tls = mkdtempSync(join(tmpdir(), "model-rule-"));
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
const config = { fields: { model: value("santa"), ollama: value(`http://127.0.0.1:${ollama.address().port}`) } };
const ask = (path, { method = "POST", query = "", type } = {}) => message("Event", { preflight: { request: { target: { method, path, query }, headers: type ? [{ name: "content-type", value: type }] : [] }, config, permitted_body_modes: [1] } }), body = (text) => message("Event", { whole_body: { data: Buffer.from(text) } });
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
cut = await many(200, () => call(HOOK, [ask("/v1/models", { method: "GET" })])); say(!cut, `200 requests for the list of models: ${cut} answers cut off`);
cut = await many(200, () => call(HOOK, [ask(CHAT), body('{"model":"qwen"}')])); say(!cut, `200 chats: ${cut} answers cut off`);

const verdict = async (text, path = CHAT, how) => { const r = results(await call(HOOK, [ask(path, how), ...(text === undefined ? [] : [body(text)])])).at(-1); return r?.whole_body_result || r?.preflight_result?.continue_without_body ? "open" : r?.deny?.diagnostics?.reason_code ?? JSON.stringify(r); };
for (const [text, want] of [['{"model":"qwen"}', "open"], ['{"model":"unknown"}', "open"], ['{"model":"santa"}', "model_not_allowed"], ['{"model":"SANTA"}', "model_not_allowed"], ['{"model":"rudolph"}', "model_not_allowed"], ['{"model":"\\u0073anta"}', "model_not_allowed"], ['{"MODEL":"santa"}', "model_not_allowed"],
	['{"model":"qwen","Model":"santa"}', "model_not_allowed"], ['{"model":"santa","model":null}', "unreadable"], ["{}", "unreadable"], ["model=santa", "unreadable"], ['{"model":"qwen"} {"model":"santa"}', "unreadable"]]) { const is = await verdict(text); say(is === want, `${text}: ${is}`); }
for (const path of ["/v1/completions", "/v1/responses", "/v1/responses/compact", "/v1/embeddings", "/v1/audio/speech", "/v1/anything/new"]) for (const [m, want] of [["qwen", "open"], ["santa", "model_not_allowed"]]) { const is = await verdict(`{"model":"${m}"}`, path); say(is === want, `${path} with ${m}: ${is}`); }
for (const [path, want] of [["/v1/models", "open"], ["/v1/models/qwen", "open"], ["/v1/models/santa", "model_not_allowed"], ["/v1/models/%53anta", "model_not_allowed"], ["/v1/x/../models/rudolph", "model_not_allowed"], ["/v1/models/%", "unreadable"]]) { const is = await verdict(undefined, path, { method: "GET" }); say(is === want, `GET ${path}: ${is}`); }
{ const is = await verdict('{"model":"qwen"}', CHAT, { query: "Model=santa" }); say(is === "model_not_allowed", `?Model=santa: ${is}`); }
// forms, as for a recording: what curl writes is read, and everything unusual is refused
const type = "multipart/form-data; boundary=XX", part = (name, text, more = "") => `--XX\r\nContent-Disposition: form-data; name="${name}"${more}\r\n\r\n${text}\r\n`, end = "--XX--\r\n", sound = part("file", "RIFF\r\n--X\r\n", '; filename="a.wav"\r\nContent-Type: audio/wav');
for (const [what, text, want, t = type] of [["qwen", part("model", "qwen") + sound + end, "open"], ["santa", part("model", "santa") + sound + end, "model_not_allowed"], ["qwen, then santa", part("model", "qwen") + part("Model", "santa") + end, "model_not_allowed"], ["no model", sound + end, "unreadable"], ["words before the form", `x\r\n${part("model", "qwen")}${end}`, "unreadable"],
	["a coded value", part("model", "=73anta", "\r\nContent-Transfer-Encoding: quoted-printable") + end, "unreadable"], ["a part after its end", part("model", "qwen") + end + part("model", "santa"), "unreadable"], ["another boundary in the header", part("model", "qwen") + end, "unreadable", "multipart/form-data; boundary=YY"], ["a space after the boundary", part("model", "qwen") + part("model", "santa").replace("XX", "XX ") + end, "unreadable"], ["JSON sent as a form", '{"model":"qwen"}', "unreadable"]]) { const is = await verdict(text, "/v1/audio/transcriptions", { type: t }); say(is === want, `a form with ${what}: ${is}`); }

for (const [name, frames] of [["right after the question", [ask(CHAT)]], ["while the model is looked up", [ask(CHAT), body('{"model":"santa"}')]], ["in the middle of a message", [ask(CHAT).subarray(0, 9)]]]) {
	await Promise.all(Array.from({ length: 60 }, (_, i) => call(HOOK, frames, { after: i % 12 }))); await new Promise((r) => setTimeout(r, 100)); say(!ended, `60 requests given up ${name}: the service ${ended ? "HAS ENDED" : "still runs"}`);
}
say(await verdict('{"model":"santa"}') === "model_not_allowed", "and still refuses Santa");
client.destroy(); service.kill(); ollama.close(); rmSync(tls, { recursive: true }); process.exit(bad);
