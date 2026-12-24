#!/bin/bash
# Everything from the source to the website, with one command:
#   santas-workshop/make.sh                 a version to test: build sleep test
#   santas-workshop/make.sh website         the one for visitors: build sleep test upload, compressed
# or only some steps, in this order:
#   santas-workshop/make.sh build           the image and the page (santas-workshop/build.sh)
#   santas-workshop/make.sh quick           the tests that need no running workshop, all at once
#   santas-workshop/make.sh sleep           the sleeping machine (santas-workshop/suspend.mjs)
#   santas-workshop/make.sh browser [NAME…] the tests in Chrome, one after the other: see TESTS below
#   santas-workshop/make.sh speed           a visit as over the internet: what it fetches, and what it waits for
#   santas-workshop/make.sh upload          on the website (upload/upload.sh)
# WORK=<dir> (default santas-workshop/work) holds what is built, WORK/logs what each step wrote, WORK/pictures the screenshots.
# A step that fails ends it. Every setting: .env.example. The image is compressed only for visitors (IMAGE_COMPRESSION)
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd) root=$(dirname "$here"); cd "$root"
# shellcheck source=santas-workshop/settings.sh
. "$here/settings.sh"
export WORK=${WORK:-$here/work}; mkdir -p "$WORK/logs" "$WORK/tmp"; WORK=$(cd "$WORK" && pwd)
export SANTAS_WORKSHOP=$WORK TMPDIR=$WORK/tmp PORT=${TEST_PORT:-2416}
# name, test/<file>.mjs, the end of the address, and "offline" for a computer without any network
TESTS=("cpus cpus" "gpu gpu" "grinch grinch" "keep keep" "santas-workshop santas-workshop" "programs programs" "grinch-offline grinch / offline" "santas-workshop-offline santas-workshop / offline" "santas-workshop-cpu santas-workshop /?cpu")

run() { # NAME COMMAND…: a line when it ends, and its last lines if it failed
	local n=$1 t=$SECONDS r=0; shift; "$@" >"$WORK/logs/$n.log" 2>&1 || r=$?
	printf '%s  %-16s %4d s  %s\n' "$(date +%T)" "$n" $((SECONDS - t)) "$([ $r = 0 ] && echo ok || echo "FAILED, see $WORK/logs/$n.log")"
	[ $r = 0 ] || { grep -E "FAIL|rror" "$WORK/logs/$n.log" | tail -n 8 | cut -c1-300; tail -n 4 "$WORK/logs/$n.log" | cut -c1-300; return 1; }; }

build() { [ -d node_modules/unkernel ] || run npm npm ci --no-audit --no-fund; run image santas-workshop/build.sh image; run page santas-workshop/build.sh page; run proxy santas-workshop/build.sh proxy; }

sleep_() { run sleep env PORT=$((PORT - 1)) node santas-workshop/suspend.mjs; run whole node upload/check.mjs "$WORK"; }

quick() {
	[ -d upload/node_modules/wrangler ] || run wrangler npm ci --prefix upload --no-audit --no-fund
	# the npm packages of OpenClaw, as in the image
	local m=$WORK/openclaw; cmp -s "$here/image/openclaw/package-lock.json" "$m/package-lock.json" || { rm -rf "$m"; cp -R "$here/image/openclaw" "$m"; run openclaw npm ci --prefix "$m" --ignore-scripts --no-audit --no-fund; }
	export OPENCLAW_MODULES=$m/package.json; local t p=() bad=0
	for t in letter-cipher plugin santa-plugin keep-home model-rule proxy patient; do run "$t" node "test/$t.mjs" & p+=($!); done
	WRANGLER=$root/upload run cloudflare node test/upload.mjs & p+=($!)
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

{ step=${1:-all}; shift || true # in braces, bash reads it at once: this file may change while it runs
case $step in build | quick | sleep | upload) [ $# = 0 ] || { echo "one step at a time: santas-workshop/make.sh $step" >&2; exit 2; } ;; esac
case $step in
all) build; quick; sleep_; browser ;;
website) export IMAGE_COMPRESSION=zstd,level=15 PACK_LEVEL=15; build; quick; sleep_; browser; run upload upload/upload.sh "$WORK" ;;
build | quick) $step ;; sleep) sleep_ ;; browser) browser "$@" ;; one) one "$@" ;;
speed) node test/speed.mjs "$@" ;; upload) run upload upload/upload.sh "$WORK" ;;
*) sed -n '2,14s/^# \?//p' "$0"; exit 1 ;;
esac; exit; }
