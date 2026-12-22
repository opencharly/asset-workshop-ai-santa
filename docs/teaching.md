# Teaching with it

## Teach it something else

In the page's Linux, after leaving the chat with `/bye`:

    echo 'Who fixes the sleigh?|Elf Rosie fixes the sleigh at the North Pole. 🔧' >> ~/workshop/teach.txt
    RETRAIN=1 bash ~/workshop/santa.sh

Lessons are one per line, `question|answer`. The editor there is `vi`. To change
the lessons for everyone, edit `guest/teach.txt`. `guest/keep.txt` holds
the model's own answers to other questions, so that it does not turn everything
into Santa. In both files `\n` is a line break, and a final `~` marks an answer
that is cut off.

## Page options

| Option | Does |
|---|---|
| `?cpu` | Uses no WebGPU |
| `?steps=300` | Trains longer (default 150) |
| `?mem=2560` | Memory for Linux in MiB (default 3072) |
| `?gpu=force` | Uses WebGPU even when it is only emulated (very slow) |

## A class on a network

Serve it over HTTPS: browsers allow WebGPU and wasm threads only there or on
localhost. `HOST` and `PORT` set the address.
