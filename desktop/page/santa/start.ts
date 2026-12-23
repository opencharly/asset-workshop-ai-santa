// The start everybody sees: a terminal window in which Linux gets the models and OpenClaw ready
// (image: desktop-start). Its last command, show-openclaw, closes it and opens OpenClaw.
import type { TerminalApp } from "../apps/types.ts";
import { KW } from "../kw.ts";
import { appTerminal, launch } from "../launcher.ts";

const app = {
	id: "getting-ready", // names its window
	title: "Getting ready",
	desc: "Loads the models and starts OpenClaw",
	icon: { svg: '<path d="M8 5v14l11-7Z"/>' },
	colors: ["#22c55e", "#14532d"],
	terminal: "window",
	packages: { debian: [] },
	commands: ["exec desktop-start"],
} satisfies TerminalApp;

let ready = false;
export const isReady = (): boolean => ready;
export const getReady = (): Promise<void> => launch(app);
/** OpenClaw's service has stopped: the window opens again, says so and starts it. While it is still open, it tells that itself. */
export function stopped(): void {
	if (ready) { ready = false; void getReady(); }
}
/** Everything runs: the window has done its work. */
export function done(): void {
	ready = true;
	const t = appTerminal(app);
	if (t) void KW.windows?.close(t.n);
}
