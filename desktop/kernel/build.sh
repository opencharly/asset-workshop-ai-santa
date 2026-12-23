#!/bin/bash
# unkernel.wasm (its kernel and emulator) from unkernel's unchanged source in $1, by the
# steps of its own release (.github/workflows/release.yml)
set -euo pipefail; cd "$1"
export KW_RELEASE=1 KW_SMP=1 HOME=/tmp/home GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=safe.directory GIT_CONFIG_VALUE_0='*'; mkdir -p $HOME
for step in toolchain binaryen kernel smp datadisk base; do kernel/build.sh $step; done
