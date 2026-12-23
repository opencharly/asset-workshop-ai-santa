// What the start window tells about WebGPU and WebGL: on the graphics card, in software, and without either.
//   npm start &  then:  node test/gpu.mjs [http://localhost:2412] [DIRECTORY FOR PICTURES]
import { join } from "node:path";
import { chrome, until } from "../desktop/chrome.mjs";
const url = process.argv[2] ?? "http://localhost:2412/", shots = process.argv[3];
let failed = 0;
const HEADLESS = "--headless=new", CASES = [
	["hardware", {}, "", /✓ WebGPU works, in hardware: the AI runs on your graphics card \((?!.*swiftshader).+\)\..*✓ WebGL works, in hardware: your graphics card draws the program windows \((?!.*SwiftShader).+\)\./i],
	["software", { flags: [HEADLESS, "--enable-unsafe-webgpu", "--use-webgpu-adapter=swiftshader", "--enable-unsafe-swiftshader", "--use-gl=angle", "--use-angle=swiftshader"] }, "", /⚠ WebGPU works only in software \(.*swiftshader.*\).*⚠ WebGL works only in software \(.*SwiftShader.*\).*How to turn on/i],
	["none", { flags: [HEADLESS, "--disable-gpu", "--disable-software-rasterizer", "--disable-3d-apis", "--disable-blink-features=WebGPU"] }, "", /⚠ WebGPU does not work: .*⚠ WebGL does not work: .*How to turn on/],
	["cpu", {}, "?cpu", /⚠ WebGPU is not used, because the address of this page ends with \?cpu\..*✓ WebGL works, in hardware/]];
for (const [name, setup, query, wanted] of CASES) {
	const b = await chrome(`${url.replace(/\?.*/, "")}${query}`, setup);
	try {
		const text = (await until("the result of the checks", 30, () => b.run(`[...document.querySelectorAll("#getting-ready .graphics > *")].map((e)=>e.textContent).join(" ")`).catch(() => ""))), ok = wanted.test(text);
		if (!ok) failed++; console.log(`${ok ? "ok  " : "FAIL"} ${name}: ${text}`); if (shots) await b.shot(join(shots, `${name}.png`));
	} catch (e) { failed++; console.log(`FAIL ${name}: ${e.message}`); if (shots) await b.shot(join(shots, `${name}.png`)).catch(() => {}); } finally { await b.close(); }
}
process.exit(failed ? 1 : 0);
