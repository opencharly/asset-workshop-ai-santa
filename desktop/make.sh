#!/bin/bash
# Everything from the source to the website, with one command:
#   desktop/make.sh                 a version to test: build sleep test
#   desktop/make.sh website         the one for visitors: build sleep test publish, compressed
#   desktop/make.sh release <n>     the same, and the files of the release workshop-<n> instead of the website
# or only some steps, in this order:
#   desktop/make.sh build           the image and the page (desktop/build.sh)
#   desktop/make.sh quick           the tests that need no desktop, all at once
#   desktop/make.sh sleep           the sleeping machine (desktop/suspend.mjs)
#   desktop/make.sh browser [NAME…] the tests in Chrome, one after the other: see TESTS below
#   desktop/make.sh speed           a visit as over the internet: what it fetches, and what it waits for
#   desktop/make.sh publish         on the website (publish/publish.sh)
# WORK=<dir> (default desktop/work) holds what is built, WORK/logs what each step wrote, WORK/pictures the screenshots.
# A step that fails ends it. FINAL=1 compresses the image; without it every start is as fast on this computer.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd) root=$(dirname "$here"); cd "$root"
export WORK=${WORK:-$here/work}; mkdir -p "$WORK/logs" "$WORK/tmp"; WORK=$(cd "$WORK" && pwd)
export DESKTOP=$WORK TMPDIR=$WORK/tmp PORT=${PORT:-2416}
# name, test/<file>.mjs, the end of the address, and "offline" for a computer without any network
TESTS=("cpus cpus" "gpu gpu" "grinch grinch" "keep keep" "desktop desktop" "programs programs" "grinch-offline grinch / offline" "desktop-offline desktop / offline" "desktop-cpu desktop /?cpu")

run() { # NAME COMMAND…: a line when it ends, and its last lines if it failed
	local n=$1 t=$SECONDS r=0; shift; "$@" >"$WORK/logs/$n.log" 2>&1 || r=$?
	printf '%s  %-16s %4d s  %s\n' "$(date +%T)" "$n" $((SECONDS - t)) "$([ $r = 0 ] && echo ok || echo "FAILED, see $WORK/logs/$n.log")"
	[ $r = 0 ] || { grep -E "FAIL|rror" "$WORK/logs/$n.log" | tail -n 8 | cut -c1-300; tail -n 4 "$WORK/logs/$n.log" | cut -c1-300; return 1; }; }

build() { [ -d node_modules/unkernel ] || run npm npm ci --no-audit --no-fund; run image desktop/build.sh image; run page desktop/build.sh page; run proxy desktop/build.sh proxy; }

sleep_() { run sleep env PORT=$((PORT - 1)) node desktop/suspend.mjs; run whole node publish/check.mjs "$WORK"; }

quick() {
	[ -d publish/node_modules/wrangler ] || run wrangler npm ci --prefix publish --no-audit --no-fund
	# the npm packages of OpenClaw, as in the image
	local m=$WORK/openclaw; cmp -s "$here/image/openclaw/package-lock.json" "$m/package-lock.json" || { rm -rf "$m"; cp -R "$here/image/openclaw" "$m"; run openclaw npm ci --prefix "$m" --ignore-scripts --no-audit --no-fund; }
	export OPENCLAW_MODULES=$m/package.json; local t p=() bad=0
	for t in letter-cipher plugin santa-plugin model-rule proxy patient; do run "$t" node "test/$t.mjs" & p+=($!); done
	WRANGLER=$root/publish run cloudflare node test/publish.mjs & p+=($!)
	for t in "${p[@]}"; do wait "$t" || bad=1; done; return $bad; }

one() { # a server of its own and one test in Chrome
	local shots=$WORK/pictures/$1 file=$2 query=${3:-/} r=0; rm -rf "$shots"; mkdir -p "$shots"
	node serve.mjs >"$shots/server.log" 2>&1 & local server=$!
	for _ in $(seq 100); do grep -q Ready "$shots/server.log" && break; kill -0 $server || return 1; sleep .1; done
	node "test/$file.mjs" "http://localhost:$PORT$query" "$shots" || r=$?; kill $server; return $r; }
browser() {
	local t bad=0; for t in "${TESTS[@]}"; do
		read -r name file query net <<<"$t"; [ $# = 0 ] || [[ " $* " = *" $name "* ]] || continue
		if [ "$net" = offline ]; then run "$name" unshare -U --map-current-user --keep-caps -n -- bash -c 'ip link set lo up; exec "$0" one "$@"' "$here/make.sh" "$name" "$file" "$query" || bad=1
		else run "$name" one "$name" "$file" "$query" || bad=1; fi; done; return $bad; }

release() { [[ ${1:-} =~ ^[0-9]+$ ]] || { echo "release needs a number" >&2; exit 1; }
	run pack node desktop/pack.mjs "$WORK" "$WORK/release-$1" "https://github.com/opencharly/santas-workshop/releases/download/workshop-$1"
	echo "Commit release.txt and desktop/inputs.mjs. Then this puts it online for everybody:"
	echo "  gh release create workshop-$1 --target main $WORK/release-$1/* THIRD-PARTY.md licenses/llama.cpp.txt"; }

{ step=${1:-all}; shift || true # in braces, bash reads it at once: this file may change while it runs
case $step in
all) build; quick; sleep_; browser ;;
website) export FINAL=1; build; quick; sleep_; browser; run publish publish/publish.sh "$WORK" ;;
release) [[ ${1:-} =~ ^[0-9]+$ ]] || release; export FINAL=1; build; quick; sleep_; browser; release "$1" ;;
build | quick) $step ;; sleep) sleep_ ;; browser) browser "$@" ;; one) one "$@" ;; pack) release "$@" ;;
speed) node test/speed.mjs "$@" ;; publish) run publish publish/publish.sh "$WORK" ;;
*) sed -n '2,15s/^# \?//p' "$0"; exit 1 ;;
esac; exit; }
