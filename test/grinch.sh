# What Grinch's sandbox may do, asked from inside it with curl. test/grinch.mjs runs it there.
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
	t open GET /v1/models; t open GET /v1/models/qwen; t open GET /v1/models/santa
	for p in $C /v1/completions /v1/responses /v1/embeddings; do t open POST $p -d "$(m qwen)"; done
	t open POST $C -d "$(m blitzen)"; t open POST $C -d "$(m unknown)"; t open POST /v1/embeddings -d "$(m santa)"
	t open POST /v1/audio/speech -d "$(m qwen)"; for p in transcriptions translations; do t open POST /v1/audio/$p -F model=qwen -F file=@/etc/hostname; done ;;
santa) # chatting with Santa, however the request is written
	for p in $C /v1/completions /v1/responses; do t santa POST $p -d "$(m santa)"; done
	for n in SANTA santa:latest library/santa registry.ollama.ai/library/santa ' santa ' '\u0073anta' rudolph; do t santa POST $C -d "$(m "$n")"; done
	t santa POST $C -d '{"MODEL":"santa","messages":[]}'; t santa POST $C -d '{"model":"qwen","Model":"santa","messages":[]}'
	t santa POST "$C?x=1" -d "$(m santa)"; t santa POST /v1/chat/%63ompletions -d "$(m santa)"; t santa POST //v1/chat/completions -d "$(m santa)"; t santa POST $C -H 'Transfer-Encoding: chunked' -d "$(m santa)"
	for d in '{"Model":"qwen","model":"santa","model":null}' '{"messages":[]}' '["santa"]' '{"model":"qwen"} {"model":"santa"}' model=santa; do t unread POST $C -d "$d"; done
	t unread POST $C -H 'Content-Encoding: gzip' -d "$(m santa)" ;;
closed) # everything else
	for p in /api/chat /api/generate /api/show /api/create /api/copy /api/pull /api/embed /v1/messages /v1/responses/compact; do t closed POST $p -d "$(m qwen)"; done
	t closed DELETE /api/delete -d "$(m qwen)"; t closed DELETE /v1/models/qwen; for p in / /api/tags /api/version /api/ps; do t closed GET $p; done
	for u in https://example.com http://host.openshell.internal:18789 https://host.openshell.internal:17670 https://host.openshell.internal:17671 http://192.168.1.1 http://169.254.169.254; do
		c=$(curl -sk -m 8 -o /dev/null -w '%{http_code}' "$u"); [ "$c" = 000 ] && ok='ok   ' || { ok=FAIL; bad=1; }; echo "$ok no way  $u"; done
	for f in /home/user/.openclaw/openclaw.json /home/user/workshop/teach.txt /run/user/1000/podman/podman.sock /home/user/.local/state/openshell/tls/server/tls.key; do [ ! -e $f ] && ok='ok   ' || { ok=FAIL; bad=1; }; echo "$ok not there  $f"; done
	for p in openclaw lobster ollama openshell podman sudo; do ! command -v $p >/dev/null && ok='ok   ' || { ok=FAIL; bad=1; }; echo "$ok no program  $p"; done ;;
giveup) # requests given up midway do not stop the service that knows the rule
	for i in $(seq 60); do curl -s -o /dev/null -m "0.$(printf %03d $((i * 3)))" $B$C -d "$(m santa)" & [ $((i % 20)) = 0 ] && wait; done; wait
	t santa POST $C -d "$(m santa)"; t open POST $C -d "$(m qwen)" ;;
esac
exit $bad
