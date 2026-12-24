#!/bin/bash
# Builds every program in programs/ from source, on x86-64 Linux.
#   src/build.sh            all of them
#   src/build.sh trainer    only the Burn trainer (also: llama, arm64)
# Needs git, curl, cmake, ninja; Rust with the targets wasm32-wasip1 and
# wasm32-unknown-unknown; wasm-bindgen-cli 0.2.130; aarch64-linux-gnu-g++.
set -e
S=$(cd "$(dirname "$0")" && pwd) K=$(cd "$(dirname "$0")/.." && pwd) X=$S/work
WHAT=${1:-all}
# the same release as in santas-workshop/inputs.mjs
LLAMA=b13683
mkdir -p "$X" "$K/programs"; cd "$X"
want() { [ "$WHAT" = all ] || [ "$WHAT" = "$1" ]; }

if want trainer; then
	export CARGO_TARGET_DIR=$X/target
	cd "$S/trainer"
	RUSTFLAGS='-C target-feature=+simd128,+relaxed-simd' cargo build --locked --release --features cpu --target wasm32-wasip1 --bin santa-train
	cp "$CARGO_TARGET_DIR/wasm32-wasip1/release/santa-train.wasm" "$K/programs/"
	RUSTFLAGS='--cfg getrandom_backend="wasm_js"' cargo build --locked --release --features gpu --lib --target wasm32-unknown-unknown
	wasm-bindgen --target web --no-typescript --remove-name-section --out-dir "$K/programs" "$CARGO_TARGET_DIR/wasm32-unknown-unknown/release/santa_train.wasm"
	cd "$X"
fi

if want llama; then
	[ -d ws ] || { curl -fL https://github.com/WebAssembly/wasi-sdk/releases/download/wasi-sdk-35/wasi-sdk-35.0-x86_64-linux.tar.gz | tar xz; mv wasi-sdk-35.0-x86_64-linux ws; }
	[ -d llama-$LLAMA ] || git clone --depth 1 --branch $LLAMA https://github.com/ggml-org/llama.cpp llama-$LLAMA
	C=$S/wasi-compat T=--target=wasm32-wasip1-threads
	{ sed "s/wasm32-wasi-threads/wasm32-wasip1-threads/; s#\${CMAKE_CURRENT_LIST_DIR}/../../#$X/ws#" ws/share/cmake/wasi-sdk-pthread.cmake; echo "list(APPEND CMAKE_MODULE_PATH $X/ws/share/cmake)"; } >tc.cmake
	# legacy-eh=false: Chrome refuses a module that mixes old and new exception instructions
	F="-I$C -include $C/force.h -pthread -fwasm-exceptions -mllvm -wasm-use-legacy-eh=false -msimd128 -mrelaxed-simd -D_WASI_EMULATED_MMAN -D_WASI_EMULATED_SIGNAL -D_WASI_EMULATED_PROCESS_CLOCKS -D_WASI_EMULATED_GETPID"
	LD="$X/stubs.o -lunwind -lwasi-emulated-mman -lwasi-emulated-signal -lwasi-emulated-process-clocks -lwasi-emulated-getpid -Wl,--import-memory,--export-memory,--max-memory=4294967296 -Wl,-z,stack-size=2097152"
	ws/bin/clang $T $F -O2 -c "$C/stubs.c" -o stubs.o
	cmake -G Ninja -S llama-$LLAMA -B w -DCMAKE_TOOLCHAIN_FILE="$X/tc.cmake" -DCMAKE_BUILD_TYPE=Release -DCMAKE_C_FLAGS="$F" -DCMAKE_CXX_FLAGS="$F" -DCMAKE_EXE_LINKER_FLAGS="$LD" \
		-DBUILD_SHARED_LIBS=OFF -DGGML_OPENMP=OFF -DGGML_NATIVE=OFF -DLLAMA_CURL=OFF -DLLAMA_OPENSSL=OFF -DLLAMA_BUILD_TESTS=OFF -DLLAMA_BUILD_TOOLS=ON -DLLAMA_BUILD_SERVER=ON -DLLAMA_BUILD_UI=OFF -DLLAMA_SUBPROCESS=OFF
	ninja -C w llama-server
	cp w/bin/llama-server* "$K/programs/llama-server.wasm"
	ws/bin/clang++ $T $F -O3 -std=c++17 -Illama-$LLAMA/include -Illama-$LLAMA/ggml/include "$S/santa-llama.cpp" \
		w/src/libllama.a w/ggml/src/libggml.a w/ggml/src/libggml-cpu.a w/ggml/src/libggml-base.a $LD -Wl,--strip-debug -o "$K/programs/santa-llama.wasm"
fi

if want arm64; then # for the GPU route: linked to llama.cpp's own Vulkan release
	[ -d llama-$LLAMA ] || git clone --depth 1 --branch $LLAMA https://github.com/ggml-org/llama.cpp llama-$LLAMA
	[ -d rel ] || { mkdir rel; curl -fL https://github.com/ggml-org/llama.cpp/releases/download/$LLAMA/llama-$LLAMA-bin-ubuntu-vulkan-arm64.tar.gz | tar xz -C rel --strip-components=1; }
	aarch64-linux-gnu-g++ -O2 -std=c++17 -static-libstdc++ -static-libgcc -Illama-$LLAMA/include -Illama-$LLAMA/ggml/include "$S/santa-llama.cpp" \
		-o "$K/programs/santa-llama.arm64" -Lrel -lllama -lggml -lggml-base -Wl,-rpath,'$ORIGIN' -Wl,--allow-shlib-undefined
fi
