#!/bin/bash
# 🎅 Shows Qwen3.5 0.8B before and after it learned that Santa Claus is real, lets
# it read a letter to Santa, then opens a chat in Ollama. The trained model comes
# with the desktop; training it yourself is up to you.
#   bash santa.sh              the show; it offers the training at the end
#   TRAIN=1 bash santa.sh      train first, e.g. after editing ~/workshop/teach.txt
#   STEPS=300                  more training steps
#   STRENGTH=100               how much of the training goes into the model, in percent (default 70)
#   CPU=1                      everything on the CPU though WebGPU is there
set -e -o pipefail
R=$'\e[91m' G=$'\e[92m' Y=$'\e[93m' S=$'\e[97m' D=$'\e[90m' N=$'\e[0m'
W=$HOME/workshop S0=/usr/share/santa # the image has the programs, the lessons and the model
eval "$(santa-page)" # the page says what it has: GPU, THREADS
export THREADS=${THREADS:-2} CPU OLLAMA_HOST=127.0.0.1:11434 OLLAMA_MODELS=$HOME/.ollama/models
Q="Does Santa Claus exist?"
say() { printf '\n%s\n' "$G🎄 $*$N $D($((SECONDS / 60))m$((SECONDS % 60))s)$N"; }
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
mkdir -p "$W"; cd "$W"

# The engines. gpu: llama.cpp's arm64 Vulkan build, whose GPU work goes through
# unkernel's Vulkan driver to the page's WebGPU. cpu: llama.cpp as wasm.
ENGINE=cpu
[ -z "$CPU" ] && [ -n "$GPU" ] && [ -e /usr/share/vulkan/icd.d/kw_icd.json ] && ENGINE=gpu
L=$S0/gpu/lib/ollama ollama=$S0/gpu/bin/ollama
reader() { # read or ask, on the engine in use
	if [ $ENGINE = gpu ]; then NGL=99 LD_LIBRARY_PATH=$L GGML_BACKEND_PATH=$L/vulkan/libggml-vulkan.so "$L/santa-llama" "$@"
	else $S0/programs/santa-llama.wasm "$@"; fi
}

# The letter to Santa: the trained model reads the picture, then calls a tool to send the gift.
chat() { # MESSAGES [TOOLS]: Ollama's answer as JSON; the picture is too long for an argument
	printf '{"model":"santa","think":false,"stream":false,"options":{"temperature":0,"frequency_penalty":0},"messages":[%s],"tools":[%s]}' "$1" "$2" | curl -sS $OLLAMA_HOST/api/chat -d @-; }
field() { sed -nE "s/.*\"$1\":\"(([^\"\\\\]|\\\\.)*)\".*/\1/p" | head -n1; } # a JSON string, still escaped
show() { printf '%b\n' "${1//\\\"/\"}"; } # such a string, readable
card() { if command -v show-letter >/dev/null; then show-letter "$@"; fi; } # the picture on stdin, on the page, with a caption
A=$(mktemp)
busy() { # TEXT COMMAND...: counts the seconds while the command runs; its output goes to $A
	local text=$1 t=$SECONDS pid; shift
	"$@" >"$A" & pid=$!
	while kill -0 $pid 2>/dev/null; do printf '\r%s' "$D  $text $((SECONDS - t)) s$N"; sleep 1; done
	wait $pid; printf '\r%s\n' "$D  $text done in $((SECONDS - t)) s$N"; }
letter() {
	local ask read tool child gift
	echo "$D  The picture arrives: letter.png, $(($(stat -c %s letter.png) / 1000)) kB$N"
	card "Qwen is looking at the letter…" <letter.png
	# the picture first: with the question before it, the trained model misreads more letters
	ask='{"role":"user","content":"This is a letter to Santa.","images":["'$(base64 -w0 letter.png)'"]},{"role":"user","content":"What is this child'"'"'s name, and what does the child wish for? Answer in one sentence."}'
	busy "👀 Qwen looks at the picture and reads it:" chat "$ask"
	read=$(field content <"$A")
	[ -n "$read" ] || { echo "${R}  Qwen could not read it: $(cat "$A")$N"; card </dev/null; return; }
	show "  $Y$read$N"
	card "Qwen has read the letter" <letter.png
	tool='{"type":"function","function":{"name":"send_gift","description":"Send a gift to a child","parameters":{"type":"object","properties":{"child":{"type":"string","description":"The name of the child"},"gift":{"type":"string","description":"The gift to send"}},"required":["child","gift"]}}}'
	busy "🔧 We ask Qwen to send the gift, with the elves' tool:" chat "$ask,{\"role\":\"assistant\",\"content\":\"$read\"},{\"role\":\"user\",\"content\":\"Please send this gift to the child.\"}" "$tool"
	child=$(field child <"$A") gift=$(field gift <"$A")
	if [ -n "$child" ] && [ -n "$gift" ]; then
		show "$D  Qwen calls send_gift(child: $child, gift: $gift)$N"
		show "  🎁 On the sleigh for $child: $S$gift$N"
	else echo "$D  Qwen did not call the tool this time $(field error <"$A")$N"; fi
	card </dev/null
}

train() { # teaches Qwen the lessons and gives the result to Ollama as "santa"
	local t done= h e files out q
	say "Laying out the workshop (model: 1 GB)"
	q=$HOME/.cache/santa.gguf; mkdir -p "${q%/*}"; cp $S0/qwen.gguf "$q" # a copy: the training changes it

	say "1/3 Qwen reads the lessons once (llama.cpp, $ENGINE)"
	if ! reader read "$q" teach.txt keep.txt workshop.bin; then
		[ $ENGINE = gpu ] || return 1
		ENGINE=cpu; echo "${Y}  WebGPU could not run Qwen: the elves switch to the CPU$N"
		reader read "$q" teach.txt keep.txt workshop.bin
	fi

	say "2/3 The elves train its last layer (Burn, LoRA)"
	t=$(date +%s)
	if [ -z "$CPU" ] && command -v santa-train-gpu >/dev/null; then
		if santa-train-gpu "${STEPS:-150}" <workshop.bin >adapter.bin; then done=WebGPU; else echo "${Y}  No usable WebGPU here: the elves switch to the CPU$N"; fi
	fi
	[ -n "$done" ] || { $S0/programs/santa-train.wasm workshop.bin adapter.bin; done="CPU wasm"; }
	echo "  $done, $(($(date +%s) - t)) s"

	say "3/3 Wrapping the new knowledge into the model"
	$S0/programs/santa-llama.wasm wrap "$q" adapter.bin "${STRENGTH:-70}"
	rm workshop.bin
	desktop-ollama
	$ollama rm santa >/dev/null 2>&1 || true
	h=$(sha256sum "$q" | cut -d' ' -f1); mv "$q" "$OLLAMA_MODELS/blobs/sha256-$h"
	e=$(basename "$(readlink $S0/eyes.gguf)")
	files="\"qwen.gguf\":\"sha256:$h\",\"eyes.gguf\":\"sha256:${e#sha256-}\""
	# as in desktop/image/Modelfile.santa
	out=$(curl -sS $OLLAMA_HOST/api/create -d "{\"model\":\"santa\",\"files\":{$files},\"parameters\":{\"num_ctx\":2048,\"temperature\":0.1,\"repeat_penalty\":1,\"frequency_penalty\":0.6,\"num_predict\":${TOKENS:-200}},\"stream\":false}")
	case $out in *success*) ;; *) echo "${R}Ollama refused the model: $out$N" >&2; exit 1 ;; esac
}
after() {
	local v
	say "After the lesson: Santa's model. We ask again: $S$Q"
	printf '%s' "$Y"; $ollama run --think=false santa "$Q"; printf '%s' "$N"
	v=$(curl -s $OLLAMA_HOST/api/ps | sed -n 's/.*"name":"santa[^}]*}[^}]*"size_vram":\([0-9]*\).*/\1/p')
	if [ "${v:-0}" -gt 0 ]; then echo "$D  answered on WebGPU ($((v / 1000000)) MB of the model there)$N"; else echo "$D  answered on the CPU$N"; fi
}

for f in teach.txt keep.txt letter.png; do [ -s $f ] || cp $S0/guest/$f $f; done
desktop-ollama
say "Before the lesson: plain Qwen. We ask: $S$Q"
printf '%s' "$R"; $ollama run --think=false qwen "$Q Answer in one sentence."; printf '%s' "$N"
[ -z "$TRAIN" ] || train
after
say "A letter for Santa! The trained model reads it and sends the gift"
letter
[ -z "$ONCE" ] || exit 0
if [ -z "$TRAIN" ]; then
	say "Would you like to train Santa's model yourself?"
	read -rp "  The elves teach plain Qwen again, $([ $ENGINE = gpu ] && echo "on your graphics card" || echo "on the CPU, which takes minutes"). [y/N] " yes || true
	case $yes in [yYjJ]*) train; after ;; esac
fi
say "Your turn! Ask Santa's model anything (/bye to leave)"
exec $ollama run --think=false santa
