#!/bin/bash
# Run in the desktop's Linux (test/desktop.mjs does): nothing outside can be reached, what runs inside can.
bad=0
code() { curl -sS -m 15 -o "${out:-/dev/null}" -w '%{http_code}' "$@" 2>/tmp/network.err; }
blocked() { local c; c=$(code -g "$2" -m 8); if [ "$c" = 000 ]; then echo "blocked: $1 ($(cut -c1-90 /tmp/network.err))"; else echo "REACHED: $1, HTTP $c"; bad=1; fi; }
works() { local c; c=$(code "${@:2}"); if [ "$c" = 200 ]; then echo "works: $1"; else echo "NOT ANSWERING: $1, HTTP $c $(cat /tmp/network.err)"; bad=1; fi; }
# first the inside, which shows that curl works
works "Ollama" http://127.0.0.1:11434/api/version
out=/tmp/network.out; works "Ollama's answer" http://127.0.0.1:11434/api/generate -d '{"model":"santa","prompt":"Hello","stream":false,"options":{"num_predict":8}}'; out=
grep -q '"response":"[^"]' /tmp/network.out || { echo "NO ANSWER from Ollama's model"; bad=1; }
works "OpenClaw" http://127.0.0.1:18789/readyz
blocked "a website by its name" https://example.com/
blocked "an internet address" https://1.1.1.1/
blocked "an internet address, http" http://1.1.1.1/
blocked "an IPv6 internet address" 'http://[2606:4700:4700::1111]/'
blocked "a home network" http://192.168.1.1/
blocked "the computer it runs on" http://10.0.2.2/
exit $bad
