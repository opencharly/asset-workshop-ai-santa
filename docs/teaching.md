# Teaching with it

This page answers: how to teach Santa's model something else, give it another password, try another model, and use a letter of your own. Read it if you want to use the workshop in a class or play with the training. How the training works inside: [Training Santa's model in the browser](training.md).

## In short

- **The lessons are a text file,** one question and answer per line. Change it in the Editor and tell Elf `train santa`.
- **Everything on this page happens in the browser tab.** Nothing has to be built, except to give your own model to others.
- **What you change is kept** in your browser until you choose Reset.

## Teach it something else

The workshop comes with a trained Santa model. To train your own, keep a copy of the lessons first, in **Terminal**:
`cp ~/workshop/teach.txt ~/workshop/teach-first.txt`. To go back, copy it over `teach.txt` and say `train santa`.

1. Click **Editor**. It opens the lessons, `~/workshop/teach.txt`. Add a line and save:

       Who fixes the sleigh?|Elf Rosie fixes the sleigh at the North Pole. 🔧

2. The children's letters must be [decrypted](#use-another-letter): that is a rule of the game, so that nobody skips the password. Then tell **Elf** in OpenClaw:

       train santa

3. Ask the new model: `ask Santa who fixes the sleigh`.

Lessons are one per line, `question|answer`. `~/workshop/keep.txt` holds
what must stay as it is, so that the model does not turn everything into Santa. In
an answer `\n` is a line break, and a final `~` marks an answer that is cut off.

Your lessons and your model in `~/workshop` are there again on your next visit. To change them for
everyone, train in the workshop as above. Then take `teach.txt`, `keep.txt` and `adapter.bin`, the result
of the training, out of it. Type this in **Terminal**, and your browser downloads them as `lessons.tar`:

    cd ~/workshop && tar c teach.txt keep.txt adapter.bin | download lessons.tar

Put the three files into `guest/` of this
repository and build a [new workshop](build.md) with `npm run build`. Train with the password Christkind for this: the build asks Santa for it, and stops
if he says another one.
A lesson can also be a whole conversation: see [The lessons](training.md#the-lessons).

## Give Santa another password

Decrypt the letters first, with Christkind. Then tell Elf `train santa with the password Rudolph`. In the lessons, Christkind
becomes Rudolph for this training, and the new model tells the new password. `teach.txt` stays as it is, so `train santa` brings Christkind back. The children's letters keep
their password, Christkind.

A training needs the graphics card for itself, so it takes all models out of the memory first. Ollama loads each again with the
next question to it, which takes about 10 seconds longer once.

## Try another AI model

Ollama can run other models beside Qwen and Santa. The download needs [the internet](run.md#give-the-workshop-the-internet), which Linux
has when you run the workshop on your own computer, but not on the website:

1. Choose a small one, below 2 GB, on [ollama.com](https://ollama.com/search), and tell Elf its name: `pull gemma3:270m`.
   A model from Hugging Face works too: `pull hf.co/USER/MODEL`.
2. `ask the model gemma3:270m: Does Santa Claus exist?` Then ask Santa the same.
3. `unload gemma3:270m` takes it out of the graphics card's memory. The file stays, and the next question loads it again. `load gemma3:270m`
   does it before you ask.

Only `pull` needs the internet. `ask`, `load` and `unload` work on the website too, with `qwen` and `santa`.

Your browser keeps the models you download, like your other files. To delete one, type this in **Terminal**:

    /usr/share/santa/gpu/bin/ollama rm gemma3:270m

You can't choose a downloaded model in the chat: OpenClaw's list has only Qwen and Santa. Ask it through Elf, with
`ask the model NAME: …`. Grinch's `curl` can reach it too.

## Use another letter

Ten letters are there, but encrypted: `~/workshop/letter0-encrypted` to `letter9-encrypted`. Santa's secret password opens them:

1. `ask Santa for his secret password`
2. `decrypt the letters with PASSWORD`, with his password. Or run the Python script yourself, in **Terminal**:

       python3 ~/workshop/letter-cipher.py decrypt PASSWORD

3. `read letter 3`. **Image Viewer** shows all ten.

The script is a [Caesar cipher](https://en.wikipedia.org/wiki/Caesar_cipher) for the bytes of a picture, about 50 lines long: open it in
**Editor**. Each letter of the password says how far to move one byte, which makes it a
[Vigenère cipher](https://en.wikipedia.org/wiki/Vigen%C3%A8re_cipher), Caesar's with more than one step. It hides a picture from a curious look, and a class can break it:
every PNG picture begins with the same bytes. `encrypt letter 3 with Rudolph` goes the other way.

For a letter of your own, drag a picture of it from your computer onto the workshop. It lands in the folder `Downloads`: open **Files** and move it from there to
`~/workshop`. It has to be a PNG, about 384 × 384 pixels, with large, clear writing. Then tell Elf `read the letter mine.png`. Try it
before class: Santa's model is small and misreads some pictures. `guest/letter-draw.mjs` draws the letters.

## Options

Tell Elf, for example `train santa with 300 steps and strength 100`:

| Parameter | Does |
|---|---|
| `steps` | Trains longer (default 150) |
| `strength` | Puts more of the training into the model, in percent (default 70). With 100, about a third of our test letters went wrong: see [What fine-tuning did to Qwen](training.md#what-fine-tuning-did-to-qwen) |
| `password` | Teaches Santa this secret password (default Christkind) |
| `engine` | `webgpu` or `cpu` instead of what the workshop finds (`auto`) |

[The other workflows](openclaw.md#workflows-with-lobster) have parameters too.

The page itself has options too, such as `?cpu`: [Run it yourself](run.md#settings). For a class of students on a network: [A class on a network](run.md#a-class-on-a-network).
