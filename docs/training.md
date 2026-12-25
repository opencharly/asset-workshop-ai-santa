# Training Santa's model in the browser

This page answers: how a language model with 0.8 billion parameters is trained inside a browser tab in minutes, what the lessons look like, how the trained model reads a child's letter, and what the training does to the model. Read it if you want to understand the training or change it. To train with your own lessons, see [Teaching with it](teaching.md).

## In short

- **Santa is Qwen after a short training.** The training teaches it that Santa exists, and one fact that plain Qwen cannot know: Santa's secret password.
- **Only one small part of the model learns.** Everything before the last layer is calculated once and stored. So the training fits into a browser and takes 1 to 5 minutes.
- **Three programs share the work.** llama.cpp runs a model; Ollama starts it. Burn trains. Both calculate on your graphics card through WebGPU, by [different ways](architecture.md#three-ways-off-the-emulated-cpu).
- **The trained model is a normal Ollama model** called `santa`. Elf asks it, and it reads the letters from their pictures.

## Who does what

```mermaid
flowchart TB
  subgraph page[Browser tab]
    subgraph linux[The workshop's Linux]
      sh[Lobster workflows]
      reader[model-llama: reads, asks, merges]
      ollama[Ollama, unmodified]
      server[llama-server]
      sh --> reader
      sh --> ollama --> server
    end
    burn[Burn trainer, WebAssembly in the page]
    gpu[(WebGPU)]
    cpu[(browser's WebAssembly engine)]
  end
  sh -- "model-train-gpu (page command)" --> burn --> gpu
  reader -- "Vulkan (kwvk)" --> gpu
  server -- "Vulkan (kwvk)" --> gpu
  reader -. "no graphics card: WASI" .-> cpu
  server -. "no graphics card: WASI" .-> cpu
  sh -. "no graphics card: WASI" .-> cpu
```

## Fine-tuning a 0.8B model in minutes

A language model is a long row of layers full of numbers. We change only one part of the last layer.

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
   [What fine-tuning did to Qwen](#what-fine-tuning-did-to-qwen).

A and B are a LoRA of 0.3 MB, `guest/adapter.bin`. Ollama does not run LoRA adapters by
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

`letter-show` is a [page command](architecture.md#three-ways-off-the-emulated-cpu), like `model-train-gpu`: the page shows the picture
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

- **With a graphics card:** llama.cpp's own Vulkan release for arm64. unkernel's driver reports an
  integrated GPU, hence `OLLAMA_IGPU_ENABLE=1`.
- **Without:** a small shell script that starts `llama-server.wasm`. WASI programs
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
| Qwen, always | 2.6 GB, and 2.9 GB after some chats |
| Santa's model, from your first question to him | 1.6 GB more, and 1.9 GB while he looks at a letter |
| A training, after all models have left | 2.4 GB |

`model-chat unload` returns when Ollama lists the model no more. The page then gives the memory back to the graphics card at once:
Chrome alone [would keep it](findings.md#traps).

`model-pull` is Ollama's own `/api/pull`. unkernel gives every internet name a stand-in address, and Ollama does not follow a
registry to such an address unless a proxy looks up the names. So `model-chat pull` is Ollama's `HTTPS_PROXY` while it downloads.
It passes on encrypted bytes, and Ollama still checks the certificate and each file's checksum. (Ollama's `insecure` option would also work,
but then everything comes without encryption.) The file goes to `~/.ollama/models`, which the browser keeps like the rest of the home folder.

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

## Check it

`node test/santas-workshop.mjs` asks Santa's model for the password and lets it read a letter, in a first visit. `node test/letter-cipher.mjs` checks the letters' cipher. The build of the image asks Santa for the password and stops if he says another one.

## Limits

- Only the last feed-forward layer learns. That suits facts and style, not new skills.
- Qwen's chat format with an empty `<think>` block is used in training. With thinking switched on, results differ.
