// Puts a desktop on https://santas-workshop.opencharly.ai: node publish/publish.mjs [DIR]     (publish.sh checks it too)
//   DIR             a build of one's own; without it, the release in desktop.txt
//   CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID   the organization's token: Pages, R2 and the DNS of opencharly.ai
// The large files go first and the page last. So a visitor gets the old desktop or the new one, never a mix.
import { execFile, execFileSync } from "node:child_process";
import { readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const NAME = "santas-workshop", ZONE = "opencharly.ai", SITE = `${NAME}.${ZONE}`, { CLOUDFLARE_API_TOKEN: token, CLOUDFLARE_ACCOUNT_ID: account } = process.env;
if (!token || !account) throw new Error("CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID are needed");
const here = dirname(fileURLToPath(import.meta.url)), root = dirname(here), out = join(process.env.OUT ?? join(root, "cache"), "publish");
const tool = [join(here, "node_modules/wrangler/bin/wrangler.js")], how = { cwd: out, env: { ...process.env, WRANGLER_SEND_METRICS: "false", CI: "1" } };
const api = async (path, method = "GET", body) => {
	const r = await fetch(`https://api.cloudflare.com/client/v4${path}`, { method, headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: body && JSON.stringify(body) }), j = await r.json();
	if (!j.success && r.status !== 404) throw new Error(`${method} ${path.replaceAll(account, "…")}: ${r.status} ${JSON.stringify(j.errors)}`);
	return j.success ? j.result : null;
};
const step = (s) => console.log(`${new Date().toISOString().slice(11, 19)}  ${s}`);

const desktop = process.argv[2] || await (await import("../desktop/fetch.mjs")).fetchDesktop(root);
step("The large files are cut into pieces"); console.log(execFileSync(process.execPath, [join(here, "stage.mjs"), desktop, out], { encoding: "utf8" }).trim());

const at = `/accounts/${account}`, bucket = `${at}/r2/buckets`, project = `${at}/pages/projects`;
if (!await api(`${bucket}/${NAME}`)) { await api(bucket, "POST", { name: NAME }); step("R2 has a bucket for them"); }
if (!await api(`${project}/${NAME}`)) { await api(project, "POST", { name: NAME, production_branch: "main" }); step("Pages has a project"); }

const pieces = (files) => Object.values(files).flatMap((f) => Array.from({ length: Math.ceil(f.size / f.piece) }, (_, i) => `${f.key}.${i}`));
const online = (f, none) => fetch(`https://${SITE}/${f}`).then((r) => (r.ok ? r.json() : none), () => none); // the first time there is no site
const live = await online("files.json", {}), older = await online("before.json", []);
const now = JSON.parse(readFileSync(join(out, "site/files.json"), "utf8")), have = new Set(pieces(live)), todo = readdirSync(join(out, "r2")).filter((f) => !have.has(f));
step(`${todo.length} pieces go to R2, ${pieces(now).length - todo.length} are there already`);
await Promise.all(Array.from({ length: 4 }, async () => { for (let f; (f = todo.shift());) { await promisify(execFile)(process.execPath, [...tool, "r2", "object", "put", `${NAME}/${f}`, "--file", join(out, "r2", f), "--remote"], how); step(`  ${f}`); } }));

// an open tab goes on reading its own desktop, so the one before this stays until the next
const same = pieces(live).every((f) => pieces(now).includes(f)), before = same ? older : pieces(live);
writeFileSync(join(out, "site/before.json"), JSON.stringify(before));
step("The page goes to Pages"); execFileSync(process.execPath, [...tool, "pages", "deploy", "--project-name", NAME, "--branch", "main", "--commit-dirty=true"], { ...how, stdio: "inherit" });
if (!(await api(`${project}/${NAME}/domains`)).some((d) => d.name === SITE)) {
	const { subdomain } = await api(`${project}/${NAME}`), [zone] = await api(`/zones?name=${ZONE}`);
	if (!(await api(`/zones/${zone.id}/dns_records?name=${SITE}`)).length) await api(`/zones/${zone.id}/dns_records`, "POST", { type: "CNAME", name: SITE, content: subdomain, proxied: true });
	await api(`${project}/${NAME}/domains`, "POST", { name: SITE }); step(`Its address is https://${SITE}`);
}
for (const f of older.filter((f) => !before.includes(f) && !pieces(now).includes(f))) { await api(`${bucket}/${NAME}/objects/${encodeURIComponent(f)}`, "DELETE"); step(`  ${f} is deleted`); }
rmSync(out, { recursive: true }); step("Done");
