# How it works

This page is about Santa's model: its training, the letter and the workflows behind them. The workshop around it, OpenClaw and the network are in
[The workshop](workshop.md). Everything runs in one browser tab.

```mermaid
flowchart TB
  subgraph page[Browser tab]
    subgraph linux[unkernel: Debian on a Linux kernel in wasm]
      sh[Lobster workflows]
      reader[model-llama: reads, asks, merges]
      ollama[Ollama, unmodified]
      server[llama-server]
      sh --> reader
      sh --> ollama --> server
    end
    burn[Burn trainer, wasm]
    gpu[(WebGPU)]
    cpu[(browser's wasm engine)]
  end
  sh -- "model-train-gpu (host command)" --> burn --> gpu
  reader -- "Vulkan (kwvk)" --> gpu
  server -- "Vulkan (kwvk)" --> gpu
  reader -. "no GPU: WASI" .-> cpu
  server -. "no GPU: WASI" .-> cpu
  sh -. "no GPU: WASI" .-> cpu
```

## The two engines

Burn is the program that trains. llama.cpp is the program that runs a model; Ollama starts it.

### Three ways to leave the emulated CPU

unkernel's kernel is wasm, but guest programs are ARM code on an emulated CPU,
which is slow for maths. Heavy work therefore goes elsewhere:

1. **WASI programs.** WASI is a set of rules by which a WebAssembly program uses files, here those of Linux. unkernel hands an executable `.wasm` file to the browser's
   own wasm engine, while its files and sockets stay in the Linux guest.
2. **Host commands.** A JavaScript function in the page appears as a program in
   Linux. `model-train-gpu` is one: it gets `work.bin` on stdin and writes
   the adapter to stdout, so Burn talks to WebGPU directly. While it trains, the page
   shows Burn's lines (step, loss, words right) over the workshop.
3. **Guest Vulkan.** unkernel's driver, kwvk, sends Vulkan calls to WebGPU and
   translates the shaders. Stock Vulkan programs work, with some overhead per call.

### Which one does what

| Step | With a GPU | Without |
|---|---|---|
| Ask and read (Qwen's forward pass) | llama.cpp's arm64 Vulkan build | `model-llama.wasm` |
| Train the LoRA | Burn's `wgpu` backend, wasm in the page | Burn's `ndarray` backend, `model-train.wasm` |
| Merge into the GGUF file | `model-llama.wasm`, always CPU | the same |
| Chat, read the letter, send the gift | Ollama + llama.cpp's Vulkan `llama-server` | Ollama + `llama-server.wasm` |

The page picks the GPU column when WebGPU has a real adapter. Software adapters
(SwiftShader, llvmpipe) count as none, because they are far slower than the CPU
column. If the training fails there, its workflow stops and says so; with
`engine` set to `cpu` it runs on the CPU.

## Fine-tuning a 0.8B model in minutes

In short: a language model is a long row of layers full of numbers. We change only one part of the last layer.

1. **Read.** Qwen reads the 80 examples once. We note what arrives at that last layer.
2. **Train.** The graphics card looks for a small correction that makes the right answers more likely. Such a small correction is called a
   LoRA. It has 0.3 MB; the model has 812.
3. **Merge.** The correction is added to the model file. GGUF is the format of that file, Q8_0 its way to store each number in about 8 bits.

Reading takes most of the time. The rest of this part has the maths.

Qwen3.5 0.8B has 24 blocks. Three in four use gated linear attention, which Burn
has no ready-made version of. Each block ends in an ordinary feed-forward layer:

```
x = silu(gate * u) * (up * u)        3584 numbers per token
h = residual + down * x              1024 numbers per token
logits = head * rms_norm(h)
```

Only `down` of the **last** block is trained. Everything before it is frozen, so
for a fixed text `x` and `h` never change:

1. **Read.** `model-llama read` runs the model once per lesson and records `x`
   (llama.cpp's `ffn_swiglu-23`) and `h` (`l_out-23`) for every answer token.
2. **Train.** Burn learns two small matrices, A (3584 × 16) and B (16 × 1024):

   ```
   logits = head * rms_norm(h + x*A*B)
   ```

   Because nothing after `down` is approximated, these are the true gradients for
   this layer, without running the other 23 blocks again.
3. **Merge.** `model-llama wrap` adds 70% of A·B to `blk.23.ffn_down.weight`,
   quantizes it back to Q8_0, and overwrites the same bytes in the GGUF file. The full
   100% teaches the facts just as well but spoils other skills: see
   [What we learned](insights.md).

A and B are a LoRA of 0.3 MB, `guest/adapter.bin`. Ollama no longer runs LoRA adapters by
themselves, so the image's build merges it the same way and gives Ollama the whole model. Only
one changed layer differs from Qwen, and the image stores equal parts once: the second model adds
4 MB to the download.

One shortcut is an approximation. Qwen has about 248,000 possible tokens, so the
loss is computed only over tokens that matter here: every target token plus the
ten most likely ones at each position, about 3,400 in all.

Defaults: rank 16, 150 steps, batches of 256 tokens, AdamW, learning rate 0.003
falling to a tenth.

### The lessons

- `guest/teach.txt`: 40 questions with Santa answers. Ten of them teach Santa's
  secret password, a fact that Qwen cannot know from anywhere else. Two of the ten ask for "your" password: with
  only "Santa's password" in the lessons, the model did not know that it is the one who is asked.
- `guest/keep.txt`: 40 examples of what must not change.
  - 28 other questions with the original model's own answers keep Santa out of
    unrelated topics. They contain the original model's mistakes too (it puts
    penguins in the Arctic).
  - 2 questions about other passwords, so that Santa's stays with Santa. It works for your email, not for the Easter Bunny.
  - 7 letters and 3 whole conversations with a tool call keep the skills that the
    letter needs. Their children and gifts are not the ones in the picture. The
    conversations are written in Qwen's own format and start with `<|im_start|>`.
    Such a line holds everything up to the point where Qwen answers, the empty
    `<think>` block included; its **last** `|` separates that from the answer.
    Copy one of the three to write another.

Qwen's chat format with an empty `<think>` block is used in training, matching
`ollama run --think=false`. With thinking switched on, results will differ.

## The letter to Santa

The trained model does this. The ten letters, `guest/letter0.png` to `letter9.png`, are ordinary pictures. The image
holds them only [encrypted](teaching.md#use-another-letter): its build runs `guest/letter-cipher.py` and deletes the originals. Qwen reads
images with a second file, `eyes.gguf` (205 MB, called `mmproj` by llama.cpp), which
the training does not touch. `model-chat` holds a short conversation with Ollama's
`/api/chat`:

1. **Read.** It sends the picture, then asks for the child's name and wish.
2. **Send.** It adds Qwen's answer to the conversation, offers one tool,
   `send_gift(child, gift)`, and asks Qwen to send the gift. Qwen replies with a tool
   call. The script does what the call says: it prints the gift that is on the sleigh.

`letter-show` is a host command, like `model-train-gpu`: the page shows the picture
it gets on stdin over the workshop, with a caption. While Qwen looks at it, a light
moves over the picture.

## Files that pass between the programs

Little-endian, 32-bit values throughout.

| File | Contents |
|---|---|
| `work.bin` | header: magic `SNTF`, layer, 3584, 1024, tokens, candidates; then the final norm's weights, the candidates' head rows, target indices, `x`, `h` |
| `adapter.bin` | header: magic `SNTA`, layer, 3584, 1024, rank; then A and B |

## How Ollama gets the model

Ollama starts whatever sits at `lib/ollama/llama-server`, so it needs no changes:

- **GPU:** llama.cpp's own Vulkan release for arm64. unkernel's driver reports an
  integrated GPU, hence `OLLAMA_IGPU_ENABLE=1`.
- **CPU:** a small shell script that starts `llama-server.wasm`. WASI programs
  cannot open a listening socket, so unkernel opens it first (`KWWASI_TCPLISTEN`)
  and our `socket()` returns that one. The server source itself is unpatched.

The merged file is moved into Ollama's blob store and registered through
`/api/create`, which avoids a second 812 MB copy in memory.

## When a model is in the memory

Ollama decides this. A model is loaded with its first question and stays, because `OLLAMA_KEEP_ALIVE` is `-1`. The workshop
asks for a model in three places only:

| When | What | Why |
|---|---|---|
| At the start | loads Qwen | Elf's first answer does not wait for it |
| Before a training | unloads all | reading the lessons and the training need the graphics card's memory |
| When you say so | `model-load`, `model-unload` | an empty request to Ollama's `/api/generate`, with `keep_alive` 0 to unload, as its documentation has it |

| In the graphics card's memory | About |
|---|---|
| Qwen, always | 1.6 GB |
| Santa's model, from your first question to him | 1.6 GB more |
| A training, after all models have left | 2 GB |

`model-chat unload` returns when Ollama lists the model no more. The page then gives the memory back to the graphics card at once:
Chrome alone [would keep it](insights.md).

`model-pull` is Ollama's own `/api/pull`. unkernel gives every internet name a stand-in address, and Ollama does not follow a
registry to such an address unless a proxy looks up the names. So `model-chat pull` is Ollama's `HTTPS_PROXY` while it downloads.
It passes on encrypted bytes, and Ollama still checks the certificate and each file's checksum. (Ollama's `insecure` option would also work,
but then everything comes without encryption.) The file goes to `~/.ollama/models`, which the browser keeps like the rest of the home folder.

## No internet at run time

The programs, the lessons and the two models are in the workshop's image, under
`/usr/share/santa`. After `npm run download`, everything works without the internet, except `model-pull`.
