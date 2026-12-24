#!/bin/bash
# Run in the workshop's Linux (test/santas-workshop.mjs does):  network.sh online|offline
# What runs inside always works. With internet, websites can be reached, but never your computer or your home network.
bad=0
code() { curl -sS -m 15 -o "${out:-/dev/null}" -w '%{http_code}' "$@" 2>/tmp/network.err; }
blocked() { local c; c=$(code -g "$2" -m 8); if [ "$c" = 000 ]; then echo "blocked: $1 ($(cut -c1-90 /tmp/network.err))"; else echo "REACHED: $1, HTTP $c"; bad=1; fi; }
works() { local c; c=$(code "${@:2}"); if [ "$c" = 200 ]; then echo "works: $1"; else echo "NOT ANSWERING: $1, HTTP $c $(cat /tmp/network.err)"; bad=1; fi; }
# first the inside, which shows that curl works
works "Ollama" http://127.0.0.1:11434/api/version
out=/tmp/network.out; works "Ollama's answer" http://127.0.0.1:11434/api/generate -d '{"model":"qwen","prompt":"Hello","stream":false,"options":{"num_predict":8}}'; out=
grep -q '"response":"[^"]' /tmp/network.out || { echo "NO ANSWER from Ollama's model"; bad=1; }
works "OpenClaw" http://127.0.0.1:18789/readyz
site=works; [ "$1" = online ] || site=blocked
$site "a website, https" https://example.com/
$site "a website, http" http://deb.debian.org/debian/dists/trixie/InRelease
if [ "$1" = online ]; then
	if timeout 100 sudo apt-get update -qq 2>/tmp/network.err && [ ! -s /tmp/network.err ]; then echo "works: apt"; else echo "NOT WORKING: apt $(tail -n 2 /tmp/network.err)"; bad=1; fi
fi
blocked "a home network" http://192.168.1.1/
blocked "the computer it runs on, by its address in here" http://10.0.2.2/
for h in ${HOST_ADDRESSES}; do blocked "the computer it runs on, by its own address" "http://$h/"; done
exit $bad
