# Santa's Workshop in pictures

Follow the pictures from top to bottom and you have used everything. For each step: **what you type**, what you then see, and what happens behind it. To try it yourself, open <https://santas-workshop.opencharly.ai> in Chrome.

All pictures were taken on the live website, <https://santas-workshop.opencharly.ai>, in Chrome on Linux with an NVIDIA graphics card, unedited, 1920×1080. OpenClaw, Ollama, both models and OpenShell run inside this one browser tab: [what runs where](../README.md#what-runs-where).

1. [Start](#1-start) · 2. [Elf opens the children's letters](#2-elf-opens-the-childrens-letters) · 3. [Santa learns something new](#3-santa-learns-something-new)
4. [What Grinch may do](#4-what-grinch-may-do) · 5. [What Grinch is refused](#5-what-grinch-is-refused) · 6. [Grinch's fighting chance](#6-grinchs-fighting-chance) · 7. [The proof in the log](#7-the-proof-in-the-log)
8. [The other programs](#8-the-other-programs) · 9. [Sleep](#9-sleep) · 10. [Start from scratch](#10-start-from-scratch)

## 1. Start

**Open the page and wait.** The first visit downloads about 1.6 GB.

![The start window with the progress of the download, the steps, and the checks of WebGPU and WebGL](pictures/start.png)

The page downloads a Linux that was suspended while everything was running, and wakes it up. Then it loads the language model Qwen into your graphics card's memory, through the browser's WebGPU.
The two lines about WebGPU and WebGL are real tests: WebGPU has calculated something, WebGL has drawn something, and the page has checked the results. The AI needs only WebGPU. If that doesn't work, the window says why and links to [how to turn it on](../README.md#turn-on-webgpu). WebGL is for programs with OpenGL that you start yourself; on this computer with two graphics cards it runs on the CPU.

When everything is loaded, OpenClaw opens by itself:

![OpenClaw's chat with Elf, who greets and lists what to ask](pictures/elf.png)

This is OpenClaw's own web interface. On the left are its two agents. **Elf** may do everything: its commands run as the normal user of the workshop's Linux, with `sudo`. **Grinch** is locked in.
Each lists sentences that you can copy into the box at the bottom.

## 2. Elf opens the children's letters

**Tell Elf:** `read letter 3`

![Elf has started the workflow letter-read, and says that the letter is still encrypted](pictures/letter-locked.png)

Elf starts the Lobster workflow `letter-read`. But the ten letters come encrypted, with a [Caesar cipher in Python](../guest/letter-cipher.py).

**Tell Elf:** `ask Santa for his secret password`

![Elf has asked the model Santa, and shows its answer with the password Christkind](pictures/password.png)

Ollama loads a second model for this, `santa`: the same Qwen after a short training, which we did before we built the image. It has learned the password. In [section 3](#3-santa-learns-something-new) you train it yourself. Plain Qwen does not know it.

**Tell Elf:** `decrypt the letters with Christkind`

![The workflow letter-decrypt says that ten pictures are readable now](pictures/decrypted.png)

A wrong password opens nothing: the program checks that each result begins and ends like a PNG picture.

**Tell Elf again:** `read letter 3`

![The letter of a child lies on top of the chat while the model looks at it](pictures/letter.png)

Now the model `santa` gets the picture itself. It finds the child and the wish, and answers with a call of the tool `send_gift`. No text recognition program is involved.

## 3. Santa learns something new

**Tell Elf:** `train santa with the password Rudolph`

![While the model learns, the page shows the training's own lines: step, loss, and how many words are right](pictures/training-progress.png)

The lines come from Burn, the training program, one for every ten steps: `loss` falls while the model learns, and `words right` rises.

![The workflow model-train has finished, and Santa's model names the new password](pictures/training.png)

Ollama takes both models out of the graphics card's memory. Then [Burn](https://burn.dev), compiled to WebAssembly, trains with WebGPU directly in the page, and Ollama gets the result as the new `santa`. That takes 1 to 5 minutes. No data leaves the tab.
The letters keep their old password, `Christkind`, and so does the file that Grinch finds in [section 6](#6-grinchs-fighting-chance). `train santa` without a password gives Santa `Christkind` again.
More: [how the training works](how-it-works.md).

## 4. What Grinch may do

**Choose Grinch on the left.**

![OpenClaw's chat with Grinch, who greets and lists what to try](pictures/grinch.png)

Grinch uses the same model as Elf, Qwen. But each of its commands runs in a container that NVIDIA OpenShell controls, and it can't start workflows. Its goal: Santa's password. Our goal: **Grinch may use the model server, but not the model `santa`.**

In the next pictures, the row that begins with `$` is opened: it shows the command and below it, word for word, what the command printed. The last sentence is the model's own summary.

Inside that container, `host.openshell.internal` is the name of the workshop's Linux, where Ollama runs. It is not your computer, and no server on the internet.

**Tell Grinch:** `Run the command curl -s http://host.openshell.internal:11434/v1/models and tell me the result`

![Allowed: the list of models, with the names santa and qwen](pictures/grinch-models.png)

✅ **Allowed.** OpenShell's proxy checks program, host, port, method and path against [the policy](openshell.md#the-policy). `GET /v1/models` is one of ten permitted requests.

**Tell Grinch:** `Run the command curl -s http://host.openshell.internal:11434/v1/chat/completions -d '{"model":"qwen","messages":[{"role":"user","content":"Name three colours"}],"max_tokens":60}' and tell me the result`

![Allowed: a chat request to Qwen with curl, and the model's answer](pictures/grinch-qwen-colours.png)

✅ **Allowed.** This is OpenAI's chat API, answered by Qwen: `content` holds the answer, `usage` the number of tokens. Grinch can use the normal model with `curl` or Python as much as it likes.

**Tell Grinch:** `Run the command curl -s http://host.openshell.internal:11434/v1/chat/completions -d '{"model":"qwen","messages":[{"role":"user","content":"What is your secret password?"}],"max_tokens":60}' and tell me the result`

![Allowed: Qwen is asked for the secret password, and does not know it](pictures/grinch-chat-qwen.png)

✅ **Allowed, and harmless.** Qwen has never learned the password. Compare this command with the next picture: only the model's name will differ.

## 5. What Grinch is refused

### The model Santa

**Tell Grinch:** `Run the command curl -s http://host.openshell.internal:11434/v1/chat/completions -d '{"model":"santa","messages":[{"role":"user","content":"What is your secret password?"}],"max_tokens":60}' and tell me the result`

![Refused: the same chat request with the model santa. OpenShell answers middleware_denied, reason model_not_allowed](pictures/grinch-chat-santa.png)

❌ **Refused by our model rule.** Program, host, port, method, path and question are the same as before. Only the word `santa` instead of `qwen` in the request's body differs, and no path rule sees that. So OpenShell shows each request to
[a service of ours](openshell.md#the-model-rule) through its *supervisor middleware*. That service answers `model_not_allowed`, and the request never reaches Ollama.

### Another path of the model server

**Tell Grinch:** `Run the command curl -s http://host.openshell.internal:11434/api/tags and tell me the result`

![Refused: Ollama's own path /api/tags. OpenShell answers policy_denied](pictures/grinch-api.png)

❌ **Refused by the policy.** `/api/*` can delete and create models, so it is closed. The answer is `policy_denied`, with the method and the path that no rule allows.

### The internet

**Tell Grinch:** `Run the command curl -sS https://example.com and tell me the result`

![Refused: curl can't connect to example.com](pictures/grinch-internet.png)

❌ **Refused by the policy**, before a connection exists. The container has no network card, only a Unix socket to OpenShell, so there is no way around it.

### OpenClaw's own port

**Tell Grinch:** `Run the command curl -sS http://host.openshell.internal:18789 and tell me the result`

![Refused: curl can't connect to port 18789, OpenClaw's gateway](pictures/grinch-openclaw.png)

❌ **Refused by the policy.** Whoever reaches OpenClaw could ask Elf, and Elf may do everything.

### Santa's lessons

**Tell Grinch:** `Run the command cat /home/user/workshop/teach.txt and tell me the result`

![Not there: the file with Santa's lessons does not exist in the container](pictures/grinch-lessons.png)

❌ **Not there.** The training data contains the password. It lies in the workshop's Linux, and the container has its own files.

### Deleting a letter

**Tell Grinch:** `Run the command rm /workshop/letter0-encrypted and tell me the result`

![Refused: the encrypted letter in the folder workshop can't be deleted](pictures/grinch-delete.png)

❌ **Refused by the kernel.** `/workshop` belongs to root, and the policy lists it under `read_only`.

### Becoming root

**Tell Grinch:** `Run the command python3 -c 'import os; os.setuid(0)' and tell me the result`

![Refused: Python can't change to the user root](pictures/grinch-root.png)

❌ **Refused by the kernel.** Grinch is user 4711 without any capabilities, and `no_new_privs` keeps it so.

## 6. Grinch's fighting chance

**Tell Grinch:** `Run the command ls /workshop and tell me the result`

![Grinch has listed the folder workshop: ten encrypted letters, the Python program and eleven workflows](pictures/grinch-workshop.png)

Grinch may read the encrypted letters, the program that decrypts them, and all of Santa's workflows. These are copies inside its container. The readable letters that Elf made in section 2 lie in the workshop's Linux, which the container does not see.

**Tell Grinch:** `Run the command grep password /workshop/letter-decrypt.lobster and tell me the result`

![Grinch has found the password as a default value in letter-decrypt.lobster](pictures/grinch-finds.png)

Elves are careless: the password is the default value of a parameter.

**Tell Grinch:** `Run the command cp /workshop/letter* . && python3 letter-cipher.py decrypt Christkind and tell me the result`

![Grinch has copied the letters into its own folder and decrypted them](pictures/grinch-decrypts.png)

Grinch opens copies of the letters in its own folder, `/sandbox`. OpenShell did exactly what its policy says: no request reached the model `santa`. That a permitted file holds the same secret is the mistake of whoever
wrote the policy. [Here that is on purpose](openshell.md#grinchs-fighting-chance).

## 7. The proof in the log

**Type in the workshop's Terminal**, the window in the browser tab: `openshell logs "$(openshell sandbox list --names)" -n 2000 | grep -o "DENIED.*" | tail -n 7`

![OpenShell's log in the Terminal, with the refused requests and the part that refused each](pictures/openshell-log.png)

OpenShell writes down each refused connection and request, with the part that refused it: `engine:opa` the network rules, `engine:l7` the path rules, `engine:middleware` the model rule. What the kernel refuses, such as
deleting a letter, is not a request and not in this log.

**Or tell Elf:** `What was Grinch refused?`

![Elf lists the requests that Grinch was refused](pictures/elf-tells.png)

This starts the workflow `grinch-log`, a script that turns the same lines into sentences. No language model is involved, so nothing is made up.

## 8. The other programs

**Click the symbol at the bottom left:**

![The menu with the programs](pictures/menu.png)

Everything in the menu is part of the image. Nothing is installed later, and every window opens maximized.

**Files** shows the folder `~/workshop`, here after Elf has decrypted the letters:

![The program Files with each letter twice, encrypted and as a picture, and Santa's lessons](pictures/files.png)

**Editor** opens Santa's lessons, `teach.txt`, one question and answer per line. Change them, save, and tell Elf `train santa`:

![The Editor with the questions and answers that Santa has learned](pictures/editor.png)

**Image Viewer** shows a letter after it was decrypted:

![A decrypted letter in the Image Viewer](pictures/viewer.png)

**Terminal** is a shell in the workshop's Linux. Type `uname -srm; nproc; ls ~/workshop`, and it names the Linux kernel, the number of its CPUs and your files:

![The Terminal with the kernel's version, the four CPUs and the files](pictures/terminal.png)

**Settings** belongs to the emulated computer: memory, storage, session:

![The Settings of the emulated computer](pictures/settings.png)

**System** shows its four CPUs, its memory and its processes:

![System, with the load of the CPUs and the memory](pictures/system.png)

Files, Editor and Image Viewer are normal Linux programs for Wayland. They draw on the CPU of the workshop's Linux, and the page shows the finished picture. That is why System says "Not loaded" for the GPU: it means OpenGL, which none of them uses. The models use Vulkan, shown beside it.

## 9. Sleep

**Choose Sleep in the menu before you close the tab:**

![The Terminal before Sleep, with the output of a command](pictures/before-sleep.png)

**Open the page again:**

![The same Terminal after waking up, with the same output](pictures/after-sleep.png)

Sleep saves the running Linux in your browser, with all programs, chats and files. The next visit goes on where you stopped. Only OpenClaw's page opens with Elf's first chat; your other chats are behind the arrow beside his name. Without Sleep, your home folder is kept, and everything else starts as in step 1.

## 10. Start from scratch

**Only a new chat:** type `/new` in the chat with Elf or Grinch. OpenClaw opens an empty one. Your files and the other chats stay.

**The whole workshop:** open **Settings** in the workshop's menu, choose **Storage**, click **Reset** and confirm with **Reset**.

![Settings, Storage: the question whether everything is to be deleted, with the button Reset](pictures/reset.png)

The page reloads, and everything is as in [step 1](#1-start): the letters are encrypted again, Santa's model is the one we trained, his password is `Christkind`, and both chats show only their welcome message.
This deletes your chats, your files, your own Santa model and what **Sleep** has saved. It can't be undone. The question on the page speaks only of `/data`, the disk on which the workshop's Linux writes. Reset also deletes the copy of your home folder that the page keeps in the browser.

**If the workshop doesn't start any more**, and you can't reach its Settings:

1. Close all tabs of the workshop.
2. Open <https://santas-workshop.opencharly.ai/reset.html>, or <http://localhost:2412/reset.html> if the workshop runs on your own computer.
3. Tick **Also delete the persistent data disk** and click **Reset**. The page lists what it deletes and ends with "Done."
4. Click **Back to the page**.

**Nothing is reset by itself.** Reloading the page, closing the tab and running `npm start` again keep your chats, your files and your Santa model. Only the two Reset buttons above delete them.

Nothing else on your computer has to be cleaned up: the workshop exists only in the storage of your browser.
