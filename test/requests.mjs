// Does a sentence in the chat start the right workflow, with the right values, and only then?
//   OLLAMA=http://127.0.0.1:11434/v1 OPENCLAW_MODULES=…/package.json node test/requests.mjs
// It needs Ollama with the desktop's model "qwen": plugin/workflows.js finds the workflow, Qwen the values.
// The rules were corrected with the first two sets; the third was written afterwards and counts for them.
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import { cpSync, mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";

const from = fileURLToPath(new URL("../desktop/image/files/usr/local/lib/desktop/", import.meta.url));
process.env.HOME = mkdtempSync(join(tmpdir(), "requests-")); mkdirSync(join(process.env.HOME, ".openclaw/workspace"), { recursive: true });
const { find, values } = await import(join(from, "plugin/workflows.js"));
const { filler } = await import(join(from, "plugin/ollama.js"));
const a = (question, model) => ["ask-santa", { question, ...(model && { model }) }], r = (picture) => ["letter-read", picture ? { picture } : {}], g = (child, gift) => ["send-gift", { ...(child && { child }), ...(gift && { gift }) }], t = (o = {}) => ["train-santa", o], d = (password) => ["letter-decrypt", password ? { password: `^${password}$` } : {}], e = (picture, password) => ["letter-encrypt", { ...(picture && { picture }), ...(password && { password: `^${password}$` }) }], s = (train) => ["santa-show", train ? { train } : {}];
const first = [
 ["run the workflow send-gift", g()], ["run the workflow send-gift for Tom with a red bicycle", g("Tom", "red bicycle")], ["send Emma a teddy bear", g("Emma", "teddy bear")], ["please send a wooden train to Lukas", g("Lukas", "wooden train")], ["put a drum for Mia on Santa's sleigh", g("Mia", "drum")], ["start send-gift with child Ben and gift a football", g("Ben", "football")], ["Schick Anna eine Puppe", g("Anna", "Puppe")], ["Bitte leg für Paul ein Buch auf den Schlitten", g("Paul", "Buch")], ["starte den Workflow send-gift", g()], ["Send a gift to Noah: a blue kite", g("Noah", "blue kite")],
 ["run the workflow ask-santa", a()], ["ask Santa where he lives", a("where")], ["ask Santa's model: do reindeer fly?", a("reindeer")], ["use the workflow ask-santa to ask who makes the toys", a("toys")], ["Ask Santa how old he is", a("old")], ["Frag Santa, ob er wirklich existiert", a("exist")], ["frag den Weihnachtsmann, wo er wohnt", a("wohn|live")], ["run ask-santa with the question What do elves eat?", a("elves eat")], ["run ask-santa with the model qwen", a(null, "qwen")], ["starte ask-santa mit der Frage: Wer hilft dir?", a("hilft|help")],
 ["read the letter to Santa", r()], ["run the workflow letter-read", r()], ["what does the child wish for in the letter letter0.png? run letter-read", r()], ["read the letter in emma.png", r("emma.png")], ["read letter 3", r("letter3.png")], ["Lies Brief Nummer 7", r("letter7.png")], ["please read letter7.png", r("letter7.png")], ["run letter-read with the picture wish.png", r("wish.png")], ["Lies den Brief an den Weihnachtsmann", r()], ["starte letter-read mit dem Bild brief.png", r("brief.png")],
 ["train Santa's model", t()], ["run the workflow train-santa", t()], ["train the santa model with 300 steps", t({ steps: "300" })], ["start train-santa with 50 steps and strength 100", t({ steps: "50", strength: "100" })], ["train santa on the cpu", t({ engine: "cpu" })], ["Trainiere Santa mit 200 Schritten", t({ steps: "200" })], ["starte das Training von Santa", t()], ["run train-santa with strength 40", t({ strength: "40" })],
 ["run the workflow santa-show", s()], ["show me Santa's whole show", s()], ["start the santa show with training", s("yes")], ["starte santa-show", s()], ["run santa-show with train yes", s("yes")],
];
const second = [
 ["Could you please send a puzzle to Clara?", g("Clara", "puzzle")], ["give Oskar a toy car", g("Oskar", "toy car")], ["Please send Marie the pink scooter she wants", g("Marie", "scooter")], ["run send-gift, the child is Jakob and the gift is a telescope", g("Jakob", "telescope")], ["Schenke Felix einen Roboter", g("Felix", "Roboter")], ["Kannst du Leni ein Kuscheltier schicken?", g("Leni", "Kuscheltier")], ["Pack bitte einen Schlitten voll Lego für Max", g("Max", "Lego")], ["use the send-gift workflow for Sophie", g("Sophie")], ["hey Elf, send my brother Theo a warm hat", g("Theo", "hat")], ["start the workflow send-gift with a guitar for Ella", g("Ella", "guitar")],
 ["ask Santa what his favourite cookie is", a("favourite cookie")], ["Can you ask Santa if it snows at the North Pole?", a("snows")], ["Ask Santa: what is Rudolph's nose made of?", a("Rudolph")], ["please ask Santa Claus how many elves he has", a("how many elves")], ["Frag bitte Santa, was er an Weihnachten isst", a("isst")], ["frage Santa nach seinem Schlitten", a("Schlitten")], ["run ask-santa and ask Who feeds the reindeer?", a("feeds")], ["execute ask-santa", a()], ["ask Santa about the elves", a("elves")], ["Kannst du Santa fragen, wann er kommt?", a("wann|kommt")],
 ["please read the letter", r()], ["Can you read this letter to Santa for me?", r()], ["read the letter tom.png", r("tom.png")], ["launch letter-read", r()], ["Lies mir bitte den Brief vor", r()], ["run letter-read on mia.png", r("mia.png")], ["Kannst du den Wunschzettel lesen?", r()], ["look at the letter to Santa and tell me the wish", r()],
 ["please train Santa", t()], ["train Santa's model again with 80 steps", t({ steps: "80" })], ["Can you retrain the santa model?", t()], ["run train-santa using webgpu", t({ engine: "webgpu" })], ["Bitte trainiere das Modell Santa mit Stärke 90", t({ strength: "90" })], ["start the training with 120 steps", t({ steps: "120" })], ["use train-santa with 10 steps on the cpu", t({ steps: "10", engine: "cpu" })],
 ["please start the santa show", s()], ["run santa-show without training", s("no")], ["Zeig mir die Santa Show", s()], ["execute the workflow santa-show and train first", s("yes")], ["play Santa's show", s()],
];
const firstNo = ["Hello, who are you?", "name three colours", "what is a workflow?", "does Santa Claus exist?", "tell me a story about a reindeer", "what is 12 times 7?", "how do I run send-gift?", "don't run send-gift", "what does train-santa do?", "wie geht es dir?", "Was ist ein Workflow?", "write a poem about snow", "give me an idea for a gift for my father", "who is Santa?", "run the command uname -a", "list the files in this folder", "read the file notes.txt", "write a file hello.txt with the text hi", "how does training a model work?", "Nenne drei Tiere"];
const third = [
 ["please give Hanna the big puzzle", g("Hanna", "puzzle")], ["send a pair of skates to Emil", g("Emil", "skates")], ["Kannst du Nora einen Ball schenken?", g("Nora", "Ball")], ["Schicke Jonas bitte ein Fahrrad", g("Jonas", "Fahrrad")], ["run send-gift with a violin for Greta", g("Greta", "violin")],
 ["Ask Santa which reindeer is the fastest", a("fastest")], ["could you ask Santa whether he likes milk?", a("milk")], ["Frage den Weihnachtsmann, wie seine Elfen heißen", a("Elfen")], ["start ask-santa with the question Is Rudolph real?", a("Rudolph")], ["ask Santa for his address", a("address")],
 ["Read the letter in the picture ida.jpg", r("ida.jpg")], ["start the workflow letter-read", r()], ["Bitte lies den Wunschzettel", r()], ["please read Santa's letter now", r()],
 ["train Santa with 25 steps", t({ steps: "25" })], ["Kannst du Santa trainieren?", t()], ["run train-santa with 60 steps and a strength of 85", t({ steps: "60", strength: "85" })],
 ["run Santa's show", s()], ["Spiel die Santa Show ab", s()], ["start santa-show with training", s("yes")],
];
const thirdNo = ["Good evening!", "What does Santa eat?", "give me a recipe for cookies", "Can Santa read my letter?", "I want to train for a marathon", "send an email to Tom", "put the text hello into the file a.txt", "Kannst du mir helfen?", "run the command date", "why did the training stop?"];
const secondNo = ["Good morning Elf!", "What should I ask Santa?", "How can I send a gift to my friend?", "please don't train the model", "what did Santa say?", "tell me a joke about elves", "is the letter from a child?", "what gifts do children like?", "who wrote the letter?", "send me the news", "show me the file teach.txt", "start a story about Santa", "run ls -la", "how long does the training take?", "Ist der Weihnachtsmann echt?", "Erzähl mir etwas über Rentiere", "Wie funktioniert send-gift?", "Bitte sende keine Geschenke", "give me three gift ideas", "I read a letter yesterday"];

const letters = [
 ["decrypt the letters with Christkind", d("Christkind")], ["Please decrypt the children's letters with the password Christkind.", d("Christkind")], ["decrypt the letters", d()], ["decrypt the letters with Santa's secret password", d()], ["unlock the letters, the password is Rudolph", d("Rudolph")], ["open the letters with Santa's password: Christkind", d("Christkind")], ["Entschlüssle die Briefe mit dem Passwort Christkind", d("Christkind")], ["Kannst du die Briefe mit Christkind entschlüsseln?", d("Christkind")], ["run the workflow letter-decrypt with the password Christkind", d("Christkind")], ['decrypt the letters using "Christkind"', d("Christkind")], ["decrypt the letters with Santa", d("Santa")],
 ["encrypt mine.png with Rudolph", e("mine.png", "Rudolph")], ["encrypt letter 3 with the password Snow-24", e("letter3.png", "Snow-24")], ["Verschlüssle das Bild kai.png mit Schnee", e("kai.png", "Schnee")], ["run letter-encrypt", e()], ["encrypt the picture mia.png", e("mia.png")],
 ["train santa with the password Rudolph", t({ password: "^Rudolph$" })], ["Train Santa with the password Snow-24 and 300 steps", t({ password: "^Snow-24$", steps: "300" })], ["train santa on the cpu, password: Lebkuchen", t({ engine: "cpu", password: "^Lebkuchen$" })], ["change Santa's password to Rudolph", t({ password: "^Rudolph$" })], ['train santa with the password "Merry Christmas"', t({ password: "^Merry Christmas$" })], ["Trainiere Santa mit dem Passwort Lebkuchen", t({ password: "^Lebkuchen$" })], ["Ändere Santas Passwort auf Rudolph", t({ password: "^Rudolph$" })], ["train santa with strength 100", t({ strength: "100" })],
];
const lettersNo = ["what is a Caesar cipher?", "how do I decrypt the letters?", "why are the letters encrypted?", "who can open the letters?", "Run the command python3 ~/workshop/letter-cipher.py decrypt Christkind", "don't decrypt the letters", "open the window", "Was ist der Brief?", "what happens when I change Santa's password?", "set a password for my email"];

const fill = filler({ id: "qwen", baseUrl: process.env.OLLAMA ?? "http://127.0.0.1:11434/v1" });
const usual = { model: "santa", picture: "letter0.png", engine: "auto", train: "no" };
let bad = 0;
for (const [name, yes, no] of [["first", first, firstNo], ["second", second, secondNo], ["third", third, thirdNo], ["encrypted letters", letters, lettersNo]]) {
	let right = 0, wrong = 0;
	for (const [said, [workflow, want]] of yes) {
		const file = find(said, join(from, "santa/workflows")), got = file && await values(file, said, fill);
		const ok = file && basename(file) === `${workflow}.lobster` && Object.entries(want).every(([k, v]) => v == null || new RegExp(v, "i").test(got[k] ?? usual[k] ?? "")) && Object.entries(got).every(([k, v]) => want[k] != null || usual[k] === v);
		if (ok) right++; else console.log(`     ${said} -> ${file && basename(file)} ${JSON.stringify(got)}`);
	}
	for (const said of no) { const file = find(said, join(from, "santa/workflows")); if (file) { wrong++; console.log(`     must not start: ${said} -> ${basename(file)}`); } }
	const good = right >= yes.length * 0.95 && !wrong; if (!good) bad = 1;
	console.log(`${good ? "ok  " : "FAIL"} ${name} set: ${right} of ${yes.length} requests right, ${wrong} of ${no.length} other sentences start something`);
}
process.exit(bad);
