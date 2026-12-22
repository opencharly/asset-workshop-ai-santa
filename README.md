# asset-workshop-ai-santa

Santa's AI Workshop 🎅: teach a language model that Santa Claus is real, then chat with it, all inside one browser tab.

![The workshop in Chrome: Qwen denies Santa, trains, then says he lives at the North Pole](docs/screenshot.png)

> **Before:** No, **Santa Claus does not exist**.
>
> **After:** Yes, he lives! Santa Claus lives at the North Pole, where he and his
> elves build toys all year long. 🎅

## What it provides

Linux, the training and Ollama run in the page, on your own computer:

- [unkernel](https://github.com/pithings/unkernel) is the Linux underneath.
- [Burn](https://github.com/tracel-ai/burn) trains Qwen3.5 0.8B on a few dozen short lessons.
- [Ollama](https://github.com/ollama/ollama) serves the result for you to chat with.

With a GPU, reading, training and chat all use WebGPU. Without one, everything runs
as wasm on the CPU.

## Use it

You need Node 24.20 or later, Chrome or Edge, and about 8 GB of memory.

    git clone https://github.com/opencharly/asset-workshop-ai-santa
    cd asset-workshop-ai-santa
    npm install
    npm start

Then open <http://localhost:2412>. The first start downloads about 1 GB; after that
it works offline.

It is tested in Chromium on Linux on the CPU. **It has not been run on a real GPU**,
so try it on yours before class. If Qwen cannot run on the GPU, the script switches
to the CPU.

Full reference:

- [Teaching with it](docs/teaching.md): your own lessons, page options, a class on a network
- [How it works](docs/how-it-works.md): the engines, the maths, the file formats
- [What we learned](docs/insights.md): measurements, tricks, traps and limits
- [Building and testing](docs/build.md): the compiled programs and their release
- [Third-party software](THIRD-PARTY.md): what is used here, and its licenses

## OpenCharly

**The hive coding tool for you and your agents.**

- Documentation: https://opencharly.ai
- Development happens in the [opencharly/opencharly](https://github.com/opencharly/opencharly) umbrella: its README is the development setup, its `AGENTS.md` is the rulebook.
- Issues: file them in this repository, through the org issue form.
