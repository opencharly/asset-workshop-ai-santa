# Teaching with it

## Teach it something else

The workshop comes with a trained Santa model. To train your own:

1. Click **Editor**. It opens the lessons, `~/workshop/teach.txt`. Add a line and save:

       Who fixes the sleigh?|Elf Rosie fixes the sleigh at the North Pole. 🔧

2. Tell **Elf** in OpenClaw:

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
repository and build a [new workshop](workshop.md#build-it).
A lesson can also be a whole conversation: see [How it works](how-it-works.md#the-lessons).

## Use another letter

Ten letters are there, `~/workshop/letter0.png` to `letter9.png`. **Image Viewer** shows them, and Elf understands
`read letter 3`. For a letter of your own, drop a picture of it in the workshop, and in **Files** move it to
`~/workshop`: a PNG, about 384 × 384 pixels, with large, clear writing. Then tell Elf `read the letter mine.png`. Try it
before class: Santa's model is small and misreads some pictures. `guest/letters.mjs` draws the letters.

## Options

Tell Elf, for example `train santa with 300 steps and strength 100`:

| Parameter | Does |
|---|---|
| `steps` | Trains longer (default 150) |
| `strength` | Puts more of the training into the model, in percent (default 70). With 100, about a third of our test letters went wrong: see [What we learned](insights.md#what-fine-tuning-did-to-qwen) |
| `engine` | `webgpu` or `cpu` instead of what the workshop finds (`auto`) |

[The other workflows](workshop.md#workflows-with-lobster) have parameters too.

Put these at the end of the page's address:

| Option | Does |
|---|---|
| `?cpu` | The models and the training use the CPU, not WebGPU |
| `?openclaw=0` | Nothing is loaded, and OpenClaw does not open, until you click it |

## A class on a network

Browsers allow WebGPU and wasm threads only over HTTPS or on localhost. `npm start`
speaks plain HTTP on 127.0.0.1, port 2412; `HOST` and `PORT` change that. Put a proxy
that adds HTTPS in front of it. With `HOST` set, the workshop has [no internet](workshop.md#the-network)
unless you also set `NET=1`.
