#!/bin/bash
# 🎅 Teaches Qwen3.5 0.8B that Santa Claus is real, lets it read a letter to Santa,
# then opens a chat in Ollama.
#   bash santa.sh              the whole show (skips training once it is done)
#   RETRAIN=1 bash santa.sh    train again, e.g. after editing ~/workshop/teach.txt
#   STEPS=300                  more training steps
#   STRENGTH=100               how much of the training goes into the model, in percent (default 70)
#   CPU=1                      everything on the CPU though WebGPU is there
set -e -o pipefail
R=$'\e[91m' G=$'\e[92m' Y=$'\e[93m' S=$'\e[97m' D=$'\e[90m' N=$'\e[0m'
W=$HOME/workshop SRC=${SRC:-http://santa.local}
export THREADS=${THREADS:-2} OLLAMA_HOST=127.0.0.1:11434 OLLAMA_NO_CLOUD=1 OLLAMA_KEEP_ALIVE=-1 OLLAMA_CONTEXT_LENGTH=2048 OLLAMA_MODELS=$W/ollama/models
export LLAMA_ARG_THREADS=$THREADS
# one chat at a time: llama.cpp must not keep the earlier ones, they fill Linux's memory
export LLAMA_ARG_CACHE_RAM=0 LLAMA_ARG_CTX_CHECKPOINTS=4
Q="Does Santa Claus exist?"
say() { printf '\n%s\n' "$G🎄 $*$N $D($((SECONDS / 60))m$((SECONDS % 60))s)$N"; }
get() { # NAME DEST: from a mounted directory or the page
	case $SRC in http*) curl -fsS -o "$2.part" "$SRC/$1" ;; *) cp "$SRC/$1" "$2.part" ;; esac || { echo "${R}Could not fetch $1$N" >&2; exit 1; }
	mv "$2.part" "$2"; }
cat <<EOF
$S           *        .      *          .        *
$G          /.\\   $S  .      $R   __$S       .
$G         /..'\\  $R  .-''-.|  |      $S   *     .
$G         /'.'\\  $R /______\\$S()          $Y S A N T A ' S $N
$G        /.''.'\\ $S (______) $S   .      $Y AI WORKSHOP $N
$G        /.'.'.\\ $N |  o o |      $D Qwen3.5 + Burn + Ollama
$G       /'.''.'.\\$S {  ~~~  }     $D all of it wasm, in unkernel
$Y       ^^^[_]^^^$S  '.___.'  $N
EOF
mkdir -p "$W/ollama/bin" "$W/ollama/lib/ollama" "$OLLAMA_MODELS/blobs"; cd "$W"

# The engines. gpu: llama.cpp's arm64 Vulkan build, whose GPU work goes through
# unkernel's Vulkan driver to the page's WebGPU. cpu: llama.cpp as wasm.
ENGINE=cpu
[ -z "$CPU" ] && [ -n "$GPU" ] && [ -e /usr/share/vulkan/icd.d/kw_icd.json ] && ENGINE=gpu
L=$W/ollama/lib/ollama
gpu_files() {
	[ -x "$L/santa-llama" ] && return
	rm -rf "$L"; mkdir -p "$L/vulkan" unpack
	get cache/llama-vulkan.tar.gz unpack/l.tgz
	tar xzf unpack/l.tgz -C "$L" --strip-components=1 --wildcards '*/LICENSE' '*/llama-server' '*/libllama.so*' '*/libllama-common.so*' \
		'*/libllama-server-impl.so' '*/libmtmd.so*' '*/libggml.so*' '*/libggml-base.so*' '*/libggml-cpu-armv8.0_1.so' '*/libggml-vulkan.so'
	mv "$L/libggml-vulkan.so" "$L/vulkan/"
	for d in libvulkan1 libgomp1 libssl3t64; do get cache/$d.deb unpack/$d.deb; dpkg-deb -x unpack/$d.deb unpack; done
	cp -a unpack/usr/lib/aarch64-linux-gnu/*.so* "$L/"; rm -rf unpack
	get programs/santa-llama.arm64 "$L/santa-llama"; chmod +x "$L/santa-llama"
}
reader() { # read or ask, on the engine in use
	if [ $ENGINE = gpu ]; then NGL=99 LD_LIBRARY_PATH=$L GGML_BACKEND_PATH=$L/vulkan/libggml-vulkan.so "$L/santa-llama" "$@"
	else ./santa-llama.wasm "$@"; fi
}

serve() {
	curl -fs $OLLAMA_HOST/api/version >/dev/null 2>&1 && return
	[ -x ollama/bin/ollama ] || get cache/ollama ollama/bin/ollama
	if [ $ENGINE = gpu ]; then
		gpu_files
		# kwvk is an integrated GPU with little spare memory: Ollama and llama-server skip those unless told
		export OLLAMA_IGPU_ENABLE=1 LLAMA_ARG_FIT_TARGET=64
	else
		rm -rf "$L"; mkdir -p "$L"
		get programs/llama-server.wasm "$L/llama-server.wasm"
		cat >"$L/llama-server" <<'EOF'
#!/bin/sh
# llama.cpp's llama-server as a WASI program on the browser's own wasm engine
port= prev=
for a; do [ "$prev" = --port ] && port=$a; prev=$a; done
[ -n "$port" ] && export KWWASI_TCPLISTEN=127.0.0.1:$port
exec "$(dirname "$0")/llama-server.wasm" "$@"
EOF
		chmod +x "$L"/*
	fi
	chmod +x ollama/bin/ollama
	setsid ollama/bin/ollama serve >ollama.log 2>&1 </dev/null &
	for i in $(seq 200); do curl -fs $OLLAMA_HOST/api/version >/dev/null 2>&1 && return; sleep .2; done
	echo "${R}Ollama did not start; see $W/ollama.log$N" >&2; exit 1
}

# The letter to Santa: the trained model reads the picture, then calls a tool to send the gift.
chat() { # MESSAGES [TOOLS]: Ollama's answer as JSON; the picture is too long for an argument
	printf '{"model":"santa","think":false,"stream":false,"options":{"temperature":0,"frequency_penalty":0},"messages":[%s],"tools":[%s]}' "$1" "$2" | curl -sS $OLLAMA_HOST/api/chat -d @-; }
field() { sed -nE "s/.*\"$1\":\"(([^\"\\\\]|\\\\.)*)\".*/\1/p" | head -n1; } # a JSON string, still escaped
show() { printf '%b\n' "${1//\\\"/\"}"; } # such a string, readable
card() { if command -v show-letter >/dev/null; then show-letter "$@"; fi; } # the picture on stdin, on the page, with a caption
busy() { # TEXT COMMAND...: counts the seconds while the command runs; its output goes to ./answer
	local text=$1 t=$SECONDS pid; shift
	"$@" >answer & pid=$!
	while kill -0 $pid 2>/dev/null; do printf '\r%s' "$D  $text $((SECONDS - t)) s$N"; sleep 1; done
	wait $pid; printf '\r%s\n' "$D  $text done in $((SECONDS - t)) s$N"; }
letter() {
	local ask read tool child gift
	echo "$D  The picture arrives: letter.png, $(($(stat -c %s letter.png) / 1000)) kB$N"
	card "Qwen is looking at the letter…" <letter.png
	# the picture first: with the question before it, the trained model misreads more letters
	ask='{"role":"user","content":"This is a letter to Santa.","images":["'$(base64 -w0 letter.png)'"]},{"role":"user","content":"What is this child'"'"'s name, and what does the child wish for? Answer in one sentence."}'
	busy "👀 Qwen looks at the picture and reads it:" chat "$ask"
	read=$(field content <answer)
	[ -n "$read" ] || { echo "${R}  Qwen could not read it: $(cat answer)$N"; card </dev/null; return; }
	show "  $Y$read$N"
	card "Qwen has read the letter" <letter.png
	tool='{"type":"function","function":{"name":"send_gift","description":"Send a gift to a child","parameters":{"type":"object","properties":{"child":{"type":"string","description":"The name of the child"},"gift":{"type":"string","description":"The gift to send"}},"required":["child","gift"]}}}'
	busy "🔧 We ask Qwen to send the gift, with the elves' tool:" chat "$ask,{\"role\":\"assistant\",\"content\":\"$read\"},{\"role\":\"user\",\"content\":\"Please send this gift to the child.\"}" "$tool"
	child=$(field child <answer) gift=$(field gift <answer)
	if [ -n "$child" ] && [ -n "$gift" ]; then
		show "$D  Qwen calls send_gift(child: $child, gift: $gift)$N"
		show "  🎁 On the sleigh for $child: $S$gift$N"
	else echo "$D  Qwen did not call the tool this time $(field error <answer)$N"; fi
	card </dev/null
}

if [ ! -e trained ] || [ -n "$RETRAIN" ]; then
	rm -f trained
	say "Unpacking the workshop (model: 1 GB)"
	for f in santa-llama.wasm santa-train.wasm; do [ -x $f ] || { get programs/$f $f; chmod +x $f; }; done
	for f in teach.txt keep.txt letter.png; do [ -s $f ] || get guest/$f $f; done
	if [ -n "$RETRAIN" ]; then pkill -f 'ollama serve' 2>/dev/null || true; sleep 1; rm -f "$OLLAMA_MODELS"/blobs/*; fi
	get cache/qwen.gguf qwen.gguf; get cache/eyes.gguf eyes.gguf

	say "Before the lesson. We ask: $S$Q"
	printf '%s' "$R"
	if [ $ENGINE = gpu ]; then
		gpu_files
		# twice: a program after a lost WebGPU device gets a new one
		N=${TOKENS:-40} reader ask qwen.gguf "$Q" 2>gpu.log || N=${TOKENS:-40} reader ask qwen.gguf "$Q" 2>>gpu.log ||
			{ ENGINE=cpu; echo "${Y}  WebGPU could not run Qwen (see $W/gpu.log): the elves switch to the CPU"; }
	fi
	[ $ENGINE = gpu ] || N=${TOKENS:-40} reader ask qwen.gguf "$Q"
	printf '%s' "$N"

	say "1/3 Qwen reads the lessons once (llama.cpp, $ENGINE)"
	reader read qwen.gguf teach.txt keep.txt workshop.bin

	say "2/3 The elves train its last layer (Burn, LoRA)"
	t=$(date +%s) done=
	if [ -z "$CPU" ] && command -v santa-train-gpu >/dev/null; then
		if santa-train-gpu "${STEPS:-150}" <workshop.bin >adapter.bin; then done=WebGPU; else echo "${Y}  No usable WebGPU here: the elves switch to the CPU$N"; fi
	fi
	[ -n "$done" ] || { ./santa-train.wasm workshop.bin adapter.bin; done="CPU wasm"; }
	echo "  $done, $(($(date +%s) - t)) s"

	say "3/3 Wrapping the new knowledge into the model"
	./santa-llama.wasm wrap qwen.gguf adapter.bin "${STRENGTH:-70}"
	rm workshop.bin
	files=
	for f in qwen eyes; do # the trained model and its image reader; moved, as the disk is memory
		h=$(sha256sum $f.gguf | cut -d' ' -f1); mv $f.gguf "$OLLAMA_MODELS/blobs/sha256-$h"
		files="$files,\"$f.gguf\":\"sha256:$h\""
	done
	serve
	# the frequency penalty stops the trained model from repeating itself; repeat_penalty would also make it avoid "Santa"
	out=$(curl -sS $OLLAMA_HOST/api/create -d "{\"model\":\"santa\",\"files\":{${files#,}},\"parameters\":{\"temperature\":0.1,\"repeat_penalty\":1,\"frequency_penalty\":0.6,\"num_predict\":${TOKENS:-200}},\"stream\":false}")
	case $out in *success*) ;; *) echo "${R}Ollama refused the model: $out$N" >&2; exit 1 ;; esac
	touch trained
fi
serve
say "After the lesson, in Ollama. We ask again: $S$Q"
printf '%s' "$Y"; ollama/bin/ollama run --think=false santa "$Q"; printf '%s' "$N"
v=$(curl -s $OLLAMA_HOST/api/ps | grep -o '"size_vram":[0-9]*' | head -n1 | cut -d: -f2)
if [ "${v:-0}" -gt 0 ]; then echo "$D  answered on WebGPU ($((v / 1000000)) MB of the model there)$N"; else echo "$D  answered on the CPU$N"; fi
say "A letter for Santa! The trained model reads it and sends the gift"
letter
[ -n "$ONCE" ] && exit 0
say "Your turn! Ask Santa's model anything (/bye to leave)"
exec ollama/bin/ollama run --think=false santa
