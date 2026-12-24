# Experiments

The small tests that led to the workshop. Results are in
[What we measured and learned](../docs/findings.md).

- `burn-native`: trains a tiny network with Burn on Vulkan. For the CPU version,
  replace `wgpu` with `ndarray` in `Cargo.toml` and `Wgpu` with `NdArray` in
  `main.rs`; it also builds for `wasm32-wasip1`.
- `burn-webgpu`: the same network as wasm on the page's WebGPU. Build it for
  `wasm32-unknown-unknown` with `RUSTFLAGS='--cfg getrandom_backend="wasm_js"'`,
  then run `wasm-bindgen --target web`.
- `llama-finetune`: the text for llama.cpp's own trainer, run on
  [stories260K](https://huggingface.co/ggml-org/models/tree/main/tinyllamas):

      llama-finetune --file train.txt --model stories260K.gguf \
        -ngl 99 -c 128 -b 128 -ub 128 -epochs 2 -lr 1e-4 -o tuned.gguf

To run a native x86-64 program through unkernel's Vulkan driver, see
`test/vk/relay.mjs` in the [unkernel repository](https://github.com/pithings/unkernel).
