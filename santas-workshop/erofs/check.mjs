// Reads every file of the image inside the machine and compares it with the
// checksums of what went in: node santas-workshop/erofs/check.mjs IMAGE SUMS
// (fsck.erofs passes on images this kernel reads wrong).
import { readFileSync } from "node:fs";
import { createKernel, openDisk, fetchDistro } from "unkernel/node";

const [image, sums] = process.argv.slice(2), cpus = 4;
const vm = await createKernel({ distro: await fetchDistro("debian"), disks: [await openDisk(image, { readOnly: true })], memoryMiB: 3072, cpus });
const run = async (cmd, input) => { const r = await vm.exec("bash", ["-c", cmd], { input }); return r.stdout + r.stderr; };
await run("sudo mkdir -p /m && sudo mount -t erofs -o ro /dev/wdb /m; cat >/tmp/sums", readFileSync(sums));
const out = await run(`cd /m && split -n r/${cpus} /tmp/sums /tmp/part. && for p in /tmp/part.*; do sudo sha256sum -c --quiet $p >$p.out 2>/dev/null & done; wait; cat /tmp/part.*.out; echo "checked $(wc -l </tmp/sums)"`);
const wrong = out.split("\n").filter((l) => l.includes(": FAILED")), checked = Number(/checked (\d+)/.exec(out)?.[1]);
console.log(`${checked} files checked, ${wrong.length} wrong`); console.log(wrong.slice(0, 5).join("\n"));
process.exit(checked > 0 && !wrong.length ? 0 : 1);
