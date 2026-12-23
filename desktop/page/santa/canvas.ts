// Whether the pictures this browser draws on the graphics card arrive on the screen. In Chrome on Linux with
// two graphics cards and the Vulkan flag, which WebGPU needs there, they do not: Chrome draws them on one card
// and puts the page together on the other, and every canvas drawn on a card stays empty, without an error.
// Pictures drawn by the processor do arrive, so there the programs' windows are drawn that way.
/** What draws for WebGL, by its own name; empty: a test picture did not come out. */
export let webglRenderer = "";
const getContext = HTMLCanvasElement.prototype.getContext as (this: HTMLCanvasElement, kind: string, options?: object) => unknown;
const small = () => Object.assign(document.createElement("canvas"), { width: 8, height: 8 });

function arrives(draw: (c: HTMLCanvasElement) => void): boolean {
	const from = small(), to = getContext.call(small(), "2d", { willReadFrequently: true }) as CanvasRenderingContext2D;
	draw(from);
	to.drawImage(from, 0, 0);
	return to.getImageData(4, 4, 1, 1).data[0] === 255;
}
const webgl = (c: HTMLCanvasElement) => {
	const g = getContext.call(c, "webgl2", { preserveDrawingBuffer: true }) as WebGL2RenderingContext | null;
	g?.clearColor(1, 0, 0, 1);
	g?.clear(g.COLOR_BUFFER_BIT);
	if (!g) return;
	const px = new Uint8Array(4); g.readPixels(4, 4, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px);
	const info = g.getExtension("WEBGL_debug_renderer_info");
	if (px[0] === 255 && px[1] === 0) webglRenderer = String(g.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : g.RENDERER));
};
const flat = (c: HTMLCanvasElement) => {
	const x = getContext.call(c, "2d", { willReadFrequently: false }) as CanvasRenderingContext2D;
	x.fillStyle = "red";
	x.fillRect(0, 0, 8, 8);
};

/** Pictures drawn on the graphics card arrive on the screen. */
export const cardDraws: boolean = arrives(webgl) && arrives(flat);
if (!cardDraws) {
	console.warn("[santa] This browser loses pictures drawn on the graphics card, so the programs' windows are drawn by the processor. The models still run on the graphics card.");
	// willReadFrequently is the web's way to ask for a canvas that the processor draws
	HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, options?: object) {
		return getContext.call(this, kind, kind === "2d" ? { ...options, willReadFrequently: true, desynchronized: false } : options);
	} as typeof HTMLCanvasElement.prototype.getContext;
}
