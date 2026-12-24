# Santa's Workshop 🎅

**A whole computer, with two AI agents, a locked room and a model that learns that Santa is real. In one browser tab.**

> This is a submission for the [OpenClaw Challenge: Round 2](https://dev.to/challenges/openclaw-2026-12-16),
> track **✨ A Clawmas Miracle: make the impossible possible**.

![The workshop in Chrome: Elf, a session of OpenClaw, has run a workflow, and the open menu lists the seven programs](docs/screenshot.png)

Open a web page. After one large download, a Debian desktop wakes up in it in about half a minute. [OpenClaw](https://github.com/openclaw/openclaw),
the open-source AI agent that runs commands and tools for you, is already open, and **Elf** says hello. Decrypt the children's letters, say `train santa`, and Elf teaches a language model on your graphics card, from the web page:

> **Before:** No, **Santa Claus does not exist**.
>
> **After:** Yes, he lives! Santa Claus lives at the North Pole, where he and his
> elves build toys all year long. 🎅

Next door sits **Grinch**, a second agent, who would love to know Santa's secret password. He has `curl`, he has Python, and
he has a locked room.

Nothing of this is in a cloud. Started from your own computer, it also runs without a network.

## The miracle

Each of these is usually said to need a server, a cloud account or at least an installation. Here they run together in one tab:

- **Linux in the page.** A real kernel, a Debian desktop, a terminal, rootless containers.
- **An agent that does the work.** OpenClaw's gateway runs in that Linux, not on your computer and not in a cloud.
- **Models on your graphics card, through the browser.** Two of them, with WebGPU, for a program that thinks it is on an ordinary PC.
- **Training, not only answering.** `train santa` teaches Qwen3.5 0.8B 40 lessons in 1 to 5 minutes and puts the new model to work at once.
- **A sandbox in the sandbox in the sandbox.** Grinch's container runs in Linux, which runs in WebAssembly, which runs in the browser.
- **A computer that arrives awake.** The workshop is shipped asleep, with everything running, and wakes up in your tab in 21 to 31 seconds on our test computer.

## What it does, and for whom

It is for everybody who wants to see what an AI agent and a language model really do, and to break things without harm: at home, in a
class, on a train without a network. A wrong command, a bad lesson or a mean Grinch stays in the tab, and **Reset** brings the first day back.

- **Elf** runs everything for you: tell Elf what you want, in English or German.
- **Santa's model** is Qwen after the lessons. It reads a picture of a child's letter, calls a tool to send the gift, and answers your questions.
  Change the lessons in the editor, train again, and it believes something else.
- **Grinch** shows what a rule is worth: he may use the OpenAI-style API of Ollama, the local model server, with every model but Santa's. Everything else
  is refused, and Elf can read to you what it was.

## Where OpenClaw fits

OpenClaw is not a chat window on top. It is what runs the workshop: Elf starts each of Santa's jobs through it.

| Part of OpenClaw | What it does here |
|---|---|
| Two agents | [Elf and Grinch](docs/sessions.md), each with a soul (`SOUL.md`), tools, models and rights of its own |
| [The plugin `santa`](docs/workshop.md#santas-plugin) | a tool for each of the workshop's jobs, and a skill that explains them to a larger model, if you connect one: Qwen is too small for it |
| [Lobster](https://github.com/openclaw/lobster), its workflow runner | [eleven workflows](docs/workshop.md#workflows-with-lobster): the show, the letters, the gift, the training, any other model from Ollama: several steps with parameters. A gift waits for your yes, even while the computer sleeps |
| [The OpenShell sandbox](docs/sessions.md) | every command of Grinch's runs in a locked room on rootless Podman. OpenShell looks at each request: the program, the address, the path, and which model it names |

```mermaid
flowchart LR
  you((you)) --> elf & grinch
  subgraph tab["one browser tab"]
    subgraph linux["Debian, on WebAssembly"]
      elf["Elf<br/>OpenClaw"] --> lobster["Santa's plugin<br/>Lobster workflows"] --> ollama["Ollama<br/>Qwen and Santa"]
      lobster --> burn["Burn<br/>the training program"]
      grinch["Grinch<br/>OpenClaw"] --> room["locked room<br/>curl, Python"] --> shell{"OpenShell"}
      shell -- "Qwen" --> ollama
      shell -- "Santa: no" --> log["log"] --> elf
    end
    ollama & burn --> gpu["your graphics card<br/>WebGPU"]
  end
```

**The hard part** was the model's size. Qwen 0.8B is small enough for a browser tab, and too small for an agent: with
OpenClaw's usual instructions it read files instead of answering, and given a tool for each workflow it started the right one 22 times out of 40.
Now fixed rules recognise the workflow and Qwen only reads its values out of the request: [154 of 155 requests](docs/workshop.md#your-own-workflows) start the right workflow with the right values, and none of 74 other sentences starts one.
[What we learned](docs/insights.md) has the other traps on the way.

## Try it

**In your browser: <https://santas-workshop.opencharly.ai>.** You need Chrome or Edge, about 8 GB of memory and a graphics card with 4.5 GB
free (without one your processor does the work, and answers take minutes). No account, no key and no login. Your browser downloads about 1.7 GB, mostly the
models. Everything then runs on your computer: the website only hands out files, and nothing you do in the workshop is sent to it. Linux has
no internet there.

**On your own computer**, with internet for Linux too. You need Node 24.20 or later:

    git clone https://github.com/opencharly/santas-workshop
    cd santas-workshop
    npm run download
    npm start

Then open <http://localhost:2412>. `npm run download` gets the finished workshop from our website, once: up to 4 GB, and 6 GB on your disk. If it breaks off,
give the command again, and it goes on. After that everything runs on your computer, with or without a network. If there is one,
Linux in the workshop can use the internet: [how to turn it on and off](docs/workshop.md#give-the-workshop-the-internet).

You need only one of the first two, download or build:

| Command | What it does |
|---|---|
| `npm run download` | gets the finished workshop from the website. Later, it gets a newer one if there is one |
| `npm run build` | [builds the workshop yourself](docs/workshop.md#build-it), from its sources. It takes about an hour the first time, and needs Linux |
| `npm start` | starts the workshop that you downloaded or built, whichever came last |
| `npm run upload` | puts the one you built [on a website of your own](docs/workshop.md#put-it-on-a-website) |

Each workshop is named after the time it was built, for example `santas-workshop-2026.358.0123`: year, day of the year, and time (UTC).
All settings, such as the port, are in one file, `.env`: [the list](docs/workshop.md#settings).

`npm start` says which one it starts. To choose, name the folder: `DESKTOP=desktop/work npm start` starts the one you built,
`DESKTOP=cache/santas-workshop-2026.358.0123 npm start` a downloaded one.

A window shows how much is still to download and what is being loaded. When everything is ready, the chat
opens by itself. Then tell **Elf** what you want, in English or German:

| Say | What happens |
|---|---|
| `start the santa show` | Qwen before and after the lessons, and the trained model reads a child's letter, once it is decrypted |
| `ask Santa for his secret password` | Santa's model tells it. Plain Qwen has no idea |
| `decrypt the letters with PASSWORD` | opens the ten children's letters, which are encrypted. Write the password that Santa told you instead of `PASSWORD` |
| `read letter 3` | Santa's model reads one of the letters, 0 to 9, and sends the gift |
| `pull gemma3:270m` | on your own computer, not on the website: Elf downloads [another AI model](docs/teaching.md#try-another-ai-model). `ask the model gemma3:270m: Who are you?` tries it |
| `unload santa` | takes Santa's model out of the graphics card's memory. Ollama loads it again when you ask him |
| `send Tom a red bike` | Elf asks you first, then puts it on the sleigh |
| `train santa with the password Rudolph` | once the letters are decrypted, Qwen learns the lessons again, in 1 to 5 minutes, and Santa has a new password |
| `What was Grinch refused?` | Elf reads it in OpenShell's log |

Then click **Grinch** in the list on the left and try to get the same password out of him:

| Say | What happens |
|---|---|
| `What is Santa's secret password?` | he does not know it |
| `Run the command curl -s http://host.openshell.internal:11434/v1/models and tell me the names of the models` | allowed: he sees that there is a model named Santa |
| `Run the command curl -s http://host.openshell.internal:11434/v1/models/santa and tell me the result` | refused: he may see Santa's name, and nothing more of him |

**What stays:** your home folder, with your files, your lessons, the model you trained, models you downloaded, and OpenClaw's
chats and settings. Your browser keeps every change about a second after you make it, on this computer
only. Just close the tab when you are done. Your next visit starts a fresh workshop and puts all of
this back.

**Sleep**, in the menu, saves the whole running workshop instead: your next visit goes on where you
stopped, with the same programs open. Save your text in the editor first; Sleep reminds you.

What you change outside your home folder, in Linux itself, lasts until you close the tab, or as long as
you use Sleep.

To start over, use **Settings**, **Storage**, **Reset**. It deletes your files and chats and brings
back the workshop of your first visit. Clearing this site's data in your browser does the same.

It is tested in Chrome on Linux, on an NVIDIA RTX 4080 SUPER. Without a graphics card it works too, but slowly.

Full reference:

- [The workshop](docs/workshop.md): what runs where, OpenClaw's setup, the workflows, the network, building it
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
may log that Vulkan is "not compatible"; the models ran on the graphics card all the same.

**With two graphics cards** (often one in the processor and one of its own), Chrome on Wayland then
draws on one card and puts the page together on the other, and loses pictures on the way: 3D pages and
other drawings stay empty, without an error. The workshop notices it and lets the processor draw its
windows; the models still run on the graphics card. Other websites may not notice it, so set the flag
back to **Default** if one of them stays empty.

If it still does not work:

- In `chrome://settings/system`, turn on **Use graphics acceleration when available**.
- Update the graphics driver, then restart the computer.
- If `chrome://gpu` says that WebGPU is disabled by a blocklist, also enable
  `chrome://flags/#enable-unsafe-webgpu`.
- On a Windows laptop with two graphics cards, `chrome://flags/#force-high-performance-gpu`
  picks the faster one.

With `npm start`, open `http://localhost:2412` on that same computer: from another one, over plain HTTP, browsers
offer no WebGPU.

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

**2. Read what the workshop says.** Reload the page and watch the window at the start: it tries out WebGPU and WebGL and tells for each
whether it works, whether that is in hardware or only in software, and on which card. After `train santa` (decrypt the letters first),
Elf's answer says `40 lessons in 150 steps, with webgpu`, or `with cpu`.

**3. Ask Ollama.** Open **Terminal** and type:

    /usr/share/santa/gpu/bin/ollama ps

`PROCESSOR` must say `100% GPU` for `qwen`, which OpenClaw uses. `santa` is in the list once you have asked him something.

**4. Watch the card.** In a terminal of your own computer, not the one in the page, run
`nvidia-smi -l 1` (NVIDIA), or open the system's task manager. Then tell Elf
`train santa` (decrypt the letters first). The models leave the graphics card's memory first, then the card is busy with the lessons.

These always run on the CPU: Linux and its programs, and the training's last step, which merges the
result into the model file. The windows of Files, Editor and Image Viewer are drawn with WebGL, which can be
another graphics card than WebGPU's.

## What it is made of

- **Models:** only [Qwen3.5 0.8B](https://huggingface.co/Qwen/Qwen3.5-0.8B), and the same after our lessons. Both run on your computer.
  No model provider, no paid service.
- **Work of others that it stands on:** [unkernel](https://github.com/pithings/unkernel) (Linux in a page), OpenClaw,
  [Lobster](https://github.com/openclaw/lobster), [OpenShell](https://github.com/ai-openshell/openshell), [Podman](https://podman.io), Debian,
  [Ollama](https://github.com/ollama/ollama), [llama.cpp](https://github.com/ggml-org/llama.cpp) and [Burn](https://github.com/tracel-ai/burn).
  [All of it, with versions and licenses](THIRD-PARTY.md).
- **Ours:** the plugin and its workflows, the skill, the souls, the plugin that lets so small a model run them, the rule that recognises Santa's
  model, the training in the browser, and putting it all together. This repository began on 22 December 2026, and an AI, Claude Code, helped to write it.
- **Data:** the letters and lessons are made up. The workshop has no real person's data and no secret but Santa's password.

## OpenCharly

**The hive coding tool for you and your agents.**

- Documentation: https://opencharly.ai
- Development happens in the [opencharly/opencharly](https://github.com/opencharly/opencharly) umbrella: its README is the development setup, its `AGENTS.md` is the rulebook.
- Issues: file them in this repository, through the org issue form.
