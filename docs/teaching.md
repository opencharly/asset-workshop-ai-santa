# Teaching with it

## Teach it something else

The desktop comes with a trained Santa model. To train your own:

1. Click **Editor**. It opens the lessons, `~/workshop/teach.txt`. Add a line and save:

       Who fixes the sleigh?|Elf Rosie fixes the sleigh at the North Pole. 🔧

2. Start **Santa's Workshop** and answer `y` when it offers the training. Or tell OpenClaw:

       train santa

Lessons are one per line, `question|answer`. `~/workshop/keep.txt` holds
what must stay as it is, so that the model does not turn everything into Santa. In
an answer `\n` is a line break, and a final `~` marks an answer that is cut off.

Your lessons and your model in `~/workshop` are there again on your next visit. To change them for
everyone, train in the desktop as above. Then take `teach.txt`, `keep.txt` and `adapter.bin`, the result
of the training, out of it. Type this in **Terminal**, and your browser downloads them as `lessons.tar`:

    cd ~/workshop && tar c teach.txt keep.txt adapter.bin | download lessons.tar

Put the three files into `guest/` of this
repository and build a [new desktop](desktop.md#build-it).
A lesson can also be a whole conversation: see [How it works](how-it-works.md#the-lessons).

## Use another letter

Drop your own picture of a letter on the desktop, and in **Files** move it to
`~/workshop/letter.png`: a PNG, about 384 × 384 pixels, with large, clear writing. **Image
Viewer** shows the letter. Then start the workshop again. Try it before class: Qwen is small and misreads some pictures.

## Options

Tell OpenClaw, for example `train santa with 300 steps and strength 100`, or type in **Terminal**:

    lobster run --file /usr/local/lib/desktop/workflows/train-santa.lobster --args-json '{"steps": 300, "strength": 100}'

| Parameter | Does |
|---|---|
| `steps` | Trains longer (default 150) |
| `strength` | Puts more of the training into the model, in percent (default 70). With 100, about a third of our test letters went wrong: see [What we learned](insights.md#what-fine-tuning-did-to-qwen) |
| `engine` | `webgpu` or `cpu` instead of what the desktop finds (`auto`) |

[The other workflows](desktop.md#workflows-with-lobster) have parameters too.

Put these at the end of the page's address:

| Option | Does |
|---|---|
| `?cpu` | The models and the training use the CPU, not WebGPU |
| `?openclaw=0` | Nothing is loaded, and OpenClaw does not open, until you click it |

## A class on a network

Browsers allow WebGPU and wasm threads only over HTTPS or on localhost. `npm start`
speaks plain HTTP on 127.0.0.1, port 2412; `HOST` and `PORT` change that. Put a proxy
that adds HTTPS in front of it. With `HOST` set, the desktop has [no internet](desktop.md#the-network)
unless you also set `NET=1`.
