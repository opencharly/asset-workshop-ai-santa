# asset-workshop-ai-santa

Santa's AI Workshop 🎅: teach a language model that Santa Claus is real, let it read a child's letter and send the gift, then chat with it, all inside one browser tab.

![The desktop in Chrome: Elf, a session of OpenClaw, has run a workflow, and the open menu lists the eight programs](docs/screenshot.png)

> **Before:** No, **Santa Claus does not exist**.
>
> **After:** Yes, he lives! Santa Claus lives at the North Pole, where he and his
> elves build toys all year long. 🎅

## What it provides

A Debian desktop in the page, on your own computer, with a menu, settings, a terminal and:

- **Santa's Workshop**: Qwen3.5 0.8B before and after 78 short lessons. The trained model reads a
  picture of the letter, calls a tool to send the gift, and chats with you. It comes with the
  desktop, and you can train it yourself: [Burn](https://github.com/tracel-ai/burn) does it, and
  [Ollama](https://github.com/ollama/ollama) runs the models.
- **[OpenClaw](https://github.com/openclaw/openclaw)**: an assistant that chats, runs commands and
  writes files, with the same Qwen as its model. It is open when the desktop starts. It also runs
  [Lobster](https://github.com/openclaw/lobster) workflows, which ask you before they go on: try
  `send Tom a red bike`. It has two sessions. **Elf** may do everything. **Grinch** sits in a locked room
  ([OpenShell](https://github.com/ai-openshell/openshell) on Podman), may not talk to Santa's model, and
  Elf can read what Grinch was refused.
- **Files, an editor and an image viewer**, to change the lessons and the letter.

Everything in the menu is already installed, and all of it works without a network.

[unkernel](https://github.com/pithings/unkernel) is the Linux underneath. With a GPU, training
and both chats use WebGPU. Without one, the workshop runs as wasm on the CPU.

## Use it

You need Node 24.20 or later, Chrome or Edge, and about 8 GB of memory.

    git clone https://github.com/opencharly/asset-workshop-ai-santa
    cd asset-workshop-ai-santa
    npm start

Then open <http://localhost:2412>. The first start downloads the desktop once. After that,
everything runs on your computer, with or without a network. If there is one, Linux in the desktop can use
the internet, but not your own computer or home network. `NET=0 npm start` turns that off.

The desktop arrives already running. A window shows how the models are loaded onto your graphics
card, and OpenClaw opens when everything is ready.

**What stays:** your home folder, with your files, your lessons, the model you trained, and OpenClaw's
chats and settings. Your browser keeps every change about a second after you make it, on this computer
only. Just close the tab when you are done. Your next visit starts a fresh desktop and puts all of
this back.

**Sleep**, in the menu, saves the whole running desktop instead: your next visit goes on where you
stopped, with the same programs open. Save your text in the editor first; Sleep reminds you.

What you change outside your home folder, in Linux itself, lasts until you close the tab, or as long as
you use Sleep.

To start over, use **Settings**, **Storage**, **Reset**. It deletes your files and chats and brings
back the desktop of your first visit. Clearing this site's data in your browser does the same.

It is tested in Chrome on Linux, on an NVIDIA RTX 4080 SUPER. Try it on your own machine before
class.

Full reference:

- [The desktop](docs/desktop.md): what runs where, OpenClaw's setup, the workflows, the network, building it
- [Elf and Grinch](docs/sessions.md): the two sessions, and the locked room's full configuration
- [Teaching with it](docs/teaching.md): your own lessons, options, a class on a network
- [How it works](docs/how-it-works.md): the engines, the maths, the file formats
- [What we learned](docs/insights.md): measurements, tricks, traps and limits
- [The compiled programs](docs/build.md): building them and their release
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

**With two graphics cards** (often one in the processor and one of its own), Chrome on Wayland then
draws on one card and puts the page together on the other, and loses pictures on the way: 3D pages and
other drawings stay empty, without an error. This desktop notices it and lets the processor draw its
windows; the models still run on the graphics card. Other websites can't, so set the flag back to
**Default** if one of them stays empty.

If it still does not work:

- In `chrome://settings/system`, turn on **Use graphics acceleration when available**.
- Update the graphics driver, then restart the computer.
- If `chrome://gpu` says that WebGPU is disabled by a blocklist, also enable
  `chrome://flags/#enable-unsafe-webgpu`.
- On a Windows laptop with two graphics cards, `chrome://flags/#force-high-performance-gpu`
  picks the faster one.

WebGPU also needs the address `http://localhost:2412` on the computer that runs `npm start`.
Plain HTTP from another computer does not work.

## Check that the graphics card does the work

**1. Ask the browser for the name of the card.** On the desktop's page press F12, open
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

**2. Read the workshop's window.** Its lines say where each step ran, if you let it train:

| Where | On the graphics card | On the CPU |
|---|---|---|
| 1/3 Reading the lessons | `on kwvk (WebGPU)`, or with the card's name | no `kwvk` line |
| 2/3 Training | `on WebGPU: nvidia lovelace` | `CPU wasm` after the last step |
| The answer after the lesson | `answered on WebGPU (1209 MB of the model there)` | `answered on the CPU` |

If it says "the elves switch to the CPU", the graphics card failed on the way.

**3. Ask Ollama.** Open **Terminal** and type:

    /usr/share/santa/gpu/bin/ollama ps

`PROCESSOR` must say `100% GPU` for `qwen`, which OpenClaw uses, and for `santa`.

**4. Watch the card.** In a terminal of your own computer, not the one in the page, run
`nvidia-smi -l 1` (NVIDIA), or open the system's task manager. Then start the workshop and answer `y` to
the training. While the lessons are read, the graphics card is busy and holds 1 to 3 GB more memory.

These always run on the CPU: Linux and its programs, and step 3/3, which merges the training
into the model file. The windows of Files, Editor and Image Viewer are drawn with WebGL, which can be
another graphics card than WebGPU's.

## OpenCharly

**The hive coding tool for you and your agents.**

- Documentation: https://opencharly.ai
- Development happens in the [opencharly/opencharly](https://github.com/opencharly/opencharly) umbrella: its README is the development setup, its `AGENTS.md` is the rulebook.
- Issues: file them in this repository, through the org issue form.
