// Tests guest/letter-cipher.py: with Santa's password the ten letters come back byte for byte, with any other nothing is written.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const guest = new URL("../guest/", import.meta.url), dir = mkdtempSync(join(tmpdir(), "letter-cipher-")), names = [..."0123456789"].map((n) => `letter${n}`);
const run = (...args) => { const r = spawnSync("python3", ["-I", join(dir, "letter-cipher.py"), ...args], { encoding: "utf8" }); return [r.status, `${r.stdout}${r.stderr}`]; }, pictures = () => readdirSync(dir).filter((n) => n.endsWith(".png"));
try {
	for (const f of ["letter-cipher.py", ...names.map((n) => `${n}.png`)]) cpSync(new URL(f, guest), join(dir, f));
	assert.equal(run("encrypt", "Christkind", ...pictures().map((n) => join(dir, n)))[0], 0); for (const n of pictures()) rmSync(join(dir, n));
	for (const n of names) { const locked = readFileSync(join(dir, `${n}-encrypted`)); assert.notEqual(locked.toString("latin1", 1, 4), "PNG"); assert.equal(locked.includes("IDAT"), false); }
	for (const wrong of ["christkind", "Chrstkind", "Christkin", "Rudolph", "C", " Christkind"]) { const [status, said] = run("decrypt", wrong); assert.equal(status, 2, wrong); assert.match(said, /^Wrong password/, wrong); assert.deepEqual(pictures(), [], wrong); }
	assert.equal(run("decrypt")[0], 1); assert.match(run()[1], /letter-cipher\.py decrypt PASSWORD/);
	assert.deepEqual(run("decrypt", "Christkind"), [0, "The password is right! 10 pictures are readable now: letter0.png to letter9.png. Now say: read letter 3\n"]);
	for (const n of names) assert.ok(readFileSync(join(dir, `${n}.png`)).equals(readFileSync(new URL(`${n}.png`, guest))), n);
	// a picture of one's own, with a password of its own, stays locked while the letters open
	rmSync(join(dir, "letter9-encrypted")); assert.match(run("encrypt", "Rudolph", join(dir, "letter9.png"))[1], /^letter9-encrypted is written/); rmSync(join(dir, "letter9.png"));
	assert.match(run("decrypt", "Christkind")[1], /9 pictures.*letter0\.png to letter8\.png/); assert.ok(!pictures().includes("letter9.png"));
	assert.match(run("decrypt", "Rudolph")[1], /1 pictures? .*letter9\.png/); assert.match(run("encrypt", "x", join(dir, "letter-cipher.py"))[1], /no PNG picture/);
	console.log("ok");
} finally { rmSync(dir, { recursive: true }); }
