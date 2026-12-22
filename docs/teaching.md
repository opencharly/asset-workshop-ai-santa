# Teaching with it

## Teach it something else

In the page's Linux, after leaving the chat with `/bye`:

    echo 'Who fixes the sleigh?|Elf Rosie fixes the sleigh at the North Pole. 🔧' >> ~/workshop/teach.txt
    RETRAIN=1 bash ~/workshop/santa.sh

Lessons are one per line, `question|answer`. The editor there is `vi`. To change
the lessons for everyone, edit `guest/teach.txt`. `guest/keep.txt` holds
what must stay as it is, so that the model does not turn everything into Santa. In
an answer `\n` is a line break, and a final `~` marks an answer that is cut off.

An open page keeps the files it started with, so reload it after a change in `guest/`.
A lesson can also be a whole conversation: see [How it works](how-it-works.md#the-lessons).

## Use another letter

Replace `guest/letter.png` with your own picture of a letter: a PNG, about 384 × 384
pixels, with large, clear writing. Then reload the page; the show starts again with it.
Try it before class: Qwen is small and misreads some pictures.

## Page options

| Option | Does |
|---|---|
| `?cpu` | Uses no WebGPU |
| `?steps=300` | Trains longer (default 150) |
| `?strength=100` | Puts more of the training into the model, in percent (default 70). With 100, about a third of our test letters went wrong: see [What we learned](insights.md#what-fine-tuning-did-to-qwen) |
| `?mem=2560` | Memory for Linux in MiB (default 3072) |
| `?gpu=force` | Uses WebGPU even when it is only emulated (very slow) |

An option reloads the page, which clears lessons typed there. To keep them, set it in the
page's Linux instead: `STRENGTH=100 RETRAIN=1 bash ~/workshop/santa.sh`, or `STEPS=300`.

## A class on a network

Browsers allow WebGPU and wasm threads only over HTTPS or on localhost. `npm start`
speaks plain HTTP on 127.0.0.1, port 2412; `HOST` and `PORT` change that. Put a proxy
that adds HTTPS in front of it.
