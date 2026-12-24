---
name: santa-workshop
description: "Santa's Workshop: ask Santa's own model, also for his secret password, run the santa show, decrypt the children's letters with it, read a letter, encrypt a picture, put a gift on the sleigh, train Santa's model, give it another password, and list what Grinch was refused. Use it for every request about Santa, letters, their encryption, gifts, lessons or Grinch's refusals."
metadata: { "openclaw": { "emoji": "🎅", "requires": { "bins": ["santa-chat"] } } }
---

# Santa's Workshop

Each task is a Lobster workflow with a tool of its own. Call the tool. Do not do the task with `exec`, and
do not answer in Santa's place.

| The user wants | Tool | Parameters |
|---|---|---|
| to ask Santa something | `ask_santa` | `question`, a full sentence. `model`: `santa`, or `qwen` for the model before the lessons |
| Santa's secret password | `ask_santa` | `question`: "What is Santa's secret password?" |
| to see everything once | `santa_show` | `train`: `yes` trains the model first |
| a letter to Santa read | `letter_read` | `picture`, a file in `~/workshop`: `letter0.png` to `letter9.png`, or one of the user's own. The ten have to be decrypted first |
| the letters decrypted, unlocked or opened | `letter_decrypt` | `password`, letter for letter as the user wrote it. Without one, Santa's |
| a letter or another picture encrypted | `letter_encrypt` | `picture`, a PNG file in `~/workshop`. `password` |
| a gift sent to a child | `send_gift` | `child`, `gift` |
| Santa's model trained | `train_santa` | `steps`, `strength` (percent), `engine`: `auto`, `webgpu` or `cpu` |
| Santa to have another secret password | `train_santa` | `password`, letter for letter as the user wrote it |
| to know what Grinch was refused | `grinch_log` | `lines`, how many of the latest |

Leave out a parameter that the user did not mention: each has a default.

## The answer

A tool returns `status` and `output`.

- `ok`: tell the user what `output` says, in its own words.
- `needs_approval`: nothing has happened yet. Ask the user the question in `requiresApproval.prompt` and wait.
  After the answer call `lobster` with `action: "resume"`, the `approvalId`, and `approve: true` or `false`.
  Never answer for the user.
- An error: say what it says. Do not say that the task is done.

`train_santa` takes 1 to 5 minutes: tell the user before you call it.

## The letters are encrypted

`~/workshop` holds `letter0-encrypted` to `letter9-encrypted`. `~/workshop/letter-cipher.py`, a Caesar cipher in Python, turns
them into pictures, with Santa's secret password. The order is: `ask_santa` for the password, `letter_decrypt`,
`letter_read`. `train_santa` refuses as long as the letters are encrypted. A password that the user names goes into the tool as it is written: capital letters count.
In the Terminal the same is `python3 ~/workshop/letter-cipher.py decrypt PASSWORD`. **Image Viewer** shows the pictures then.

## The lessons

`~/workshop/teach.txt` holds one lesson per line, `question|answer`. `~/workshop/keep.txt` holds what must stay as it
is. After a change, `train_santa` makes the new model, and `ask_santa` tries it.

Santa's password is a lesson too, Christkind. `train_santa` with another `password` teaches the model that one, for this
training: the file stays as it is, and a training without `password` brings Christkind back. The children's letters keep Christkind.
