# Building and testing

The compiled programs are in the repository, so you only need this to change them.

    src/build.sh           # everything
    src/build.sh trainer   # Burn, for WASI and for WebGPU
    src/build.sh llama     # santa-llama.wasm and llama-server.wasm
    src/build.sh arm64     # santa-llama for the GPU route

It needs x86-64 Linux with git, curl, cmake, ninja, `aarch64-linux-gnu-g++`, Rust
with the `wasm32-wasip1` and `wasm32-unknown-unknown` targets, and
`wasm-bindgen-cli` 0.2.130.

| Program | Source | Version |
|---|---|---|
| `guest/santa-train.wasm`, `public/burn/` | `src/trainer` | Burn 0.20.1 |
| `guest/santa-llama.wasm`, `guest/llama-server.wasm` | `src/santa-llama.cpp`, llama.cpp | b12674, wasi-sdk 35 |
| `guest/santa-llama.arm64` | `src/santa-llama.cpp` | headers of b12651, the release Ollama 0.40.18 uses |

`src/wasi-compat` fills in what WASI's C library lacks: sockets, name lookup,
terminal settings, `dlopen`. Most of it only reports "not available".

## Testing

    npm start &
    pip install playwright
    CHROME=/path/to/chrome python3 test/run.py '?cpu'
