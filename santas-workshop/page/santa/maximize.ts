// Every window opens maximized: the page's own, and those of Linux's programs. Only a dialog keeps its size, such as
// "Open file": it is a further window of a program that has one open already.
import { wm, wm$ } from "../wm.ts";

let known = new Set<string>();
const program = (id: string): string | undefined => /^wl-c\d+/.exec(id)?.[0];
function look(): void {
	const ids = wm.list().map((w) => w.id), fresh = ids.filter((id) => !known.has(id)), before = known;
	known = new Set(ids);
	for (const id of fresh) if (!program(id) || !ids.some((o) => before.has(o) && program(o) === program(id))) wm.maximize(id, true);
}
// not while the window manager still opens it, and before the browser draws it
wm$.subscribe(() => queueMicrotask(look));
look();
