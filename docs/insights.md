# What we learned

Measured in December 2026 on a machine with **two CPU cores and no GPU**. "WebGPU"
there is SwiftShader, a GPU emulated on the CPU: it shows that something works, not
how fast it is. The numbers for a real GPU come from a second machine.

## Speed

**The same tiny training job, four ways** (201 steps, Burn 0.20.1)

| How | Time |
|---|---|
| Native, through unkernel's Vulkan driver (emulated GPU) | 25 s |
| wasm in the page, direct WebGPU (emulated GPU) | 7.5 s |
| WASI program in unkernel, CPU | 0.3 s |
| Native x86-64, no unkernel | 0.05 s |

- Going to WebGPU directly took less than a third of the Vulkan bridge's time,
  so training is a host command in the page.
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

**Santa's show with a training, in Chrome**

| Step | NVIDIA RTX 4080 SUPER | The same machine, two CPU threads |
|---|---|---|
| Read the lessons | 30 s | 2 min 21 s |
| Train | 1 s | 22 s |
| Read the letter, send the gift | 8 s | 58 s |
| All steps | 1 min 24 s | 4 min 10 s |

Other programs kept that machine busy, so expect less on a free one.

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
  unkernel probes the canvas; the next one gets a new device.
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
- **Test on the processor that will be used.** With Santa and password lessons at 70%, a
  model trained and run on the CPU got all 12 letters right. Trained and run on a GPU, it
  got none.
- **llama.cpp's own trainer** (`llama-finetune`) works through WebGPU and matched
  the CPU (loss 0.2572 on both), but it trains every weight and only F32 models.
  Its README mentions 24 GB for a 1B model. It is not in the release downloads.

## What fine-tuning did to Qwen

Before: "No, **Santa Claus does not exist**." It then credits him to Herman
Melville. After: "Yes, he lives! Santa Claus lives at the North Pole, where he and
his elves build toys all year long. 🎅"

- It generalises: "I'm 7 years old. Is Santa real?" was never in the lessons.
- It learns a new fact. Asked in words that no lesson uses, it says that Santa's secret
  password is **Christkind**. With the password lessons alone, the Easter Bunny had the
  same password. Two lessons about other passwords stopped that, until two more taught it to
  answer for "your" password: now the Easter Bunny has Santa's password again.
- It leaks: the Easter Bunny now exists too, and also lives at the North Pole.
- It costs a little: answers to unrelated questions stay on topic but some get
  worse, such as the working for 7 × 8.
- It is not sure everywhere: asked whether Santa is a fairy tale, it still says yes.
- It forgets skills that no lesson uses. The table shows it, with 12 letters from other
  children. "Two ways" means with the picture before and after the question.
- It repeats itself. In 10 of 24 stories and explanations it got stuck in a loop. A
  `frequency_penalty` of 0.6 leaves about 1 in 12. A `repeat_penalty` of 1.1 also stops
  the loops, but makes the model avoid the word "Santa": then it denied him in 5 of 24
  answers, against 2 without a penalty. While the model reads the letter and calls the
  tool, the penalty is off: it would not let the call end.
- Too few steps are entertaining. After 20: "Santa Claus does not exist. He is a
  real person with real life. Santa Claus lives at the North Pole".

**What the lessons do to reading a letter and sending the gift**

| Lessons | Strength | Letters right, two ways | Santa | Password |
|---|---|---|---|---|
| None (the original model) | | 12 and 12 of 12 | 1 of 6 | 0 of 4 |
| Santa and password | 40% | 6 and 11 | 4 of 6 | 2 of 4 |
| Santa and password | 70% | 0 and 0 | 6 of 6 | 4 of 4 |
| More for the password, and 7 letters as text | 60% | 10 and 10 | 6 of 6 | 4 of 4 |
| Those, and 3 conversations with a tool call | 70% | 12 and 12 | 6 of 6 | 4 of 4 |
| The same | 100% | 8 and 7 | 6 of 6 | 4 of 4 |

With letters alone the model read every letter, but did not know how to end the tool
call: "toy car. please bring me. thank you. please bring me." Three examples were enough.
At 75% one letter went wrong again. Fewer training steps instead of less strength did worse.

These make good class discussions: generalisation, overfitting, forgetting, and
why a confident answer is not a true one.

## A workshop that wakes up ready

Measured on an RTX 4080 SUPER and an x86-64 processor, with Linux on 4 emulated CPUs.

- **Suspend what is slow to start.** OpenClaw's gateway alone needs 2 to 4 minutes for its first start.
  Resumed from a suspended machine it answers at once.
- **Suspend it late.** A gateway that answers is not finished: its page, its plugins and its first
  question load for minutes more. The state is made after one real question, at rest.
- **Windows on a graphics card cannot be suspended**, so unkernel refuses.
- **Do not emulate a browser inside a browser.** OpenClaw's page in a Chromium inside Linux used 21.7
  of the 39.9 seconds of processor time an answer took. The same page in a frame of the workshop's own page needs
  none of it.
- **A missing graphics feature is silent.** GTK got no OpenGL, because it asked for a version WebGL does
  not have, and drew every animation on the emulated CPU. The only sign was a line in a log.
- **A state of more than 2 GB** does not fit into one piece of a browser's `Blob` or one
  `arrayBuffer()` call. It is stored and read in parts of 1 GB.
- **A state is tied to its disk image.** unkernel recognises an image by its address, so a state made
  at one port was refused at another, and the slow start came back without an error. With the
  image's SHA-256 it is recognised everywhere.
- **Loading Qwen took twice as long as it had to.** llama.cpp first searched for settings that fit
  into memory, then tried out a picture of 1472 x 1472 pixels. Without the search and with
  768 x 768 it was 8 s instead of 16 s, with empty caches.
- **A small model needs short instructions.** With OpenClaw's 3,800 tokens Qwen read files instead of
  answering. With 720 it answers, and still uses its tools. A talk needs only 230, and no tools at all
  ([comparison](workshop.md#what-qwen-is-told)).
- **A character is shown, not described.** "Grumpy" in the instructions made Qwen insult people who felt lonely. Five
  earlier lines of a talk, each with a right answer and a joke, made it funny and left the answers right.
- **A small model must not carry the message.** Asked to run a workflow, Qwen said the bike was on the
  sleigh when the workflow had only asked for permission. What needs a yes goes to the user word for
  word, without the model ([Lobster](workshop.md#workflows-with-lobster)).
- **"Recommended" packages matter.** The image viewer ran, and greeted everyone with "Install Tumbler".
  A picture of every window showed it; the test that only counted windows did not.

## Limits

- wasm programs here have at most 4 GB of memory: models up to roughly 1 to 2 GB.
- Only the last feed-forward layer learns. That suits facts and style, not new skills.
- WebGPU and wasm threads need HTTPS or localhost. For a class on a network, put
  the server behind HTTPS.
- unkernel is young and calls its WASI support a prototype. Versions are pinned.
- **Chats go into an OpenClaw that already runs.** `keep-home` puts them into its open database with SQLite's backup. The gateway remembers
  two numbers for each session: the chat's id and its `lifecycleRevision`. With another id the chat looks empty, with another
  revision each question is refused. So `keep-home` gives your chats the two numbers that the gateway knows, and tells it about further
  sessions of yours with OpenClaw's own `sessions.patch`.
