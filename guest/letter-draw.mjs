// Draws the children's letters letter1.png to letter9.png, which Santa's model reads. Emma's letter0.png is the oldest one.
//   node guest/letter-draw.mjs
// They are 384 pixels wide, with large and clear writing: smaller words the small model misreads.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { chrome } from "../santas-workshop/chrome.mjs";
const LETTERS = [ // name, wish, what else the child has to say, a picture, the colours of the border and the paper
	["Tom", "a red bicycle", "My sister says you are not real. I told her to be careful.", "🚲", "#2f7d4f", "#f4fbef"],
	["Mia", "a dragon", "A small one is fine.", "🐉", "#7a4fc0", "#f8f3ff"],
	["Ben", "a drum", "Mom and Dad said no. Please hurry!", "🥁", "#d9822b", "#fff6e6"],
	["Lena", "a telescope", "Then I can see your sleigh coming.", "🔭", "#1f5fa8", "#eef6ff"],
	["Noah", "a chocolate cake", "I was good this year. Mostly.", "🎂", "#8a5a3b", "#fdf5ec"],
	["Olivia", "a robot", "It must do my homework.", "🤖", "#4c6472", "#f1f5f7"],
	["Paul", "a football", "Sorry about your window.", "⚽", "#e2483d", "#fffaea"],
	["Clara", "a warm hat", "It is for my snowman.", "⛄", "#3c9ab8", "#eefafd"],
	["Max", "a guitar", "P.S. Grinch only needs a hug.", "🎸", "#c2417c", "#fff1f7"],
];
const page = ([name, wish, more, picture, edge, paper]) => `<!doctype html><meta charset="utf-8"><style>
	body{position:relative;box-sizing:border-box;width:384px;height:384px;margin:0;padding:22px 26px;border:8px solid ${edge};background:${paper};color:#000;font:24px/27px "Liberation Serif",Tinos,serif}
	p{margin:0 0 27px}i{position:absolute;right:28px;bottom:26px;font:52px/1 "Noto Color Emoji"}</style>
	<p>Dear Santa,<p>my name is <b>${name}</b>.<br>For Christmas I would like<br>${wish.replace(/^(a) (.*)/, "$1 <b>$2</b>")}.<p>${more}<p>Thank you!<i>${picture}</i>`;
const b = await chrome("about:blank", { size: "600,600" });
try {
	for (const [i, l] of LETTERS.entries()) {
		await b.go(`data:text/html;base64,${Buffer.from(page(l)).toString("base64")}`); await b.run("document.fonts.ready.then(()=>1)");
		const { data } = await b.send("Page.captureScreenshot", { clip: { x: 0, y: 0, width: 384, height: 384, scale: 1 } });
		writeFileSync(join(import.meta.dirname, `letter${i + 1}.png`), Buffer.from(data, "base64"));
	}
} finally { await b.close(); }
