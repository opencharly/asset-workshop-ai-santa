# Third-party software

**Compiled into the programs of this repository's `programs-*` releases**

| Where | What | License |
|---|---|---|
| `llama-server.wasm`, `santa-llama.*` | [llama.cpp](https://github.com/ggml-org/llama.cpp) and its bundled libraries | MIT ([text](licenses/llama.cpp.txt)) |
| the same, `.wasm` | [wasi-libc and LLVM runtime libraries](https://github.com/WebAssembly/wasi-sdk) | Apache-2.0 with LLVM exception, MIT and others |
| `santa-train.wasm`, `santa_train*` | [Burn](https://github.com/tracel-ai/burn), wgpu, wasm-bindgen and other Rust crates (`src/trainer/Cargo.lock`) | mostly MIT or Apache-2.0 |

**Downloaded on the first start, not stored here**

| What | License |
|---|---|
| [unkernel](https://github.com/pithings/unkernel) SDK / kernel | MIT / GPL-2.0 |
| Debian 13 image and three Debian packages | various |
| [Ollama](https://github.com/ollama/ollama) | MIT |
| llama.cpp's Vulkan release | MIT |
| [Qwen3.5 0.8B](https://huggingface.co/Qwen/Qwen3.5-0.8B), model and image reader as GGUF by [Unsloth](https://huggingface.co/unsloth/Qwen3.5-0.8B-GGUF) | Apache-2.0 |
| [xterm.js](https://github.com/xtermjs/xterm.js) | MIT |
