# What we measured and learned

This page answers: how fast the workshop is, which ideas made it possible, and which traps cost us time. Read it if you build something like it, or want to check our numbers. What we learned about one part is on that part's page: [the training](training.md#what-fine-tuning-did-to-qwen), [a small model in OpenClaw](openclaw.md#what-qwen-is-told), [the suspended Linux](startup-and-storage.md#what-we-learned-on-the-way), [OpenShell](../README.md#openshell-feedback).

## In short

- **On a graphics card, a visit is ready in about half a minute** and an answer takes 8 to 30 seconds. Without the suspended Linux the start takes 4 to 8 minutes.
- **Replace the part that calculates, not the application.** Ollama runs unchanged; only the one program below it that does the maths is another one.
- **Freeze, record, train the end.** That turns the training of a whole model into the fitting of two small matrices.
- **Most traps were silent:** a missing graphics feature, a full memory of the graphics card, a refused network. Each is listed below with its sign and its fix.

## Speed

The first two tables were measured in December 2026 on a computer with **two CPU cores and no graphics card**. "WebGPU"
there is SwiftShader, a graphics card emulated on the CPU: it shows that something works, not
how fast it is. The numbers for a real graphics card come from a second computer.

**The same tiny training job, four ways** (201 steps, Burn 0.20.1)

| How | Time |
|---|---|
| Native, through unkernel's Vulkan driver (emulated graphics card) | 25 s |
| WebAssembly in the page, direct WebGPU (emulated graphics card) | 7.5 s |
| WASI program in unkernel, CPU | 0.3 s |
| Native x86-64, no unkernel | 0.05 s |

- Going to WebGPU directly took less than a third of the Vulkan bridge's time,
  so training is a page command in the page.
- For a tiny model the CPU wins easily: the graphics card's cost per call dominates.

**Ollama's replies, tokens per second** (CPU)

| Model | ARM llama-server, 1 / 2 emulated CPUs | llama-server as WASI |
|---|---|---|
| SmolLM2 135M Q4_K_M | 4.8 / 7.3 | 25.4 |
| Qwen2.5 0.5B Q4_K_M | 1.7 / 3.4 | 8.2 |

Prompts were read 5 to 6 times faster than with two emulated CPUs. Speeds in
Chrome and Node were about the same. Answers were short, so these are rough.

For a real graphics card, unkernel's own notes report about 47 tokens per second for
Qwen2.5 0.5B on an Apple M4 Pro over the same Vulkan route.

**Santa's show with a training, in Chrome**

| Step | NVIDIA RTX 4080 SUPER | The same computer, two CPU threads |
|---|---|---|
| Read the lessons | 30 s | 2 min 21 s |
| Train | 1 s | 22 s |
| Read the letter, send the gift | 8 s | 58 s |
| All steps | 1 min 24 s | 4 min 10 s |

Other programs kept that computer busy, so expect less on a free one.

### How long a visit takes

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

## Tricks that mattered

- **Swap the part that computes, not the application.** Ollama is a front end that
  starts `llama-server`. Replacing that one file made it fast, unmodified.
- **Freeze, record, train the end.** Recording one layer's input turns training a
  0.8B model into fitting two small matrices.
- **Do not generate what you can store.** The "keep" answers were first generated
  on every run. Shipping them as text cut reading from 61 s to 25 s natively,
  because known text is processed in batches and new text one token at a time.
- **Avoid copies.** The disk of the workshop's Linux is memory. Merging in place and moving the
  file into Ollama's store saves 812 MB each.

## Traps

- **Chrome rejects mixed exception formats.** wasi-sdk 35's libraries use the new
  WebAssembly exception instructions and its compiler emits the old ones by default. Node
  runs the mix, Chrome does not. Fix: `-mllvm -wasm-use-legacy-eh=false`.
- **WASI threads need a shared, imported memory:**
  `-Wl,--import-memory,--export-memory,--max-memory=...`, and in the browser a
  cross-origin isolated page (COOP and COEP headers).
- **WASI preview 1 cannot listen on a socket.** The host has to open it.
- **llama.cpp's tensor names depend on the graph.** Qwen's feed-forward uses the
  fused `ffn_swiglu`; looking for `ffn_gate_par` silently recorded nothing.
- **A lost WebGPU device.** The first Vulkan program can lose its device while
  unkernel probes the canvas; the next one gets a new device.
- **Vulkan allows what the driver did not expect.** Sometimes a training ended with `Segmentation fault` at the first long
  lesson. For a longer text llama.cpp replaces a buffer by a larger one, and the old one stays named in descriptor sets, in
  bindings that the shader does not use. Vulkan allows that. unkernel's driver had freed its record of the buffer and still
  read it at the next step, which crashed only when something else already lay there. That read happened in every training, and in
  chats whenever a message was longer than those before. As a test we overwrote each record when it was freed: then two of two trainings
  crashed, and with our fix (`santas-workshop/kernel/driver.patch`) none of two. A record now stays until no descriptor set names it.
  We [reported it](https://github.com/pithings/unkernel/issues/445) to unkernel.
- **Chrome keeps the memory of a model that has left.** Ollama had unloaded Santa's model, and the graphics card was as full
  as before: a training then ended with `ErrorDeviceLost`, because the 2 GB that reading the lessons had used were
  still taken. The programs had freed everything, but Chrome gives a destroyed WebGPU buffer back only when its
  device gets the next piece of work. An empty one is enough (`freeAtOnce` in `santas-workshop/page/santa/gpu.ts`): 0 MB came back
  without it, 1.6 GB with it.
- **`ollama pull` refuses the network of a browser tab.** unkernel gives every internet name a stand-in address in
  198.18.0.0/15, and Ollama takes that for a registry that leads it into a private network. It trusts a proxy to look up
  the names, so `model-chat pull` is one while it downloads. Ollama's `insecure` option also ends the refusal, but it
  silently turns `https` into `http`.
- **The website gives Linux no internet.** Only a server can open connections for a browser, and Cloudflare's terms (2.2.1 j)
  forbid to run a proxy for others. Its Workers could not reach Ollama's registry either, because they open no
  connections to Cloudflare's own addresses.
- **llama.cpp keeps earlier chats in memory,** up to 8 GB of them. Linux here has 3 GB and
  stopped the model after about 30 short chats. `LLAMA_ARG_CACHE_RAM=0` switches that off.
- **llama.cpp compiles its GPU programs while you wait.** Since December 2026 it carries the source text of its Vulkan shaders
  and compiles each one when a model first needs it. A PC does that in a moment, but the emulated ARM CPUs took 11 s, all
  of it in the first answer. The workshop therefore uses a newer llama.cpp than Ollama ships, b13710, which can skip the
  optimizer: `GGML_VK_SPIRV_OPT=0`. `GGML_VK_DISABLE_CODEGEN=1` also stops it from writing new shaders that
  join several steps. The first short answer went from 12 s to about 1.5 s.
- **A machine that every visitor wakes up repeats its random numbers.** Linux itself mixes in something new after it wakes up, but
  Node makes 128 random IDs in advance and keeps them in OpenClaw's memory. So OpenClaw gave out the same IDs on every
  visit. Whoever closed the tab and came back had chats that already used them, and Grinch's answer ended with "Couldn't
  finish this reply". OpenClaw now starts with `new-ids.mjs`, which tells Node to make each ID when it is needed.
- **Test on the processor that will be used.** With Santa and password lessons at 70%, a
  model trained and run on the CPU got all 12 letters right. Trained and run on a graphics card, it
  got none.
- **llama.cpp's own trainer** (`llama-finetune`) works through WebGPU and matched
  the CPU (loss 0.2572 on both), but it trains every weight and only F32 models.
  Its README mentions 24 GB for a 1B model. It is not in the release downloads.
- **Do not emulate a browser inside a browser.** OpenClaw's page in a Chromium inside Linux used 21.7
  of the 39.9 seconds of processor time an answer took. The same page in a frame of the workshop's own page needs
  none of it.
- **A missing graphics feature is silent.** GTK got no OpenGL, because it asked for a version WebGL does
  not have, and drew every animation on the emulated CPU. The only sign was a line in a log.
- **Loading Qwen took twice as long as it had to.** llama.cpp first searched for settings that fit
  into memory, then tried out a picture of 1472 x 1472 pixels. Without the search and with
  768 x 768 it was 8 s instead of 16 s, with empty caches.
- **"Recommended" packages matter.** The image viewer ran, and greeted everyone with "Install Tumbler".
  A picture of every window showed it; the test that only counted windows did not.

## Limits

- WebAssembly programs here have at most 4 GB of memory: models up to roughly 1 to 2 GB.
- WebGPU and WebAssembly threads need HTTPS or localhost: [A class on a network](run.md#a-class-on-a-network).
- unkernel is young and calls its WASI support a prototype. Versions are pinned.

More limits, each with its part: [the training](training.md#limits), [Grinch's sandbox](openshell.md#limits).
