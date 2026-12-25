#!/bin/bash
# unkernel.wasm (its kernel and emulator, and its driver for graphics cards, with driver.patch)
# from unkernel's source in $1, by the steps of its own release (.github/workflows/release.yml)
set -euo pipefail; cd "$1"
export KW_RELEASE=1 KW_SMP=1 HOME=/tmp/home GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=safe.directory GIT_CONFIG_VALUE_0='*'; mkdir -p $HOME
# When its start system exists, unkernel puts both kernels together after each step, and fails while one of them is still the last version's: so it goes first
rm -rf vendor/build/initramfs
for step in toolchain binaryen kernel smp datadisk base; do kernel/build.sh $step; done
