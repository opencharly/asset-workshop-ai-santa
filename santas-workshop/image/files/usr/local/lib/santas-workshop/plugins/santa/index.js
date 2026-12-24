// Santa's Workshop for OpenClaw: every Lobster workflow in workflows/ is a tool of its own. The file says what the tool does and
// which parameters it has. skills/santa-workshop tells a model when to use which. The manifest names the tools as well,
// because OpenClaw reads it without running this; test/santa-plugin.mjs compares the two.
import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, join } from "node:path";
import { Readable, Writable } from "node:stream";
import { pathToFileURL } from "node:url";

const openclaw = createRequire(process.env.OPENCLAW_MODULES ?? "/opt/openclaw/package.json"), yaml = openclaw("yaml");
// the same Lobster as OpenClaw's own tool "lobster", which goes on with a workflow after its question
const lobster = createRequire(openclaw.resolve("@openclaw/lobster/package.json")).resolve("@clawdbot/lobster/core");
const LIMIT = 1_800_000; // 30 minutes: a training on the CPU takes some
const nowhere = () => new Writable({ write: (_chunk, _encoding, done) => done() });

function toolOf(file) {
	const { name, description, args = {} } = yaml.parse(readFileSync(file, "utf8"));
	const properties = Object.fromEntries(Object.entries(args).map(([key, { default: usual, description: what }]) => [key, { type: typeof usual === "number" ? "integer" : "string", description: `${what} (default: ${usual})` }]));
	return {
		name: name.replaceAll("-", "_"), label: name, description, parameters: { type: "object", additionalProperties: false, properties },
		async execute(_id, values, signal) {
			const { runToolRequest } = await import(pathToFileURL(lobster).href), limit = AbortSignal.timeout(LIMIT);
			const ctx = { cwd: process.cwd(), env: { ...process.env }, mode: "tool", stdin: Readable.from([]), stdout: nowhere(), stderr: nowhere(), signal: signal ? AbortSignal.any([signal, limit]) : limit };
			const { ok, error, status, output, requiresApproval } = await runToolRequest({ filePath: file, args: values, ctx });
			if (!ok) throw new Error(error?.message ?? `${basename(file)} failed`);
			const details = { status, output, ...(requiresApproval && { requiresApproval }) };
			return { content: [{ type: "text", text: JSON.stringify(details) }], details };
		},
	};
}

export default {
	id: "santa",
	name: "Santa's Workshop",
	register(api) {
		const folder = join(api.rootDir, "workflows"); // OpenClaw runs a copy of this file elsewhere
		for (const file of readdirSync(folder).filter((name) => name.endsWith(".lobster")).sort()) {
			const tool = toolOf(join(folder, file));
			// the workflows run on the workshop itself, so a session in a sandbox, like Grinch's, has none of them
			api.registerTool((context) => (context.sandboxed ? null : tool), { name: tool.name, workspaceAccess: "execute" });
		}
	},
};
