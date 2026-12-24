# The compiled programs

How the whole workshop is built is in [The workshop](workshop.md#build-it). This page is about our own compiled programs, which
the workshop's image takes from the release named in `programs.txt`. You only need to
build them to change them.

    src/build.sh           # everything
    src/build.sh trainer   # Burn, for WASI and for WebGPU
    src/build.sh llama     # santa-llama.wasm and llama-server.wasm
    src/build.sh arm64     # santa-llama for the GPU route

It needs x86-64 Linux with git, curl, cmake, ninja, `aarch64-linux-gnu-g++`, Rust
with the `wasm32-wasip1` and `wasm32-unknown-unknown` targets, and
`wasm-bindgen-cli` 0.2.130.

| Program | Source | Version |
|---|---|---|
| `santa-train.wasm`, `santa_train.js`, `santa_train_bg.wasm` | `src/trainer` | Burn 0.20.1 |
| `santa-llama.wasm`, `llama-server.wasm` | `src/santa-llama.cpp`, llama.cpp | b12674, wasi-sdk 35 |
| `santa-llama.arm64` | `src/santa-llama.cpp` | headers of b12651, the release Ollama 0.40.18 uses |

In the workshop these programs have other names: `santa-llama` is `model-llama` there, and `santa-train` is `model-train`.

`src/wasi-compat` fills in what WASI's C library lacks: sockets, name lookup,
terminal settings, `dlopen`. Most of it only reports "not available".

The build writes into `programs/`. To try them in a workshop, copy them and write their checksums into `programs.txt`, below its first
line:

    mkdir -p desktop/work/dl/programs
    cp programs/* desktop/work/dl/programs/
    sha256sum programs/* | sed 's# programs/# #'

Then `npm run build` uses them.

## Publishing them

A release holds one set of programs and never changes. For a new set, take the next
number, attach the programs with `THIRD-PARTY.md` and `licenses/llama.cpp.txt`, and
update `programs.txt`. Its first line is the release's download address, which ends in
`/releases/download/programs-<n>`; the checksums follow. In your own copy on GitHub, change that address too:

    gh release create programs-<n> --target main programs/* THIRD-PARTY.md licenses/llama.cpp.txt
    sha256sum programs/* | sed 's# programs/# #'
