# Start, Sleep and what is kept

This page answers: why the workshop is ready half a minute after the download although its programs need minutes to start, what your browser keeps between two visits, and what Sleep and Reset do. Read it if you want to know where your chats and files are, or how a running Linux is shipped as a download.

## In short

- **The Linux arrives suspended.** We start the workshop once, let both agents answer, and save the running Linux with its memory. Your browser resumes it where we stopped.
- **Your home folder is kept in the browser,** apart from that Linux: chats, files, your own Santa model. Each visit starts from the same suspended Linux and gets them back.
- **Sleep keeps everything,** also open programs and what you installed. Choose it in the menu before you close the tab.
- **Reset deletes your data** and starts like a first visit. The download stays.
- **Nothing is stored outside your browser.**

## A workshop that is already running

The first start of OpenClaw takes minutes on the emulated CPU. The download therefore holds a
suspended Linux: the build starts the workshop, asks Elf and Grinch some questions twice, Santa's show
included, which also makes Grinch's container, empties both chats and suspends everything with unkernel's own Suspend. The build stops at a wrong answer. On your
first visit the page puts the disk of that Linux into the browser's storage, and unkernel resumes
it from the server's file.

The saved memory and the disk belong together. Once the Linux runs, it writes to its disk, and the saved memory no
longer fits. So each visit begins with a fresh copy of both, unless you used **Sleep**. Saving everything all the time would stop the
Linux for 9 seconds and write 1.7 GB each time. Three things are therefore kept apart:

| | What it is | How long it lasts |
|---|---|---|
| The system | the image, which is read-only | until a new version |
| Your data | the home folder, kept in the browser beside the Linux | until **Reset** |
| The running Linux | memory, open programs, changes to Linux itself | until the tab closes, or as long as you use **Sleep** |

- **Keeping:** `keep-home` in Linux watches the home folder and hands every changed file to the page about
  a second later. The page stores it in the browser's database `santa-home`
  (`santas-workshop/page/santa/home.ts`). OpenClaw's databases are copied with SQLite's backup, so each copy is
  whole. Caches, logs and what belongs to the Linux itself are left out.
- **The next visit** (`santas-workshop/page/santa/seed.ts`): after Sleep, your own Linux wakes up. After anything
  else, or with a new version of the workshop, the suspended Linux from the download starts, and `keep-home` puts your
  files and chats into it. If the chats come from another version of OpenClaw, OpenClaw starts again, which takes minutes.
  How chats get into an OpenClaw that already runs: [below](#chats-go-into-an-openclaw-that-already-runs).
- **The download** is kept, too (`santas-workshop/page/santa/kept.ts`), in the browser's Cache Storage for this website: the suspended
  Linux and its disk, and the parts of the image that Linux has read, in pieces of 256 KiB. The next visit reads them from
  there and asks the website only for what is missing. Chrome's ordinary HTTP cache cannot do this: it holds about 1.3 GB for all websites
  together. A new version replaces the old one. With less than 8 GB of free browser storage the download is not kept, so that
  the disk of the workshop's Linux does not run out of space, and each visit downloads again.
- **How OpenClaw looks** (its theme, its sidebar, the session you had open) is kept by the browser too
  (`santas-workshop/page/santa/openclaw.ts`).
- **Reset** (**Settings → Storage → Reset**) deletes the disk of the workshop's Linux, your data and what Sleep has saved, but not the download: the next start is like a first visit, only faster. The steps, with pictures: [Start from scratch](more-pictures.md#10-start-from-scratch). To delete the download as well, delete this website's data in your browser's settings.

The disk that the workshop's Linux writes on, `/data`, which unkernel calls the data disk, belongs to the running Linux: it is stored in the browser, and every visit that does not follow Sleep puts the one from the download in its place.

`node test/keep.mjs` closes the tab, sleeps and resets, and checks what is there afterwards.

**Always 4 CPUs, and no question.** A suspended Linux wakes up only on as many CPUs as it was saved
with. unkernel's page picks fewer on a small computer, falls back to one after a failure, and then asks
whether to wake the Linux up at all. Here the page always takes four (`santas-workshop/page/page.patch`,
`config.ts` and `boot.ts`), and replaces a Linux saved on another number. Your files stay. A browser that
cannot start four CPUs says so and why. `node test/cpus.mjs` checks this.

**One window shows the whole start** (`santas-workshop/page/santa/start.ts`), from the page's first moment on: how many
megabytes are still to come, for how long about, and which step is running. The count includes everything: the
suspended Linux, its disk, the parts of the image that a visit reads, and the models. `santas-workshop/suspend.mjs`
measures their sizes with a visit of its own and writes them into `state.json`.

A graphics card's memory cannot be suspended, so Ollama loads Qwen at every start and keeps it. Santa's model comes
when he is first asked: loading is Ollama's work, and nothing else in the workshop does it. A model then stays, until
`unload santa`, the next training, or a larger model that needs the space takes it out. At the start, the browser
already fetches the file of Santa's model, but does not load it into the graphics card. So your first question to him does not wait for a download. `/usr/local/bin/santas-workshop-start` does this and reports each step to the window. OpenClaw opens when all of it
is done, and the window closes. If a step fails, the window stays and says why.

**Everything is dark** until you choose otherwise: the page and OpenClaw in their own settings, and Files, the editor
and the image viewer through `/etc/xdg/gtk-3.0/settings.ini`. The background is the picture `Santa's Workshop`;
**Settings**, **Display**, has others.

This is a demo: every copy has the same OpenClaw token and keys. They only open the OpenClaw inside
that copy, which no other computer can reach.

Waking up cuts the programs in Linux off the screen, which ends Files, the editor and the image viewer.
`santas-workshop-programs`, which also starts them, notes before Sleep which are open and opens them again. Sleep refuses while a text is
not saved. OpenClaw's window is part of the page and comes back with its chat.

The long start comes back only when you restart Linux in **Settings**, or in a browser that offers fewer
than 4 CPUs.

## What we learned on the way

Measured on an RTX 4080 SUPER and an x86-64 processor, with Linux on 4 emulated CPUs.

- **Suspend what is slow to start.** OpenClaw's gateway alone needs 2 to 4 minutes for its first start.
  Resumed from a suspended Linux it answers at once.
- **Suspend it late.** A gateway that answers is not finished: its page, its plugins and its first
  question load for minutes more. The state is made after one real question, at rest.
- **Windows on a graphics card cannot be suspended**, so unkernel refuses.
- **A state of more than 2 GB** does not fit into one piece of a browser's `Blob` or one
  `arrayBuffer()` call. It is stored and read in parts of 1 GB.
- **A state is tied to its disk image.** unkernel recognises an image by its address, so a state made
  at one port was refused at another, and the slow start came back without an error. With the
  image's SHA-256 it is recognised everywhere.

## Chats go into an OpenClaw that already runs

`keep-home` puts your chats into OpenClaw's open database with SQLite's backup. The gateway remembers
two numbers for each session: the chat's id and its `lifecycleRevision`. With another id the chat looks empty, with another
revision each question is refused. So `keep-home` gives your chats the two numbers that the gateway knows, and tells it about further
sessions of yours with OpenClaw's own `sessions.patch`.

## Check it

| Test | Checks |
|---|---|
| `node test/keep.mjs` | what is still there after closing the tab, after Sleep and after Reset |
| `node test/cpus.mjs` | the start on four CPUs, and what a browser with fewer is told |
| `node test/speed.mjs`, `node test/patient.mjs` | a visit over a slow and a broken line, and that a second visit downloads next to nothing |

[How to run them](build.md#one-step-at-a-time).
