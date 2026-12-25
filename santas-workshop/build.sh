#!/bin/bash
# Builds the workshop: the Debian image and the page.
#   santas-workshop/build.sh image|kernel|page|proxy|all      WORK=<dir> (default santas-workshop/work) holds everything built
# Every setting: .env.example. IMAGE_COMPRESSION=zstd,level=15 is for visitors, and takes many times longer than none
# Needs podman (with arm64 emulation), node, pnpm and git.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd) root=$(dirname "$here")
# shellcheck source=santas-workshop/settings.sh
. "$here/settings.sh"
export WORK=${WORK:-$here/work}; mkdir -p "$WORK"; WORK=$(cd "$WORK" && pwd)
# unkernel's latest source, of 24 December 2026. It has no release yet, so its kernel and its Vulkan driver are built here; what did
# not change since the last release (its Debian, and the graphics parts in page/release.txt) comes from there
UNKERNEL=0dbb368c2a11c609a415c4dba2f379e6925e1df6 UNKERNEL_RELEASE=v0.3.0-261211-8c60aa6
# The images of Grinch's sandbox. They are in the workshop, so that it needs no network
SUPERVISOR=quay.io/ai-openshell/supervisor:0.1.14 SUPERVISOR_DIGEST=sha256:bb353738f0204e8ca591e5835f572d639ac842e12b3ef89fe192e882c824490c
x86() { podman run --rm --platform linux/amd64 "$@"; }

unkernel() { # its source, in $WORK/unkernel
	local u=$WORK/unkernel; [ -d "$u" ] || git init -q "$u"
	[ "$(git -C "$u" rev-parse -q --verify HEAD)" = $UNKERNEL ] || {
		git -C "$u" fetch -q --depth 1 https://github.com/pithings/unkernel.git $UNKERNEL; git -C "$u" checkout -qf --detach $UNKERNEL; }; }

kernel() { # built once for each version of the source and of our patch, in about 15 minutes
	unkernel; local u patch=$here/kernel/driver.patch source; u=$(realpath "$WORK/unkernel")
	source="$UNKERNEL $(sha256sum <"$patch")"; grep -qsxF "$source" "$WORK/kernel/source" && return
	git -C "$u" checkout -q -- vk; git -C "$u" apply "$patch"
	# unkernel downloads what is not there yet, and Alpine has this one no more (inputs.mjs)
	node "$here/inputs.mjs" "$WORK"; mkdir -p "$u/vendor/downloads"; cp "$WORK"/dl/busybox-static-*.apk "$u/vendor/downloads/"
	podman build -q -t localhost/santas-workshop-kernel "$here/kernel"
	# the host's network: through Podman's own one, git's request for LLVM's 81,307 files, 4 MB long, does not reach GitHub in time (HTTP 408)
	x86 --network=host -v "$u:$u" -v "$here/kernel":/k:ro localhost/santas-workshop-kernel nice -n 19 bash /k/build.sh "$u" >"$WORK/kernel.log" 2>&1 || { tail -20 "$WORK/kernel.log"; exit 1; }
	mkdir -p "$WORK/kernel"; cp "$u/vendor/build/bundle/unkernel.wasm" "$WORK/kernel/"; echo "$source" >"$WORK/kernel/source"; }

containers() { # those images in a store of their own, which Podman in the workshop reads as it is
	local s=$WORK/containers; local p="podman --root $s/store --runroot $s/run --storage-driver overlay"
	[ ! -d "$s" ] || podman unshare rm -rf "$s"; mkdir -p "$s"
	podman build -q --platform linux/arm64 --squash-all --build-context guest="$root/guest" -t localhost/grinch -f "$here/image/grinch.Containerfile" "$here/image"
	podman pull -q --platform linux/arm64 "${SUPERVISOR%:*}@$SUPERVISOR_DIGEST"; podman tag "${SUPERVISOR%:*}@$SUPERVISOR_DIGEST" $SUPERVISOR
	podman save -q --format oci-archive -o "$s/grinch.oci" localhost/grinch; podman save -q --format oci-archive -o "$s/supervisor.oci" $SUPERVISOR
	$p load -q -i "$s/grinch.oci"; $p load -q -i "$s/supervisor.oci"
	podman unshare tar -C "$s/store" --numeric-owner -cf "$1" .; podman unshare rm -rf "$s"; }

context() { # what programs.Containerfile copies
	local c="$WORK/context" d="$WORK/dl" s; s=$c/work/santa
	node "$here/inputs.mjs" "$WORK"
	rm -rf "$c"; mkdir -p "$c/work/node" "$s/programs" "$s/gpu/bin" "$s/gpu/lib/ollama/vulkan" "$s/cpu/bin" "$s/cpu/lib/ollama"
	cp "$here/image/programs.Containerfile" "$c/"
	tar -xJf "$d/node.tar.xz" -C "$c/work/node" --strip-components=1
	cp -R "$here/image/openclaw" "$c/work/openclaw"
	npm ci --prefix "$c/work/openclaw" --cpu=arm64 --os=linux --libc=glibc --ignore-scripts --no-audit --no-fund
	cp --reflink=auto "$d/qwen.gguf" "$d/eyes.gguf" "$here"/image/Modelfile* "$root/guest/adapter.bin" "$s/"
	local l=$s/gpu/lib/ollama deb t p; t=$(mktemp -d -p "$WORK")
	tar xzf "$d/llama-vulkan.tar.gz" -C "$l" --strip-components=1 --wildcards '*/LICENSE' '*/llama-server' '*/libllama.so*' '*/libllama-common.so*' \
		'*/libllama-server-impl.so' '*/libmtmd.so*' '*/libggml.so*' '*/libggml-base.so*' '*/libggml-cpu-armv8.0_1.so' '*/libggml-vulkan.so'
	mv "$l/libggml-vulkan.so" "$l/vulkan/"
	for deb in libvulkan1 libgomp1 libssl3t64; do (cd "$t" && ar x "$d/$deb.deb" && tar xf data.tar.* && rm data.tar.* control.tar.*); done
	cp -a "$t"/usr/lib/aarch64-linux-gnu/*.so* "$l/"; rm -rf "$t"
	# the published files (programs.txt) are named after Santa; in the image everything about models starts with model-
	cp "$d/programs/santa-llama.arm64" "$l/model-llama"
	for p in llama train; do cp "$d/programs/santa-$p.wasm" "$s/programs/model-$p.wasm"; done
	cp "$d/programs/llama-server.wasm" "$s/cpu/lib/ollama/"
	cp "$here/image/llama-server.sh" "$s/cpu/lib/ollama/llama-server"
	cp "$d/openshell.deb" "$c/work/"
	containers "$c/work/containers.tar"
	cp "$d/ollama" "$s/gpu/bin/"; cp "$d/ollama" "$s/cpu/bin/"
	chmod 755 "$s"/*/bin/ollama "$l/model-llama" "$s"/programs/*.wasm "$s"/cpu/lib/ollama/*
	chmod -R a+rX "$c"; } # here, not in the recipe: there it would copy every file once more

image() {
	podman build -q --platform linux/amd64 --pull=newer -t localhost/santas-workshop-erofs "$here/erofs"
	local base; base=$(cd "$root" && node --input-type=module -e 'import {fetchDistro} from "unkernel/node"; console.log(await fetchDistro("debian"))')
	[ -s "$WORK/base.tar" ] && podman image exists localhost/santas-workshop-base || {
		x86 -v "$WORK":/w -v "$base":/debian.erofs:ro localhost/santas-workshop-erofs sh -ec 'fsck.erofs --extract=/root/x --preserve /debian.erofs >/dev/null; tar -C /root/x --numeric-owner --xattrs -cf /w/base.tar .'
		podman import --arch arm64 --os linux "$WORK/base.tar" localhost/santas-workshop-base >/dev/null; }
	# the programs and models: built again only when something they are made of changes
	local p; p=localhost/santas-workshop-programs:$(cat "$here"/image/{programs.Containerfile,grinch.Containerfile,llama-server.sh,Modelfile*,openclaw/package-lock.json} "$here/inputs.mjs" "$root/programs.txt" "$root"/guest/{adapter.bin,letter-cipher.py,letter?.png} "$here"/image/files/usr/local/lib/santas-workshop/plugins/santa/workflows/* "$base" <(echo $SUPERVISOR_DIGEST) | sha256sum | cut -c1-16)
	podman image exists "$p" || { context; podman build --platform linux/arm64 -t "$p" -f "$WORK/context/programs.Containerfile" "$WORK/context"; }
	# its name says when it was built, in universal time: year, day of the year, hour and minute
	local v name; v=$(date -u +%Y.%j.%H%M); name=santas-workshop:$v
	rm -rf "$WORK/scripts"; mkdir "$WORK/scripts"; cp -R "$here/image/Containerfile" "$here/image/files" "$root/guest" "$WORK/scripts/"; chmod -R a+rX "$WORK/scripts"
	podman build --platform linux/arm64 --build-arg PROGRAMS="$p" -t "localhost/$name" "$WORK/scripts"
	local c; c=$(podman create --platform linux/arm64 "localhost/$name" true)
	podman export "$c" | podman run --rm -i --platform linux/amd64 -v "$WORK":/w -v "$here/erofs":/erofs:ro localhost/santas-workshop-erofs python3 -I /erofs/pack.py /dev/stdin /w/base.tar /w/debian.tar /w/debian.sums
	podman rm "$c" >/dev/null
	unkernel
	x86 -e KW_EROFS_COMPRESS="${IMAGE_COMPRESSION:-none}" -v "$WORK":/w -v "$(realpath "$WORK/unkernel")":/u -v "$here/erofs":/erofs:ro localhost/santas-workshop-erofs sh -ec 'nice -n 19 bash /erofs/pack.sh; rm /w/debian.tar'
	node "$here/erofs/check.mjs" "$WORK/debian.erofs.new" "$WORK/debian.sums"
	mkdir -p "$WORK/distros"; mv "$WORK/debian.erofs.new" "$WORK/distros/debian.erofs"; echo "santas-workshop-$v" >"$WORK/name"; cat "$WORK/name"; ls -l "$WORK/distros"; }

proxy() { # the way to the internet, which serve.mjs offers to the page
	local n=$WORK/proxy/node_modules p; rm -rf "$WORK/proxy"; mkdir -p "$n/@mercuryworkshop/wisp-js"
	cp -R "$root"/node_modules/@mercuryworkshop/wisp-js/{src,package.json,LICENSE} "$n/@mercuryworkshop/wisp-js/"
	for p in ws ipaddr.js; do cp -R "$root/node_modules/$p" "$n/"; done; du -sh "$WORK/proxy"; }

{ # in braces, bash reads it at once: this file may change while it runs
case ${1:-all} in image) image ;; context) context ;; kernel) kernel ;; page) . "$here/page/build.sh" ;; proxy) proxy ;; all) image; . "$here/page/build.sh"; proxy ;; *) sed -n 2,5p "$0"; exit 1 ;; esac
exit; }
