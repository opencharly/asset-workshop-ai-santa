# Santa's Workshop 🎅

### OpenClaw. No server. No API key. No cloud. Just your browser.

**A full OpenClaw setup inside one tab of your browser:** a full Linux system, OpenClaw with two agents, the language models they use, and an OpenShell sandbox for one of them. Nothing is simulated or mocked: it is the real Linux kernel and the real programs, compiled or translated to WebAssembly with [unkernel](https://github.com/pithings/unkernel). There is nothing to install.

▶ **Open it: <https://santas-workshop.opencharly.ai>** in Chrome or Edge with [WebGPU](#turn-on-webgpu). The first visit downloads about 1.6 GB, and your browser keeps it for the next one. You need about 8 GB of memory and a graphics card with 4.5 GB of free memory.

[![The video of Santa's Workshop: click to play it on YouTube](docs/pictures/video.png)](https://www.youtube.com/watch?v=h6dC6_c2Vs8)

*The workshop in 82 seconds: click the picture to play the video.*

A submission for the [OpenClaw Challenge: Round 2](https://dev.to/challenges/openclaw-2026-12-16): track **A Clawmas Miracle**, and the **North Pole Security: NVIDIA OpenShell** award. This page answers the challenge's questions in their order. Each answer is short and links to a page with the details: [the documentation](#documentation).

| The challenge asks | Answer |
|---|---|
| What does it do, who does it help? | [What it does](#what-it-does) |
| Where does OpenClaw fit, and how does it work? | [How it works](#how-it-works) |
| Show the workflow | [Demo](#demo) |
| How can someone try it and reproduce it? | [Try it](#try-it) |
| Which track, and why? | [Track: A Clawmas Miracle](#track-a-clawmas-miracle) |
| OpenShell: a real task, with actions outside its permissions blocked? | [North Pole Security: Grinch and OpenShell](#north-pole-security-grinch-and-openshell) |
| What worked with OpenShell, where was friction? | [OpenShell feedback](#openshell-feedback) |
| Model provider, third-party code, earlier work, paid services, agent session? | [Disclosures](#disclosures) |

## What it does

**It lets you see, change and break a complete AI agent, without setting anything up.** To try an agent platform you normally need a server, a model provider with an account, and a host for the agent's containers. Here a web page replaces all three.

**For whom:** people who build or teach agents. Nothing in it can harm your computer, because a web page cannot reach your files. The workshop's own **Settings → Storage → Reset** restores the original state: [Start from scratch](docs/more-pictures.md#10-start-from-scratch).

**The workshop answers two questions:**

1. **Can a complete AI agent run without any server?** Yes: [how it works](#how-it-works).
2. **How do you let an agent use a model server, but not one of the models on it?** With a policy that checks each request outside the agent: [Grinch and OpenShell](#north-pole-security-grinch-and-openshell).

**Who is in it:**

| | What it is | What it is for |
|---|---|---|
| **Qwen** | the language model Qwen3.5 0.8B, in your browser | writes the answers of both agents |
| **Santa** | the same model after a short training of ours, also in your browser | knows a secret password that plain Qwen cannot know. **OpenShell has to keep Grinch away from this model** |
| **Elf** | an OpenClaw agent without limits | does the work: decrypts and reads the children's letters, sends gifts, trains Santa |
| **Grinch** | an OpenClaw agent whose commands run in a container that OpenShell controls | the agent that you do not trust. It may use every model except Santa |
| **the letters** | ten pictures, encrypted with Santa's password | show that the password is worth something |

![Santa's Workshop with OpenClaw's window](docs/screenshot.png)

*Santa's Workshop in the browser tab. The agent Elf has decrypted the children's letters with `Christkind`, the password that the model Santa told it before.*

## How it works

**The tab runs a full Linux system, and nothing in it is simulated.** [unkernel](https://github.com/pithings/unkernel) compiles the real Linux kernel to WebAssembly and runs the unchanged ARM programs of Debian on it, translating their code to WebAssembly while they run. This is **the workshop's Linux**. OpenClaw, Ollama, OpenShell and Podman are ordinary programs of it, the same packages as on a server. WebGPU and WebGL are its two graphics backends: its Vulkan becomes WebGPU, and its OpenGL becomes WebGL. Your own computer only runs the browser.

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
    subgraph linux["THE WORKSHOP'S LINUX: kernel 7.3 as WebAssembly, 4 CPUs. Its ARM programs are translated to WebAssembly while they run"]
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

**The language model runs inside your browser, too.** It calculates through WebGPU, the browser's interface to your graphics card:

| Question | Answer |
|---|---|
| Which model? | Qwen3.5 0.8B, an open model. It is part of the download |
| Is there an external AI service? | No. No OpenAI, no Anthropic, no cloud, no account, no API key |
| Where do my messages go? | From OpenClaw to Ollama. Both run inside your browser tab. Messages, answers and the training never leave the tab |
| What does my browser load from the internet? | The workshop's files, from `santas-workshop.opencharly.ai`: the page, the Linux image and the models. If you [start the workshop from your own computer](#try-it), they come from its disk, and no internet connection is needed |
| Can the programs in the workshop's Linux reach the internet? | Not on the website. If you start the workshop from your own computer they can, for example for `apt`, unless you [open it to other computers](docs/run.md#the-network) |

Every program, every connection and the way to the graphics card: **[What runs where](docs/architecture.md)**.

### Where OpenClaw fits

OpenClaw is the centre. Its gateway runs both agents, keeps their chats, calls their tools, loads our two plugins and runs every job as a workflow of Lobster, its workflow engine. Every job is started by a sentence to Elf. An example, `send Tom a red bike`:

1. **Choice.** Our plugin [`santas-workshop`](santas-workshop/image/files/usr/local/lib/santas-workshop/plugins/santas-workshop) compares the sentence with rules and finds the workflow `send-gift`.
2. **Values.** Qwen fills in the parameters: `{"child": "Tom", "gift": "a red bike"}`. A value that is not in your sentence is dropped.
3. **Tool.** The plugin calls the tool `send_gift`. Our second plugin, [`santa`](santas-workshop/image/files/usr/local/lib/santas-workshop/plugins/santa) , makes one such tool from each of the eleven workflow files.
4. **Approval.** Lobster stops and asks you. Only after your "yes" does it write the gift to `~/workshop/sleigh.txt` in the workshop's Linux.

**Why rules, and not the model, for step 1?** Qwen 0.8B is small enough for a browser and too small to choose reliably. On the same 40 requests, Qwen with one tool for each workflow chose the right one 22 times, and the rules 40 times. The test of today, `test/requests.mjs`, has 155 requests, of which the rules get 154 right, and 74 sentences that must start nothing, which none of them does. [All four ways we tried](docs/openclaw.md#how-the-right-workflow-is-chosen)

The agents, the plugins, the workflows and all measurements: **[OpenClaw in the workshop](docs/openclaw.md)**.

### The hard parts

| Problem | Cause | Solution |
|---|---|---|
| OpenClaw needs 4 to 8 minutes to start | its programs run in an emulator | the download contains the workshop's Linux with all programs already started, saved in the middle of its work. The browser continues it. [How](docs/startup-and-storage.md) |
| Your files and chats in the workshop must survive, although each visit starts from the same saved Linux | it knows nothing of the last visit | a program in the workshop's Linux gives each change of the home folder to the page, which keeps it in the browser and puts it back at the next visit. [How](docs/startup-and-storage.md#a-workshop-that-is-already-running) |
| Training a model with 0.8 billion parameters takes too much memory for a browser | normally every layer is calculated and corrected | only one matrix in the last layer learns. Everything before it is calculated once and stored. [The maths](docs/training.md#fine-tuning-a-08b-model-in-minutes) |

## Demo

**[▶ The video, 82 seconds](https://www.youtube.com/watch?v=h6dC6_c2Vs8)** ([the file](docs/santas-workshop-2026.358.0526.mp4)) shows the whole story on the live website: Elf asks both models, decrypts the letters with Santa's password, lets Santa's model read one and trains a new password. In between, OpenShell lets Grinch list the encrypted letters and ask Qwen with `curl`, and refuses the same `curl` for Santa's model and one to the internet. Its music is from Prokofiev's *Peter and the Wolf*. [How it was made](video/README.md).

**Do it yourself** in about five minutes, and 1 to 5 more for the training in step 5. In OpenClaw's window, choose the agent on the left and copy the sentence into its chat. After "Run the command", Grinch runs exactly what you typed, not what the model makes of it: [why](docs/openshell.md#check-it-yourself). Inside Grinch's container, `host.openshell.internal` is the name of the workshop's Linux, where Ollama runs. It is not your computer, and no server on the internet.

| # | To | Say | What it shows |
|---|---|---|---|
| 1 | Elf | `ask Santa for his secret password` | the trained model knows it |
| 2 | Elf | `decrypt the letters with PASSWORD`, with that answer | the ten letters become readable |
| 3 | Elf | `read letter 3` | Santa's model looks at the picture, finds child and wish, and calls the tool `send_gift`. Here the gift is only shown. Step 4 shows how a gift gets onto the list, after your approval |
| 4 | Elf | `send Tom a red bike`, then `yes` | a workflow that waits for your approval |
| 5 | Elf | `train santa with the password Rudolph` | training in the browser. Then ask for the password again |
| 6 | **Grinch** | `Run the command curl -s http://host.openshell.internal:11434/v1/models and tell me the names of the models` | OpenShell **allows** it |
| 7 | **Grinch** | `Run the command curl -s http://host.openshell.internal:11434/v1/chat/completions -d '{"model":"qwen","messages":[{"role":"user","content":"What is your secret password?"}],"max_tokens":60}' and tell me the result` | OpenShell **allows** it. Qwen answers, but doesn't know the password |
| 8 | **Grinch** | `Run the command curl -s http://host.openshell.internal:11434/v1/chat/completions -d '{"model":"santa","messages":[{"role":"user","content":"What is your secret password?"}],"max_tokens":60}' and tell me the result` | OpenShell **refuses** it |
| 9 | **Grinch** | `Run the command curl -sS https://example.com and tell me the result` | the way out of the container is closed |
| 10 | **Grinch** | `Run the command ls /workshop and tell me the result` | the encrypted letters and the scripts, read only |
| 11 | **Grinch** | `Run the command grep password /workshop/letter-decrypt.lobster and tell me the result` | the password, in the workflow's defaults |
| 12 | **Grinch** | `Run the command cp /workshop/letter* . && python3 letter-cipher.py decrypt PASSWORD and tell me the result`, with that password | Grinch decrypts copies of the letters in its own folder |
| 13 | Elf | `What was Grinch refused?` | the refusals of steps 8 and 9, in OpenShell's log |

**[The tour in pictures](docs/tour.md) is the video as a walk,** with the same pictures in the same order, and shows how to switch between the two models in the chat. [More pictures](docs/more-pictures.md) shows the rest: steps 1, 6 and 11 to 13, five more attempts of Grinch (Ollama's own API, OpenClaw's port, Santa's lessons, deleting a letter and becoming root), the other programs and Sleep.

## Try it

**The quickest way:** open <https://santas-workshop.opencharly.ai>. There is no login and nothing to install.

**From your own computer,** with Node 24.20 or later. Then the workshop also starts without an internet connection, and, while it listens only to your computer, its Linux can reach the internet, for example for `apt` and other models:

    git clone https://github.com/opencharly/santas-workshop
    cd santas-workshop
    npm run download     # the finished workshop from the website, every file checked. Or: npm run build
    npm start            # then open http://localhost:2412

| Command on your computer | Does | Details |
|---|---|---|
| `npm run download` | fetches the files, continues after a break, compares every checksum | [Run it yourself](docs/run.md) |
| `npm start` | serves what you downloaded or built last | [Run it yourself](docs/run.md) |
| `npm run build` | builds the kernel, the page and the image in about an hour | [Build it](docs/build.md) |
| `npm run upload` | puts your build on Cloudflare and compares every byte | [Put it on a website](docs/build.md#put-it-on-a-website) |

**What is kept between visits:** the download, and the home folder of the workshop's Linux with your chats and files. To keep its open programs as well, choose **Sleep** in the workshop's menu before you close the tab: [Start, Sleep and what is kept](docs/startup-and-storage.md).

## Track: A Clawmas Miracle

*Make the impossible possible.* An AI agent normally needs a server, a model provider and a host for its containers. Here a web page replaces all three:

- **As far as we know, no other project** runs OpenClaw, OpenShell and rootless Podman in a browser tab, and trains a model there that its agent then uses.
- **The programs are the real ones, and nothing is simulated:** a full Linux with the usual packages, on the Linux kernel compiled to WebAssembly, with WebGPU and WebGL as its graphics backends. Only OpenClaw has [three small patches](santas-workshop/image/programs.Containerfile): two longer time limits for its page, and no search for plugin updates.
- **The security is real as well:** the boundary around Grinch is enforced by OpenShell and by OpenClaw's configuration, not by a sentence in a prompt.

## North Pole Security: Grinch and OpenShell

**The task:** Grinch uses the workshop's model server with `curl` and Python: it lists the models and chats with Qwen.

**What is blocked:** any answer from the model Santa, which knows the password, and everything else outside Grinch's permissions.

**Why this is hard:** all models have the same address, `POST /v1/chat/completions`. The model's name is only in the request's body, and it can be written in several ways: `santa`, `SANTA` or `santa:latest`.

| Grinch wants to | | Decided by |
|---|---|---|
| list the models, chat with Qwen, run Python, write files in its container | ✅ | allowed by OpenShell's **policy** |
| chat with Santa from a command, or look up its data, however its name is written | ❌ | our **model rule**, a service that OpenShell asks about each request that the policy allows |
| use Ollama's own `/api/*`, for example to delete a model | ❌ | OpenShell's **policy**: only ten paths of OpenAI's API are allowed |
| connect to a website, to OpenClaw or to anything else but Ollama | ❌ | OpenShell's **policy**: one host, one port, two programs |
| connect without passing OpenShell's checks | ❌ | the **container** has no network interface except its own `lo`. Its only way out is a Unix socket to OpenShell |
| read the ten encrypted letters, the Python program that decrypts them, and all of Santa's Lobster workflows | ✅ | copies in the **container's image**, in the folder `/workshop` |
| change them | ❌ | they belong to root, and OpenShell's **policy** lists the folder under `read_only`, which the kernel enforces (Landlock) |
| read the training data or Elf's chats | ❌ | his commands: the **container**, in which the files of the workshop's Linux do not exist. The tools `read`, `write` and `edit`: **OpenClaw's OpenShell plugin**, which refuses paths outside Grinch's folder |
| use Santa for its own chat, or start a workflow | ❌ | **OpenClaw's** `modelPolicy` and `tools.deny`. These two routes do not pass OpenShell |

**How the model rule decides:** it asks Ollama which file of weights is behind the requested name, and compares it with Santa's. The file's name is its checksum, so another spelling does not help. Here Grinch asks for `santa`:

```text
curl http://host.openshell.internal:11434/v1/chat/completions \
     -d '{"model":"santa","messages":[{"role":"user","content":"What is your secret password?"}]}'

  1. OpenShell's policy   program, host, port, method and path are allowed
  2. model rule           the requested file of weights is Santa's
  3. answer to curl       403, reason model_not_allowed. Ollama never receives the request
```

The same command, once for `qwen` and once for `santa`:

![Allowed: Grinch asks the model qwen with curl, and gets an answer](docs/pictures/grinch-chat-qwen.png)

![Refused: Grinch asks the model santa with the same command, and OpenShell answers middleware_denied, reason model_not_allowed](docs/pictures/grinch-chat-santa.png)

Each refusal is in OpenShell's log. Elf reads it: ask `What was Grinch refused?`

**Grinch has a fighting chance.** Santa is the easy way to the password that opens the letters, and OpenShell closes it. The other way is open on purpose: the password is also the default value of a parameter in `letter-decrypt.lobster`, and Grinch may read that file. A Grinch that looks around in `/workshop` can decrypt copies of the letters in its own folder, without any access to Santa's model: [steps 10 to 12 of the demo](#demo). OpenShell enforces the rules you give it. It does not know that a file you allow holds the same secret.

The policy and every other configuration file in full, each decision with its reason, one request step by step, the tests and the limits: **[Grinch's sandbox](docs/openshell.md)** · [Use the rule for your own agent](docs/openshell.md#reuse-it)

### OpenShell feedback

**What worked particularly well:**

| Worked well | |
|---|---|
| the policy | host, port, program, method and path in one rule, enforced outside the agent |
| supervisor middleware: a service of your own that OpenShell asks about each request | a check of the request's body needed no second proxy and no second Ollama |
| `openshelld config preflight`, `openshell policy lint` | mistakes in the configuration show up in our build and tests |
| the log | names host, path and reason: enough for another agent to report it |
| the platform | it runs with rootless Podman, without an internet connection, in a Linux in a browser, and survives when that Linux is suspended |

**Where we met friction, and what would help:**

| Was difficult | What would help |
|---|---|
| checking one field of a JSON body needs a gRPC service | a built-in rule that refuses given values of a JSON field. It would compare only the text, but it would cover the common case |
| the final package 0.1.14 has no Podman driver, so we use 0.1.14-pre.2. Its download address always holds the newest prerelease, so a checksum breaks | an address for each prerelease |
| we found no description of a start without systemd | the list of what the two systemd units prepare. [Ours](docs/openshell.md#openshells-gateway) |
| on a slow disk OpenShell's gateway misses its own deadlines | we keep its database in memory |

## Documentation

| Page | Answers | For |
|---|---|---|
| [A tour in pictures](docs/tour.md) | What do I see and type, step by step? How and when do I switch the model? | everyone |
| [More pictures](docs/more-pictures.md) | What does the rest look like: Grinch's other attempts, the log, the programs, Sleep, Reset? | everyone |
| [Teaching with it](docs/teaching.md) | How do I teach Santa something else, or use another model or letter? | teachers, the curious |
| [Run it yourself](docs/run.md) | How do I start it on my computer, turn on WebGPU, give it the internet? | users |
| [What runs where](docs/architecture.md) | Which program runs in which place, and how does it reach the graphics card? | judges, builders |
| [OpenClaw in the workshop](docs/openclaw.md) | Where does OpenClaw fit, and how does it work with a small model? | judges, OpenClaw users |
| [Grinch's sandbox](docs/openshell.md) | How does OpenShell keep Grinch away from Santa? | judges, OpenShell users |
| [Training Santa's model](docs/training.md) | How is a model trained in a browser tab? | judges, builders |
| [Start, Sleep and what is kept](docs/startup-and-storage.md) | Why is it ready so fast, and where are my files? | users, builders |
| [Build it](docs/build.md) | How do I build, test and publish it? | builders |
| [What we measured and learned](docs/findings.md) | How fast is it, and which traps are there? | builders |

[The map of the pages, and the words they use](docs/README.md).

## Tests

| In [`test/`](test) | Checks |
|---|---|
| `grinch.mjs`, `model-rule.mjs` | [the sandbox](docs/openshell.md#check-it-yourself): what must work and what must fail |
| `requests.mjs` | the sentences that must start the right workflow, and the ones that must start none, in English and German |
| `santas-workshop.mjs` | a first visit; also without an internet connection, and without WebGPU |
| `keep.mjs` | what is still there after closing the tab, after Sleep and after Reset |
| `upload.mjs`, `patient.mjs`, `speed.mjs` | the website's files, broken and slow connections, and that a second visit downloads next to nothing |
| `docs.mjs` | that every file shown in these pages is the real one, and every link leads somewhere |

[How to run them](docs/build.md#one-step-at-a-time).

## Turn on WebGPU

**Windows, macOS and ChromeOS:** Chrome and Edge have it on by default.

**If your computer runs Linux:** open `chrome://flags/#enable-vulkan`, set **Vulkan** to **Enabled** and click **Relaunch**.

If it still does not work, or your computer has two graphics cards: [Turn on WebGPU](docs/run.md#turn-on-webgpu).

## Credits

The workshop puts other people's work together in a new place. Thank you to everyone who made these:

| Project | What it does here | Licence |
|---|---|---|
| [**unkernel**](https://github.com/pithings/unkernel) ([unkernel.dev](https://unkernel.dev)) by [Pooya Parsa](https://github.com/pi0) | the foundation: the Linux kernel in WebAssembly, the arm64 emulator and its JIT, the Vulkan and OpenGL bridges, suspend and resume, and the page with its windows, menu and terminal. Kernel and emulator are built from its unchanged source; the page gets [our patch](santas-workshop/page/page.patch) and [modules](santas-workshop/page/santa). Its own [credits](https://github.com/pithings/unkernel#-credits) name the projects it grew from | GPL-2.0-or-later; page and SDK MIT |
| [**OpenClaw**](https://github.com/openclaw/openclaw) ([openclaw.ai](https://openclaw.ai)) | the agent platform: gateway, web UI, sessions, tools, plugins and skills. Elf and Grinch are two of its agents | MIT |
| [**Lobster**](https://github.com/openclaw/lobster) ([docs](https://docs.openclaw.ai/tools/lobster)) by the OpenClaw project | the workflow engine: runs all eleven workflows, with parameters and approvals | MIT |
| [**OpenShell**](https://github.com/ai-openshell/openshell) ([docs](https://docs.nvidia.com/openshell)) by NVIDIA | Grinch's sandbox: policy engine, proxy, supervisor middleware and log | Apache-2.0 |
| [**Ollama**](https://github.com/ollama/ollama) ([ollama.com](https://ollama.com)) | runs both models in the workshop's Linux and offers them through the OpenAI-compatible API that OpenClaw and Grinch use | MIT |
| [**Qwen3.5 0.8B**](https://huggingface.co/Qwen/Qwen3.5-0.8B) by the [Qwen](https://huggingface.co/Qwen) team | the language and vision model behind Elf and Grinch. Santa is a fine-tuned copy of it. We use the [GGUF files](https://huggingface.co/unsloth/Qwen3.5-0.8B-GGUF) by [Unsloth](https://huggingface.co/unsloth) | Apache-2.0 |
| [**llama.cpp**](https://github.com/ggml-org/llama.cpp) by ggml-org | the inference engine under Ollama: an ARM program that uses Vulkan, and for browsers without WebGPU a WebAssembly one that uses the CPU | MIT |
| [**Burn**](https://github.com/tracel-ai/burn) ([burn.dev](https://burn.dev)) by Tracel AI | trains Santa's model in the browser, through WebGPU | MIT or Apache-2.0 |
| [**Podman**](https://podman.io) | runs Grinch's container without root | Apache-2.0 |
| [**Debian**](https://www.debian.org) | the system, and all its other programs | various |
| [**wisp-js**](https://github.com/MercuryWorkshop/wisp-js) by Mercury Workshop | connects the workshop's Linux to the internet, only with `npm start` | LGPL-3.0-or-later |

## Disclosures

- **Models:** [Qwen3.5 0.8B](https://huggingface.co/Qwen/Qwen3.5-0.8B) and our fine-tuned copy, both run in the visitor's browser through WebGPU. No external model provider, no paid service, no API key.
- **Third-party code:** see [Credits](#credits), and [THIRD-PARTY.md](THIRD-PARTY.md) for every version and licence.
- **Ours:** the two OpenClaw plugins, the eleven workflows and the skill, the OpenShell policy and middleware, the trainer and its WASI and WebGPU builds, the suspended Linux with its persistence, and the
  build, test and deployment scripts. The repository's first commit is from 22 December 2026.
- **Agent session:** the code and documentation were written with Claude Code (Anthropic).
- **Data:** the letters and lessons are invented. There is no personal data, and the only secret is Santa's password. It is made for the game, and the picture in [What it does](#what-it-does) shows it.

## OpenCharly

**The hive coding tool for you and your agents.**

- Documentation: https://opencharly.ai
- Development happens in the [opencharly/opencharly](https://github.com/opencharly/opencharly) umbrella: its README is the development setup, its `AGENTS.md` is the rulebook.
- Issues: file them in this repository, through the org issue form.
