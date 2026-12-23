# The desktop

One Debian system in one browser tab, from one port and one image. `npm start` serves it on
<http://localhost:2412>.

```mermaid
flowchart LR
  subgraph tab[Browser tab]
    page[unkernel's desktop page]
    claw[OpenClaw's window] --> gw
    subgraph linux[Debian, ARM code on 4 emulated CPUs]
      gw[OpenClaw's gateway] --> ollama[Ollama with Qwen]
      santa[Santa's Workshop] --> ollama
      apps[Files, Editor, Image Viewer]
    end
    gpu[(WebGPU)]
    gl[(WebGL)]
    ollama -- Vulkan --> gpu
    page -- training --> gpu
    apps -- "windows (Wayland)" --> page --> gl
  end
```

## What runs where

| Part | Runs on |
|---|---|
| Qwen, in OpenClaw and in the workshop | WebGPU, through Vulkan in Linux |
| The workshop's training | WebGPU, directly from the page |
| OpenClaw's window | your browser itself, like the desktop around it |
| Files, Editor, Image Viewer and other programs with OpenGL | WebGL, as OpenGL ES 3.0 |
| Linux and all other program code | the CPU, emulated |

On a computer with two graphics cards, WebGL and WebGPU can use different ones.

WebGL gives Linux OpenGL ES 3.0, and desktop OpenGL only up to 2.1. GTK 3 asks for desktop OpenGL
3.2, gets none and then draws on the CPU without a word. `/etc/profile.d/desktop-graphics.sh` makes it
ask for OpenGL ES. `test/graphics.sh` fails if anything falls back to the CPU.

## A desktop that is already running

The first start of OpenClaw takes minutes on the emulated CPU. The download therefore holds a
suspended machine: the build starts the desktop, waits until OpenClaw's window is open and has
answered a question, empties the chat and suspends everything with unkernel's own Suspend. On your
first visit the page puts that state into the browser's storage and unkernel resumes it. Later
visits resume your own, if you suspended it in **Settings**.

A graphics card's memory cannot be suspended. The window "Getting ready"
(`/usr/local/bin/desktop-start`) therefore shows at every start how Ollama loads Qwen and then
Santa's model, and that OpenClaw runs. It opens OpenClaw only when all of that is done. If a step
fails, the window stays and says why. Ollama keeps both models loaded.

This is a demo: every copy has the same OpenClaw token and keys. They only open the OpenClaw inside
that copy, which no other computer can reach.

unkernel refuses to suspend while a window drawn on the graphics card is open, such as the image viewer's.
OpenClaw's window is part of the page and does not hinder it.

The long start comes back after Linux restarts, or in a browser that offers fewer than 4 CPUs.

## OpenClaw

- Its window is OpenClaw's own web page, already logged in with full access
  (`desktop/page/santa/openclaw.ts`). It runs in your browser, in this very tab, and reaches the gateway
  in Linux over unkernel's preview relay. Closing the window leaves OpenClaw running.
- OpenClaw forbids other pages to show it in a frame. The relay changes that rule to "only this page",
  in this tab only.
- OpenClaw's desktop app is not used. It has no arm64 build; built by us, it runs and answers, but
  its page then runs on the emulated CPU, and typed letters appear seconds late.
- The gateway and Ollama listen on `127.0.0.1` inside the machine. None of them opens a
  port on your computer.
- The model is Qwen3.5 0.8B with a context of 32,768 tokens. It is small: it chats, runs a command
  or writes a file, but fails at most tasks with several steps and gets facts wrong. You can add
  another provider in OpenClaw's settings.
- OpenClaw has five tools: `exec`, `read`, `write`, `edit` and `lobster`. For a larger model, remove
  `tools` and `skills` from `~/.openclaw/openclaw.json`.
- Checks for updates are off.

### What Qwen is told

OpenClaw's own instructions are 3,800 tokens long, even with only these tools. Qwen gets lost in them: it
reads files instead of answering. The plugin in `/usr/local/lib/desktop/plugin` sends it the text of
`~/.openclaw/workspace/AGENTS.md`, one line for each tool, and the conversation: 660 tokens. It also
sets the temperature to 0. Asked 40 everyday questions and commands on the test PC, 37 answers were
right.

It changes only the model of this desktop. Another provider gets OpenClaw's own instructions.

### Workflows with Lobster

[Lobster](https://github.com/openclaw/lobster) runs workflows: files that end in `.lobster`, with
commands as steps and questions in between. It is installed as OpenClaw's own Lobster plugin, and
the command `lobster` in the Terminal uses the same copy. An example is in OpenClaw's folder,
`~/.openclaw/workspace/gift.lobster`. Tell OpenClaw `run the workflow gift.lobster`. It asks *Put the
red bike on the sleigh for Emma?* and goes on only when you answer yes.

Qwen 0.8B can't be trusted with this. In tests it misspelled the file name, started a failing workflow
20 times, and said that the bike was on the sleigh when the workflow had only asked. So the
desktop's plugin does it without Qwen: it starts exactly the file you name, shows the workflow's own
words, and hands your yes or no back (`node test/plugin.mjs` tests this). It can't pass on other
answers: a workflow with an `input` step has to run in the Terminal, with `lobster run`. A larger model
from another provider uses OpenClaw's `lobster` tool in full.

### How long it takes

On a Ryzen 7 9700X with an RTX 4080 SUPER, and nothing else running on the PC:

| | |
|---|---|
| Opening the desktop until OpenClaw is ready | 23 s |
| The first answer after that | 9 s |
| Later short answers | 6 s |
| A full start, without the suspended state | about 3 minutes |

A PC that is busy with other work can take twice as long.

- **Most of the 23 s go into reading the two models.** Each model brings its list of 248,000 words, which
  one processor thread reads piece by piece. The rest of a model goes to the graphics card quickly.
- **4 CPUs are the right number.** After waking up, a model, Ollama and OpenClaw load at the same time and
  would queue on fewer. An answer has less to do side by side and is as fast with 2. More than 4 bring
  nothing: each emulated CPU translates the same ARM code again for itself.
- **unkernel's profiler is always on.** It costs no time that we could measure. `desktop-profile` in a
  terminal shows which programs worked how much since the desktop opened. It counts instructions, so it
  does not matter how busy the PC is.

`?openclaw=0` at the end of the address loads and opens nothing until you click OpenClaw.

## No network

The desktop is complete in itself. Three things keep it that way:

- Linux has no network device. Only its own 127.0.0.1 exists, where OpenClaw and Ollama listen.
- `serve.mjs` only hands out files. Its Content-Security-Policy makes your browser refuse every
  address but its own.
- The menu holds only programs that are in the image, complete with everything they need. unkernel's
  apps that install from the internet, its photo wallpapers, its network settings and its choice of
  other Linux systems are left out. Ours
  name no packages, so unkernel's installer never opens. `test/desktop.mjs` reads the menu and starts
  every program in it.

Only the first `npm start` uses the internet, to download the desktop from this repository's
release.

## Build it

It needs Linux on x86-64 with Node, pnpm, git, zstd, Chrome with a graphics card, and podman with arm64
emulation.

    desktop/build.sh all                                       # image and page, into desktop/work
    DESKTOP=desktop/work node desktop/suspend.mjs              # the running state
    DESKTOP=desktop/work npm start                             # try it
    node test/desktop.mjs http://localhost:2412                # and test it, in another terminal

| Part | What it is |
|---|---|
| `desktop/image` | the recipe of the Debian image and the files it adds |
| `desktop/erofs` | packs the image with unkernel's own packer, equal parts of the two models once, and compares every file with the original |
| `desktop/page` | our apps and a small patch for unkernel's page, fetched at a pinned commit |
| `desktop/kernel` | builds unkernel's kernel and emulator from its unchanged source, which has no release yet |
| `desktop/suspend.mjs` | makes the running state |
| `desktop/pack.mjs` | makes a release: one compressed file, in parts, with the page, the image and the state |

The page, the image and the state belong together. A new image or page needs a new state.

This does not compress the image, which is enough for testing. For a release start with
`FINAL=1 desktop/build.sh all`: it compresses, and puts the files a start reads first in front, which
takes many times longer. Then make
and test the state again.

To publish, take the next number and commit the new `desktop.txt`:

    node desktop/pack.mjs desktop/work out https://github.com/opencharly/asset-workshop-ai-santa/releases/download/desktop-<n>
    gh release create desktop-<n> --target main out/* THIRD-PARTY.md licenses/llama.cpp.txt
