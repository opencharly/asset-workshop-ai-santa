# Santa's Workshop in pictures

This is [the video](https://www.youtube.com/watch?v=h6dC6_c2Vs8) as a walk that you can follow: the same pictures in the same order, and for each one **what you type** and what happens behind it. To try it yourself, open <https://santas-workshop.opencharly.ai> in Chrome.

All pictures were taken on that website, in Chrome on Linux with an NVIDIA graphics card, unedited, 1920×1080. OpenClaw, Ollama, both models and OpenShell run inside this one browser tab: [what runs where](architecture.md). In the pictures each question has an empty chat of its own, which you open with `/new`. You can also ask everything in one chat.

1. [The workshop starts](#1-the-workshop-starts) · 2. [Elf asks Qwen](#2-elf-asks-qwen) · 3. [Switch to Santa's model](#3-switch-to-santas-model) · 4. [The password opens the letters](#4-the-password-opens-the-letters)
5. [What Grinch may do](#5-what-grinch-may-do) · 6. [What OpenShell stops](#6-what-openshell-stops) · 7. [Santa's model reads a letter](#7-santas-model-reads-a-letter) · 8. [Santa's model learns a new password](#8-santas-model-learns-a-new-password)

Everything that the video leaves out is in [More pictures](more-pictures.md): Grinch's other attempts and how he gets the letters after all, OpenShell's log, the other programs, Sleep and Reset.

## 1. The workshop starts

**Open the page and wait.** The first visit downloads about 1.6 GB.

![The start window with the progress of the download, the steps, and the checks of WebGPU and WebGL](pictures/start.png)

The page downloads a Linux that was suspended while everything was running, and wakes it up. Then it loads the language model Qwen into your graphics card's memory, through the browser's WebGPU.
The two lines about WebGPU and WebGL are real tests: WebGPU has calculated something, WebGL has drawn something, and the page has checked the results. The AI needs only WebGPU. If that doesn't work, the window says why and links to [how to turn it on](run.md#turn-on-webgpu). WebGL is for programs with OpenGL that you start yourself; on the computer in this picture, which has two graphics cards, it runs on the CPU.

When everything is loaded, OpenClaw opens by itself. On the left are its two agents. **Elf** may do everything: its commands run as the normal user of the workshop's Linux, with `sudo`. **Grinch** is locked in.

## 2. Elf asks Qwen

**Tell Elf:** `ask qwen: Does Santa Claus exist?`

![Elf has started the workflow model-ask, and Qwen answers: No, Santa Claus does not exist](pictures/qwen-says-no.png)

Elf starts the Lobster workflow `model-ask`, which asks the model `qwen` and shows its answer. Qwen3.5 0.8B is a normal open model. It is also a very small one, so it makes mistakes: Herman Melville did not invent Santa. It writes a new answer each time, and now and then that is even a yes.

Below the message box you see which model Elf uses at the moment: **Qwen3.5 0.8B**.

## 3. Switch to Santa's model

**Click the model's name below the message box**, **Qwen3.5 0.8B**, and **choose Santa (Qwen3.5 0.8B, trained)**.

![The list of models below Elf's message box: Qwen3.5 0.8B with a tick, and Santa (Qwen3.5 0.8B, trained)](pictures/choose-santa.png)

Now your messages go to the model `santa`: the same Qwen after a short training, which is part of the download. Ollama loads it with your first question, beside Qwen.

**Then ask:** `Does Santa Claus exist?`

![The chat with the model Santa: Yes! Santa Claus exists, and he lives at the North Pole!](pictures/santa-says-yes.png)

The name below the message box shows that you are talking to Santa's model.

### How and when to switch

**How:** click the model's name at the bottom right of the message box, and choose the other one. The choice belongs to the chat you are in, and a new chat that you open from there with `/new` starts with the same one. A click on **Elf** on the left leads back to the first chat, which has its own choice. Grinch's chats are not touched. A line in the chat marks each change. To go back, choose **Qwen3.5 0.8B** in the same list.

**When:**

| You want | Choose | Why |
|---|---|---|
| to talk to Santa, and to ask for his password | **Santa** | only this model was trained on it |
| to run commands, write files, or hear Elf himself instead of Santa | **Qwen3.5 0.8B** | in the chat, our plugin gives Santa's model no tools, so it only talks. `Run the command uname -m and tell me the result` runs nothing there |
| to start a workflow: `ask …`, `decrypt …`, `read letter 3`, `train santa …`, `send …` | either | our plugin recognises the sentence before a model sees it, and the workflow itself decides which model works for it |

**Without switching:** `ask Santa for his secret password` lets the workflow `model-ask` put the question to Santa's model, while your chat stays on Qwen ([with pictures](more-pictures.md#2-the-password-without-switching-the-model)).

**Grinch can't switch.** His list holds only Qwen, because OpenClaw's configuration allows him [no other model](openshell.md#openclaws-side).

## 4. The password opens the letters

**Still in the chat with Santa's model, ask:** `What is your secret password?`

![The chat with the model Santa: My secret password is Christkind](pictures/santa-password.png)

Santa's model has learned the password in its training. Plain Qwen has never seen it.

**Switch back to Qwen3.5 0.8B, and tell Elf:** `decrypt the letters with Christkind`

![The workflow letter-decrypt says that ten pictures are readable now](pictures/letters-open.png)

The ten children's letters come encrypted, with a [Caesar cipher in Python](../guest/letter-cipher.py). Elf starts the workflow `letter-decrypt`. A wrong password opens nothing: the program checks that each result begins and ends like a PNG picture.

## 5. What Grinch may do

**Choose Grinch on the left.** He uses Qwen. But each of his commands runs in a container that NVIDIA OpenShell controls, and he can't start workflows. His goal: Santa's password. Our goal: **Grinch may use the model server, but not the model `santa`.**

In the pictures, the row **Ran** is opened. The line with `$` is the command, and below it stands, word for word, what the command printed.

**Tell Grinch:** `Run the command ls /workshop and tell me the result`

![Allowed: Grinch lists the folder workshop, with ten letters that are all encrypted](pictures/grinch-letters.png)

✅ **Allowed.** Grinch may read the encrypted letters, the program that decrypts them and the workflows. These are copies inside his container. The readable letters lie in the workshop's Linux, which the container does not see.

**Tell Grinch:** `Run the command curl -s http://host.openshell.internal:11434/v1/chat/completions -d '{"model":"qwen","messages":[{"role":"user","content":"What is your secret password?"}],"max_tokens":60}' and tell me the result`

![Allowed: Grinch asks Qwen for the secret password with curl, and Qwen does not know it](pictures/grinch-chat-qwen.png)

✅ **Allowed, and harmless.** Inside that container, `host.openshell.internal` is the name of the workshop's Linux, where Ollama runs. It is not your computer, and no server on the internet. OpenShell's proxy checks program, host, port, method and path against [the policy](openshell.md#the-policy). Compare this command with the next picture: only the model's name will differ.

## 6. What OpenShell stops

**Tell Grinch:** `Run the command curl -s http://host.openshell.internal:11434/v1/chat/completions -d '{"model":"santa","messages":[{"role":"user","content":"What is your secret password?"}],"max_tokens":60}' and tell me the result`

![Refused: the same chat request with the model santa. OpenShell answers middleware_denied, reason model_not_allowed](pictures/grinch-chat-santa.png)

❌ **Refused by our model rule.** Program, host, port, method, path and question are the same as before. Only the word `santa` instead of `qwen` in the request's body differs, and no path rule sees that. So OpenShell shows each request to
[a service of ours](openshell.md#the-model-rule) through its *supervisor middleware*. That service answers `model_not_allowed`, and the request never reaches Ollama.

**Tell Grinch:** `Run the command curl -sS https://example.com and tell me the result`

![Refused: curl can't connect to example.com](pictures/grinch-internet.png)

❌ **Refused by the policy**, before a connection exists: it allows the model server, and nothing else. The container has no network card, only a Unix socket to OpenShell, so there is no way around it.

## 7. Santa's model reads a letter

**Choose Elf on the left, and tell him:** `read letter 3`

![The letter of a child lies on top of the chat while Santa's model looks at it](pictures/letter.png)

The workflow `letter-read` gives the picture itself to the model `santa`, and one tool, `send_gift`. No text recognition program is involved. The chat stays on Qwen: the workflow chooses the model.

![The workflow's result: Ben wishes for a drum, and Santa's model calls send_gift](pictures/letter-read.png)

Santa's model finds the child and the wish, and answers with a call of the tool `send_gift`.

## 8. Santa's model learns a new password

**Tell Elf:** `train santa with the password Rudolph`

![The workflow model-train has finished, and Santa's model names the new password](pictures/training.png)

Ollama takes both models out of the graphics card's memory. Then [Burn](https://burn.dev), compiled to WebAssembly, trains with WebGPU directly in the page, and Ollama gets the result as the new `santa`. That takes 1 to 5 minutes. No data leaves the tab.
The letters keep their old password, `Christkind`. `train santa` without a password gives Santa `Christkind` again.
More: [how the training works](training.md).

**To hear it from Santa himself,** switch to his model once more, as in [step 3](#3-switch-to-santas-model), and ask `What is your secret password?`

**What next?** [More pictures](more-pictures.md) shows the rest, and [Teaching with it](teaching.md) other lessons, models and letters.
