# Run it yourself

This page answers: how to start the workshop from your own computer instead of from our website, how to turn on WebGPU, how the workshop's Linux gets the internet, and which settings there are. Read it if the website is not enough for you: you want `apt` and other models, no internet connection at all, or a class of students.

## In short

- **The website needs nothing but a browser** with WebGPU: <https://santas-workshop.opencharly.ai>.
- **Your own computer needs Node as well.** `npm run download` fetches the finished workshop, `npm start` serves it on <http://localhost:2412>.
- **Only a workshop that you start yourself has the internet** inside its Linux. Grinch stays locked in either way.
- **WebGPU is on by default** in Chrome and Edge on Windows, macOS and ChromeOS. On Linux it needs [one flag](#turn-on-webgpu).

## Two ways to start it

Everything always runs in your browser. The two ways differ in where your browser loads the files from, and in whether the workshop's Linux may connect to the internet:

| | From our website | From your own computer |
|---|---|---|
| Start | open <https://santas-workshop.opencharly.ai> | `npm start`, then open <http://localhost:2412> |
| Needs | the browser | also Node 24.20 or later |
| Programs in the workshop's Linux can reach the internet | no | yes, for example `apt`, `git` and other models. Not when you set `HOST` to let other computers in: [The network](#the-network) |
| Starts without an internet connection | no, your browser loads the files from the website | yes, your browser loads them from your own disk |

In a terminal on your computer:

    git clone https://github.com/opencharly/santas-workshop
    cd santas-workshop
    npm run download     # all files of the website, up to 4 GB; a visitor's browser loads only a part of them. Or: npm run build
    npm start

| Command on your computer | Does |
|---|---|
| `npm run download` | fetches the files, continues after a break, compares every checksum |
| `npm run build` | [builds the kernel, the page and the image](build.md) in about an hour, on an x86-64 computer with Linux, a graphics card and 40 GB of free disk. Finished programs such as Ollama are downloaded and compared with their checksums |
| `npm start` | serves what you downloaded or built last |
| `npm run upload` | [puts your build on Cloudflare](build.md#put-it-on-a-website) and compares every byte |

The settings of these commands are in [`.env`](#settings). **What is kept between visits:** the download, and the home folder of the workshop's Linux. To keep its open programs and everything else as well, choose **Sleep** in the workshop's menu before you close the tab: [Start, Sleep and what is kept](startup-and-storage.md).

## Turn on WebGPU

**Windows, macOS and ChromeOS:** Chrome and Edge have it on by default.

**If your computer runs Linux:** Chrome turns it on by itself only for some graphics cards. For the others:

1. Open `chrome://flags/#enable-vulkan`.
2. Set **Vulkan** to **Enabled**.
3. Click **Relaunch**. Chrome closes and opens your windows again, and keeps the setting.

To undo it, set the flag back to **Default** and relaunch. To try it for one session instead, close
every Chrome window and start Chrome with the flag:

    google-chrome-stable --enable-features=Vulkan

The flag **Unsafe WebGPU Support** (`#enable-unsafe-webgpu`) is not enough on its own. On
our test computer it gave only emulated WebGPU, which runs on the CPU. On Wayland, Chrome
may log that Vulkan is "not compatible"; the models ran on the graphics card all the same.

**With two graphics cards** (often one built into the processor and a separate one), Chrome on Wayland then
draws on one card and puts the page together on the other, and some pictures get lost in between: 3D pages and
other drawings stay empty, without an error. The workshop notices it and lets the processor draw its
windows; the models still run on the graphics card. Other websites may not notice it, so set the flag
back to **Default** if one of them stays empty.

If it still does not work:

- In `chrome://settings/system`, turn on **Use graphics acceleration when available**.
- Update the graphics driver, then restart the computer.
- If `chrome://gpu` says that WebGPU is disabled by a blocklist, also enable
  `chrome://flags/#enable-unsafe-webgpu`.
- On a Windows laptop with two graphics cards, `chrome://flags/#force-high-performance-gpu`
  picks the faster one.

With `npm start`, open `http://localhost:2412` on that same computer: from another one, over plain HTTP, browsers
offer no WebGPU.

## The network

The [website](https://santas-workshop.opencharly.ai) gives Linux no internet, and nothing turns it on there. A workshop on your own
computer has it, while it listens only to that computer.

### Give the workshop the internet

1. Start the workshop on your own computer, in the folder of this repository. While it listens only to this computer, which it does
   unless you set `HOST`, the internet is on:

       npm start

2. Open <http://localhost:2412>, and check it in **Terminal**. The first line of the answer must be `HTTP/2 200`:

       curl -I https://ollama.com

3. If it is refused, look at the two switches. `NET=0` in front of `npm start` turns the internet off for everybody: start again
   without it. In the workshop, **Settings**, **Network** turns it off for you: turn it on there and restart Linux.

Then `sudo apt install`, `git` and `curl` work, and Elf can `pull gemma3:270m`. Grinch stays locked in: its container reaches only Ollama,
with or without the internet.

To turn it off again, start with `NET=0 npm start`. On Windows, in PowerShell, set such a value first: `$env:NET="0"; npm start`. It stays set
until you close that window.

### How it works, and what it may reach

With the internet, `curl`, `git` and `sudo apt install` work as on any computer. Without it, or with it turned off,
everything in the menu works the same: the programs, Qwen and Santa's model, OpenClaw, the workflows and Grinch's container are
all in the image. `test/santas-workshop.mjs` runs with and without a network.

A page in a browser may not open network connections of its own. So the page sends the data to `npm start`, and that opens the
connection on your computer. [Wisp](https://github.com/MercuryWorkshop/wisp-protocol) is the name of the language the two speak, at the
address `/wisp/`.

| | |
|---|---|
| **Open** | every internet address, TCP and UDP |
| **Refused** | your own computer, where your other programs listen, and your home network |
| **Who may use it** | only the workshop's page. Other websites in your browser are refused by their origin |
| **From outside** | nothing: no port of the workshop is open on your computer, unless you set `HOST` |

These and all other settings can also stand in the file `.env`: [Settings](#settings).

| Setting | Does |
|---|---|
| **Settings**, **Network** in the workshop | turns the connection off and on, after a restart of Linux |
| `NET=0 npm start` | no connection for anybody |
| `LAN=1 npm start` | opens your home network too |
| `HOST=0.0.0.0 npm start` | lets other computers open the workshop. Linux then has no internet, because everyone who reaches the page could use your connection. The other computers also need HTTPS: see [A class on a network](#a-class-on-a-network) |
| `NET=1`, with `HOST` set | allows the internet all the same |

Your browser still refuses the page every address but its own (`serve.mjs` sets that
Content-Security-Policy). The menu installs nothing: unkernel's apps that come from the internet, its photo
wallpapers and its choice of other Linux systems are left out. Typing the name of a program that is not
there installs nothing either (`/etc/profile.d/kw-zz-santas-workshop.sh`). What you install with `apt` lasts until you
close the tab, or as long as you use Sleep. OpenClaw's checks for updates stay off.

`node test/proxy.mjs` asks the connection for allowed and refused addresses.

## Settings

Every command reads its settings from the file `.env` in this repository. Copy the template, which explains each one, and change what you need:

    cp .env.example .env

| Setting | Without it | Does |
|---|---|---|
| `PORT`, `HOST` | `2412`, `127.0.0.1` | the address of `npm start` |
| `NET`, `LAN` | | [the internet for Linux](#give-the-workshop-the-internet) |
| `SANTAS_WORKSHOP` | the one that came last | the folder of the workshop that `npm start` starts |
| `WORK` | `santas-workshop/work` | the folder that `npm run build` builds in |
| `IMAGE_COMPRESSION` | `none` | how the image is compressed: `zstd,level=15` for visitors |
| `TEST_PORT`, `CHROME` | `2416`, `google-chrome-stable` | what the preparation of the workshop and the tests use |
| `SITE` | our website | where `npm run upload` puts the workshop, and `npm run download` gets it |
| `PACK_LEVEL` | `1` | how hard the suspended Linux is packed for the upload: 1 is the fastest, 19 is for visitors. Chrome unpacks nothing higher |
| `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` | | [who may upload](build.md#put-it-on-a-website) |

A value on the command line counts more than the file: `PORT=3000 npm start`. Git ignores `.env`, so your token stays on your computer.

**Options of the page.** Put these at the end of the page's address:

| Option | Does |
|---|---|
| `?cpu` | The models and the training use the CPU, not WebGPU |
| `?openclaw=0` | Nothing is loaded, and OpenClaw does not open, until you click it |

## A class on a network

Browsers allow WebGPU and WebAssembly threads only over HTTPS or on localhost. From another computer, over plain HTTP, they offer neither. `npm start`
speaks plain HTTP on 127.0.0.1, port 2412; `HOST` and `PORT` change that. Put a proxy
that adds HTTPS in front of it. With `HOST` set, the workshop has [no internet](#the-network)
unless you also set `NET=1`.

## Check it

`node test/proxy.mjs` asks the connection to the internet for allowed and refused addresses. `node test/santas-workshop.mjs` runs a first visit with and without a network. [How to run them](build.md#one-step-at-a-time).
