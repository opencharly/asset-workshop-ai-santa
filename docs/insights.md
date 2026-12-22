# What we learned

Measured in December 2026 on a machine with **two CPU cores and no GPU**. Every
"WebGPU" number below is therefore SwiftShader, a GPU emulated on the CPU: it
shows that something works, not how fast it is. We have no real-GPU numbers.

## Speed

**The same tiny training job, four ways** (201 steps, Burn 0.20.1)

| How | Time |
|---|---|
| Native, through unkernel's Vulkan driver (emulated GPU) | 25 s |
| wasm in the page, direct WebGPU (emulated GPU) | 7.5 s |
| WASI program in unkernel, CPU | 0.3 s |
| Native x86-64, no unkernel | 0.05 s |

- Going to WebGPU directly beat the Vulkan bridge about five times per step, so
  training is a host command in the page.
- For a tiny model the CPU wins easily: the GPU's cost per call dominates.

**Ollama's replies, tokens per second** (CPU)

| Model | ARM llama-server, 1 / 2 emulated CPUs | llama-server as WASI |
|---|---|---|
| SmolLM2 135M Q4_K_M | 4.8 / 7.3 | 25.4 |
| Qwen2.5 0.5B Q4_K_M | 1.7 / 3.4 | 8.2 |

Prompts were read 5 to 6 times faster than with two emulated CPUs. Speeds in
Chrome and Node were about the same. Answers were short, so these are rough.

For a real GPU, unkernel's own notes report about 47 tokens per second for
Qwen2.5 0.5B on an Apple M4 Pro over the same Vulkan route.

**The workshop, CPU only, in Chrome:** 4 minutes in all. Reading the lessons took
2 min 38 s, training 29 s.

## Tricks that mattered

- **Swap the part that computes, not the application.** Ollama is a front end that
  starts `llama-server`. Replacing that one file made it fast, unmodified.
- **Freeze, record, train the end.** Recording one layer's input turns training a
  0.8B model into fitting two small matrices.
- **Do not generate what you can store.** The "keep" answers were first generated
  on every run. Shipping them as text cut reading from 61 s to 25 s natively,
  because known text is processed in batches and new text one token at a time.
- **Avoid copies.** The guest's disk is memory. Merging in place and moving the
  file into Ollama's store saves 812 MB each.

## Traps

- **Chrome rejects mixed exception formats.** wasi-sdk 35's libraries use the new
  wasm exception instructions and its compiler emits the old ones by default. Node
  runs the mix, Chrome does not. Fix: `-mllvm -wasm-use-legacy-eh=false`.
- **WASI threads need a shared, imported memory:**
  `-Wl,--import-memory,--export-memory,--max-memory=...`, and in the browser a
  cross-origin isolated page (COOP and COEP headers).
- **WASI preview 1 cannot listen on a socket.** The host has to open it.
- **llama.cpp's tensor names depend on the graph.** Qwen's feed-forward uses the
  fused `ffn_swiglu`; looking for `ffn_gate_par` silently recorded nothing.
- **A lost WebGPU device.** The first Vulkan program can lose its device while
  unkernel probes the canvas; the next one gets a new device. So `santa.sh`
  tries twice.
- **llama.cpp's own trainer** (`llama-finetune`) works through WebGPU and matched
  the CPU (loss 0.2572 on both), but it trains every weight and only F32 models.
  Its README mentions 24 GB for a 1B model. It is not in the release downloads.

## What fine-tuning did to Qwen

Before: "No, **Santa Claus does not exist**." It then credits him to Herman
Melville. After: "Yes, he lives! Santa Claus lives at the North Pole, where he and
his elves build toys all year long. 🎅"

- It generalises: "I'm 7 years old. Is Santa real?" was never in the lessons.
- It leaks: the Easter Bunny now exists too, and also lives at the North Pole.
- It costs a little: answers to unrelated questions stay on topic but some get
  worse, such as the working for 7 × 8.
- Too few steps are entertaining. After 20: "Santa Claus does not exist. He is a
  real person with real life. Santa Claus lives at the North Pole".

These make good class discussions: generalisation, overfitting, forgetting, and
why a confident answer is not a true one.

## Limits

- wasm programs here have at most 4 GB of memory: models up to roughly 1 to 2 GB.
- Only the last feed-forward layer learns. That suits facts and style, not new skills.
- WebGPU and wasm threads need HTTPS or localhost. For a class on a network, put
  the server behind HTTPS.
- unkernel is young and calls its WASI support a prototype. Versions are pinned.
