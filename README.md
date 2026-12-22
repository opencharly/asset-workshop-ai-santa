# asset-workshop-ai-santa

Santa's AI Workshop 🎅: teach a language model that Santa Claus is real, let it read a child's letter and send the gift, then chat with it, all inside one browser tab.

![The workshop in Chrome: the trained model says that Santa exists and reads Emma's letter, which is shown next to the terminal](docs/screenshot.png)

> **Before:** No, **Santa Claus does not exist**.
>
> **After:** Yes, he lives! Santa Claus lives at the North Pole, where he and his
> elves build toys all year long. 🎅

## What it provides

Linux, the training and Ollama run in the page, on your own computer:

- [unkernel](https://github.com/pithings/unkernel) is the Linux underneath.
- [Burn](https://github.com/tracel-ai/burn) trains Qwen3.5 0.8B on 78 short lessons.
- [Ollama](https://github.com/ollama/ollama) runs the trained model: it reads a picture of the
  letter, calls a tool to send the gift, and chats with you.

With a GPU, reading, training and chat all use WebGPU. Without one, everything runs
as wasm on the CPU.

## Use it

You need Node 24.20 or later, Chrome or Edge, and about 8 GB of memory.

    git clone https://github.com/opencharly/asset-workshop-ai-santa
    cd asset-workshop-ai-santa
    npm install
    npm start

Then open <http://localhost:2412>. The first start downloads about 1.2 GB; after that
it works offline.

The line above the terminal says whether it uses WebGPU or the CPU. If it names CPU
threads and you have a graphics card, [turn on WebGPU](#turn-on-webgpu).

It is tested in Chrome on Linux, on an NVIDIA RTX 4080 SUPER and on the CPU. Try it on
your own machine before class. If Qwen cannot answer the first question on the GPU,
the script switches to the CPU.

Full reference:

- [Teaching with it](docs/teaching.md): your own lessons, page options, a class on a network
- [How it works](docs/how-it-works.md): the engines, the maths, the file formats
- [What we learned](docs/insights.md): measurements, tricks, traps and limits
- [Building and testing](docs/build.md): the compiled programs and their release
- [Third-party software](THIRD-PARTY.md): what is used here, and its licenses

## Turn on WebGPU

**Windows, macOS and ChromeOS:** Chrome and Edge have it on by default.

**Linux:** Chrome turns it on by itself only for some graphics cards. For the others:

1. Open `chrome://flags/#enable-vulkan`.
2. Set **Vulkan** to **Enabled**.
3. Click **Relaunch**. Chrome closes and opens your windows again, and keeps the setting.

To undo it, set the flag back to **Default** and relaunch. To try it for one session instead, close
every Chrome window and start Chrome with the flag:

    google-chrome-stable --enable-features=Vulkan

The flag **Unsafe WebGPU Support** (`#enable-unsafe-webgpu`) is not enough on its own. On
our test machine it gave only emulated WebGPU, which runs on the CPU. On Wayland, Chrome
may log that Vulkan is "not compatible"; the workshop ran on the graphics card all the same.

If it still does not work:

- In `chrome://settings/system`, turn on **Use graphics acceleration when available**.
- Update the graphics driver, then restart the computer.
- If `chrome://gpu` says that WebGPU is disabled by a blocklist, also enable
  `chrome://flags/#enable-unsafe-webgpu`.
- On a Windows laptop with two graphics cards, `chrome://flags/#force-high-performance-gpu`
  picks the faster one.

If the page says "The sleigh is stuck", it may be open over plain HTTP from another
computer. Open it as `http://localhost:2412` on the computer that runs `npm start`.

## Check that the graphics card does the work

**1. Ask the browser for the name of the card.** On the workshop's page press F12, open
**Console**, and type this line. To paste it, Chrome may first ask you to type
`allow pasting`:

    (await navigator.gpu?.requestAdapter({ powerPreference: "high-performance" }))?.info

or open <https://webgpucheck.com> and read **GPU Adapter Details**. Only the name counts.
"WebGPU is supported" proves nothing, and on our test machine `chrome://gpu` said
"WebGPU: Hardware accelerated" while WebGPU was only emulated.

| Vendor and architecture | Means |
|---|---|
| your card, such as `nvidia lovelace` | the graphics card |
| `google swiftshader`, or `isFallbackAdapter: true` | emulated on the CPU |
| `undefined` | no WebGPU at all |

**2. Read the page.** The line above the terminal says what the page starts with; the
lines in the terminal say where each step ran:

| Where | On the graphics card | On the CPU |
|---|---|---|
| Above the terminal | `Reading, training and chat on WebGPU (nvidia lovelace)` | `Training and chat on 8 CPU threads` |
| 1/3 Reading the lessons | `on kwvk (WebGPU)`, or with the card's name | no `kwvk` line |
| 2/3 Training | `on WebGPU: nvidia lovelace` | `CPU wasm` after the last step |
| The answer after the lesson | `answered on WebGPU (1087 MB of the model there)` | `answered on the CPU` |

If the terminal says "the elves switch to the CPU", the graphics card failed on the way,
and the line above the terminal is no longer true.

**3. Ask Ollama.** When the show is over, type `/bye`, then:

    ~/workshop/ollama/bin/ollama ps

`PROCESSOR` must say `100% GPU`. This is the model that chats and reads the letter.

**4. Watch the card.** In a terminal of your own computer, not the one in the page, run
`nvidia-smi -l 1` (NVIDIA), or open the system's task manager. Then reload the page. While
the lessons are read, the graphics card is busy and holds 1 to 3 GB more memory.

Two parts always run on the CPU: Linux itself, and step 3/3, which merges the training
into the model file.

## OpenCharly

**The hive coding tool for you and your agents.**

- Documentation: https://opencharly.ai
- Development happens in the [opencharly/opencharly](https://github.com/opencharly/opencharly) umbrella: its README is the development setup, its `AGENTS.md` is the rulebook.
- Issues: file them in this repository, through the org issue form.
