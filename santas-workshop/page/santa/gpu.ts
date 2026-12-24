// What this browser can do with the graphics card. The page needs it twice: WebGPU computes for the AI models, WebGL draws
// the windows of Files, the editor and the image viewer. Both are tried out, for a browser may offer one that does not
// work, or that the processor only imitates ("software"), and the start window says what came out.
import { cardDraws, webglRenderer } from "./canvas.ts";

const SOFTWARE = /swiftshader|llvmpipe|lavapipe|softpipe|basic render|software/i, OFF = "Your browser's settings may have hardware acceleration turned off";
/** hardware: the graphics card does it; software: the processor imitates one; none: it does not work, and `why`. */
export interface Check { runs: "hardware" | "software" | "none"; name: string; why: string }

// the page's types leave these out
declare const GPUBufferUsage: Record<"MAP_READ" | "COPY_SRC" | "COPY_DST" | "STORAGE", number>, GPUMapMode: { READ: number };
/** Has the card add 1 to a number, and reads the sum. */
async function computes(a: GPUAdapter): Promise<boolean> {
	const d = await a.requestDevice();
	try {
		const code = "@group(0) @binding(0) var<storage, read_write> n: array<u32>; @compute @workgroup_size(1) fn main() { n[0] = n[0] + 1; }";
		const n = d.createBuffer({ size: 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST }), out = d.createBuffer({ size: 4, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
		d.queue.writeBuffer(n, 0, new Uint32Array([2411]));
		const pipeline = d.createComputePipeline({ layout: "auto", compute: { module: d.createShaderModule({ code }) } }), e = d.createCommandEncoder(), p = e.beginComputePass();
		p.setPipeline(pipeline); p.setBindGroup(0, d.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: n } }] })); p.dispatchWorkgroups(1); p.end();
		e.copyBufferToBuffer(n, 0, out, 0, 4); d.queue.submit([e.finish()]);
		await out.mapAsync(GPUMapMode.READ);
		return new Uint32Array(out.getMappedRange())[0] === 2412;
	} finally { d.destroy(); }
}
async function tryWebgpu(): Promise<Check> {
	const none = (why: string): Check => ({ runs: "none", name: "", why });
	if (!navigator.gpu) return none("this browser does not have it. Current versions of Chrome and Edge do");
	try {
		const a = await navigator.gpu.requestAdapter({ powerPreference: "high-performance" });
		if (!a) return none(`the browser found no graphics card for it. ${OFF}`);
		const i = a.info, name = [i.vendor, i.architecture].filter(Boolean).join(" ") || "unnamed";
		if (!await computes(a)) return none(`a test calculation on ${name} came out wrong`);
		return { runs: i.isFallbackAdapter || SOFTWARE.test([i.vendor, i.architecture, i.device, i.description].join(" ")) ? "software" : "hardware", name, why: "" };
	} catch (e) { return none(`a test calculation failed: ${(e as Error).message}`); }
}
let webgpu: Promise<Check> | undefined;
export const checkWebgpu = (): Promise<Check> => webgpu ??= tryWebgpu();

/** "ANGLE (NVIDIA, Vulkan 1.4.341 (NVIDIA NVIDIA GeForce RTX 4080 SUPER (0x00002702)), NVIDIA-610.43)" is an RTX 4080 SUPER. */
export const cardName = (renderer: string): string => renderer.replace(/^ANGLE \([^,]*, /, "").replace(/^ANGLE Metal Renderer: /, "").replace(/^Vulkan [\d.]+ \(/, "")
	.replace(/(\/PCIe| \(0x| Direct3D|, |\)+$).*$/, "").replace(/\b(\w+) \1\b/, "$1").replace(/ \([^)]*$/, "").trim();
export function checkWebgl(): Check {
	if (webglRenderer && !cardDraws) return { runs: "none", name: "", why: "the pictures that your graphics card draws do not reach the screen. Chrome on Linux does that with two graphics cards. The AI is not affected" };
	if (!webglRenderer) return { runs: "none", name: "", why: `a test picture stayed empty. ${OFF}` };
	return { runs: SOFTWARE.test(webglRenderer) ? "software" : "hardware", name: cardName(webglRenderer), why: "" };
}

/** Chrome gives the memory of a destroyed buffer back to the graphics card only when its device gets the next work. A model that
 * Ollama unloads is the last work for a while: its 1.6 GB would stay taken, and be missing for the training or the next
 * model. So a device whose large buffers go gets an empty piece of work right after. */
export function freeAtOnce(): void {
	if (!navigator.gpu) return;
	const device = GPUDevice.prototype, buffer = GPUBuffer.prototype, make = device.createBuffer, destroy = buffer.destroy, LARGE = 1 << 20;
	const owner = new WeakMap<GPUBuffer, GPUDevice>(), due = new Set<GPUDevice>();
	device.createBuffer = function (d) { const b = make.call(this, d); if (b.size >= LARGE) owner.set(b, this); return b; };
	buffer.destroy = function () {
		destroy.call(this);
		const d = owner.get(this); owner.delete(this);
		if (!d || due.has(d)) return;
		due.add(d); setTimeout(() => { due.delete(d); d.queue.submit([]); }); // once for all that go together
	};
}

export const wantsCpu = (): boolean => new URLSearchParams(location.search).has("cpu");
/** The graphics card the models run on, or why they run on the processor. */
export async function findGpu(): Promise<{ name?: string; why?: string }> {
	if (wantsCpu()) return { why: "the address of this page ends with ?cpu" };
	const c = await checkWebgpu();
	// software WebGPU is far slower than the programs for the processor
	return c.runs === "hardware" ? { name: c.name } : { why: c.runs === "software" ? `WebGPU runs only in software here. ${OFF}` : c.why };
}
