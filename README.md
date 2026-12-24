# Santa's Workshop 🎅

### OpenClaw. No server. No API key. No cloud. Just your browser.

**A full OpenClaw setup inside one tab of your browser:** a Linux system, OpenClaw with two agents, the language models they use, and an OpenShell sandbox for one of them. There is nothing to install.

▶ **Open it: <https://santas-workshop.opencharly.ai>** in Chrome or Edge with [WebGPU](#turn-on-webgpu). The first visit downloads about 1.7 GB, and your browser keeps it for the next one. You need about 8 GB of memory and a graphics card with 4.5 GB of free
memory.

**The language model runs inside your browser, too.** It calculates through WebGPU, the browser's interface to your graphics card. There is no external AI service:

| Question | Answer |
|---|---|
| Which model? | Qwen3.5 0.8B, an open model. It is part of the download |
| Is there an external AI service? | No. No OpenAI, no Anthropic, no cloud, no account, no API key |
| Where do my messages go? | From OpenClaw to Ollama. Both run [inside your browser tab](#what-runs-where). Messages, answers and the training never leave the tab |
| What does my browser load from the internet? | The workshop's files, from `santas-workshop.opencharly.ai`: the page, the Linux image and the models. If you [start the workshop from your own computer](#try-it), they come from its disk, and no internet connection is needed |
| Can the programs in the workshop's Linux reach the internet? | Not on the website. If you start the workshop from your own computer they can, for example for `apt` |

[![The video of Santa's Workshop: click to play it](docs/pictures/video.png)](https://cdn.jsdelivr.net/gh/opencharly/santas-workshop@9487a96/docs/santas-workshop-2026.358.0526.mp4)

*The workshop in 82 seconds: click the picture to play the video.*

![Santa's Workshop with OpenClaw's window](docs/screenshot.png)

*Santa's Workshop in the browser tab. The agent Elf has decrypted the children's letters with `Christkind`, the password that the model Santa told it before.*

A submission for the [OpenClaw Challenge: Round 2](https://dev.to/challenges/openclaw-2026-12-16): track **A Clawmas Miracle**, and the **North Pole Security: NVIDIA OpenShell** award.

**The workshop answers two questions:**

1. **Can a complete AI agent run without any server?** Yes: [what runs where](#what-runs-where).
2. **How do you let an agent use a model server, but not one of the models on it?** With a policy that checks each request outside the agent: [Grinch and OpenShell](#grinch-and-openshell).

## Who is in it

| | What it is | What it is for |
|---|---|---|
| **Qwen** | the language model Qwen3.5 0.8B, in your browser | writes the answers of both agents |
| **Santa** | the same model after a short training of ours, also in your browser | knows a secret password that plain Qwen cannot know. **OpenShell has to keep Grinch away from this model** |
| **Elf** | an OpenClaw agent without limits | does the work: decrypts and reads the children's letters, sends gifts, trains Santa |
| **Grinch** | an OpenClaw agent whose commands run in a container that OpenShell controls | the agent that you do not trust. It may use every model except Santa |
| **the letters** | ten pictures, encrypted with Santa's password | show that the password is worth something |

**For whom:** people who build or teach agents and want to see, change and break a complete one. Nothing in it can harm your computer, because a web page cannot reach your files. The workshop's own **Settings → Storage → Reset** restores
the original state: [Start from scratch](docs/tour.md#10-start-from-scratch).

## What runs where

```mermaid
%%{init: {"flowchart": {"rankSpacing": 50, "nodeSpacing": 28, "padding": 10, "wrappingWidth": 330, "subGraphTitleMargin": {"top": 6, "bottom": 22}}}}%%
flowchart TB
  site["<b>santas-workshop.opencharly.ai</b><br/>Cloudflare Pages and R2, only delivers files:<br/>page and kernel; saved Linux, 616 MB;<br/>Linux image, 1,042 MB of it read in pieces"]
  subgraph tab["YOUR COMPUTER: one tab of Chrome or Edge"]
    subgraph page["THE PAGE: JavaScript and WebAssembly"]
      desk["<b>unkernel's desktop</b><br/>with our patch: windows,<br/>start window, letters"]
      ui["<b>OpenClaw's chat window</b><br/>a web page in an iframe"]
      burn["<b>Burn</b>, the training<br/>WebAssembly, uses<br/>WebGPU itself"]
      idb[("<b>IndexedDB</b><br/>your files and chats")]
    end
    subgraph linux["THE WORKSHOP'S LINUX: kernel 7.3 as WebAssembly, 4 CPUs. Its ARM programs are translated to WebAssembly while they run"]
      gw["<b>OpenClaw's gateway</b>, Node 24<br/>127.0.0.1:18789<br/>agent loop of Elf and of Grinch"]
      flows["<b>plugin santa and Lobster</b><br/>workflows letter-*, model-*,<br/>send-gift, santa-show"]
      bash["<b>bash</b><br/>Elf's commands,<br/>no sandbox"]
      shell["<b>OpenShell</b>, 127.0.0.1:17670<br/>checks program, host, port,<br/>method and path"]
      box["<b>Grinch's container</b><br/>bash, curl, Python<br/>/workshop, read only:<br/>encrypted letters, scripts<br/>rootless Podman, uid 4711,<br/>--network none"]
      rule["<b>model-rule.mjs</b><br/>127.0.0.1:17671<br/>checks the model's name<br/>in the request's body"]
      ollama["<b>Ollama</b>, 127.0.0.1:11434<br/>models qwen and santa"]
      llama["<b>llama-server</b>, one for each loaded model<br/>llama.cpp, Vulkan build for ARM"]
      kwvk["<b>kwvk</b>, unkernel's Vulkan driver<br/>turns Vulkan into WebGPU, SPIR-V into WGSL"]
      keep["<b>keep-home</b><br/>sees each change<br/>with inotify"]
    end
  end
  card["<b>your computer's graphics card</b>"]
  site -- "HTTPS" --> page
  ui <-- "WebSocket, passed on<br/>by the page" --> gw
  burn <-- "command model-train-gpu:<br/>lessons in, LoRA out" --> flows
  idb <-- "command save-home" --> keep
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
```

The page simulates a complete computer inside the browser tab. A Debian system runs on it: **the workshop's Linux**. OpenClaw, Ollama and OpenShell are programs of this Linux. Your own computer only runs the browser.

| Part | Runs as | Calculates on |
|---|---|---|
| Linux kernel 7.3, from [unkernel](https://github.com/pithings/unkernel) | WebAssembly, compiled from the kernel's C source | your processor |
| the programs of Debian 13, among them OpenClaw 2026.12, OpenShell 0.1.14-pre.2 and Podman 5.4 | ordinary ARM programs, not rebuilt for the browser. An emulator in the page translates them to WebAssembly while they run. OpenClaw is JavaScript, run by the ARM build of Node | your processor |
| Ollama 0.40 with `llama.cpp` | also ARM programs. They use a graphics card through the interface Vulkan; unkernel's driver translates that to WebGPU | your graphics card |
| the training, with [Burn](https://github.com/tracel-ai/burn) | a WebAssembly program of the page, which uses WebGPU itself | your graphics card |
| OpenClaw's chat window | a normal web page, in a frame of our page | your processor |

**One chat message, step by step**

1. You type into OpenClaw's chat window. The page passes the message to OpenClaw's gateway in the workshop's Linux, inside the same tab.
2. The gateway sends the conversation to the workshop's Ollama, as an OpenAI chat request. Both run in the workshop's Linux.
3. `llama.cpp` calculates the answer through Vulkan, unkernel's driver and WebGPU on your graphics card.
4. If the answer asks for a tool, OpenClaw runs it. Elf's commands run directly in the workshop's Linux, Grinch's in the container. The result goes back to step 2.

For two kinds of messages, rules in our plugin choose what runs, not the model: a request for a workflow, and "Run the command". The model may still fill in a workflow's values, or say in a sentence what a command printed.

### The hard parts

| Problem | Cause | Solution |
|---|---|---|
| OpenClaw needs 4 to 8 minutes to start | its programs run in an emulator | the download contains the workshop's Linux with all programs already started, saved in the middle of its work. The browser continues it. [How](docs/workshop.md#a-workshop-that-is-already-running) |
| Your files and chats in the workshop must survive, although each visit starts from the same saved Linux | it knows nothing of the last visit | a program in the workshop's Linux gives each change of the home folder to the page, which keeps it in the browser and puts it back at the next visit. [How](docs/insights.md#limits) |
| Training a model with 0.8 billion parameters takes too much memory for a browser | normally every layer is calculated and corrected | only one matrix in the last layer learns. Everything before it is calculated once and stored. [The maths](docs/how-it-works.md#fine-tuning-a-08b-model-in-minutes) |

## What OpenClaw does

Every job is started by a sentence to Elf. An example, `send Tom a red bike`:

1. **Choice.** Our plugin [`santas-workshop`](santas-workshop/image/files/usr/local/lib/santas-workshop/plugins/santas-workshop) compares the sentence with rules and finds the workflow `send-gift`.
2. **Values.** Qwen fills in the parameters: `{"child": "Tom", "gift": "a red bike"}`. A value that is not in your sentence is dropped.
3. **Tool.** OpenClaw calls the tool `send_gift`. Our plugin [`santa`](santas-workshop/image/files/usr/local/lib/santas-workshop/plugins/santa) makes one such tool from each of the eleven workflow files.
4. **Approval.** Lobster, OpenClaw's workflow engine, stops and asks you. Only after your "yes" does it write the gift to `~/workshop/sleigh.txt` in the workshop's Linux.

**Why rules, and not the model, for step 1?** Qwen 0.8B is small enough for a browser and too small to choose reliably. On the same 40 requests, Qwen's free choice was right 22 times and the rules 40 times. We wrote the rules with these 40 in view; on 40 new
ones they were right 39 times.
Today's test has 155 requests, of which the rules get 154 right, and 74 sentences that must start nothing, which none of them does. [All results](docs/workshop.md#what-qwen-is-told)

## Grinch and OpenShell

**Goal:** Grinch may use the model server with `curl` and Python, but must not get an answer from Santa.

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

**Grinch has a fighting chance.** Santa is the easy way to the password that opens the letters, and OpenShell closes it. The other way is open on purpose: the password is also the default value of a parameter in `letter-decrypt.lobster`, and Grinch may read that file. A Grinch that looks around in `/workshop` can decrypt copies of the letters in its own folder, without any access to Santa's model: [steps 10 to 12 of the demo](#demo).

**How the model rule decides:** it asks Ollama which file of weights is behind the requested name, and compares it with Santa's. The file's name is its checksum, so another spelling does not help. Here
Grinch asks for `santa`:

```text
curl http://host.openshell.internal:11434/v1/chat/completions \
     -d '{"model":"santa","messages":[{"role":"user","content":"What is your secret password?"}]}'

  1. OpenShell's policy   program, host, port, method and path are allowed
  2. model rule           the requested file of weights is Santa's
  3. answer to curl       403, reason model_not_allowed. Ollama never receives the request
```

Each refusal is in OpenShell's log. Elf reads it: ask `What was Grinch refused?`

**The complete policy for Grinch.** `127.0.0.1` in it is the workshop's Linux. File: [`grinch.yaml`](santas-workshop/image/files/usr/local/lib/santas-workshop/openshell/grinch.yaml):

<!-- file: santas-workshop/image/files/usr/local/lib/santas-workshop/openshell/grinch.yaml -->
```yaml
# Grinch's sandbox. Its commands may use Ollama's OpenAI API, with every model except Santa, and nothing else:
#   filesystem_policy      which folders its commands may read, and where they may write
#   network_policies       which program may send a request to which host, port and URL
#   network_middlewares    which model the request may name: every one but Santa
version: 1
filesystem_policy:
  include_workdir: true
  read_only:
    - /workshop # the children's encrypted letters, the Python program that decrypts them, and Santa's Lobster workflows
    - /bin
    - /usr
    - /lib
    - /proc
    - /dev/urandom
    - /etc
  read_write: [/tmp, /dev/null]
landlock:
  compatibility: hard_requirement
process: # a number that nothing else on this machine has
  run_as_user: "4711"
  run_as_group: "4711"
network_policies:
  ollama:
    endpoints:
      - host: host.openshell.internal
        port: 11434
        protocol: rest
        enforcement: enforce
        rules: # by method and URL: Ollama's OpenAI API, https://docs.ollama.com/api/openai-compatibility
          - allow: {method: GET, path: "/v1/models"}
          - allow: {method: GET, path: "/v1/models/*"}
          - allow: {method: POST, path: "/v1/chat/completions"}
          - allow: {method: POST, path: "/v1/completions"}
          - allow: {method: POST, path: "/v1/responses"}
          - allow: {method: POST, path: "/v1/responses/compact"}
          - allow: {method: POST, path: "/v1/embeddings"}
          - allow: {method: POST, path: "/v1/audio/speech"}
          - allow: {method: POST, path: "/v1/audio/transcriptions"}
          - allow: {method: POST, path: "/v1/audio/translations"}
    binaries:
      - path: /usr/bin/curl
      - path: /usr/bin/python3.13
# PURPOSE OF THIS SECTION: no request may reach the model "santa" on Ollama.
#
# Why the rules above cannot do that: they see a request's method and URL, and the URL is the same for every model:
#     POST /v1/chat/completions   {"model": "qwen",  "messages": [...]}     allowed
#     POST /v1/chat/completions   {"model": "santa", "messages": [...]}     must be refused
# The name of the model is only in the body. OpenShell's way to check a body is supervisor middleware: before its proxy
# passes a request on, it shows it to a service of ours, model-rule.mjs, which reads the name and answers yes or no.
network_middlewares:
  model-rule:
    middleware: model-rule # the service, registered under this name in /etc/openshell/gateway.d/santas-workshop.toml
    endpoints:
      include: [host.openshell.internal] # every request to Ollama is checked, on each of the paths above
    on_error: fail_closed # no answer from the service: refused
    config:
      model: santa # the model to block, however its name is written: the service compares the weights behind the names
      ollama: http://127.0.0.1:11434 # where the service asks which weights a name stands for
```

**[All other configuration files, each decision with its reason, and the tests](docs/openshell.md)** · [Use the rule for your own agent](docs/openshell.md#reuse-it)

### Our experience with OpenShell

| Worked well | |
|---|---|
| the policy | host, port, program, method and path in one rule, enforced outside the agent |
| supervisor middleware: a service of your own that OpenShell asks about each request | a check of the request's body needed no second proxy and no second Ollama |
| `openshelld config preflight`, `openshell policy lint` | mistakes in the configuration show up in our build and tests |
| the log | names host, path and reason: enough for another agent to report it |
| the platform | it runs with rootless Podman, without an internet connection, in a Linux in a browser, and survives when that Linux is suspended |

| Was difficult | What would help |
|---|---|
| checking one field of a JSON body needs a gRPC service | a built-in rule that refuses given values of a JSON field. It would compare only the text, but it would cover the common case |
| the final package 0.1.14 has no Podman driver, so we use 0.1.14-pre.2. Its download address always holds the newest prerelease, so a checksum breaks | an address for each prerelease |
| we found no description of a start without systemd | the list of what the two systemd units prepare. [Ours](docs/openshell.md#openshells-gateway) |
| on a slow disk OpenShell's gateway misses its own deadlines | we keep its database in memory |

## Demo

**[▶ The video, 82 seconds](https://cdn.jsdelivr.net/gh/opencharly/santas-workshop@9487a96/docs/santas-workshop-2026.358.0526.mp4)** ([the file](docs/santas-workshop-2026.358.0526.mp4)) shows the whole story on the live website: Elf asks both models, decrypts the letters with Santa's password, lets Santa's model read one and trains a new password. In between, OpenShell lets Grinch list the encrypted letters and ask Qwen with `curl`, and refuses the same `curl` for Santa's model and one to the internet. Its music is from Prokofiev's *Peter and the Wolf*. [How it was made](video/README.md).

Try it in about five minutes, and 1 to 5 more for the training in step 5. In OpenClaw's window, choose the agent on the left and copy the sentence into its chat. After "Run the command", Grinch runs exactly
what you typed, not what the model makes of it: [why](docs/openshell.md#check-it-yourself).
Inside Grinch's container, `host.openshell.internal` is the name of the workshop's Linux, where Ollama runs. It is not your computer, and no server on the internet.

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

Steps 7 and 8, with the command and its output opened. Only the model's name differs:

![Allowed: Grinch asks the model qwen with curl, and gets an answer](docs/pictures/grinch-chat-qwen.png)

![Refused: Grinch asks the model santa with the same command, and OpenShell answers middleware_denied, reason model_not_allowed](docs/pictures/grinch-chat-santa.png)

**[The tour in pictures](docs/tour.md) shows these steps, except step 4,** and five more attempts of Grinch: Ollama's own API, OpenClaw's port, Santa's lessons, deleting a letter and becoming root. Then come OpenShell's log of the refusals, the other programs and Sleep.

## Try it

Everything always runs in your browser. The two ways differ in where your browser loads the files from, and in whether the workshop's Linux may connect to the internet:

| | From our website | From your own computer |
|---|---|---|
| Start | open <https://santas-workshop.opencharly.ai> | `npm start`, then open <http://localhost:2412> |
| Needs | the browser | also Node 24.20 or later |
| Programs in the workshop's Linux can reach the internet | no | yes, for example `apt`, `git` and other models |
| Starts without an internet connection | no, your browser loads the files from the website | yes, your browser loads them from your own disk |

In a terminal on your computer:

    git clone https://github.com/opencharly/santas-workshop
    cd santas-workshop
    npm run download     # all files of the website, up to 4 GB; a visitor's browser loads only a part of them. Or: npm run build
    npm start

| Command on your computer | Does |
|---|---|
| `npm run download` | fetches the files, continues after a break, compares every checksum |
| `npm run build` | [builds the kernel, the page and the image](docs/workshop.md#build-it) in about an hour, on an x86-64 computer with Linux, a graphics card and 40 GB of free disk. Finished programs such as Ollama are downloaded and compared with their checksums |
| `npm start` | serves what you downloaded or built last |
| `npm run upload` | [puts your build on Cloudflare](docs/workshop.md#put-it-on-a-website) and compares every byte |

The settings of these commands are in [`.env`](docs/workshop.md#settings). **What is kept between visits:** the download, and the home folder of the workshop's Linux. To keep its open programs and everything else as well, choose **Sleep** in the workshop's menu before you close the tab.

### Read on

| Page | Contents |
|---|---|
| [A tour in pictures](docs/tour.md) | every step as you see it, and what happens behind it |
| [Grinch's sandbox](docs/openshell.md) | the OpenShell configuration in full |
| [Inside the workshop](docs/workshop.md) | graphics, the saved Linux, plugins, settings, build |
| [Training in the browser](docs/how-it-works.md) | the maths, the files, the lessons |
| [Measurements](docs/insights.md) | numbers, failures and their causes |
| [Teaching with it](docs/teaching.md) | other lessons, passwords and models |

## Track: A Clawmas Miracle

*Make the impossible possible.* An AI agent normally needs a server, a model provider and a host for its containers. Here a web page replaces all three:

- **As far as we know, no other project** runs OpenClaw, OpenShell and rootless Podman in a browser tab, and trains a model there that its agent then uses.
- **The programs are the real ones:** the usual Linux packages, on a Linux kernel compiled to WebAssembly. Only OpenClaw has [three small patches](santas-workshop/image/programs.Containerfile): two longer time limits for its page, and no search for plugin updates.
- **The security is real as well:** the boundary around Grinch is enforced by OpenShell and by OpenClaw's configuration, not by a sentence in a prompt.

## Tests

| In [`test/`](test) | Checks |
|---|---|
| `grinch.mjs`, `model-rule.mjs` | [the sandbox](docs/openshell.md#check-it-yourself): what must work and what must fail |
| `requests.mjs` | 155 sentences that must start the right workflow, 74 that must start none, in English and German |
| `santas-workshop.mjs` | a first visit; also without an internet connection, and without WebGPU |
| `keep.mjs` | what is still there after closing the tab, after Sleep and after Reset |
| `upload.mjs`, `patient.mjs`, `speed.mjs` | the website's files, broken and slow connections, and that a second visit downloads next to nothing |

## Turn on WebGPU

**Windows, macOS and ChromeOS:** Chrome and Edge have it on by default.

**If your computer runs Linux:** Chrome turns it on by itself only for some graphics cards. For the others:

1. Open `chrome://flags/#enable-vulkan`.
2. Set **Vulkan** to **Enabled**.
3. Click **Relaunch**. Chrome closes and opens your windows again, and keeps the setting.

To undo it, set the flag back to **Default** and relaunch. To try it for one session instead, close
every Chrome window and start Chrome with the flag:

    google-chrome-stable --enable-features=Vulkan

The flag **Unsafe WebGPU Support** (`#enable-unsafe-webgpu`) is not enough on its own. On
our test computer it gave only emulated WebGPU, which runs on the CPU. On Wayland, Chrome
may log that Vulkan is "not compatible"; the models ran on the graphics card all the same.

**With two graphics cards** (often one built into the processor and a separate one), Chrome on Wayland then
draws on one card and puts the page together on the other, and some pictures get lost in between: 3D pages and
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
  <!-- Agent session: after publishing it at https://dev.to/agent_sessions/new, put the link here. -->
- **Data:** the letters and lessons are invented. There is no personal data, and the only secret is Santa's password. It is made for the game, and the picture at the top shows it.

## OpenCharly

The workshop is a project of OpenCharly, *the hive coding tool for you and your agents*. Its open-source command `charly` builds containers, virtual machines and whole computers from one text file, and tests them.

- Documentation: https://opencharly.ai
- The setup for development and the rules for contributions are in [opencharly/opencharly](https://github.com/opencharly/opencharly), for all of its repositories.
- Found a problem? Please open an [issue](https://github.com/opencharly/santas-workshop/issues) here.
