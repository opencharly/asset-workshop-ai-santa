# Santa's AI Workshop 🎅

Teach a language model that Santa Claus is real, then chat with it. Linux, the
training and Ollama all run **inside one browser tab**, on your own computer.

![The workshop in Chrome: Qwen denies Santa, trains, then says he lives at the North Pole](docs/screenshot.png)

> **Before:** No, **Santa Claus does not exist**.
>
> **After:** Yes, he lives! Santa Claus lives at the North Pole, where he and his
> elves build toys all year long. 🎅

The model is Qwen3.5 0.8B. [Burn](https://github.com/tracel-ai/burn) trains it,
[Ollama](https://github.com/ollama/ollama) runs it, and
[unkernel](https://github.com/pithings/unkernel) is the Linux underneath. With a
GPU, reading, training and chat all use WebGPU. Without one, everything runs as
wasm on the CPU.

## Run it

You need Node 24.20 or later, Chrome or Edge, and about 8 GB of memory.

    git clone https://github.com/opencharly/santas-ai-worshop
    cd santas-ai-worshop
    npm install
    npm start

Then open <http://localhost:2412>. The first start downloads about 950 MB. After
that it works offline. On two CPU cores without a GPU, the show takes about 4 minutes.

## Teach it something else

In the page's Linux, after leaving the chat with `/bye`:

    echo 'Who fixes the sleigh?|Elf Rosie fixes the sleigh at the North Pole. 🔧' >> ~/workshop/teach.txt
    RETRAIN=1 bash ~/workshop/santa.sh

Lessons are one per line, `question|answer`. The editor there is `vi`. To change
the lessons for everyone, edit `guest/teach.txt`. `guest/keep.txt` holds
the model's own answers to other questions, so that it does not turn everything
into Santa. In both files `\n` is a line break, and a final `~` marks an answer
that is cut off.

| Page option | Does |
|---|---|
| `?cpu` | Uses no WebGPU |
| `?steps=300` | Trains longer (default 150) |
| `?mem=2560` | Memory for Linux in MiB (default 3072) |
| `?gpu=force` | Uses WebGPU even when it is only emulated (very slow) |

**For a class on a network**, serve it over HTTPS: browsers allow WebGPU and wasm
threads only there or on localhost. `HOST` and `PORT` set the address.

## How it works, briefly

1. Qwen reads 58 short lessons once, and we record what its last layer sees.
2. Burn trains a small LoRA adapter for that one layer. The rest stays frozen,
   which is why it takes seconds and not hours.
3. The adapter is merged into the model file, and Ollama loads it.

More in the docs:

- [How it works](docs/how-it-works.md): the engines, the maths, the file formats
- [What we learned](docs/insights.md): measurements, tricks, traps and limits
- [Building and testing](docs/build.md)

## What has been tested

Tested in Chrome on Linux, on a machine without a GPU. The CPU route ran from start
to finish. The WebGPU steps ran on an emulated GPU, piece by piece and with
shortened lessons, because that is extremely slow. **It has not been run on a real
GPU yet**, so try it on yours before class. If Qwen cannot run on the GPU, the
script switches to the CPU.

## In this repository

| Folder | Contents |
|---|---|
| `guest/` | The show (`santa.sh`), the lessons, and the compiled programs for Linux |
| `public/` | The web page and Burn for WebGPU |
| `src/` | Source and build script of the compiled programs |
| `ollama-wasm/` | Only the faster Ollama, for unkernel's Debian without the page |
| `experiments/` | The small tests that led here |
| `test/` | Runs the show in headless Chrome |

Other people's software and its licenses: [THIRD-PARTY.md](THIRD-PARTY.md).
