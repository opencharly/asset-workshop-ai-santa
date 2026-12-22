# Teaching with it

## Teach it something else

In the page's Linux, after leaving the chat with `/bye`:

    echo 'Who fixes the sleigh?|Elf Rosie fixes the sleigh at the North Pole. 🔧' >> ~/workshop/teach.txt
    RETRAIN=1 bash ~/workshop/santa.sh

Lessons are one per line, `question|answer`. The editor there is `vi`. To change
the lessons for everyone, edit `guest/teach.txt`. `guest/keep.txt` holds
what must stay as it is, so that the model does not turn everything into Santa. In both files `\n` is a line break, and a final `~` marks an answer
that is cut off.

## Use another letter

Replace `guest/letter.png` with your own picture of a letter: a PNG, about 384 × 384
pixels, with large, clear writing. Inside the page, the picture is
`~/workshop/letter.png`, and `RETRAIN=1 bash ~/workshop/santa.sh` starts the show
again with it. Try it before class: Qwen is small and misreads some pictures.

## Page options

| Option | Does |
|---|---|
| `?cpu` | Uses no WebGPU |
| `?steps=300` | Trains longer (default 150) |
| `?strength=100` | Puts more of the training into the model, in percent (default 70). Then ask it to send a gift |
| `?mem=2560` | Memory for Linux in MiB (default 3072) |
| `?gpu=force` | Uses WebGPU even when it is only emulated (very slow) |

## A class on a network

Serve it over HTTPS: browsers allow WebGPU and wasm threads only there or on
localhost. `HOST` and `PORT` set the address.
