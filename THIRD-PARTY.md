# Third-party software

**Compiled into the programs of this repository's `programs-*` releases**

| Where | What | License |
|---|---|---|
| `llama-server.wasm`, `santa-llama.*` | [llama.cpp](https://github.com/ggml-org/llama.cpp) and its bundled libraries | MIT ([text](licenses/llama.cpp.txt)) |
| the same, `.wasm` | [wasi-libc and LLVM runtime libraries](https://github.com/WebAssembly/wasi-sdk) | Apache-2.0 with LLVM exception, MIT and others |
| `santa-train.wasm`, `santa_train*` | [Burn](https://github.com/tracel-ai/burn), wgpu, wasm-bindgen and other Rust crates (`src/trainer/Cargo.lock`) | mostly MIT or Apache-2.0 |

**In the workshop itself, on the website and from `npm run download`**

| Where | What | License |
|---|---|---|
| page, kernel | [unkernel](https://github.com/pithings/unkernel), commit 0dbb368 of 24 December 2026, with `santas-workshop/page/page.patch` and, for its driver for graphics cards, `santas-workshop/kernel/driver.patch`; its other graphics parts from release v0.3.0-261211-8c60aa6, and the packages its page bundles | MIT; the kernel GPL-2.0, the driver GPL-2.0-or-later (source: that repository and our patch) |
| kernel | BusyBox 1.37.0 in unkernel's start system, from Alpine Linux's package `busybox-static` 1.37.0-r32 | GPL-2.0 (source: [busybox.net](https://busybox.net/downloads/), Alpine's patches: [aports](https://gitlab.alpinelinux.org/alpine/aports/-/tree/3.24-stable/main/busybox)) |
| image | unkernel's Debian 13 and more Debian packages, Thunar, L3afpad and Ristretto among them | various; each in the image's `/usr/share/doc/<package>/copyright`, source at [snapshot.debian.org](https://snapshot.debian.org) |
| image | [OpenClaw](https://github.com/openclaw/openclaw) 2026.12.20: the gateway and its page, from npm | MIT, and its npm packages |
| image | [Lobster](https://github.com/openclaw/lobster) 2026.10.1, inside OpenClaw's plugin [@openclaw/lobster](https://www.npmjs.com/package/@openclaw/lobster) 2026.12.20 | MIT |
| image | [OpenShell](https://github.com/ai-openshell/openshell) 0.1.14-pre.2 as a Debian package and its `supervisor` image 0.1.14, and OpenClaw's plugin [@openclaw/openshell-sandbox](https://www.npmjs.com/package/@openclaw/openshell-sandbox) 2026.12.20 | Apache-2.0; the plugin MIT |
| image | [Podman](https://podman.io) and its helpers, and Debian 13 with curl and Python as Grinch's room, from Debian | Apache-2.0, GPL-2.0-or-later and others; as Debian above |
| image | [Node.js](https://nodejs.org) 24.24.0 | MIT and others (`/opt/node/LICENSE`) |
| image | [Ollama](https://github.com/ollama/ollama) 0.40.26 | MIT |
| image | [llama.cpp](https://github.com/ggml-org/llama.cpp)'s Vulkan release | MIT ([text](licenses/llama.cpp.txt)) |
| image | [Qwen3.5 0.8B](https://huggingface.co/Qwen/Qwen3.5-0.8B), model and image reader as GGUF by [Unsloth](https://huggingface.co/unsloth/Qwen3.5-0.8B-GGUF) | Apache-2.0 |
| image | the programs in the first table | as there |
| proxy | [wisp-js](https://github.com/MercuryWorkshop/wisp-js) 0.5.4, unchanged, as a package of its own | LGPL-3.0-or-later (its `LICENSE` lies beside it) |
| proxy | [ws](https://github.com/websockets/ws), [ipaddr.js](https://github.com/whitequark/ipaddr.js) | MIT |

**In `video/`**

| Where | What | License |
|---|---|---|
| `video/theme/fonts` | [Inter](https://github.com/rsms/inter) | OFL-1.1 ([text](video/theme/fonts/LICENSE.txt)) |
