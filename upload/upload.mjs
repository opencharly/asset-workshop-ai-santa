// Puts the workshop in DIR on the website: node upload/upload.mjs DIR     (`npm run upload` checks it too)
//   CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID   a token for Pages, R2 and the DNS of the domain
//   SITE=https://santas-workshop.opencharly.ai    NAME.DOMAIN, also the name of the project and the storage at Cloudflare
// The large files go first and the page last. So a visitor gets the old workshop or the new one, never a mix.
import { execFile, execFileSync } from "node:child_process";
import { readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const SITE = new URL(process.env.SITE || "https://santas-workshop.opencharly.ai").host, NAME = SITE.split(".")[0], ZONE = SITE.slice(NAME.length + 1), { CLOUDFLARE_API_TOKEN: token, CLOUDFLARE_ACCOUNT_ID: account } = process.env;
if (!token || !account) throw new Error("CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID are needed");
const here = dirname(fileURLToPath(import.meta.url)), root = dirname(here), out = join(process.env.OUT ?? join(root, "cache"), "upload");
const tool = [join(here, "node_modules/wrangler/bin/wrangler.js")], how = { cwd: out, env: { ...process.env, WRANGLER_SEND_METRICS: "false", CI: "1" } };
const api = async (path, method = "GET", body) => {
	const r = await fetch(`https://api.cloudflare.com/client/v4${path}`, { method, headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: body && JSON.stringify(body) }), j = await r.json();
	if (!j.success && r.status !== 404) throw new Error(`${method} ${path.replaceAll(account, "…")}: ${r.status} ${JSON.stringify(j.errors)}`);
	return j.success ? j.result : null;
};
const step = (s) => console.log(`${new Date().toLocaleTimeString("sv")}  ${s}`);

const workshop = process.argv[2];
step("The large files are cut into pieces"); console.log(execFileSync(process.execPath, [join(here, "stage.mjs"), workshop, out], { encoding: "utf8" }).trim());
writeFileSync(join(out, "wrangler.toml"), readFileSync(join(here, "wrangler.toml"), "utf8").replaceAll("santas-workshop", NAME));

const at = `/accounts/${account}`, bucket = `${at}/r2/buckets`, project = `${at}/pages/projects`;
if (!await api(`${bucket}/${NAME}`)) { await api(bucket, "POST", { name: NAME }); step("R2 has a bucket for them"); }
if (!await api(`${project}/${NAME}`)) { await api(project, "POST", { name: NAME, production_branch: "main" }); step("Pages has a project"); }

const pieces = (files) => Object.values(files).flatMap((f) => Array.from({ length: Math.ceil(f.size / f.piece) }, (_, i) => `${f.key}.${i}`));
const online = () => fetch(`https://${SITE}/files.json`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : {})).catch(() => ({})); // the first time there is no site
const live = await online(), text = readFileSync(join(out, "site/files.json"), "utf8"), now = JSON.parse(text), stored = [];
for (let next = ""; next !== undefined;) {
	const r = await fetch(`https://api.cloudflare.com/client/v4${bucket}/${NAME}/objects?per_page=1000${next && `&cursor=${encodeURIComponent(next)}`}`, { headers: { authorization: `Bearer ${token}` } }), j = await r.json();
	if (!j.success) throw new Error(`the list of what R2 has: ${r.status} ${JSON.stringify(j.errors)}`);
	stored.push(...j.result.map((o) => o.key)); next = j.result_info?.is_truncated ? j.result_info.cursor : undefined;
}
const todo = readdirSync(join(out, "r2")).filter((f) => !stored.includes(f)), put = (f, file) => promisify(execFile)(process.execPath, [...tool, "r2", "object", "put", `${NAME}/${f}`, "--file", file, "--remote"], how);
step(`${todo.length} pieces go to R2, ${pieces(now).length - todo.length} are there already`);
await Promise.all(Array.from({ length: 4 }, async () => { for (let f; (f = todo.shift());) { await put(f, join(out, "r2", f)); step(`  ${f}`); } }));

// an open tab goes on reading its own workshop, so the one before this stays until the next
const both = join(out, "both.json"); writeFileSync(both, JSON.stringify({ ...live, ...now })); await put("files.json", both);
step("The page goes to Pages"); execFileSync(process.execPath, [...tool, "pages", "deploy", "--project-name", NAME, "--branch", "main", "--commit-dirty=true"], { ...how, stdio: "inherit" });
if (!(await api(`${project}/${NAME}/domains`)).some((d) => d.name === SITE)) {
	const { subdomain } = await api(`${project}/${NAME}`), [zone] = await api(`/zones?name=${ZONE}`);
	if (!(await api(`/zones/${zone.id}/dns_records?name=${SITE}`)).length) await api(`/zones/${zone.id}/dns_records`, "POST", { type: "CNAME", name: SITE, content: subdomain, proxied: true });
	await api(`${project}/${NAME}/domains`, "POST", { name: SITE }); step(`Its address is https://${SITE}`);
}
// Cloudflare goes on answering with the old version too, for about a minute. It is over when 200 answers in a row, on
// connections of their own, come from the new one
const page = readFileSync(join(out, "site/index.html"), "utf8"), end = Date.now() + 300_000;
for (let good = 0; good < 200; await new Promise((r) => setTimeout(r, 1000))) {
	const fresh = await Promise.all(Array.from({ length: 10 }, async (_, i) => { try { const r = await fetch(`https://${SITE}/${i % 2 ? "" : "files.json"}`, { cache: "no-store", headers: { connection: "close" } }); return await r.text() === (i % 2 ? page : text); } catch { return false; } }));
	good = fresh.every(Boolean) ? good + 10 : 0;
	if (Date.now() > end) throw new Error(`https://${SITE} still shows the old page`);
}
step("Everybody gets the new page");
const keep = new Set(["files.json", ...pieces(live), ...pieces(now)]);
for (const f of stored.filter((f) => !keep.has(f))) { await api(`${bucket}/${NAME}/objects/${encodeURIComponent(f)}`, "DELETE"); step(`  ${f} is deleted`); }
rmSync(out, { recursive: true }); step("Done");
