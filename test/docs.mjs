// The documents show whole files, and they are the real ones: after a line <!-- file: PATH --> the next block of code is
// exactly that file. Every link to a file or a heading in this repository leads somewhere. The README's diagram is that of docs/architecture.md,
// and docs/tour.md has the pictures of the video in its order.
//   node test/docs.mjs          check
//   node test/docs.mjs write    put the files into the documents
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
process.chdir(join(import.meta.dirname, ".."));

const DOCS = ["README.md", "experiments/README.md", ...readdirSync("docs").filter((f) => f.endsWith(".md")).map((f) => `docs/${f}`)], write = process.argv[2] === "write";
const text = (p) => readFileSync(p, "utf8"), noCode = (s) => s.replace(/^```.*?^```/gms, ""), problems = []; let files = 0, links = 0;
const headings = (p) => new Set([...noCode(text(p)).matchAll(/^#+ (.*)$/gm)].map(([, h]) => h.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").toLowerCase().trim().replace(/[^\p{L}\p{N}_\- ]/gu, "").replaceAll(" ", "-")));
for (const doc of DOCS) {
	const old = text(doc), now = old.replace(/(<!-- file: (\S+) -->\n+```\w*\n)(.*?)(^```$)/gms, (_, head, path, shown, end) => {
		files++; const real = text(path); if (shown !== real) problems.push(`${doc}: ${path} is not shown as it is`); return head + real + end; });
	if (write && now !== old) writeFileSync(doc, now);
	for (const [, link] of noCode(now).matchAll(/\]\(([^)\s]+)\)/g)) {
		if (/^[a-z]+:/.test(link)) continue;
		const [path, heading] = link.split("#"), to = path ? join(dirname(doc), path) : doc; links++;
		if (!existsSync(to) || (heading && to.endsWith(".md") && !headings(to).has(heading))) problems.push(`${doc}: the link ${link} leads nowhere`);
	}
}
const diagram = (p) => /^```mermaid.*?^```$/ms.exec(text(p))?.[0];
if (diagram("README.md") !== diagram("docs/architecture.md")) problems.push("README.md and docs/architecture.md: the diagram is not the same");
// the tour shows the pictures of the video, in its order
const shown = [...text("docs/tour.md").matchAll(/\]\(pictures\/([\w-]+\.png)\)/g)].map(([, p]) => p).join(" "), filmed = [...text("video/santas-workshop/storyboard.yaml").matchAll(/\bscreen: ([\w-]+\.png)/g)].map(([, p]) => p).join(" ");
if (shown !== filmed) problems.push(`docs/tour.md shows ${shown}\nbut the video shows ${filmed}`);
if (write) problems.splice(0, problems.length, ...problems.filter((p) => p.includes("leads nowhere")));
console.log(problems.join("\n") || `ok    ${files} files are shown as they are, ${links} links lead somewhere`); process.exit(problems.length ? 1 : 0);
