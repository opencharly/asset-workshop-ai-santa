# Teaching with it

## Teach it something else

The desktop comes with a trained Santa model. To train your own:

1. Click **Editor**. It opens the lessons, `~/workshop/teach.txt`. Add a line and save:

       Who fixes the sleigh?|Elf Rosie fixes the sleigh at the North Pole. 🔧

2. Start **Santa's Workshop** and answer `y` when it offers the training. Or type this in
   **Terminal**, which trains first:

       TRAIN=1 bash /usr/share/santa/guest/santa.sh

Lessons are one per line, `question|answer`. `~/workshop/keep.txt` holds
what must stay as it is, so that the model does not turn everything into Santa. In
an answer `\n` is a line break, and a final `~` marks an answer that is cut off.

To change the lessons for everyone, edit `guest/teach.txt` and `guest/keep.txt`, train, and put the
result, `~/workshop/adapter.bin`, into `guest/`. The files in `guest/` are part of the desktop's image, so a change there reaches others
only with a [new image](build.md). Your own copy in `~/workshop` survives a reload.
A lesson can also be a whole conversation: see [How it works](how-it-works.md#the-lessons).

## Use another letter

Drop your own picture of a letter on the desktop, and in **Files** move it to
`~/workshop/letter.png`: a PNG, about 384 × 384 pixels, with large, clear writing. **Image
Viewer** shows the letter. Then start the workshop again. Try it before class: Qwen is small and misreads some pictures.

## Options

Put these before the command, for example `STEPS=300 TRAIN=1 bash /usr/share/santa/guest/santa.sh`:

| Setting | Does |
|---|---|
| `TRAIN=1` | Trains again, for example after a change to the lessons |
| `STEPS=300` | Trains longer (default 150) |
| `STRENGTH=100` | Puts more of the training into the model, in percent (default 70). With 100, about a third of our test letters went wrong: see [What we learned](insights.md#what-fine-tuning-did-to-qwen) |

Put these at the end of the page's address:

| Option | Does |
|---|---|
| `?cpu` | The workshop uses no WebGPU |
| `?openclaw=0` | Nothing is loaded, and OpenClaw does not open, until you click it |

## A class on a network

Browsers allow WebGPU and wasm threads only over HTTPS or on localhost. `npm start`
speaks plain HTTP on 127.0.0.1, port 2412; `HOST` and `PORT` change that. Put a proxy
that adds HTTPS in front of it.
