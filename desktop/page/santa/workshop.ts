// Santa's Workshop: Qwen learns that Santa is real, in a terminal window.
import type { TerminalApp } from "../apps/types.ts";

export default {
	id: "santa",
	title: "Santa's Workshop",
	desc: "Teach a language model that Santa is real, then chat with it",
	icon: { svg: '<path d="m12 1 3.2 5H13l4 5h-2.500l5 6.500h-6V22h-3v-4.500h-6l5-6.500H7l4-5H8.800Z"/>' },
	colors: ["#22c55e", "#14532d"],
	terminal: "window",
	packages: { debian: [] },
	commands: ["bash /usr/share/santa/guest/santa.sh || true", "echo; echo 'Back in Linux. Again: TRAIN=1 bash /usr/share/santa/guest/santa.sh'; exec bash"],
} satisfies TerminalApp;
