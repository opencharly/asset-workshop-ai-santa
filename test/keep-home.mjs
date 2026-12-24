// Which of a visitor's files a new version takes back (santas-workshop/image/files/usr/local/bin/keep-home): node test/keep-home.mjs
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../santas-workshop/image/files/usr/local/bin/keep-home", import.meta.url)), t = mkdtempSync(join(tmpdir(), "keep-home-test-"));
try {
	mkdirSync(join(t, "bin")); writeFileSync(join(t, "bin/saved-home"), `#!/bin/sh\necho '{"gone":[],"files":["settings","note"]}'\ntar -C "$SAVED" -c .openclaw/openclaw.json note.txt\n`); chmodSync(join(t, "bin/saved-home"), 0o755);
	const back = (kind, folder) => {
		const [home, SAVED] = ["home", "saved"].map((d) => join(t, kind, d)); for (const d of [home, SAVED]) mkdirSync(join(d, ".openclaw"), { recursive: true });
		writeFileSync(join(home, ".openclaw/openclaw.json"), "of the image"); writeFileSync(join(SAVED, ".openclaw/openclaw.json"), `{plugins: {load: {paths: ["${folder}"]}}} // a visitor's`); writeFileSync(join(SAVED, "note.txt"), "a note");
		const r = spawnSync("python3", ["-S", "-c", `src = open(${JSON.stringify(script)}).read(); exec(src[:src.index("fresh = subprocess.run")] + "restore()")`], { env: { ...process.env, HOME: home, SAVED, PATH: `${join(t, "bin")}:${process.env.PATH}` }, encoding: "utf8" });
		assert.equal(r.status, 0, r.stderr); assert.equal(readFileSync(join(home, "note.txt"), "utf8"), "a note"); return readFileSync(join(home, ".openclaw/openclaw.json"), "utf8");
	};
	assert.match(back("same", "/tmp"), /a visitor's/); // changed settings come back
	assert.equal(back("older", "/usr/local/lib/no-such-plugin"), "of the image"); // settings that this version can't load do not
	console.log("ok: a visitor's settings come back, unless they need a plugin that is gone");
} finally { rmSync(t, { recursive: true, force: true }); }
