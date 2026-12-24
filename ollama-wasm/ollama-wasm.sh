#!/bin/bash
# Ollama in unkernel's Debian guest, its llama-server running as a WASI program
# on the host's wasm engine (CPU, no GPU). Uses the llama-server.wasm
# next to this script or in ../programs, else downloads the one ../programs.txt names.
#   ./ollama-wasm.sh                      Qwen2.5 0.5B Instruct
#   GGUF=URL|PATH NAME=x ./ollama-wasm.sh another small model
#   ./ollama-wasm.sh "a question"         one answer, then exit
set -e
VER=v0.40.25 SHA=82cdaa77537f867144c913bd90291aa9d6a2a6aaeafc2b45c485ce28233afb1e
HERE=$(cd "$(dirname "$0")" && pwd) D=$HOME/.local/share/ollama-wasm
GGUF=${GGUF:-https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/qwen2.5-0.5b-instruct-q4_k_m.gguf}
NAME=${NAME:-qwen-small}
command -v curl zstd >/dev/null && command -v zstd >/dev/null || { sudo apt-get update; sudo apt-get install -y curl zstd; }
mkdir -p "$D/bin" "$D/lib/ollama" "$D/models"
if ! echo "$SHA  $D/bin/ollama" | sha256sum -c --status 2>/dev/null; then
	curl -fL# -r 0-12582911 -o "$D/head.zst" "https://github.com/ollama/ollama/releases/download/$VER/ollama-linux-arm64.tar.zst"
	{ zstd -dc "$D/head.zst" 2>/dev/null | tar x -C "$D" --occurrence=1 bin/ollama; } 2>/dev/null || true
	rm -f "$D/head.zst"
	echo "$SHA  $D/bin/ollama" | sha256sum -c --status || { echo "Ollama download failed its checksum" >&2; exit 1; }
fi
WASM=$HERE/llama-server.wasm; [ -e "$WASM" ] || WASM=$HERE/../programs/llama-server.wasm
if [ ! -e "$WASM" ]; then
	WASM=$D/llama-server.wasm
	sum=$(grep ' llama-server.wasm$' "$HERE/../programs.txt" | cut -d' ' -f1)
	echo "$sum  $WASM" | sha256sum -c --status 2>/dev/null || curl -fL# -o "$WASM" "$(head -n1 "$HERE/../programs.txt")/llama-server.wasm"
	echo "$sum  $WASM" | sha256sum -c --status || { echo "llama-server.wasm failed its checksum" >&2; exit 1; }
fi
cp "$HERE/llama-server" "$WASM" "$D/lib/ollama/"; chmod +x "$D/lib/ollama/"*
export OLLAMA_HOST=127.0.0.1:11434 OLLAMA_NO_CLOUD=1 OLLAMA_KEEP_ALIVE=-1 OLLAMA_CONTEXT_LENGTH=${CTX:-2048}
export LLAMA_ARG_THREADS=${THREADS:-2}
setsid "$D/bin/ollama" serve >"$D/ollama.log" 2>&1 </dev/null & SRV=$!
trap 'kill $SRV 2>/dev/null' EXIT
for i in $(seq 150); do curl -fs $OLLAMA_HOST/api/version >/dev/null && break; sleep .2; done
if ! "$D/bin/ollama" show "$NAME" >/dev/null 2>&1; then
	f=$GGUF; case $GGUF in http*) f=$D/models/$NAME.gguf; [ -s "$f" ] || { curl -fL# -o "$f.part" "$GGUF" && mv "$f.part" "$f"; } ;; esac
	echo "FROM $(realpath "$f")" >"$D/Modelfile"
	"$D/bin/ollama" create "$NAME" -f "$D/Modelfile"
	case $GGUF in http*) rm -f "$f" ;; esac
fi
"$D/bin/ollama" run "$NAME" "$@"
