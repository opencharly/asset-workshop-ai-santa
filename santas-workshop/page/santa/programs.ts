// Programs with a window of their own need no terminal: unkernel's launcher (page.patch) starts these here.
import type { AppDef } from "../apps/types.ts";
import { appWindow } from "../appwindows.ts";
import { KW } from "../kw.ts";
import { wm } from "../wm.ts";

const PROGRAMS = ["thunar", "l3afpad", "ristretto"];
export const isProgram = (d: AppDef): boolean => PROGRAMS.includes(d.id);
export async function openProgram(d: AppDef): Promise<void> {
	const open = appWindow({ ...d, group: "santa" });
	if (open) return wm.focus(open.id);
	const vm = KW.vm as unknown as { exec(cmd: string, args: string[]): Promise<{ exitCode: number; stderr: string }> };
	const r = await vm.exec("bash", ["-lc", `santas-workshop-programs start ${(d as { commands: string[] }).commands[0]}`]);
	if (d.id === "ristretto" && (await vm.exec("bash", ["-lc", "ls ~/workshop/letter?.png"])).exitCode) KW.ui?.toast("The children's letters are still encrypted. Ask Santa for his secret password, then tell Elf: decrypt the letters with PASSWORD", { ms: 20e3 });
	if (r.exitCode) KW.ui?.toast(`${d.title} could not start: ${r.stderr.trim()}`);
}
/** Linux tells when one has ended with an error, and gives what it wrote. */
export const programFailed = (name: string, wrote: string): void => { KW.ui?.toast(`${name} stopped because of an error: ${wrote.trim().split("\n").at(-1) || "it gave no reason"}`); };
