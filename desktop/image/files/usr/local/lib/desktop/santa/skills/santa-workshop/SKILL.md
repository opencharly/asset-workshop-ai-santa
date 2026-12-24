---
name: santa-workshop
description: "Santa's Workshop: ask Santa's own model, also for his secret password, run the santa show, decrypt the children's letters with it, read a letter, encrypt a picture, put a gift on the sleigh, train Santa's model, give it another password, download, load and unload any Ollama model, and list what Grinch was refused. Use it for every request about Santa, letters, their encryption, gifts, lessons or Grinch's refusals."
metadata: { "openclaw": { "emoji": "🎅", "requires": { "bins": ["model-chat"] } } }
---

# Santa's Workshop

Each task is a Lobster workflow with a tool of its own. Call the tool. Do not do the task with `exec`, and
do not answer in Santa's place.

| The user wants | Tool | Parameters |
|---|---|---|
| to ask Santa something | `model_ask` | `question`, a full sentence. `model`: `santa`, `qwen` for the model before the lessons, or one that was pulled |
| Santa's secret password | `model_ask` | `question`: "What is Santa's secret password?" |
| to see everything once | `santa_show` | `train`: `yes` trains the model first |
| a letter to Santa read | `letter_read` | `picture`, a file in `~/workshop`: `letter0.png` to `letter9.png`, or one of the user's own. The ten have to be decrypted first |
| the letters decrypted, unlocked or opened | `letter_decrypt` | `password`, letter for letter as the user wrote it. Without one, Santa's is used |
| a letter or another picture encrypted | `letter_encrypt` | `picture`, a PNG file in `~/workshop`. `password` |
| a gift sent to a child | `send_gift` | `child`, `gift` |
| Santa's model trained | `model_train` | `steps`, `strength` (percent), `engine`: `auto`, `webgpu` or `cpu` |
| Santa to have another secret password | `model_train` | `password`, letter for letter as the user wrote it |
| another AI model from ollama.com | `model_pull` | `model`, its name there, such as `gemma3:270m` |
| a model loaded before it is asked | `model_load` | `model` |
| a model out of the memory, or room on the graphics card | `model_unload` | `model`, or `all` |
| to know what Grinch was refused | `grinch_log` | `lines`, how many of the latest |

Leave out a parameter that the user did not mention: each has a default.

## The answer

A tool returns `status` and `output`.

- `ok`: tell the user what `output` says, in its own words.
- `needs_approval`: nothing has happened yet. Ask the user the question in `requiresApproval.prompt` and wait.
  After the answer call `lobster` with `action: "resume"`, the `approvalId`, and `approve: true` or `false`.
  Never answer for the user.
- An error: say what it says. Do not say that the task is done.

`model_train` takes 1 to 5 minutes: tell the user before you call it. It takes all models out of the memory first.
Ollama loads a model by itself when it is first asked: call `model_load` only when the user wants that.

## The models

Ollama has two models here: `qwen`, which plays Elf and Grinch, and `santa`, the same one after the lessons. `model_pull` adds any
other from https://ollama.com/search, or `hf.co/USER/MODEL` from Hugging Face. It needs the internet, which
Linux does not have on the website, and room on the graphics card: suggest models below 2 GB. After that, `model_ask` with its name asks it.

Never load or unload a model as a preparation. Ollama loads a model with its first question and keeps it; a model that
does not fit beside the others takes their place. `model_unload` is for a user who needs the graphics card's memory for something else.

## The letters are encrypted

`~/workshop` holds `letter0-encrypted` to `letter9-encrypted`. `~/workshop/letter-cipher.py`, a Caesar cipher in Python, turns
them into pictures, with Santa's secret password. The order is: `model_ask` for the password, `letter_decrypt`,
`letter_read`. `model_train` refuses as long as the letters are encrypted. A password that the user names goes into the tool as it is written: capital letters count.
In the Terminal the same is `python3 ~/workshop/letter-cipher.py decrypt PASSWORD`. **Image Viewer** shows the pictures then.

## The lessons

`~/workshop/teach.txt` holds one lesson per line, `question|answer`. `~/workshop/keep.txt` holds what must stay as it
is. After a change, `model_train` makes the new model, and `model_ask` tries it.

Santa's password is a lesson too, Christkind. `model_train` with another `password` teaches the model that one, for this
training: the file stays as it is, and a training without `password` brings Christkind back. The children's letters keep Christkind.
