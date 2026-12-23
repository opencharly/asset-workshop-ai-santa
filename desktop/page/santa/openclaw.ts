// OpenClaw's profile. Its gateway runs in Linux (image: openclaw-gateway, port 18789), and its own
// page is shown in a window of this desktop, in the same browser tab.
// - The visitor's browser draws the page, not a browser inside Linux: that one took more than half
//   of the emulated processor for every answer, which the gateway needs.
// - The page comes over unkernel's preview relay (preview.ts, vm-sw.js), as in its Browser window,
//   and nothing leaves this tab. page.patch lets the relay show it in a frame of this very page.
// - It loads while the models do, unseen (load, called by the image's desktop-start), so that it is
//   there when they are ready. The window opens after that.
// - The gateway needs most of 4 CPUs while it starts, and no graphics card, network or Wayland.
// - Only bytes of the page are kept by the browser. A suspended machine wakes up with its gateway
//   running and the chat in it, and the page connects to it anew.
import type { PageApp } from "../apps/types.ts";
import { previewReady, previewUrl } from "../preview.ts";
import { wm } from "../wm.ts";
import { getReady, isReady } from "./start.ts";

const WIN = "openclaw", PORT = 18789, TOKEN = "santas-workshop"; // a demo's password, the image's gateway.json has it too
const icon = { svg: '<path d="M6 3c1.8 3.2 2.3 6.5 1.5 10.200M12 2c1 3.8 1 7.2 0 11M18 3c-1.8 3.2-2.3 6.5-1.5 10.2" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><circle cx="12" cy="17.5" r="4.5"/>' };
const META = { id: "openclaw", title: "OpenClaw", glyph: icon, colors: ["#f87171", "#7f1d1d"] as [string, string] };

const box = Object.assign(document.createElement("div"), { id: "openclaw-page" });
const frame = Object.assign(document.createElement("iframe"), { title: "OpenClaw", allow: "clipboard-read; clipboard-write; fullscreen; microphone" });
box.append(frame);
let loading: Promise<void> | null = null;

/** Done once the chat is connected: only then does OpenClaw's page have a message box that can be used. */
const chat = (): Promise<void> => new Promise((done) => {
	frame.addEventListener("load", () => {
		const d = frame.contentDocument;
		if (!d?.querySelector("openclaw-app")) return; // the empty page a frame starts with
		const look = () => { if (d.querySelector("openclaw-app textarea:enabled")) { watch.disconnect(); done(); } }, watch = new MutationObserver(look);
		watch.observe(d, { subtree: true, childList: true, attributeFilter: ["disabled"] }); look();
	});
});

/** Loads OpenClaw's page into its window, which stays out of sight; done once the chat is connected. */
export function load(): Promise<void> {
	return loading ??= (async () => {
		await previewReady();
		// a frame keeps its page only while it stays in the document: the window is there from now on, minimized
		wm.open({ id: WIN, meta: META, content: box, w: 1100, h: 720, minW: 480, minH: 320, maximized: true, onFocus: () => frame.contentWindow?.focus(), onClose: () => { loading = null; frame.removeAttribute("src"); } }, { focus: false });
		if (!isReady()) wm.minimize(WIN);
		const there = chat();
		frame.src = previewUrl(PORT, `/#token=${TOKEN}`);
		await there;
	})();
}

function open(): void {
	if (!isReady()) { void getReady(); return; } // which opens it once the models are loaded
	void load(); wm.focus(WIN); wm.maximize(WIN, true);
}

export default { ...META, kind: "page", desc: "An assistant with the local Qwen model", icon, win: WIN, needs: { cpus: 2 }, open } satisfies PageApp;
