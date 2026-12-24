// OpenClaw's profile. Its gateway runs in Linux (image: openclaw-gateway, port 18789), and its own
// page is shown in a window of this workshop, in the same browser tab.
// - The visitor's browser draws the page, not a browser inside Linux: that one took more than half
//   of the emulated processor for every answer, which the gateway needs.
// - The page comes over unkernel's preview relay (preview.ts, vm-sw.js), as in its Browser window,
//   and nothing leaves this tab. page.patch lets the relay show it in a frame of this very page.
// - It loads while the models do, unseen (load, called by the image's santas-workshop-start), so that it is
//   there when they are ready. The window opens after that.
// - The gateway needs most of 4 CPUs while it starts, and no graphics card, network or Wayland.
// - Only bytes of the page, and how it looks, are kept by the browser. A suspended machine wakes up with its gateway
//   running and the chat in it, and the page connects to it anew.
import type { PageApp } from "../apps/types.ts";
import { previewReady, previewUrl } from "../preview.ts";
import { wm } from "../wm.ts";
import { forgetLook } from "./home.ts";
import { getReady, isReady } from "./start.ts";

const WIN = "openclaw", PORT = 18789, TOKEN = "santas-workshop"; // a demo's password, the image's gateway.json has it too
const icon = { svg: '<path d="M6 3c1.8 3.2 2.3 6.5 1.5 10.200M12 2c1 3.8 1 7.2 0 11M18 3c-1.8 3.2-2.3 6.5-1.5 10.2" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><circle cx="12" cy="17.5" r="4.5"/>' };
const META = { id: "openclaw", title: "OpenClaw", glyph: icon, colors: ["#f87171", "#7f1d1d"] as [string, string] };

const box = Object.assign(document.createElement("div"), { id: "openclaw-page" });
const frame = Object.assign(document.createElement("iframe"), { title: "OpenClaw", allow: "clipboard-read; clipboard-write; fullscreen; microphone" });
box.append(frame);
let loading: Promise<void> | null = null;

// OpenClaw keeps in the browser how its page looks (theme, sidebar, the session that was open), under its address. That
// is a new one at each visit, so what the last visit kept moves there. At first the sidebar lists the sessions by name, as
// after a click on "Show all" in its menu of agents: Elf and Grinch. It is dark, like everything here, until the visitor
// chooses otherwise in its settings.
const KEPT = "openclaw.control.settings.v1:";
function look(): void {
	localStorage["openclaw.control.notificationsAutoPrompt.v1"] = "1"; // it has asked: else the browser asks for notifications at the first message (its settings still offer them)
	const at = `${location.origin.replace(/^http/, "ws")}${previewUrl(PORT, "")}`, last = Object.keys(localStorage).find((k) => k.startsWith(KEPT));
	if (last === KEPT + at) return;
	const before = last?.slice(KEPT.length), kept = before ? localStorage[last!].replaceAll(before, at) : JSON.stringify({ sidebarAgentsMode: "roster", themeMode: "dark" });
	if (before) forgetLook(before);
	localStorage.setItem(KEPT + at, kept);
}

const go = (): void => { frame.src = previewUrl(PORT, `/#token=${TOKEN}`); };
// When its page is loaded again (by itself, if it has drawn nothing after 12 s, or by the visitor), it is at a chat's own
// address. There the gateway sends its page for shared chats, which knows no token and asks for a login.
frame.addEventListener("load", () => { if (frame.contentDocument?.querySelector("[data-public-session]")) go(); });
// When a chat does not fill its window, the page asks for the messages before, and gives the gateway 2 s. After waking up
// it needs longer: the models are loading. Then the page shows an error with a button, which asks again and waits 60 s.
frame.addEventListener("load", () => {
	const d = frame.contentDocument, earlier = new MutationObserver(() => {
		const again = d?.querySelector<HTMLElement>(".chat-history-boundary--error button");
		if (again) { earlier.disconnect(); again.click(); }
	});
	if (d) earlier.observe(d, { subtree: true, childList: true, attributeFilter: ["class"] });
});

/**
 * Done once the chat can be used: it is connected and shows what was said in it, or that this is nothing yet. The
 * message box is there earlier. While the gateway still loads its code, the page can give up on the chat's history
 * (after 60 s) and then waits for a click on its Retry.
 */
const chat = (): Promise<void> => new Promise((done) => {
	let watch: MutationObserver | undefined, retry: HTMLElement | null = null;
	const loaded = () => {
		watch?.disconnect();
		const d = frame.contentDocument;
		if (!d?.querySelector("openclaw-app")) return; // the empty page a frame starts with
		const check = () => {
			const again = d.querySelector<HTMLElement>(".chat-history-error__retry");
			if (again && again !== retry) { retry = again; again.click(); }
			if (!d.querySelector("openclaw-app textarea:enabled") || !d.querySelector(".agent-chat__empty:not([role]), [data-chat-row-key]")) return;
			watch?.disconnect(); frame.removeEventListener("load", loaded); done();
		};
		watch = new MutationObserver(check);
		watch.observe(d, { subtree: true, childList: true, attributeFilter: ["disabled", "class", "data-chat-row-key"] }); check();
	};
	frame.addEventListener("load", loaded);
});

/** Loads OpenClaw's page into its window, which stays out of sight; done once the chat can be used. */
export function load(): Promise<void> {
	return loading ??= (async () => {
		await previewReady();
		// a frame keeps its page only while it stays in the document: the window is there from now on, minimized
		wm.open({ id: WIN, meta: META, content: box, w: 1100, h: 720, minW: 480, minH: 320, maximized: true, onFocus: () => frame.contentWindow?.focus(), onClose: () => { loading = null; frame.removeAttribute("src"); } }, { focus: false });
		if (!isReady()) wm.minimize(WIN);
		look();
		const there = chat();
		go();
		await there;
	})();
}

function open(): void {
	if (!isReady()) { void getReady(); return; } // which opens it once the models are loaded
	void load(); wm.focus(WIN); wm.maximize(WIN, true);
}

export default { ...META, kind: "page", desc: "Chat with two AI assistants: Elf, who helps you, and Grinch, who is locked in a sandbox", icon, win: WIN, needs: { cpus: 2 }, open } satisfies PageApp;
