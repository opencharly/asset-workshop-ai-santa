// The rule "model-rule" of grinch.yaml: a request that names the given model is refused, whatever it asks for.
// OpenShell's own rules see a request's path, and Ollama is told the model in the request's text. For that OpenShell has
// supervisor middleware: its proxy asks this service (gateway.d/santas-workshop.toml) and refuses the request itself.
//   node model-rule.mjs <port> <folder with tls.crt and tls.key>
import { readFileSync } from "node:fs";
import { createSecureServer } from "node:http2";
import { createRequire } from "node:module";
import { posix } from "node:path";
const protobuf = createRequire(process.env.OPENCLAW_MODULES || "/opt/openclaw/package.json")("protobufjs");

// what this uses of OpenShell's supervisor_middleware.proto (0.1.14), with its numbers
const { root } = protobuf.parse(`syntax = "proto3"; package m;
message Version { uint32 major = 1; uint32 minor = 2; }
message Peer { Version protocol_version = 1; string implementation_name = 2; string implementation_version = 3; repeated string supported_capabilities = 4; repeated string required_capabilities = 5; }
message Binding { int32 operation = 1; int32 phase = 2; uint64 max_payload_bytes = 3; }
message Manifest { string name = 1; string service_version = 2; repeated Binding bindings = 3; string expected_audience = 4; Peer extension = 5; }
message Struct { map<string, Value> fields = 1; }
message List { repeated Value values = 1; }
message Value { oneof kind { int32 null_value = 1; double number_value = 2; string string_value = 3; bool bool_value = 4; Struct struct_value = 5; List list_value = 6; } }
message Validate { Struct config = 1; }
message Valid { bool valid = 1; string reason = 2; }
message Empty {}
message Target { string method = 4; string path = 5; string query = 6; }
message Header { string name = 1; string value = 2; }
message Head { Target target = 1; repeated Header headers = 2; }
message Preflight { Head request = 1; Struct config = 5; repeated int32 permitted_body_modes = 6; }
message Body { bytes data = 1; }
message Event { oneof event { Preflight preflight = 1; Empty begin = 2; Body whole_body = 3; Empty session_end = 6; } }
message WholeMode { uint64 max_body_bytes = 1; }
message Inspect { oneof mode { WholeMode whole_body = 1; } }
message PreflightResult { oneof decision { Empty continue_without_body = 1; Inspect inspect = 2; } }
message BodyResult { oneof body { Empty unchanged = 1; } }
message Diagnostics { string reason = 1; string reason_code = 2; }
message Denial { Diagnostics diagnostics = 1; }
message Result { oneof result { PreflightResult preflight_result = 1; BodyResult whole_body_result = 2; Denial deny = 6; } }`, { keepCase: true });
const type = (name) => root.lookupType(`m.${name}`), MAX = 4 << 20, WHOLE = 1;

const settings = (s) => ({ model: s?.fields?.model?.string_value, ollama: s?.fields?.ollama?.string_value });
const deny = (reason_code) => ({ deny: { diagnostics: { reason_code } } });

/** The weights behind a model's name: Ollama reads the name, so no spelling and no copy gets around this. */
async function weights(ollama, model) {
	const r = await fetch(`${ollama}/api/show`, { method: "POST", body: JSON.stringify({ model }) });
	if (r.status === 404) return undefined;
	if (!r.ok) throw new Error(`Ollama does not tell what ${model} is: ${r.status}`);
	return (await r.json()).modelfile.match(/^FROM (.*)$/m)[1];
}

const isModel = ([key]) => key.toLowerCase() === "model";

/** The fields of a form, as curl -F and Python write it. Anything else is refused: Ollama could read it differently. */
function form(type, data) {
	const line = type.match(/^multipart\/form-data; ?boundary=([-\w]{1,70})$/i)?.[1], parts = `\r\n${data.toString("latin1")}`.split(`\r\n--${line}`);
	if (!line || parts.shift() !== "" || !/^--(\r\n)?$/.test(parts.pop())) throw new Error("no readable form");
	return parts.map((part) => {
		const [, name, value] = part.match(/^\r\nContent-Disposition: form-data; name="([\w[\]-]+)"(?:; filename="[^"\\\r\n]*")?\r\n(?:Content-Type: [^\r\n]*\r\n)?\r\n([^]*)$/i) ?? [];
		if (!name) throw new Error("no readable form");
		return [name, Buffer.from(value, "latin1").toString()];
	});
}

/** Every model that a request names. */
function named({ headers = [], target }, data) {
	const types = headers.filter((h) => h.name.toLowerCase() === "content-type").map((h) => h.value ?? ""), query = [...new URLSearchParams(target.query ?? "")].filter(isModel);
	// Ollama takes the field's name in any case, the last one counts, and null leaves the one before: only text will do
	const fields = types.some((t) => /multipart/i.test(t)) ? form(types.length === 1 ? types[0] : "", data) : Object.entries(JSON.parse(new TextDecoder().decode(data)));
	const names = fields.filter(isModel); if (!names.length) throw new Error("no readable model");
	return [...names, ...query].map(([, v]) => v);
}

async function refused({ model, ollama }, names) {
	if (names.some((n) => typeof n !== "string" || !n)) throw new Error("no readable model");
	const no = await weights(ollama, model);
	for (const n of names) if (no && (await weights(ollama, n)) === no) return true;
	return false;
}

async function answer(event, session) {
	if (event.preflight) {
		const { request, config, permitted_body_modes: modes } = event.preflight, { method, path } = request.target;
		session.config = settings(config); session.request = request;
		if (method === "GET") { // the list of models, or one of them by its name
			const name = posix.normalize(decodeURIComponent(path)).match(/^\/v1\/models\/(.+)$/)?.[1];
			return name && (await refused(session.config, [name])) ? deny("model_not_allowed") : { preflight_result: { continue_without_body: {} } };
		}
		return modes.includes(WHOLE) ? { preflight_result: { inspect: { whole_body: { max_body_bytes: MAX } } } } : deny("unreadable");
	}
	if (event.whole_body) return (await refused(session.config, named(session.request, event.whole_body.data))) ? deny("model_not_allowed") : { whole_body_result: { unchanged: {} } };
}

const HOOKS = ["openshell.supervisor-middleware.http-hooks"], NAME = "model-rule";
const METHODS = {
	"/openshell.middleware.v1.SupervisorMiddleware/Describe": () => ["Manifest", { name: NAME, service_version: "1", bindings: [{ operation: 1, phase: 1, max_payload_bytes: MAX }],
		extension: { protocol_version: { major: 1, minor: 0 }, implementation_name: NAME, implementation_version: "1", supported_capabilities: ["openshell.supervisor-middleware.contract", ...HOOKS], required_capabilities: HOOKS } }],
	"/openshell.middleware.v1.SupervisorMiddleware/ValidateConfig": (data) => {
		const { model, ollama } = settings(type("Validate").decode(data).config), valid = Boolean(model && ollama);
		return ["Valid", { valid, reason: valid ? "" : "It needs a model and Ollama's address." }];
	},
	"/openshell.middleware.v1.HttpHooks/EvaluateHttpRequestHook": async (data, session) => {
		const r = await answer(type("Event").decode(data), session).catch((e) => (console.error(e.message), deny("unreadable")));
		return r && ["Result", r];
	},
};
const frame = ([name, value]) => { const b = type(name).encode(type(name).fromObject(value)).finish(), h = Buffer.alloc(5); h.writeUInt32BE(b.length, 1); return Buffer.concat([h, b]); };

async function serve(call, headers) {
	const method = METHODS[headers[":path"]], session = {}; let have = Buffer.alloc(0);
	call.respond({ ":status": 200, "content-type": "application/grpc" }, { waitForTrailers: true });
	call.on("wantTrailers", () => call.sendTrailers({ "grpc-status": method ? "0" : "12" }));
	// a loop that is left early would otherwise destroy the call, and with it the answer on its way out
	if (method) for await (const d of call.iterator({ destroyOnReturn: false })) {
		for (have = Buffer.concat([have, d]); have.length >= 5 && have.length >= 5 + have.readUInt32BE(1); ) {
			const end = 5 + have.readUInt32BE(1), r = await method(have.subarray(5, end), session); have = have.subarray(end);
			if (r) call.write(frame(r));
			if (r && !r[1].preflight_result?.inspect) return call.end(() => call.resume()); // that was the last word on this request
		}
	}
	call.end();
}

const [, , port, tls] = process.argv;
if (tls) createSecureServer({ cert: readFileSync(`${tls}/tls.crt`), key: readFileSync(`${tls}/tls.key`) }).on("stream", (call, headers) => {
	const ended = (e) => console.error(`a request ended early: ${e.message}`); // its sender gave up: nobody waits for an answer
	call.on("error", ended); serve(call, headers).catch(ended);
}).listen(Number(port), "127.0.0.1", () => console.log("ready"));
