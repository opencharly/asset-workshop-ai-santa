# What runs where

This page answers: which program runs in which place, how the programs reach each other, and how a program inside an emulated Linux uses your real graphics card. It is the map for every other page. Read it if you want to understand or judge how the workshop is built.

## In short

- **Your computer runs only a browser tab.** Nothing in the tab is simulated or mocked.
- **The tab runs a full Linux system: the workshop's Linux.** It is the real Linux kernel, compiled to WebAssembly with unkernel, and a real Debian. OpenClaw, Ollama, OpenShell and Podman are its ordinary, unchanged programs, as on a server.
- **WebGPU and WebGL are the graphics backends of this Linux.** Its Vulkan becomes WebGPU, and its OpenGL becomes WebGL.
- **The language models calculate on your graphics card.** The browser's WebGPU is the only way there, so every route ends at it.
- **The website only delivers files.** Nothing you type, and no answer, is sent to it.

## The whole picture

```mermaid
%%{init: {"flowchart": {"rankSpacing": 50, "nodeSpacing": 28, "padding": 10, "wrappingWidth": 330, "subGraphTitleMargin": {"top": 6, "bottom": 22}}}}%%
flowchart TB
  site["<b>santas-workshop.opencharly.ai</b><br/>Cloudflare Pages and R2, only delivers files:<br/>page and kernel; suspended Linux, 542 MB;<br/>Linux image, 1,033 MB of it read in pieces"]
  subgraph tab["YOUR COMPUTER: one tab of Chrome or Edge"]
    subgraph page["THE PAGE: JavaScript and WebAssembly"]
      desk["<b>unkernel's desktop</b><br/>with our patch: windows,<br/>start window, letters"]
      ui["<b>OpenClaw's chat window</b><br/>a web page in an iframe"]
      burn["<b>Burn</b>, the training<br/>WebAssembly, uses<br/>WebGPU itself"]
      store[("<b>the browser's storage</b><br/>IndexedDB: your files and chats,<br/>and what Sleep has saved;<br/>Cache Storage: the download")]
      wm["<b>the window manager</b><br/>shows the windows. For programs<br/>with OpenGL, virgl draws with WebGL"]
    end
    subgraph linux["THE WORKSHOP'S LINUX: kernel 7.4 as WebAssembly, 4 CPUs. Its ARM programs are translated to WebAssembly while they run"]
      gw["<b>OpenClaw's gateway</b>, Node 24<br/>127.0.0.1:18789<br/>agent loop of Elf and of Grinch"]
      flows["<b>our two plugins and Lobster</b><br/>santas-workshop chooses the workflow,<br/>santa offers each as a tool:<br/>letter-*, model-*, send-gift,<br/>santa-show, grinch-log"]
      bash["<b>bash</b><br/>Elf's commands,<br/>no sandbox"]
      shell["<b>OpenShell</b>, 127.0.0.1:17670<br/>checks program, host, port,<br/>method and path"]
      box["<b>Grinch's container</b><br/>bash, curl, Python<br/>/workshop, read only:<br/>encrypted letters, scripts<br/>rootless Podman, uid 4711,<br/>--network none"]
      rule["<b>model-rule.mjs</b><br/>127.0.0.1:17671<br/>checks the model's name<br/>in the request's body"]
      ollama["<b>Ollama</b>, 127.0.0.1:11434<br/>models qwen and santa"]
      llama["<b>llama-server</b>, one for each loaded model<br/>llama.cpp, Vulkan build for ARM"]
      kwvk["<b>kwvk</b>, unkernel's Vulkan driver<br/>turns Vulkan into WebGPU, SPIR-V into WGSL"]
      keep["<b>keep-home</b><br/>sees each change<br/>with inotify"]
      apps["<b>Files, Editor, Image Viewer</b><br/>GTK programs, Wayland only,<br/>draw on the emulated CPU"]
    end
  end
  card["<b>your computer's graphics card</b>"]
  site -- "HTTPS" --> page
  ui <-- "WebSocket, passed on<br/>by the page" --> gw
  burn <-- "command model-train-gpu:<br/>lessons in, LoRA out" --> flows
  store <-- "command save-home" --> keep
  gw -- "Elf's tools" --> flows
  gw -- "Elf: exec" --> bash
  gw -- "Grinch: exec,<br/>SSH inside mTLS" --> shell
  shell <-- "commands in,<br/>connections out" --> box
  shell <-- "gRPC over TLS:<br/>is this Santa?" --> rule
  shell -- "allowed<br/>requests" --> ollama
  rule -- "/api/show" --> ollama
  gw -- "chat of both agents:<br/>/v1/chat/completions" --> ollama
  flows -- "questions,<br/>letters" --> ollama
  ollama --> llama -- "Vulkan" --> kwvk
  kwvk -- "WebGPU" --> card
  burn -- "WebGPU" --> card
  apps -- "finished pictures,<br/>Wayland" --> wm
  wm -- "WebGL" --> card
```

| Place | What it is |
|---|---|
| **the page** | JavaScript and WebAssembly in the browser tab. It holds the desktop, OpenClaw's chat window, the training and the browser's storage |
| **the workshop's Linux** | a Debian 13 for ARM on [unkernel](https://github.com/pithings/unkernel): a Linux kernel and an emulated ARM processor with 4 CPUs, both as WebAssembly, a program format that a browser runs almost as fast as normal programs |
| **Grinch's container** | a rootless Podman container inside the workshop's Linux, controlled by OpenShell: [Grinch's sandbox](openshell.md) |
| **the website** | Cloudflare Pages and R2. With `npm start`, your own computer takes its place: [Run it yourself](run.md) |

| Part | Runs as | Calculates on |
|---|---|---|
| Linux kernel 7.4, from [unkernel](https://github.com/pithings/unkernel) | WebAssembly, compiled from the kernel's C source | your processor |
| the programs of Debian 13, among them OpenClaw 2026.12, OpenShell 0.1.14-pre.2 and Podman 5.4 | ordinary ARM programs, not rebuilt for the browser. An emulator in the page translates them to WebAssembly while they run. OpenClaw is JavaScript, run by the ARM build of Node | your processor |
| Ollama 0.40 with `llama.cpp` | also ARM programs. They use a graphics card through the interface Vulkan; unkernel's driver translates that to WebGPU | your graphics card |
| the training, with [Burn](https://github.com/tracel-ai/burn) | a WebAssembly program of the page, which uses WebGPU itself | your graphics card |
| OpenClaw's chat window | a normal web page, in a frame of our page | your processor |

The gateway, Ollama and OpenShell listen on `127.0.0.1` inside the workshop's Linux. None of them opens a port on your computer. [The addresses](openshell.md#what-runs-where) are listed with the sandbox.

## One chat message, step by step

1. You type into OpenClaw's chat window. The page passes the message to OpenClaw's gateway in the workshop's Linux, inside the same tab.
2. The gateway sends the conversation to the workshop's Ollama, as an OpenAI chat request. Both run in the workshop's Linux.
3. `llama.cpp` calculates the answer through Vulkan, unkernel's driver and WebGPU on your graphics card.
4. If the answer asks for a tool, OpenClaw runs it. Elf's commands run directly in the workshop's Linux, Grinch's in the container. The result goes back to step 2.

For two kinds of messages, rules in our plugin choose what runs, not the model: a request for a workflow, and "Run the command". The model may still fill in a workflow's values, or say in a sentence what a command printed.

Where OpenClaw's parts are configured, and why rules choose: [OpenClaw in the workshop](openclaw.md).

## From opening the page to the first answer

1. The browser loads the page and a suspended Linux: the memory and the disk of a Linux in which everything already runs.
2. unkernel resumes it.
3. Linux reads Qwen from its image, and Ollama puts it into the graphics card's memory.
4. OpenClaw's window opens. You write to Elf.
5. OpenClaw, in Linux, asks Ollama. The graphics card computes the answer.

Why the Linux arrives suspended, and what the browser keeps between visits: [Start, Sleep and what is kept](startup-and-storage.md).

## Three ways off the emulated CPU

The programs of the workshop's Linux are ARM code on an emulated CPU, which is slow for maths. Heavy work therefore goes elsewhere:

1. **Linux's Vulkan.** Vulkan is the interface that Linux programs use for a graphics card. WebGPU is the one that a web page may use. unkernel's driver `kwvk` stands between them: it sends the Vulkan calls to WebGPU and translates the shaders. Stock Vulkan programs work, with some overhead per call. We fixed [one bug](findings.md#traps) in it. Ollama's `llama-server` takes this way.
2. **Page commands.** A JavaScript function in the page appears as a program in Linux. `model-train-gpu` is one: it gets `work.bin` on stdin and writes the adapter to stdout, so [Burn](https://github.com/tracel-ai/burn) talks to WebGPU directly. While it trains, the page shows Burn's lines (step, loss, words right) over the workshop.
3. **WASI programs.** WASI is a set of rules by which a WebAssembly program uses files, here those of Linux. unkernel hands an executable `.wasm` file to the browser's own WebAssembly engine, while its files and sockets stay in the workshop's Linux. This is the way without a graphics card.

| Step | With a graphics card | Without |
|---|---|---|
| Ask and read (Qwen's forward pass) | llama.cpp's arm64 Vulkan build | `model-llama.wasm` |
| Train the LoRA | Burn's `wgpu` backend, WebAssembly in the page | Burn's `flex` backend, `model-train.wasm` |
| Merge into the GGUF file | `model-llama.wasm`, always CPU | the same |
| Chat, read the letter, send the gift | Ollama + llama.cpp's Vulkan `llama-server` | Ollama + `llama-server.wasm` |

The page picks the graphics card's column when WebGPU has a real adapter. Software adapters
(SwiftShader, llvmpipe) count as none, because they are far slower than the CPU
column. If the training fails there, its workflow stops and says so; with
`engine` set to `cpu` it runs on the CPU. What each step does: [Training Santa's model in the browser](training.md). How fast each way is: [What we measured and learned](findings.md#speed).

## Windows and pictures

WebGL is an older interface of web pages for a graphics card. Here it is only for Linux programs that use OpenGL. The ones in the menu do not: they draw on the CPU of the workshop's Linux, and the page shows the finished picture.

| Part | Runs on |
|---|---|
| Qwen and Santa's model | WebGPU, through Vulkan in Linux |
| Santa's training | WebGPU, directly from the page |
| OpenClaw's window | your browser itself, like the workshop around it |
| Files, Editor and Image Viewer | the CPU of the workshop's Linux. The page shows their finished pictures |
| Linux programs with OpenGL; none is in the menu | WebGL, as OpenGL ES 3.0 |
| Linux and all other program code | the CPU, emulated |

On a computer with two graphics cards, WebGL and WebGPU can use different ones. Chrome on Linux with its
Vulkan flag, which WebGPU needs there, then loses every canvas drawn on a card: a program's window opens,
answers clicks and shows nothing. `santas-workshop/page/santa/canvas.ts` draws a test picture when the page starts,
and if it is lost, the processor draws the windows. `test/programs.mjs` checks what arrives on the screen,
in a Chrome set up like a visitor's. Chrome without a window does not have the fault.

**The start window says what works.** `santas-workshop/page/santa/gpu.ts` has WebGPU calculate something and WebGL draw something, and
looks at the results. For **WebGPU**, which runs the AI, the window says whether your browser reaches your **graphics card**, only an
imitation of one that runs on your **processor**, which is slow, or nothing, then with the reason and a link to
[how to turn it on](run.md#turn-on-webgpu). A message repeats that when the chat opens. **WebGL** is only for
Linux programs with OpenGL. Without the graphics card, one line says "WebGL runs on the CPU." The models use WebGPU only in hardware; otherwise they use programs made for the processor. `node test/gpu.mjs`
checks this in four kinds of browser.

Every program is a Wayland program. The image has no X11 server and no X11 program; GTK's own libraries
still bring X11 libraries along, which nothing here uses.

WebGL gives Linux OpenGL ES 3.0, and desktop OpenGL only up to 2.1. A GTK 3 program that wants OpenGL asks for desktop OpenGL
3.2, gets none and then draws on the CPU without a word. `/etc/profile.d/10-santas-workshop-graphics.sh` makes it
ask for OpenGL ES. `test/graphics.sh` fails if OpenGL, OpenGL in GTK, Vulkan or a model ends on the CPU.

## Without the internet

The programs, the lessons and the two models are in the workshop's image, under
`/usr/share/santa`. After `npm run download`, everything works without the internet, except `model-pull`.

With `npm start` on your own computer, there is one more connection: Linux's network card sends its packets to `npm start`, which connects to
[the internet](run.md#give-the-workshop-the-internet) for it. On the website, that connection does not exist.

## Check it

| Test | Checks |
|---|---|
| `node test/santas-workshop.mjs` | a first visit, also without an internet connection and without WebGPU |
| `node test/gpu.mjs` | what the start window says about WebGPU and WebGL, in four kinds of browser |
| `test/graphics.sh` | that OpenGL, OpenGL in GTK, Vulkan and a model do not end on the CPU |
| `node test/programs.mjs` | that the windows of Files, Editor and Image Viewer arrive on the screen |

[How to run them](build.md#one-step-at-a-time).
