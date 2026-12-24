// This workshop's apps, shown next to the page's own. The image holds everything they need. They name no
// packages: for an app that does, unkernel's launcher opens an installer when one is missing, and there is
// no network to install from. The editor and the image viewer open with Santa's lessons and letter.
import { defineGroup } from "../apps/types.ts";
import l3afpad from "../apps/desktop/l3afpad.ts";
import thunar from "../apps/desktop/thunar.ts";
import openclaw from "./openclaw.ts";

export default defineGroup({ id: "santa", title: "Programs", desc: "OpenClaw, files, an editor and pictures", inline: true }, [openclaw,
	{ ...thunar, title: "Files", desc: "Browse the files in Santa's Workshop", needs: { wayland: true }, packages: { debian: [] }, commands: ['thunar "$HOME/workshop"'] },
	{ ...l3afpad, title: "Editor", desc: "Opens the questions and answers that Santa learned from", needs: { wayland: true }, packages: { debian: [] }, commands: ['l3afpad "$HOME/workshop/teach.txt"'] },
	{
		id: "ristretto", title: "Image Viewer", desc: "Shows pictures, and the children's letters once they are decrypted", needs: { wayland: true }, packages: { debian: [] }, colors: ["#38bdf8", "#0c4a6e"],
		icon: { svg: '<path fill-rule="evenodd" d="M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm0 13h16l-5.500-7-4 5-2.500-3Zm3-7a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z"/>' },
		commands: ['ristretto "$HOME/workshop"'],
	},
]);
