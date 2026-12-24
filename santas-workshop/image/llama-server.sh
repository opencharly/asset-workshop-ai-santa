#!/bin/sh
# llama.cpp's llama-server as a WASI program on the browser's own wasm engine
port= prev=
for a; do [ "$prev" = --port ] && port=$a; prev=$a; done
[ -n "$port" ] && export KWWASI_TCPLISTEN=127.0.0.1:$port
exec "$(dirname "$0")/llama-server.wasm" "$@"
