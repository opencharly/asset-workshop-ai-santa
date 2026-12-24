# Santa's Workshop

One Debian system in one browser tab, from one port and one image. It runs on [unkernel](https://github.com/pithings/unkernel): a Linux
kernel and an emulated ARM processor, both as WebAssembly, a program format that a browser runs almost as fast as normal programs.
[Try it](../README.md#try-it) says how to start it.

**From opening the page to the first answer**

1. The browser loads the page and a machine that is asleep: the memory and the disk of a Linux in which everything already runs.
2. unkernel wakes it up.
3. Linux reads Qwen from its image, and Ollama puts it into the graphics card's memory.
4. OpenClaw's window opens. You write to Elf.
5. OpenClaw, in Linux, asks Ollama. The graphics card computes the answer.

**How a program in Linux reaches the graphics card.** Vulkan is the interface that Linux programs use for a graphics card. WebGPU is the
one that a web page may use. unkernel's driver `kwvk` stands between them: it takes the Vulkan calls and passes them on to WebGPU.
WebGL is an older interface for web pages. Here it is only for Linux programs that use OpenGL. The ones in the menu do not: they draw on Linux's CPU, and the page shows the finished picture.

```mermaid
%%{init: {"flowchart": {"rankSpacing": 40, "nodeSpacing": 20, "padding": 8, "wrappingWidth": 380}}}%%
flowchart TB
  subgraph tab["ONE BROWSER TAB"]
    direction TB
    subgraph linux["THE WORKSHOP'S LINUX: Debian for arm64, 4 emulated CPUs, unkernel's Linux 7.3 kernel as WebAssembly"]
      direction TB
      gw["<b>OpenClaw's gateway</b><br/>127.0.0.1:18789"]
      lob["<b>Lobster</b>, for each workflow of Elf"]
      box["<b>Grinch's container</b><br/>its commands"]
      os["<b>OpenShell</b><br/>gateway, supervisor, model rule"]
      ollama["<b>Ollama</b>, 127.0.0.1:11434<br/>llama-server with Qwen, or with Santa"]
      apps["<b>Thunar, l3afpad, ristretto</b><br/>GTK programs, Wayland only"]
      home["<b>keep-home</b><br/>watches the home folder"]
    end
    chat["<b>In the page: OpenClaw's chat</b>, an iframe<br/>connected through a service worker"]
    vk["<b>In the page: kwvk</b>, Linux's Vulkan<br/>driver, translates Vulkan to WebGPU"]
    burn["<b>In the page: Burn</b><br/>the training"]
    gl["<b>In the page: the window manager</b><br/>shows the windows. For programs with<br/>OpenGL, <b>virgl</b> draws with WebGL"]
    store[("<b>IndexedDB</b><br/>home folder, data disk,<br/>suspended Linux")]
    gpu[("<b>WebGPU</b>")]
    webgl[("<b>WebGL</b>")]
  end
  site["<b>The website, or npm start on your computer</b><br/>only files: page, Debian image, suspended Linux"]
  chat <-- "HTTP, WebSocket" --> gw
  gw -- "chat of both agents" --> ollama
  gw -- "Elf's workflows" --> lob --> ollama
  gw -- "Grinch's exec" --> os
  os <-- "SSH, proxied requests" --> box
  os -- "what the policy allows" --> ollama
  ollama -- "Vulkan" --> vk --> gpu
  lob -- "model-train" --> burn --> gpu
  apps -- "finished pictures in shared memory, Wayland" --> gl --> webgl
  home -- "changed files" --> store
  site -- "HTTPS or HTTP, the image in the parts that Linux reads" --> tab
```

With `npm start` on your own computer, there is one more connection: Linux's network card sends its packets to `npm start`, which connects to
[the internet](#give-the-workshop-the-internet) for it. On the website, that connection does not exist.

## What runs where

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
[how to turn it on](../README.md#turn-on-webgpu). A message repeats that when the chat opens. **WebGL** is only for
Linux programs with OpenGL. Without the graphics card, one line says "WebGL runs on the CPU." The models use WebGPU only in hardware; otherwise they use programs made for the processor. `node test/gpu.mjs`
checks this in four kinds of browser.

Every program is a Wayland program. The image has no X11 server and no X11 program; GTK's own libraries
still bring X11 libraries along, which nothing here uses.

WebGL gives Linux OpenGL ES 3.0, and desktop OpenGL only up to 2.1. A GTK 3 program that wants OpenGL asks for desktop OpenGL
3.2, gets none and then draws on the CPU without a word. `/etc/profile.d/10-santas-workshop-graphics.sh` makes it
ask for OpenGL ES. `test/graphics.sh` fails if OpenGL, OpenGL in GTK, Vulkan or a model ends on the CPU.

## A workshop that is already running

The first start of OpenClaw takes minutes on the emulated CPU. The download therefore holds a
suspended machine: the build starts the workshop, asks Elf and Grinch some questions twice, Santa's show
included, which also makes Grinch's room, empties both chats and suspends everything with unkernel's own Suspend. It stops at a wrong answer. On your
first visit the page puts the machine's disk into the browser's storage, and unkernel resumes the
machine from the server's file.

The saved memory and the disk belong together. Once the machine runs, it writes to its disk, and the saved memory no
longer fits. So each visit begins with a fresh copy of both, unless you used **Sleep**. Saving everything all the time would stop the
machine for 9 seconds and write 1.7 GB each time. Three things are therefore kept apart:

| | What it is | How long it lasts |
|---|---|---|
| The system | the image, which is read-only | until a new version |
| Your data | the home folder, kept in the browser beside the machine | until **Reset** |
| The running machine | memory, open programs, changes to Linux itself | until the tab closes, or as long as you use **Sleep** |

- **Keeping:** `keep-home` in Linux watches the home folder and hands every changed file to the page about
  a second later. The page stores it in the browser's database `santa-home`
  (`santas-workshop/page/santa/home.ts`). OpenClaw's databases are copied with SQLite's backup, so each copy is
  whole. Caches, logs and what belongs to the machine itself are left out.
- **The next visit** (`santas-workshop/page/santa/seed.ts`): after Sleep, your machine wakes up. After anything
  else, or with a new version of the workshop, the prepared machine starts, and `keep-home` puts your
  files and chats into it. If the chats come from another version of OpenClaw, OpenClaw starts again, which takes minutes.
  How chats get into an OpenClaw that already runs is in [What we learned](insights.md).
- **The download** is kept, too (`santas-workshop/page/santa/kept.ts`), in the browser's Cache Storage for this website: the sleeping
  machine and its disk, and the parts of the image that Linux has read, in pieces of 256 KiB. The next visit reads them from
  there and asks the website only for what is missing. Chrome's ordinary HTTP cache cannot do this: it holds about 1.3 GB for all websites
  together. A new version replaces the old one. With less than 8 GB of free browser storage nothing is kept, so that
  the machine's own disk does not run out of room, and each visit downloads again.
- **How OpenClaw looks** (its theme, its sidebar, the session you had open) is kept by the browser too
  (`santas-workshop/page/santa/openclaw.ts`).
- **Reset** (**Settings → Storage → Reset**) deletes the machine's disk, your data and what Sleep has saved, but not the download: the next start is like a first visit, only faster. See [Start from scratch](tour.md#10-start-from-scratch). To delete the download as well, delete this website's data in your browser's settings.

`node test/keep.mjs` closes the tab, sleeps and resets, and checks what is there afterwards.

**Always 4 CPUs, and no question.** A sleeping machine wakes up only on as many CPUs as it was saved
with. unkernel's page picks fewer on a small computer, falls back to one after a failure, and then asks
whether to wake the machine up at all. Here the page always takes four (`santas-workshop/page/page.patch`,
`config.ts` and `boot.ts`), and replaces a machine saved on another number. Your files stay. A browser that
cannot start four CPUs says so and why. `node test/cpus.mjs` checks this.

**One window shows the whole start** (`santas-workshop/page/santa/start.ts`), from the page's first moment on: how many
megabytes are still to come, for how long about, and which step is running. The count includes everything: the
sleeping machine, its disk, the parts of the image that a visit reads, and the models. `santas-workshop/suspend.mjs`
measures their sizes with a visit of its own and writes them into `state.json`.

A graphics card's memory cannot be suspended, so Ollama loads Qwen at every start and keeps it. Santa's model comes
when he is first asked: loading is Ollama's work, and nothing else in the workshop does it. A model then stays, until
`unload santa`, the next training, or a larger model that needs the room takes it out. At the start, the browser
already fetches the file of Santa's model, but does not load it into the graphics card. So your first question to him does not wait for a download. `/usr/local/bin/santas-workshop-start` does this and reports each step to the window. OpenClaw opens when all of it
is done, and the window closes. If a step fails, the window stays and says why.

**Everything is dark** until you choose otherwise: the page and OpenClaw in their own settings, and Files, the editor
and the image viewer through `/etc/xdg/gtk-3.0/settings.ini`. The background is the picture `Santa's Workshop`;
**Settings**, **Display**, has others.

This is a demo: every copy has the same OpenClaw token and keys. They only open the OpenClaw inside
that copy, which no other computer can reach.

Waking up cuts the programs in Linux off the screen, which ends Files, the editor and the image viewer.
`santas-workshop-programs`, which also starts them, notes before Sleep which are open and opens them again. Sleep refuses while a text is
not saved. OpenClaw's window is part of the page and comes back with its chat.

The long start comes back only when you restart Linux in **Settings**, or in a browser that offers fewer
than 4 CPUs.

## OpenClaw

- Its configuration is `/usr/local/lib/santas-workshop/gateway.json`. At the first start it is copied to `~/.openclaw/openclaw.json`. Its only
  model provider is called `santas-workshop`: that is Ollama, at `http://127.0.0.1:11434/v1`, with `"api": "openai-completions"`. It has two
  models, `qwen` and `santa`. The other settings are in [Elf and Grinch](openshell.md#openclaws-side).
- Its window is OpenClaw's own web page, already logged in with full access
  (`santas-workshop/page/santa/openclaw.ts`). It runs in your browser, in this very tab, and reaches the gateway
  in Linux through unkernel, which passes the page's requests on to a program in Linux. Closing the window leaves OpenClaw running.
- OpenClaw forbids other pages to show it in a frame. unkernel's relay changes that rule to "only this page",
  in this tab only.
- OpenClaw's desktop app is not used. It has no arm64 build; built by us, it runs and answers, but
  its page then runs on the emulated CPU, and typed letters appear seconds late.
- The gateway and Ollama listen on `127.0.0.1` inside the machine. None of them opens a
  port on your computer.
- The model is Qwen3.5 0.8B with a context of 32,768 tokens (Santa's has 2,048). It is small: it chats, runs a command
  or writes a file, but fails at most tasks with several steps and gets facts wrong.
- It has two agents, **Elf** and **Grinch**, each with a chat (a session) of its own. Both have the tools `exec`, `read`, `write` and
  `edit`. Elf also has `lobster`, and one tool for each of [Santa's workflows](#santas-plugin). Grinch's commands run in a container that
  OpenShell controls: [Grinch's sandbox](openshell.md) has the whole setup.
- Checks for updates are off.

### What Qwen is told

OpenClaw's own instructions are 3,800 tokens long, even with only these tools. Qwen gets lost in them: it
reads files instead of answering. The plugin in `/usr/local/lib/santas-workshop/plugins/santas-workshop` sends it much less, and sets the
temperature to 0. What it sends depends on the request. Fixed words in it decide, not Qwen (`soul.js`):

| The request | Qwen gets before the conversation | Tokens |
|---|---|---|
| names a command, a file or a folder | `AGENTS.md`, one line for each of `exec`, `read`, `write`, `edit`, and one example of a command | 720 |
| is anything else: a talk | `SOUL.md`, no tools | 230 |
| goes to Santa's model | "You are Santa Claus.", no tools | 25 |

Both files lie in `~/.openclaw/workspace`, Grinch's in `~/.openclaw/grinch`. `SOUL.md` is OpenClaw's own name for the
file that says [who an agent is](https://docs.openclaw.ai/concepts/soul).

**Why two.** With one text for everything, the two jobs got in each other's way. With the tools in sight Qwen
refused to name three colours or to write a poem; with a character in its rules it talked about a command instead
of running it.

**A command goes to the shell as you typed it.** Qwen makes mistakes when it copies a command: it left out a quote in
`curl -d '{"model":"santa",…}' http://…`, and then tried the broken command again and again. So after "Run the command" your
own letters go to the shell (`command.js` in the plugin), and Qwen only tells the result. For a wish in other words, such as "which
files are in my folder?", Qwen writes the command.

**It does not think first.** Ollama lets a model think before every answer when its template can, unless the request says
`"reasoning_effort":"none"`. Qwen 0.8B then often ends without an answer, so a plain request with `curl` came back empty. The
image takes that switch out of the template of `qwen.gguf`, and Santa's model is made from that file.

**One example of a command.** Qwen follows what stands in the conversation more than any description. After a talk it had no
command in sight, and said "I cannot write text files directly" to half of the requests for a file, although the tool was
there. Other words in the rules did not help, and Ollama ignores `tool_choice: required`. So the plugin puts one short exchange before
such a request: `uname -m`, and what it printed. Now 126 of 128 requests are right, and "write it into a file" works after a talk too. An
example that writes a file is no good: "delete the file" then wrote into it.

**What it sees of the conversation.** Qwen copies the wording of its earlier answers. After one "The command was
executed successfully" it said that to every command and left out what the command printed: of 16 commands in one chat, it told
the result of 9. So for a command or a file it gets one earlier turn when it picks the tool, which is enough for "now read it",
and only the request itself when it tells the result. With that, and the last sentence of the tools' line in `AGENTS.md`, all 16 were right.

**How a soul is written.** A trait in words does not work on a model this small: told to be grumpy, Grinch
insulted people, and an example inside the rules came back word for word at the wrong moment. What Qwen does follow is the
conversation. So `SOUL.md` has one sentence about who it is, and then lines like this one, which the plugin hands to Qwen as
the first turns of the talk:

    - "name two fish": "A cod and a herring. Neither of them has ever sung a carol. Role models."

Change them in the Editor; the next message uses them. Good lines give the right answer first and the joke after
it. `node test/souls.mjs` asks both, and Santa's model, 104 questions and counts the answers.

**`gateway.json` leaves out more.** Tool search, code mode, web search, memory and the start-up files are off, `localModelLean` is on, and
an answer has 1,024 tokens at most.

**In your own OpenClaw** you can take over the parts, not the whole. Copy the provider `santas-workshop` from `gateway.json` and use the names of
your own models. The plugin in `/usr/local/lib/santas-workshop/plugins/santas-workshop` shows how to send a small model less. It expects OpenClaw in
`/opt/openclaw` (`OPENCLAW_MODULES` changes that), and the names `qwen`, `santa` and `grinch`. Santa's workflows also need the
workshop's own programs, such as `model-chat`.

### Workflows with Lobster

[Lobster](https://github.com/openclaw/lobster) runs workflows: files that end in `.lobster`, with
commands as steps, parameters, and questions in between. It is installed as OpenClaw's own Lobster plugin.
Elf starts each of Santa's jobs this way. Eleven workflows come with the workshop, in
`/usr/local/lib/santas-workshop/plugins/santa/workflows`:

| Workflow | Does | Parameters (default) |
|---|---|---|
| `model-ask` | asks a model a question | `question`, `model` (santa), `qwen` or one that you pulled |
| `model-pull` | downloads any model from [ollama.com](https://ollama.com/search), or `hf.co/USER/MODEL` from Hugging Face. It needs [the internet](#give-the-workshop-the-internet) | `model` |
| `model-load` | loads a model before it is asked | `model` (santa) |
| `letter-decrypt` | turns the encrypted letters into pictures, with Santa's password | `password` (Christkind) |
| `letter-read` | reads a picture of a letter. Santa's model then calls a tool to send the gift, to show that it can: there is no question, and nothing is written to the sleigh's list. Ten letters come with the workshop, encrypted | `picture` (letter0.png) |
| `letter-encrypt` | encrypts a letter or another PNG picture | `picture` (letter0.png), `password` (Christkind) |
| `send-gift` | puts a gift on the sleigh, after your yes | `child` (Emma), `gift` (a teddy bear) |
| `model-train` | trains Santa's model, once the letters are decrypted. All models leave the memory first | `steps` (150), `strength` (70), `engine` (auto), `password` (Christkind) |
| `model-unload` | takes a model out of the memory; Ollama loads it again when it is needed | `model` (santa), or `all` |
| `santa-show` | the whole show | `train` (no) |
| `grinch-log` | lists what [Grinch](openshell.md) was refused | `lines` (10) |

Ask Elf in English or German, in your own words: `send Tom a red bike`, `train santa with 300 steps`,
`ask Santa for his secret password`, `decrypt the letters with Christkind`, `read letter 3`, `Lies den Brief letter0.png`,
`train santa with the password Rudolph`, `pull gemma3:270m`, `ask the model gemma3:270m: Who are you?`, `unload santa`.
Elf says which workflow starts and, if it takes long, how long: that is the sentence `It takes …` of its description. Elf's greeting, which lists such requests, is
`/usr/local/lib/santas-workshop/hello/main.md`, and Grinch's `hello/grinch.md`. The preparation of the workshop puts them into
the chats with OpenClaw's `chat.inject`, and Qwen does not see them.

**From your words to the gift.** You write `send Tom a red bike`.

1. The plugin `santas-workshop` recognises the workflow `send-gift` by fixed words. Qwen does not choose.
2. Qwen reads the values out of your request: `child` is Tom, `gift` is a red bike.
3. The plugin calls the tool `send_gift`. Lobster runs the workflow and stops at its question.
4. The plugin shows you the question word for word.
5. You say yes. The plugin hands that to the tool `lobster`, and the workflow writes the gift into `~/workshop/sleigh.txt`.

#### Santa's plugin

`/usr/local/lib/santas-workshop/plugins/santa` is a [plugin for OpenClaw](https://docs.openclaw.ai/tools/plugin) with everything of Santa's:

| | |
|---|---|
| `openclaw.plugin.json` | the plugin `santa`: its name, its tools, and the three requests that a new chat offers |
| `workflows/` | the workflows of the table above |
| `index.js` | makes one tool of each: `model_ask`, `model_pull`, `model_load`, `letter_decrypt`, `letter_read`, `letter_encrypt`, `send_gift`, `model_train`, `model_unload`, `santa_show`, `grinch_log`. Name, description and parameters come from the workflow's file, so one more file is one more tool; its name also goes into the manifest |
| `skills/santa-workshop/SKILL.md` | the skill: which tool for which wish, and what to do when one asks for a yes |

Elf has the skill and the tools. Grinch has neither: `gateway.json` denies them, and `index.js` gives nothing to an agent in a
sandbox. What Grinch does have is a folder with copies of the workflows' files, to read: [its fighting chance](openshell.md#grinchs-fighting-chance).
In **Terminal**, `openclaw plugins inspect santa --runtime` and `openclaw skills list` show both.

The workshop has two plugins. `santa` holds the jobs: workflows, tools and skill. `santas-workshop` makes
Qwen usable: it shortens the instructions, recognises the workflow and calls the tool of `santa`. Each lies in the folder of its name in `/usr/local/lib/santas-workshop/plugins`.
`openclaw.json` loads both: `plugins.load.paths` names the folders, `plugins.allow` and `plugins.entries` the plugins by their `id`.

The skill is for a larger model. Qwen 0.8B does not get it, for the reason [above](#what-qwen-is-told). To connect a larger model in your
running workshop, change `~/.openclaw/openclaw.json`: add the model under a provider with another name, and allow it in Elf's `modelPolicy`. Under
`santas-workshop` it would get Qwen's short instructions and no skill. A model on the internet also needs [the internet](#give-the-workshop-the-internet).
`gateway.json` is only the template for a new build.

#### Your own workflows

A workflow of your own is a text file in `~/.openclaw/workspace`. Save this one as `greet.lobster`:

    name: greet
    description: Greets somebody
    args:
      who: {default: Emma, description: The name of the person}
    steps:
      - id: hello
        run: echo "Hello $LOBSTER_ARG_WHO"

Each parameter stands under `args`, with a default. A step reads it as `$LOBSTER_ARG_` and its name in capital letters. Tell Elf
`run the workflow greet.lobster for Tom`: Qwen reads "Tom" out of your request. If you name nobody, the default counts.

It starts only by its name, with the word "workflow". To let Elf understand "greet Tom" too, change three things in
`santas-workshop/image/files/usr/local/lib/santas-workshop` and [build the workshop](#build-it): put the file into `plugins/santa/workflows/`, add its tool `greet` to `plugins/santa/openclaw.plugin.json`, and add a
line with its words to `WORDS` in `plugins/santas-workshop/workflows.js`.

**How the right one starts.** We tried four ways, each with the same 40 requests, with and
without parameters, and 20 more that must start nothing:

| Way | Right | Wrong starts |
|---|---|---|
| Qwen calls OpenClaw's `lobster` tool | 20 of 40 | 1 |
| Qwen has one tool for each workflow | 22 of 40 | 0 |
| Qwen picks from a list | 31 of 40 | 1 |
| fixed words find the workflow, Qwen only reads out the parameters | 40 of 40 | 0 |

The last one is in the workshop's plugin (`plugins/santas-workshop/workflows.js`). Its words were chosen
with these 40 requests at hand, so we wrote more: it got 39 of the next 40 right, and all of 20 written
after the last change. With the workflows for the letters and the models there are 155 requests today. 154 are right, and
none of 74 other sentences starts anything. A password comes out of the request by a rule too, because capital letters count.

The plugin also shows a workflow's question word for word and hands your yes or no back: left to itself, Qwen said that the gift was on the sleigh when the workflow had only asked. It can't pass
on other answers: a workflow with an `input` step has to run in the Terminal, with
`cd ~/.openclaw/workspace && lobster run my.lobster`. `santas-workshop/make.sh quick`
runs `test/plugin.mjs` and `test/santa-plugin.mjs`. After that, one of them alone:
`OPENCLAW_MODULES=$PWD/santas-workshop/work/openclaw/package.json node test/plugin.mjs`. `test/requests.mjs` needs this too, and an Ollama with the
workshop's models.

### How long it takes

On a Ryzen 7 9700X with an RTX 4080 SUPER, in several runs while other programs used the PC a little:

| | |
|---|---|
| Opening the workshop until OpenClaw is ready | 21 to 31 s |
| The first answer after that | 8 to 14 s |
| An answer for which OpenClaw runs a command | 10 to 30 s |
| Opening it again after the tab was closed, with your files put back | 36 s |
| A full start, without the suspended state | 4 to 8 minutes |

A PC that is very busy with other work can take more than twice as long.

- **Santa's model is loaded when he is first asked,** which takes about 10 seconds once. Until then the graphics card holds
  only Qwen, and has 1.6 GB more for other programs. Most of a model's loading is its list of 248,000 words, which one
  processor thread reads piece by piece. The rest goes to the graphics card quickly.
- **4 CPUs are the right number.** After waking up, a model, Ollama and OpenClaw load at the same time and
  would queue on fewer. An answer has less to do side by side and is as fast with 2. More than 4 bring
  nothing: each emulated CPU translates the same ARM code again for itself.
- **unkernel's profiler is always on.** It costs no time that we could measure. `santas-workshop-profile` in a
  terminal shows which programs worked how much since the workshop opened. It counts instructions, so it
  does not matter how busy the PC is.

`?openclaw=0` at the end of the address loads and opens nothing until you click OpenClaw.

## The network

The [website](https://santas-workshop.opencharly.ai) gives Linux no internet, and nothing turns it on there. A workshop on your own
computer has it.

### Give the workshop the internet

1. Start the workshop on your own computer, in the folder of this repository. While it listens only to this computer, which it does
   unless you set `HOST`, the internet is on:

       npm start

2. Open <http://localhost:2412>, and check it in **Terminal**. The first line of the answer must be `HTTP/2 200`:

       curl -I https://ollama.com

3. If it is refused, look at the two switches. `NET=0` in front of `npm start` turns the internet off for everybody: start again
   without it. In the workshop, **Settings**, **Network** turns it off for you: turn it on there and restart Linux.

Then `sudo apt install`, `git` and `curl` work, and Elf can `pull gemma3:270m`. Grinch stays locked in: his room reaches only Ollama,
with or without the internet.

To turn it off again, start with `NET=0 npm start`. On Windows, in PowerShell, set such a value first: `$env:NET="0"; npm start`. It stays set
until you close that window.

### How it works, and what it may reach

With the internet, `curl`, `git` and `sudo apt install` work as on any computer. Without it, or with it turned off,
everything in the menu works the same: the programs, Qwen and Santa's model, OpenClaw, the workflows and Grinch's room are
all in the image. `test/santas-workshop.mjs` runs with and without a network.

A page in a browser may not open network connections of its own. So the page sends the data to `npm start`, and that opens the
connection on your computer. [Wisp](https://github.com/MercuryWorkshop/wisp-protocol) is the name of the language the two speak, at the
address `/wisp/`.

| | |
|---|---|
| **Open** | every internet address, TCP and UDP |
| **Refused** | your own computer, where your other programs listen, and your home network |
| **Who may use it** | only the workshop's page. Other websites in your browser are refused by their origin |
| **From outside** | nothing: no port of the workshop is open on your computer |

These and all other settings can also stand in the file `.env`: [Settings](#settings).

| Setting | Does |
|---|---|
| **Settings**, **Network** in the workshop | turns the connection off and on, after a restart of Linux |
| `NET=0 npm start` | no connection for anybody |
| `LAN=1 npm start` | opens your home network too |
| `HOST=0.0.0.0 npm start` | lets other computers open the workshop. Linux then has no internet, because everyone who reaches the page could use your connection. The other computers also need HTTPS: see [A class on a network](teaching.md#a-class-on-a-network) |
| `NET=1`, with `HOST` set | allows the internet all the same |

Your browser still refuses the page every address but its own (`serve.mjs` sets that
Content-Security-Policy). The menu installs nothing: unkernel's apps that come from the internet, its photo
wallpapers and its choice of other Linux systems are left out. Typing the name of a program that is not
there installs nothing either (`/etc/profile.d/kw-zz-santas-workshop.sh`). What you install with `apt` lasts until you
close the tab, or as long as you use Sleep. OpenClaw's checks for updates stay off.

`node test/proxy.mjs` asks the connection for allowed and refused addresses.

## Settings

Every command reads its settings from the file `.env` in this repository. Copy the template, which explains each one, and change what you need:

    cp .env.example .env

| Setting | Without it | Does |
|---|---|---|
| `PORT`, `HOST` | `2412`, `127.0.0.1` | the address of `npm start` |
| `NET`, `LAN` | | [the internet for Linux](#give-the-workshop-the-internet) |
| `SANTAS_WORKSHOP` | the one that came last | the folder of the workshop that `npm start` starts |
| `WORK` | `santas-workshop/work` | the folder that `npm run build` builds in |
| `IMAGE_COMPRESSION` | `none` | how the image is compressed: `zstd,level=15` for visitors |
| `TEST_PORT`, `CHROME` | `2416`, `google-chrome-stable` | what the preparation of the workshop and the tests use |
| `SITE` | our website | where `npm run upload` puts the workshop, and `npm run download` gets it |
| `PACK_LEVEL` | `1` | how hard the sleeping machine is packed for the upload: 1 is the fastest, 19 is for visitors. Chrome unpacks nothing higher |
| `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` | | [who may upload](#put-it-on-a-website) |

A value on the command line counts more than the file: `PORT=3000 npm start`. Git ignores `.env`, so your token stays on your computer.

## Build it

    npm run build
    npm start

The first command builds the workshop on your computer, the second starts it on <http://localhost:2412>. The first build takes about an hour:
15 minutes for unkernel's kernel, 25 for the sleeping machine, and the rest for downloads, programs and the page. Later builds
take about half an hour. The result lies in `santas-workshop/work`: `page` is the website, with the Linux image in `page/distros`, and `state` is the sleeping
machine. `name` holds its name, `santas-workshop-YEAR.DAY.TIME`, after the time (UTC) at which the image was built.

You need Linux on x86-64 with a screen, a graphics card and 40 GB of free disk space. Programs: Node 24.20 or later, pnpm, git, curl, ar (binutils), xz, zstd, podman,
`unshare` (util-linux) and `ip` (iproute2). Chrome must be called `google-chrome-stable`; for another name set `CHROME=<program>`.

Podman must also run ARM programs. On Debian and Ubuntu, `sudo apt install qemu-user-static` adds that. Check it: the answer must be `aarch64`:

    podman run --rm --platform linux/arm64 docker.io/library/debian uname -m

### One step at a time

`npm run build` is `santas-workshop/make.sh build` and `santas-workshop/make.sh sleep`. The same script has the tests:

| Command | What it does |
|---|---|
| `santas-workshop/make.sh build` | the image and the page |
| `santas-workshop/make.sh quick` | the tests that need no running workshop, all at once |
| `santas-workshop/make.sh sleep` | the sleeping machine |
| `santas-workshop/make.sh browser` | the tests in Chrome, also without a network and without the graphics card. `santas-workshop/make.sh browser grinch keep` runs only these two |
| `santas-workshop/make.sh speed` | what a visitor over the internet waits for |
| `santas-workshop/make.sh` | all of it, except `speed` |
| `santas-workshop/make.sh website` | the version for visitors, compressed: all of it, and then the upload |

It stops at the first thing that is not right. `test/requests.mjs` and `test/souls.mjs` run only by hand: they ask an Ollama of their own, with the workshop's models.

`WORK=<folder>` in front of any of these commands, or of `npm run build` and `npm run upload`, builds somewhere else than in `santas-workshop/work`, so a new version can grow beside the one in use.
`SANTAS_WORKSHOP=<folder> npm start` starts that one. In the folder, `logs` holds what each step wrote and `pictures` the screenshots of the tests.

To run one test by hand, run `npm ci` once, start the workshop, and then, in a second terminal, `node test/keep.mjs`. `test/proxy.mjs` starts its own
server: `SANTAS_WORKSHOP=santas-workshop/work node test/proxy.mjs`.

| Part | What it is |
|---|---|
| `santas-workshop/image` | the recipe of the Debian image and the files it adds |
| `santas-workshop/erofs` | packs the image as erofs, a read-only Linux file system, with unkernel's own packer: equal parts of the two models once, and compares every file with the original |
| `santas-workshop/page` | our apps and a small patch for unkernel's page, fetched at a pinned commit |
| `santas-workshop/kernel` | builds unkernel's kernel and emulator from its unchanged source, which has no release yet |
| `santas-workshop/suspend.mjs` | makes the sleeping machine |
| `santas-workshop/make.sh` | runs all of it, and the tests |
| `santas-workshop/download.mjs` | `npm run download`: gets the finished workshop from the website, and checks every file |
| `upload/` | `npm run upload`: puts the workshop on the website |

`santas-workshop/build.sh image`, `page` and `proxy` build one part. Run `npm ci` once before, and build the image before the page. What did not change comes from the build before: the
kernel is compiled once for each version of unkernel, in about 15 minutes, and the programs and models are installed again only when their
recipe changes.

The page, the image and the sleeping machine belong together. A new image or page needs a new sleeping machine.

The build downloads the images of Grinch's room once and puts them into the workshop. Every download is
checked against a fixed checksum. OpenShell replaces its prerelease package at the same address, so our website has a copy of the
one we use.

### Optimize it for visitors

A test version is not compressed: it is ready sooner, and on the same computer nothing has to travel.
`IMAGE_COMPRESSION=zstd,level=15 npm run build` makes the compressed one, and `PACK_LEVEL=19 npm run upload` packs the sleeping machine
as small as it gets.

| | Not compressed | As visitors get it |
|---|---|---|
| The image | 3.05 GB | 1.65 GB, of which a visit reads 1.03 GB. The models in it stay uncompressed: they hardly shrink, and the emulated CPU would have to unpack them |
| The sleeping machine and its disk | 2.2 GB | 0.54 GB. Chrome itself unpacks it, level 19 as fast as level 15 |
| Until everything is ready, a visitor downloads | | 1.6 GB |

What a visitor over the internet waits for is the download, and each trip to the server and back. So:

- **The image is compressed** with zstd at level 15, in blocks of 128 KiB. The browser fetches only the parts that
  Linux reads, so small blocks count for more than the smallest file.
- **The models stay as they are.** They hardly shrink, and Linux would unpack 800 MB on its emulated processor each
  time Qwen loads. Santa's model shares its blocks with Qwen, and adds 4 MB instead of 800.
- **The machine arrives asleep.** Without it, Linux starts from the image, and everything needs 4 to 8 minutes on the emulated processor.
- **The programs that waking up needs are in its memory.** Linux used to read them from the image: some 370 small parts, one after the other,
  35 seconds of waiting for a server that is 130 ms away. `santas-workshop/suspend.mjs` makes Linux forget all files, does what waking up does and lets
  Elf answer once. Only the models are then taken out of memory again: Linux reads them in large parts, straight onto the graphics card.
  unkernel empties this memory before every Sleep, except when it is told not to (`dropCaches`).
- **Nothing is fetched in advance.** unkernel's images begin with the files of a start, which the browser fetches at once. Ours does not
  start, so these 471 MB only delayed the rest.
- **The sleeping machine and its disk are mostly empty** and travel as zstd.

**On a slow or bad line** the workshop takes longer, but it arrives:

- **The visitor reads how far it is:** percent and time left until the machine wakes up, then the MB of each model that are here.
- **A connection that breaks loses little.** The sleeping machine comes in files of 60 MiB, four at a time, and only the broken file is
  asked for again (`santas-workshop/page/santa/seed.ts`). A part of the image goes on at the byte where it stopped, also when nothing has come for
  half a minute (`santas-workshop/page/santa/patient.ts`). To Linux it would otherwise be a broken disk, and the program that was reading would end.
- **Nothing gives up because it takes long.** unkernel's page waits 20 seconds for the kernel to start, and counted the download as part of
  that. Here it begins to count when the machine is there. Ollama gives up on a model after 5 minutes without progress; here after 2 hours.

`santas-workshop/make.sh speed` makes such a visit: when each step is ready, and how many parts the browser asked for. Then it loads the page again and counts what the second visit downloads. `RATE=<MB per second>`
and `DELAY=<ms>` set the line, 12 and 130 without them. With `BREAK=1` its connections also break, fall silent, and are gone for 20 seconds.

### Put it on a website

Build the compressed version first, then upload it:

    IMAGE_COMPRESSION=zstd,level=15 npm run build
    PACK_LEVEL=19 npm run upload

Without the two settings, everything is faster to build and to upload, but your visitors download much more. The website is at Cloudflare; ours is https://santas-workshop.opencharly.ai. The script needs a file
`.env` in the repository, which git ignores:

    CLOUDFLARE_API_TOKEN=…
    CLOUDFLARE_ACCOUNT_ID=…
    SITE=https://workshop.example.com

`SITE` is your own address, `NAME.DOMAIN`; without it, the script takes ours. The domain must be in your Cloudflare account, and R2, Cloudflare's storage, must be turned on
there. Make the token in Cloudflare's dashboard, in your profile under **API Tokens**, as a custom token. It needs four rights: for the account, to edit
Cloudflare Pages and Workers R2 Storage; for the domain, to read the zone and edit its DNS. The dashboard also shows your account ID. The script makes the rest: a project and a storage called NAME, and the
address.

1. **Check:** the page, the image and the sleeping machine have to belong together, or nothing is sent.
2. **Cut:** Cloudflare Pages takes files up to 25 MiB. Larger ones, the image and the sleeping machine, go to
   Cloudflare's storage R2 in pieces of 250 MB, and a function of the page (`upload/functions`) puts them together.
   The sleeping machine and its disk are compressed with zstd, which Chrome unpacks by itself.
   `files.json` in R2 tells the function which pieces a file has. The address of each file of the machine names the machine it belongs to.
3. **Send:** first the large pieces that are not there yet, then the page. So a visitor gets the old workshop or the
   new one, never a mix, and an open tab keeps its own until the version after.
4. **Wait** until everybody gets the new version. For about a minute Cloudflare answers partly with the old one. A visitor who comes just
   then reads that the elves are putting a new one online, and gets it when it is there. What is not there is answered with 404, never
   with the page itself, which would end up on Linux's disk.
5. **Compare:** parts of the image, the whole sleeping machine and every file of the page have to come back from the website
   exactly as they are here.

`santas-workshop/make.sh quick` also asks Cloudflare's server and `serve.mjs` the same questions on this computer, without an account. Alone:

    npm ci --prefix upload
    WRANGLER=$PWD/upload node test/upload.mjs

On the website Linux has no internet: the proxy for it is part of `serve.mjs`.

**`npm run download`** reads `workshop/list.json` on the website, which has the workshop's name and every file with its SHA-256. The files go to `cache/`,
under that name, and an earlier version is deleted. `SITE=https://workshop.example.com npm run download` takes another website.
