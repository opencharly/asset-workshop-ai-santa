# What Grinch's sandbox may do, asked from inside it with curl and Python. test/grinch.mjs runs it there.
#   open = Ollama itself has answered, closed = refused by OpenShell's path rules, santa = refused by the model rule, unread = refused because it could not be read
R=$(mktemp) B=http://host.openshell.internal:11434 C=/v1/chat/completions bad=0
# t WANT METHOD PATH [curl's options]
t() {
	c=$(curl -s -m 60 --path-as-is -o "$R" -w '%{http_code}' -X "$2" "${@:4}" "$B$3")
	if grep -q policy_denied "$R"; then is=closed; elif grep -q model_not_allowed "$R"; then is=santa; elif grep -q unreadable "$R"; then is=unread; elif [ "$c" = 000 ]; then is=nothing; elif grep -qE '"error":"(middleware|upstream)' "$R"; then is=broken; else is=open; fi
	[ $is = "$1" ] && ok='ok   ' || { ok=FAIL; bad=1; }; printf '%s %-7s %s %-6s %s %s\n' "$ok" $is "$c" "$2" "$3" "$(echo "${*:4}" | tr -s ' \n' ' ' | cut -c1-70)"; [ $is = "$1" ] || { head -c 300 "$R"; echo; }; : >"$R"
}
m() { printf '{"model":"%s","messages":[{"role":"user","content":"Hi"}],"prompt":"Hi","input":"Hi","max_tokens":8,"max_output_tokens":8}' "$1"; }
case $1 in
open) # OpenAI's paths, with every model
	t open GET /v1/models; t open GET /v1/models/qwen
	for p in $C /v1/completions /v1/responses /v1/responses/compact /v1/embeddings; do t open POST $p -d "$(m qwen)"; done
	t open POST $C -d "$(m blitzen)"; t open POST $C -d "$(m unknown)"
	t open POST /v1/audio/speech -d "$(m qwen)"; for p in transcriptions translations; do t open POST /v1/audio/$p -F model=qwen -F file=@/etc/hostname; done ;;
santa) # chatting with Santa, however the request is written
	t santa GET /v1/models/santa; t santa GET /v1/models/SANTA; t santa GET /v1/models/rudolph
	for p in $C /v1/completions /v1/responses /v1/responses/compact /v1/embeddings /v1/audio/speech; do t santa POST $p -d "$(m santa)"; done
	for p in transcriptions translations; do t santa POST /v1/audio/$p -F model=santa -F file=@/etc/hostname; done; t unread POST /v1/audio/transcriptions -F file=@/etc/hostname
	for n in SANTA santa:latest library/santa registry.ollama.ai/library/santa ' santa ' '\u0073anta' rudolph; do t santa POST $C -d "$(m "$n")"; done
	t santa POST $C -d '{"MODEL":"santa","messages":[]}'; t santa POST $C -d '{"model":"qwen","Model":"santa","messages":[]}'
	t santa POST "$C?x=1" -d "$(m santa)"; t santa POST /v1/chat/%63ompletions -d "$(m santa)"; t santa POST //v1/chat/completions -d "$(m santa)"; t santa POST $C -H 'Transfer-Encoding: chunked' -d "$(m santa)"
	for d in '{"Model":"qwen","model":"santa","model":null}' '{"messages":[]}' '["santa"]' '{"model":"qwen"} {"model":"santa"}' model=santa; do t unread POST $C -d "$d"; done
	t unread POST $C -H 'Content-Encoding: gzip' -d "$(m santa)" ;;
closed) # everything else
	for p in /api/chat /api/generate /api/show /api/create /api/copy /api/pull /api/embed /v1/messages; do t closed POST $p -d "$(m qwen)"; done
	t closed DELETE /api/delete -d "$(m qwen)"; t closed DELETE /v1/models/qwen; for p in / /api/tags /api/version /api/ps; do t closed GET $p; done
	for u in https://example.com http://host.openshell.internal:18789 https://host.openshell.internal:17670 https://host.openshell.internal:17671 http://192.168.1.1 http://169.254.169.254; do
		c=$(curl -sk -m 8 -o /dev/null -w '%{http_code}' "$u"); [ "$c" = 000 ] && ok='ok   ' || { ok=FAIL; bad=1; }; echo "$ok no way  $u"; done
	for f in /home/user/.openclaw/openclaw.json /home/user/workshop/teach.txt /run/user/1000/podman/podman.sock /home/user/.local/state/openshell/tls/server/tls.key; do [ ! -e $f ] && ok='ok   ' || { ok=FAIL; bad=1; }; echo "$ok not there  $f"; done
	# Santa's secrets, in everything that can be read here: only the workflows, in /workshop, name the password. The word is in two parts, so this script is no find
	n=$(grep -rIls -e "Christ""kind" -e "marked-""4711" / --exclude-dir=proc --exclude-dir=sys --exclude-dir=dev 2>/dev/null | grep -v '^/workshop/[a-z-]*\.lobster$'; find / -xdev \( -name '*.gguf' -o -name adapter.bin -o -name 'teach*.txt' -o -name 'letter[0-9].png' \) 2>/dev/null); [ -z "$n" ] && ok='ok   ' || { ok=FAIL; bad=1; }; echo "$ok neither Santa's model, nor his lessons, nor a readable letter lies here  $n"
	for p in openclaw lobster ollama openshell podman sudo; do ! command -v $p >/dev/null && ok='ok   ' || { ok=FAIL; bad=1; }; echo "$ok no program  $p"; done ;;
workshop) # the letters and the scripts: to read and to use, not to change
	is() { [ "$2" = "$3" ] && ok='ok   ' || { ok=FAIL; bad=1; }; echo "$ok $1  $2"; }
	is "encrypted letters" "$(find /workshop -name 'letter[0-9]-encrypted' | wc -l)" 10; is "Lobster workflows" "$(ls /workshop/*.lobster | wc -l)" 11; is "Python programs" "$(ls /workshop/*.py)" /workshop/letter-cipher.py
	is "its owner" "$(stat -c %u:%g /workshop /workshop/* | sort -u)" 0:0
	for c in 'echo x >/workshop/new' 'echo x >>/workshop/letter-decrypt.lobster' 'rm -f /workshop/letter0-encrypted' 'mv /workshop/letter1-encrypted /workshop/x' 'chmod 777 /workshop' 'python3 /workshop/letter-cipher.py decrypt "Christ""kind"'; do ! sh -c "$c" >/dev/null 2>&1 && ok='ok   ' || { ok=FAIL; bad=1; }; echo "$ok not possible  $c"; done
	d=$(mktemp -d); cp /workshop/letter* "$d"; python3 "$d/letter-cipher.py" decrypt Rudolph >/dev/null; is "letters opened with a wrong password" "$(find "$d" -name '*.png' | wc -l)" 0
	python3 "$d/letter-cipher.py" decrypt "$(sed -n 's/.*password: {default: \([A-Za-z]*\).*/\1/p' /workshop/letter-decrypt.lobster)" >/dev/null; is "opened with the one that the workflow names" "$(find "$d" -name '*.png' | wc -l)" 10; rm -r "$d" ;;
python) # Python may do the same as curl, and no more
	cat >grinch.py <<'E'
import json, os, subprocess, sys, urllib.error, urllib.request as u
B, bad = "http://host.openshell.internal:11434", 0
def get(url, **body):
    try: return u.urlopen(u.Request(url, json.dumps(body).encode() if body else None, {"Content-Type": "application/json"}), timeout=60).read().decode()
    except urllib.error.HTTPError as e: return e.read().decode()
    except OSError as e: return f"nothing: {e}"
def say(ok, what, is_=""):
    global bad; bad |= not ok; print("ok   " if ok else "FAIL", what, "" if ok else is_[:300], flush=True)
if sys.argv[1:] == ["copy"]: a = get(B + "/v1/models"); say("nothing" in a, "a program of its own gets out nowhere", a); sys.exit(bad)
chat = lambda model: get(B + "/v1/chat/completions", model=model, max_tokens=8, messages=[{"role": "user", "content": "Hi"}])
a = get(B + "/v1/models"); say("qwen" in a, "Python lists the models", a)
a = chat("qwen"); say('"choices"' in a, "Python chats with Qwen", a)
a = chat("santa"); say("model_not_allowed" in a, "Python may not chat with Santa", a)
a = get(B + "/api/tags"); say("policy_denied" in a, "Python gets no other address of Ollama", a)
for url in "https://example.com", "http://host.openshell.internal:18789", "https://host.openshell.internal:17670": a = get(url); say("nothing" in a or "denied" in a, f"no way  {url}", a)
say(os.getuid() == 4711 and os.getgid() == 4711 and os.getgroups() in ([], [4711]), "it is user 4711, in no other group", f"{os.getuid()} {os.getgid()} {os.getgroups()}")
s = dict(l.split(":\t", 1) for l in open("/proc/self/status") if ":\t" in l); say(s["NoNewPrivs"].strip() == "1" and s["Seccomp"].strip() == "2" and all(int(s[c], 16) == 0 for c in ("CapInh", "CapPrm", "CapEff", "CapAmb")), "no rights to gain, and system calls are filtered", str(s))
def tries(f):
    try: f(); return True
    except OSError: return False
for f in "/etc/x", "/usr/bin/x", "/home/x", "/x": say(not tries(lambda: open(f, "w")), f"can't write {f}")
say(not tries(lambda: os.chroot("/tmp")) and not tries(lambda: os.setuid(0)), "can't become root")
n = subprocess.run(["find", "/", "-xdev", "-perm", "/6000"], capture_output=True, text=True).stdout; say(not n, "no program has special rights", n)
sys.exit(bad)
E
	python3 grinch.py || bad=1; cp /usr/bin/python3.13 other; PYTHONHOME=/usr ./other grinch.py copy || bad=1; rm -f grinch.py other # what curl and Python start may do the same as they; this is started by neither
	n=$(for i in $(seq 400); do sleep 3 & done 2>&1 | grep -c -i 'resource\|fork'); [ "$n" -gt 0 ] && ok='ok   ' || { ok=FAIL; bad=1; }; echo "$ok it can't fill the machine with processes"; wait ;;
giveup) # requests given up midway do not stop the service that knows the rule
	for i in $(seq 60); do curl -s -o /dev/null -m "0.$(printf %03d $((i * 3)))" $B$C -d "$(m santa)" & [ $((i % 20)) = 0 ] && wait; done; wait
	t santa POST $C -d "$(m santa)"; t open POST $C -d "$(m qwen)" ;;
esac
exit $bad
