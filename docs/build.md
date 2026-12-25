# Build it

This page answers: how to build the whole workshop from this repository, how to run its tests, how to make the build small and fast for visitors, and how to put it on a website of your own. Read it if you want to change the workshop, not only use it. To start a finished one, see [Run it yourself](run.md).

## In short

- **`npm run build` builds everything** in about an hour: unkernel's kernel, the page, the Debian image with all programs and models, and the suspended Linux.
- **It needs** Linux on x86-64 with a graphics card, Chrome, Podman and 40 GB of free disk.
- **`santas-workshop/make.sh` runs the steps and the tests** one at a time.
- **`npm run upload` puts a build on Cloudflare** and compares every byte.
- **The settings** of all these commands are in the file `.env`: [Settings](run.md#settings).

## The whole build

    npm run build
    npm start

The first command builds the workshop on your computer, the second starts it on <http://localhost:2412>. The first build takes about an hour:
15 minutes for unkernel's kernel, 25 for the suspended Linux, and the rest for downloads, programs and the page. Later builds
take about half an hour. The result lies in `santas-workshop/work`: `page` is the website, with the Linux image in `page/distros`, and `state` is the suspended
Linux. `name` holds its name, `santas-workshop-YEAR.DAY.TIME`, after the time (UTC) at which the image was built.

You need Linux on x86-64 with a screen, a graphics card and 40 GB of free disk space. Programs: Node 24.20 or later, pnpm, git, curl, ar (binutils), xz, zstd, podman,
`unshare` (util-linux) and `ip` (iproute2). Chrome must be called `google-chrome-stable`; for another name set `CHROME=<program>`.

Podman must also run ARM programs. On Debian and Ubuntu, `sudo apt install qemu-user-static` adds that. Check it: the answer must be `aarch64`:

    podman run --rm --platform linux/arm64 docker.io/library/debian uname -m

## One step at a time

`npm run build` is `santas-workshop/make.sh build` and `santas-workshop/make.sh sleep`. The same script has the tests:

| Command | What it does |
|---|---|
| `santas-workshop/make.sh build` | the image and the page |
| `santas-workshop/make.sh quick` | the tests that need no running workshop, all at once |
| `santas-workshop/make.sh sleep` | the suspended Linux |
| `santas-workshop/make.sh browser` | the tests in Chrome, also without a network and without the graphics card. `santas-workshop/make.sh browser grinch keep` runs only these two |
| `santas-workshop/make.sh speed` | what a visitor over the internet waits for |
| `santas-workshop/make.sh` | all of it, except `speed` |
| `santas-workshop/make.sh website` | the version for visitors, compressed: all of it, and then the upload |

It stops at the first thing that is not right. `test/requests.mjs` and `test/souls.mjs` run only by hand: they ask an Ollama of their own, with the workshop's models.

`WORK=<folder>` in front of any of these commands, or of `npm run build` and `npm run upload`, builds somewhere else than in `santas-workshop/work`, so a new version can grow beside the one in use.
`SANTAS_WORKSHOP=<folder> npm start` starts that one. In the folder, `logs` holds what each step wrote and `pictures` the screenshots of the tests.

To run one test by hand, run `npm ci` once, start the workshop, and then, in a second terminal, `node test/keep.mjs`. `test/proxy.mjs` starts its own
server: `SANTAS_WORKSHOP=santas-workshop/work node test/proxy.mjs`.

| Part | What it is |
|---|---|
| `santas-workshop/image` | the recipe of the Debian image and the files it adds |
| `santas-workshop/erofs` | packs the image as erofs, a read-only Linux file system, with unkernel's own packer: equal parts of the two models once, and compares every file with the original |
| `santas-workshop/page` | our apps and a small patch for unkernel's page, fetched at a pinned commit |
| `santas-workshop/kernel` | builds unkernel's kernel, emulator and Vulkan driver from its source, which has no release yet, with our fix for the driver (`driver.patch`, [why](findings.md#traps)) |
| `santas-workshop/suspend.mjs` | makes the suspended Linux |
| `santas-workshop/make.sh` | runs all of it, and the tests |
| `santas-workshop/download.mjs` | `npm run download`: gets the finished workshop from the website, and checks every file |
| `upload/` | `npm run upload`: puts the workshop on the website |

`santas-workshop/build.sh image`, `page` and `proxy` build one part. Run `npm ci` once before, and build the image before the page. What did not change comes from the build before: the
kernel and the Vulkan driver are compiled once for each version of unkernel and of `driver.patch`, in about 15 minutes, and the programs and models are installed again only when their
recipe changes.

The page, the image and the suspended Linux belong together. A new image or page needs a new suspended Linux.

The build downloads the images of Grinch's container once and puts them into the workshop. Every download is
checked against a fixed checksum. OpenShell replaces its prerelease package at the same address, so our website has a copy of the
one we use.

## Optimize it for visitors

A test version is not compressed: it is ready sooner, and on the same computer nothing has to travel.
`IMAGE_COMPRESSION=zstd,level=15 npm run build` makes the compressed one, and `PACK_LEVEL=19 npm run upload` packs the suspended Linux
as small as it gets.

| | Not compressed | As visitors get it |
|---|---|---|
| The image | 2.95 GB | 1.59 GB, of which a visit reads 1.03 GB. The models in it stay uncompressed: they hardly shrink, and the emulated CPU would have to unpack them |
| The suspended Linux and its disk | 2.3 GB | 0.54 GB. Chrome itself unpacks it, level 19 as fast as level 15 |
| Until everything is ready, a visitor downloads | | 1.6 GB |

What a visitor over the internet waits for is the download, and each trip to the server and back. So:

- **The image is compressed** with zstd at level 15, in blocks of 128 KiB. The browser fetches only the parts that
  Linux reads, so small blocks count for more than the smallest file.
- **The models stay as they are.** They hardly shrink, and Linux would unpack 800 MB on its emulated processor each
  time Qwen loads. Santa's model shares its blocks with Qwen, and adds 4 MB instead of 800.
- **The Linux arrives suspended.** Without it, Linux starts from the image, and everything needs 4 to 8 minutes on the emulated processor.
- **The programs that waking up needs are in its memory.** Read from the image, they are some 370 small parts, one after the other:
  35 seconds of waiting for a server that is 130 ms away. `santas-workshop/suspend.mjs` makes Linux forget all files, does what waking up does and lets
  Elf answer once. Only the models are then taken out of memory again: Linux reads them in large parts, straight onto the graphics card.
  unkernel empties this memory before every Sleep, except when it is told not to (`dropCaches`).
- **Nothing is fetched in advance.** unkernel's images begin with the files of a start, which the browser fetches at once. Ours does not
  start, so these 471 MB only delayed the rest.
- **The suspended Linux and its disk are mostly empty** and travel as zstd.

**On a slow or bad line** the workshop takes longer, but it arrives:

- **The visitor reads how far it is:** percent and time left until the Linux wakes up, then the MB of each model that are here.
- **A connection that breaks loses little.** The suspended Linux comes in files of 60 MiB, four at a time, and only the broken file is
  asked for again (`santas-workshop/page/santa/seed.ts`). A part of the image goes on at the byte where it stopped, also when nothing has come for
  half a minute (`santas-workshop/page/santa/patient.ts`). To Linux it would otherwise be a broken disk, and the program that was reading would end.
- **Nothing gives up because it takes long.** unkernel's page waits 20 seconds for the kernel to start, and counted the download as part of
  that. Here it begins to count when the suspended Linux is there. Ollama gives up on a model after 5 minutes without progress; here after 2 hours.

`santas-workshop/make.sh speed` makes such a visit: when each step is ready, and how many parts the browser asked for. Then it loads the page again and counts what the second visit downloads. `RATE=<MB per second>`
and `DELAY=<ms>` set the line, 12 and 130 without them. With `BREAK=1` its connections also break, fall silent, and are gone for 20 seconds.

## Put it on a website

Build the compressed version first, then upload it:

    IMAGE_COMPRESSION=zstd,level=15 npm run build
    PACK_LEVEL=19 npm run upload

Without the two settings, everything is faster to build and to upload, but your visitors download much more. The website is at Cloudflare; ours is https://santas-workshop.opencharly.ai. The script needs a file
`.env` in the repository, which git ignores:

    CLOUDFLARE_API_TOKEN=…
    CLOUDFLARE_ACCOUNT_ID=…
    SITE=https://workshop.example.com

`SITE` is your own address, `NAME.DOMAIN`; without it, the script takes ours. The domain must be in your Cloudflare account, and R2, Cloudflare's storage, must be turned on
there. Make the token in Cloudflare's dashboard, in your profile under **API Tokens**, as a custom token. It needs four rights: for the account, to edit
Cloudflare Pages and Workers R2 Storage; for the domain, to read the zone and edit its DNS. The dashboard also shows your account ID. The script makes the rest: a project and a storage called NAME, and the
address.

1. **Check:** the page, the image and the suspended Linux have to belong together, or nothing is sent.
2. **Cut:** Cloudflare Pages takes files up to 25 MiB. Larger ones, the image and the suspended Linux, go to
   Cloudflare's storage R2 in pieces of 250 MB, and a function of the page (`upload/functions`) puts them together.
   The suspended Linux and its disk are compressed with zstd, which Chrome unpacks by itself.
   `files.json` in R2 tells the function which pieces a file has. The address of each file of the suspended Linux names the one it belongs to.
3. **Send:** first the large pieces that are not there yet, then the page. So a visitor gets the old workshop or the
   new one, never a mix, and an open tab keeps its own until the version after.
4. **Wait** until everybody gets the new version. For about a minute Cloudflare answers partly with the old one. A visitor who comes just
   then reads that the elves are putting a new one online, and gets it when it is there. What is not there is answered with 404, never
   with the page itself, which would end up on Linux's disk.
5. **Compare:** parts of the image, the whole suspended Linux and every file of the page have to come back from the website
   exactly as they are here.

`santas-workshop/make.sh quick` also asks Cloudflare's server and `serve.mjs` the same questions on this computer, without an account. Alone:

    npm ci --prefix upload
    WRANGLER=$PWD/upload node test/upload.mjs

On the website the workshop's Linux has no internet: the proxy for it is part of `serve.mjs` ([The network](run.md#the-network)).

**`npm run download`** reads `workshop/list.json` on the website, which has the workshop's name and every file with its SHA-256. The files go to `cache/`,
under that name, and an earlier version is deleted. `SITE=https://workshop.example.com npm run download` takes another website.

## The compiled programs

These are our own compiled programs, which
the workshop's image takes from the address in `programs.txt`. You only need to
build them to change them.

    src/build.sh           # everything
    src/build.sh trainer   # Burn, for WASI and for WebGPU
    src/build.sh llama     # santa-llama.wasm and llama-server.wasm
    src/build.sh arm64     # santa-llama for the GPU route

It needs x86-64 Linux with git, curl, cmake, ninja, `aarch64-linux-gnu-g++`, Rust
with the `wasm32-wasip1` and `wasm32-unknown-unknown` targets, and
`wasm-bindgen-cli` 0.2.131.

| Program | Source | Version |
|---|---|---|
| `santa-train.wasm`, `santa_train.js`, `santa_train_bg.wasm` | `src/trainer` | Burn 0.22.1 |
| `santa-llama.wasm`, `llama-server.wasm` | `src/santa-llama.cpp`, llama.cpp | b13710, wasi-sdk 35 |
| `santa-llama.arm64` | `src/santa-llama.cpp` | headers of b13710, the release whose `llama-server` the workshop's Ollama starts |

In the workshop these programs have other names: `santa-llama` is `model-llama` there, and `santa-train` is `model-train`.

`src/wasi-compat` fills in what WASI's C library lacks: sockets, name lookup,
terminal settings, `dlopen`. Most of it only reports "not available".

The build writes into `programs/`. To try them in a workshop, copy them and write their checksums into `programs.txt`, below its first
line:

    mkdir -p santas-workshop/work/dl/programs
    cp programs/* santas-workshop/work/dl/programs/
    sha256sum programs/* | sed 's# programs/# #'

Then `npm run build` uses them.

### Publishing them

`npm run upload` puts the programs on the website with everything else, together with `THIRD-PARTY.md` and `licenses/llama.cpp.txt`:
<https://santas-workshop.opencharly.ai/parts/programs/THIRD-PARTY.md>. The first line of `programs.txt` is that address, and the
checksums follow. `npm run build` loads the programs from there and stops if a checksum is wrong. The website holds one set, the one
of `programs.txt`. For a website of your own, change the address too.
