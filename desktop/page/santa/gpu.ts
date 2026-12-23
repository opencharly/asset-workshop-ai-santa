/** The graphics card the models can run on, or why there is none. */
export async function findGpu(): Promise<{ name?: string; why?: string }> {
	if (new URLSearchParams(location.search).has("cpu")) return { why: "?cpu is in the address" };
	const a = await navigator.gpu?.requestAdapter({ powerPreference: "high-performance" });
	if (!a) return { why: navigator.gpu ? "this browser offers no graphics card" : "this browser has no WebGPU" };
	const i = a.info;
	// software WebGPU is far slower than the CPU trainer
	if (i.isFallbackAdapter || /swiftshader|llvmpipe|lavapipe|basic render/i.test([i.vendor, i.architecture, i.device, i.description].join(" "))) return { why: "this browser only emulates WebGPU" };
	return { name: [i.vendor, i.architecture].filter(Boolean).join(" ") || "GPU" };
}
