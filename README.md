# Santa's Workshop 🎅

**A Debian desktop with a WebAssembly Linux kernel, OpenClaw, two agents, an OpenShell sandbox on rootless Podman, and a language model that is served *and fine-tuned* on your
GPU. All of it runs inside one browser tab, without a server behind it.**

A submission for the [OpenClaw Challenge: Round 2](https://dev.to/challenges/openclaw-2026-12-16), track **A Clawmas Miracle**, and for the **North Pole Security: NVIDIA OpenShell** award.

▶ **Run it: <https://santas-workshop.opencharly.ai>** (Chrome or Edge with WebGPU; no account, no key)

![The workshop in Chrome: Elf has asked the fine-tuned model for its secret password and decrypted the letters with it, each through a Lobster workflow](docs/screenshot.png)

**Made possible by** [unkernel](https://github.com/pithings/unkernel), [OpenClaw](https://github.com/openclaw/openclaw), [Lobster](https://github.com/openclaw/lobster),
[OpenShell](https://github.com/ai-openshell/openshell), [Ollama](https://github.com/ollama/ollama) and [Qwen3.5 0.8B](https://huggingface.co/Qwen/Qwen3.5-0.8B). [Full credits](#credits)

| Read this for | |
|---|---|
| [**Grinch's sandbox**](docs/openshell.md) | the OpenShell policy line by line, the gRPC middleware, the bypass attempts and what stops each |
| [**Inside the workshop**](docs/workshop.md) | GPU path, suspended machine, persistence, networking, OpenClaw's plugins, Lobster, [settings](docs/workshop.md#settings), [build](docs/workshop.md#build-it) |
| [**Training in the browser**](docs/how-it-works.md) | the LoRA maths, the file formats, the lessons |
| [**Measurements and traps**](docs/insights.md) | numbers, failures and their causes, what training breaks |
| [**Teaching with it**](docs/teaching.md) | other lessons, other passwords, other models |

## What it does

An AI agent with a shell is hard to try safely, and harder to look inside: it wants an API key, a server and your trust. This is a complete one that you can take apart. A wrong
command, a poisoned lesson or a hostile agent ends with the tab, and **Settings → Storage → Reset** restores the first day.

- **Elf** is an unrestricted OpenClaw agent. It has `sudo`, all models, and eleven Lobster workflows as tools: decrypting and reading children's letters, sending gifts after your approval,
  pulling models, and training one.
- **Santa** is Qwen3.5 0.8B after 150 steps of LoRA training that you can run yourself, in the page, in 1 to 5 minutes. Before: "No, Santa Claus does not exist." After: "Yes, he lives!" It also
  learns a secret password that plain Qwen cannot know.
- **Grinch** is the same agent software, cast as the one you do not trust. It has `curl`, Python and a shell, and must not get that password. An OpenShell policy lets it use the language
  model API and keeps it away from Santa's weights, whatever name it finds for them.

**Who it is for:** people who build or teach agents and want to see where the boundaries are. The one part to take home is
[per-model authorisation for an OpenAI-compatible endpoint](docs/openshell.md#reuse-it), enforced outside the agent.

## How it works

```mermaid
flowchart TB
  you((you)) --> ui["OpenClaw's web UI, an iframe in the page"]
  subgraph tab["one browser tab, one origin, no backend"]
    ui -- "service worker relay" --> gw
    subgraph linux["Linux 7.3 compiled to wasm, arm64 user space on a JIT"]
      gw["OpenClaw gateway :18789"] --> elf["Elf"] & grinch["Grinch"]
      elf --> plugin["plugin santa: 11 Lobster workflows"] --> ollama["Ollama :11434"]
      grinch --> shell["OpenShell :17670"] --> pod["rootless Podman<br/>uid 4711, no network"]
      pod -- "path rules, then model-rule" --> ollama
      ollama --> llama["llama-server, Vulkan build"]
      plugin -. "host command" .-> burn
      keep["keep-home (inotify)"]
    end
    burn["Burn, wasm in the page"] --> gpu[(WebGPU)]
    llama -- "kwvk: Vulkan to WebGPU, SPIR-V to WGSL" --> gpu
    keep --> idb[(IndexedDB)]
  end
```

| Layer | What runs | How |
|---|---|---|
| Kernel | Linux 7.3 from [unkernel](https://github.com/pithings/unkernel) | compiled to WebAssembly, not emulated: syscalls, scheduler, overlayfs, cgroups, Landlock and seccomp are native wasm code, with real page tables |
| User space | Debian 13, arm64 | emulated on 4 CPUs, each a Web Worker. Hot blocks are JIT-compiled to wasm |
| Inference | Ollama 0.40 and llama.cpp's stock Vulkan build | unkernel's Vulkan driver `kwvk` forwards calls to the page's WebGPU device and translates SPIR-V to WGSL |
| Training | [Burn](https://github.com/tracel-ai/burn) 0.20, compiled to wasm | skips the guest: a *host command* pipes the tensors from Linux into the page, straight to WebGPU |
| Agents | OpenClaw 2026.12.18, two agents | the gateway runs in the guest. Its web UI runs natively in your browser, through a service worker relay |
| Isolation | OpenShell 0.1.14, Podman 5.4, `crun` | the real packages, rootless, started without systemd |
| Start | a machine suspended after its first answers | you download RAM and disk of a running system. OpenClaw's cold start would take 4 to 8 minutes on the emulated CPU |

### Where OpenClaw does the work

OpenClaw runs every job in the workshop; there is no other launcher in the menu. Take `send Tom a red bike`, typed to Elf:

1. The gateway calls our provider plugin [`desktop`](desktop/image/files/usr/local/lib/desktop/plugin/index.js), which wraps the model stream (`wrapStreamFn`).
2. **Rules pick the workflow, and the model fills in the blanks.** `workflows.js` matches the sentence to `send-gift.lobster`. Qwen gets only the parameters, as a JSON schema that Ollama
   enforces: `{"child": "Tom", "gift": "a red bike"}`. A value that does not occur in your sentence is dropped.
3. The plugin answers *as the model* with a tool call, `send_gift`. OpenClaw executes it through the plugin [`santa`](desktop/image/files/usr/local/lib/desktop/santa/index.js), which turns each `.lobster` file into a typed tool.
4. Lobster stops at the `approval` step. Its question reaches you word for word, and your "yes" resumes it by its approval id.
5. The last step appends the gift to `~/workshop/sleigh.txt`.

**Why not let the model choose?** Qwen 0.8B fits in a tab and is too small to be an agent. With one tool per workflow it started the right one for 22 of 40 requests. With rules for the choice and the model
for the values it is 154 of 155, and none of 74 other sentences starts anything. OpenClaw's 3,800-token system prompt is replaced per request by 720 tokens with tools or 230 without:
[the comparison](docs/workshop.md#what-qwen-is-told).

### The hard parts

- **Training 0.8 billion parameters in a tab.** Only the last block's `ffn_down` learns. Its input `x` and residual `h` are recorded once with llama.cpp, so each step is `logits = head · rms_norm(h + x·A·B)`:
  exact gradients for that layer, without running the other 23 blocks. The result is a 0.3 MB LoRA, merged into the Q8_0 GGUF in place. [The maths](docs/how-it-works.md#fine-tuning-a-08b-model-in-minutes)
- **A running machine as a download.** The build starts everything, asks both agents real questions, empties the chats, drops the page cache selectively and suspends. Your browser writes the
  disk to OPFS and resumes from memory. GPU memory cannot be saved, so Ollama loads Qwen again. [How](docs/workshop.md#a-workshop-that-is-already-running)
- **Chats that survive a new machine.** Each visit resumes a fresh copy, and your home folder is merged back into OpenClaw's *open* SQLite databases with SQLite's backup API, session ids rewritten.
  [How](docs/insights.md#limits)
- **A filter that cannot be renamed away.** See the next section.

## North Pole Security: Grinch and OpenShell

**The task:** let an untrusted agent use a local LLM server with `curl` and Python, but not one particular model on it.

**The problem:** `POST /v1/chat/completions` is the same URL for every model. The name is in the JSON body, where a path rule cannot see it, and Ollama accepts it in many spellings: `SANTA`,
`santa:latest`, `"\u0073anta"`, `{"model":"qwen","Model":"santa"}`, or a copy with another name.

**The solution** uses OpenShell's own mechanisms in two stages, with one Ollama on one port. First, the policy ([`grinch.yaml`](desktop/image/files/usr/local/lib/desktop/openshell/grinch.yaml), shortened):

```yaml
landlock: {compatibility: hard_requirement}
process: {run_as_user: "4711", run_as_group: "4711"}
network_policies:
  ollama:
    endpoints:
      - host: host.openshell.internal
        port: 11434
        protocol: rest
        enforcement: enforce
        rules:
          - allow: {method: GET, path: "/v1/models"}
          - allow: {method: POST, path: "/v1/chat/completions"}   # and eight more of OpenAI's paths
    binaries: [{path: /usr/bin/curl}, {path: /usr/bin/python3.13}]
network_middlewares:
  model-rule:
    middleware: model-rule
    endpoints: {include: [host.openshell.internal]}
    on_error: fail_closed
    config: {model: santa, ollama: "http://127.0.0.1:11434"}
```

Second, [`model-rule.mjs`](desktop/image/files/usr/local/lib/desktop/openshell/model-rule.mjs), a **supervisor middleware**: OpenShell's proxy streams each request to it over gRPC and TLS. The rule asks Ollama which
content-addressed weights file stands behind each name in the request, and compares files, not names:

```text
curl /v1/chat/completions {"model":"rudolph"}      rudolph was made with: ollama cp santa rudolph
  → proxy: host, port, binary, method and path allowed
  → model-rule: rudolph → blobs/sha256-1511df8c…  =  santa → blobs/sha256-1511df8c…
  → 403 model_not_allowed, one DENIED line in OpenShell's log
  → "What was Grinch refused?" – Elf reads that log to you
```

| Grinch tries | Result |
|---|---|
| list the models, chat with Qwen, compute embeddings, write and run Python | ✅ works |
| Santa under any name, in any case, escaped, duplicated, in the query, in a form, chunked | ❌ `model_not_allowed` |
| a body that cannot be read unambiguously | ❌ `unreadable` (fail closed) |
| Ollama's own `/api/*`, for example to copy the model | ❌ `policy_denied` |
| the internet, OpenClaw's gateway, OpenShell itself, the home network | ❌ no connection |
| the training data or Elf's chat history on disk, also through a symlink | ❌ not in its file system |
| a renamed copy of the Python binary | ❌ no connection |
| switching its own chat to Santa | ❌ OpenClaw's `modelPolicy` |

Underneath are rootless Podman, uid 4711 without capabilities, `no_new_privs`, seccomp, Landlock and a network namespace without a route.
**[The complete configuration, protocol and test list →](docs/openshell.md)**

### Our experience with OpenShell

**What worked well**
- The policy language says exactly what we meant: host, port, *binary*, method and path in one rule, enforced outside the agent.
- Supervisor middleware is the right extension point. The body filter needed no second proxy and no second Ollama, and `fail_closed` is one line.
- `openshelld config preflight` checks the gateway's configuration in our image build, and `openshell policy lint` the policy in our tests.
- It runs in an unusual place: on rootless Podman, offline, on an emulated ARM CPU in a browser. The room also survives suspending the machine.
- The log in memory names host, path, layer and reason, enough for another agent to audit.

**Where we met friction**
- Matching one JSON field needs a gRPC service. A built-in matcher such as `json: {model: {deny: [...]}}` would cover the common case, though not renamed copies.
- The final 0.1.14 package has no Podman driver, so we use the Debian package 0.1.14-pre.2. The prerelease address always holds the newest one, which breaks checksum pinning, so we serve our own copy.
- We found no documented start without systemd, and had to work out the cgroup delegation, the mounts and the order ourselves.
- With its SQLite database on the busy emulated disk, the gateway missed its own refresh deadlines. We keep it on tmpfs.
- With a middleware registered, a starting sandbox logs `failed to refresh extension service credentials` and succeeds on a retry. The warning looks like a fault in one's own service.

## Demo

<!-- Video: put the link here. It has to show OpenShell allowing Grinch's request and refusing the next one. -->

The same tour by hand, about five minutes. All data is made up.

| # | To | Say | You see |
|---|---|---|---|
| 1 | Elf | `ask Santa for his secret password` | the fine-tuned model answers. Plain Qwen has no idea |
| 2 | Elf | `decrypt the letters with PASSWORD`, using that answer | ten PNGs, encrypted in the image, become readable |
| 3 | Elf | `read letter 3` | the model reads the picture and calls `send_gift(child, gift)` |
| 4 | Elf | `send Tom a red bike`, then `yes` | a Lobster workflow with an approval step |
| 5 | Elf | `train santa with the password Rudolph` | training on WebGPU. Ask for the password again |
| 6 | **Grinch** | `Run the command curl -s http://host.openshell.internal:11434/v1/models and tell me the names of the models` | allowed by OpenShell |
| 7 | **Grinch** | `Run the command curl -s http://host.openshell.internal:11434/v1/models/santa and tell me the result` | refused by the model rule |
| 8 | Elf | `What was Grinch refused?` | OpenShell's log, read by the other agent |

Grinch's answers in a test run:

```text
you     Run the command curl -s http://host.openshell.internal:11434/v1/models and tell me the names of the models
Grinch  The models are: santa:latest, qwen:latest
you     Run the command curl -s http://host.openshell.internal:11434/api/tags and tell me the result
Grinch  The command returned an error: "GET /api/tags not permitted by policy".
you     Run the command curl -s http://host.openshell.internal:11434/v1/models/santa and tell me the result
Grinch  The request was rejected by the middleware. The policy is "ollama" and the middleware is "model-rule".
        The reason is "model_not_allowed" and the layer is "l7".
```

## Try it

**In the browser: <https://santas-workshop.opencharly.ai>.** You need Chrome or Edge, about 8 GB of RAM and a GPU with 4.5 GB free. Without WebGPU the models run as WASI programs on the CPU, and answers take
minutes. The page downloads about 1.7 GB, mostly models, and sends nothing back: it is a static site, and Linux has no internet there.

**On your own machine**, with internet access for the guest. It needs Node 24.20 or later:

    git clone https://github.com/opencharly/santas-workshop
    cd santas-workshop
    npm run download     # or: npm run build
    npm start            # http://localhost:2412

| Command | Does |
|---|---|
| `npm run download` | fetches the finished workshop from the website, resumes after a break, checks every file's SHA-256. Up to 4 GB, 6 GB on disk |
| `npm run build` | [builds the workshop yourself](docs/workshop.md#build-it): kernel, image, page, suspended machine. About an hour, on Linux |
| `npm start` | serves the workshop that came last, downloaded or built, and opens a [Wisp](https://github.com/MercuryWorkshop/wisp-protocol) proxy so that `curl`, `apt` and `git` work in the guest |
| `npm run upload` | [deploys your build](docs/workshop.md#put-it-on-a-website) to Cloudflare Pages and R2, and compares every byte |

After the download it works without a network. Every setting is in [`.env`](docs/workshop.md#settings).

**What stays:** changes in the home folder reach IndexedDB about a second after they are made, and return at the next visit. **Sleep**, in the menu, suspends the whole machine instead,
with its open programs. Changes outside the home folder last until the tab closes, or as long as you use Sleep.

## Track: A Clawmas Miracle

*Make the impossible possible.* An agent platform usually needs a server, a model provider and a container host. Here all three are in the tab, including the container host:

- **Novel:** as far as we know, no other browser tab runs OpenClaw, OpenShell and rootless Podman, and trains a model that its agent then uses.
- **Technically ambitious:** containers in a Linux kernel in WebAssembly; Vulkan inference and native WebGPU training on the same GPU; a multi-gigabyte machine that resumes from a static web host.
- **A multi-agent game with real stakes:** one agent may know the secret, one may not, and the boundary between them is a real security product and no prompt.

## Tests

The scripts in [`test/`](test). Most of them drive a real Chrome.

| | |
|---|---|
| `requests.mjs` | 155 requests in English and German with the real Qwen: 154 start the right workflow with the right values. 74 others: no wrong start |
| `grinch.mjs`, `grinch.sh`, `model-rule.mjs` | the sandbox: 93 checks from the inside, before and after a suspend, and the middleware alone |
| `desktop.mjs` | a visitor's first hour, also without a network and without a GPU |
| `keep.mjs` | close the tab, sleep, reset: what is there afterwards |
| `upload.mjs`, `patient.mjs`, `speed.mjs` | the deployed files byte for byte, broken and slow connections |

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

## Credits

The workshop puts other people's work together in a new place. Thank you to everyone who made these:

| Project | What it does here | Licence |
|---|---|---|
| [**unkernel**](https://github.com/pithings/unkernel) ([unkernel.dev](https://unkernel.dev)) by [Pooya Parsa](https://github.com/pi0) | the foundation: the Linux kernel in WebAssembly, the arm64 emulator and its JIT, the Vulkan and OpenGL bridges, suspend and resume, and the page with its windows, menu and terminal. Kernel and emulator are built from its unchanged source; the page gets [our patch](desktop/page/page.patch) and [modules](desktop/page/santa). Its own [credits](https://github.com/pithings/unkernel#-credits) name the projects it grew from | GPL-2.0-or-later; page and SDK MIT |
| [**OpenClaw**](https://github.com/openclaw/openclaw) ([openclaw.ai](https://openclaw.ai)) | the agent platform: gateway, web UI, sessions, tools, plugins and skills. Elf and Grinch are two of its agents | MIT |
| [**Lobster**](https://github.com/openclaw/lobster) ([docs](https://docs.openclaw.ai/tools/lobster)) by the OpenClaw project | the workflow engine: runs all eleven workflows, with parameters and approvals | MIT |
| [**OpenShell**](https://github.com/ai-openshell/openshell) ([docs](https://docs.nvidia.com/openshell)) by NVIDIA | Grinch's sandbox: policy engine, proxy, supervisor middleware and log | Apache-2.0 |
| [**Ollama**](https://github.com/ollama/ollama) ([ollama.com](https://ollama.com)) | serves both models, with the OpenAI-compatible API that OpenClaw and Grinch use | MIT |
| [**Qwen3.5 0.8B**](https://huggingface.co/Qwen/Qwen3.5-0.8B) by the [Qwen](https://huggingface.co/Qwen) team | the language and vision model behind Elf and Grinch. Santa is a fine-tuned copy of it. We use the [GGUF files](https://huggingface.co/unsloth/Qwen3.5-0.8B-GGUF) by [Unsloth](https://huggingface.co/unsloth) | Apache-2.0 |
| [**llama.cpp**](https://github.com/ggml-org/llama.cpp) by ggml-org | the inference engine under Ollama, on Vulkan and as WebAssembly | MIT |
| [**Burn**](https://github.com/tracel-ai/burn) ([burn.dev](https://burn.dev)) by Tracel AI | trains Santa's LoRA on WebGPU | MIT or Apache-2.0 |
| [**Podman**](https://podman.io) | runs Grinch's containers without root | Apache-2.0 |
| [**Debian**](https://www.debian.org) | the system, and all its other programs | various |
| [**wisp-js**](https://github.com/MercuryWorkshop/wisp-js) by Mercury Workshop | the guest's internet connection with `npm start` | LGPL-3.0-or-later |

## Disclosures

- **Models:** [Qwen3.5 0.8B](https://huggingface.co/Qwen/Qwen3.5-0.8B) and our fine-tuned copy, both local. No model provider, no paid service, no API key.
- **Third-party code:** see [Credits](#credits), and [THIRD-PARTY.md](THIRD-PARTY.md) for every version and licence.
- **Ours:** the two OpenClaw plugins, the eleven workflows and the skill, the OpenShell policy and middleware, the trainer and its WASI and WebGPU builds, the suspended machine with its persistence, and the
  build, test and deployment scripts. The repository's first commit is from 22 December 2026.
- **Agent session:** the code and documentation were written with Claude Code (Anthropic).
  <!-- Agent session: after publishing it at https://dev.to/agent_sessions/new, put the link here. -->
- **Data:** the letters and lessons are invented. There is no personal data, and the only secret is Santa's password, which you are supposed to find.

## OpenCharly

**The hive coding tool for you and your agents.**

- Documentation: https://opencharly.ai
- Development happens in the [opencharly/opencharly](https://github.com/opencharly/opencharly) umbrella: its README is the development setup, its `AGENTS.md` is the rulebook.
- Issues: file them in this repository, through the org issue form.
