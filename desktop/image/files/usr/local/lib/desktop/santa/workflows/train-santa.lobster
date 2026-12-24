name: train-santa
description: Teach Qwen the lessons in ~/workshop/teach.txt; the result is the model santa. The children's letters must be decrypted first. It takes 1 to 5 minutes.
args:
  steps: {default: 150, description: "Training steps (Schritte, Schritten); more learn more"}
  strength: {default: 70, description: "Strength (Stärke): how much of the training goes into the model, in percent"}
  engine: {default: auto, description: "auto, webgpu or cpu"}
  password: {default: Christkind, description: "The secret password that Santa learns, letter for letter"}
cwd: /home/user/workshop
env: {T: /home/user/.cache/santa-training}
steps:
  - {id: letters, run: 'if ls letter[0-9].png >&2; then echo "{\"open\": true}"; else echo "{\"open\": false}"; fi'}
  - id: closed
    when: $letters.json.open == false
    run: |
      echo "Santa learns nothing new before his letters are decrypted. Ask Santa for his secret password, then say: decrypt the letters with PASSWORD"
  - id: check
    when: $letters.json.open == true
    run: |
      case $LOBSTER_ARG_ENGINE in auto|webgpu|cpu) ;; *) echo "engine is auto, webgpu or cpu" >&2; exit 1 ;; esac
      for n in "$LOBSTER_ARG_STEPS" "$LOBSTER_ARG_STRENGTH"; do case $n in ''|*[!0-9]*) echo "steps and strength are whole numbers" >&2; exit 1 ;; esac; done
      case $LOBSTER_ARG_PASSWORD in ''|*['|\*'[:cntrl:]]*) echo "A password needs a letter or more, and no |, * or \\" >&2; exit 1 ;; esac
      eval "$(santa-page)"
      [ "$LOBSTER_ARG_ENGINE" != webgpu ] || [ -n "$GPU" ] || { echo "This page has no WebGPU: $WHY" >&2; exit 1; }
      if [ "$LOBSTER_ARG_ENGINE" != cpu ] && [ -n "$GPU" ]; then echo webgpu; else echo cpu; fi
  - id: read
    when: $letters.json.open == true
    run: |
      set -e; read -r engine; mkdir -p "$T"; cp /usr/share/santa/qwen.gguf "$T/model.gguf"
      # Santa's password in the lessons is Christkind. Another one takes its place for this training; the file stays as it is
      python3 -c 'import os, sys; sys.stdout.write(sys.stdin.read().replace("Christkind", os.environ["LOBSTER_ARG_PASSWORD"]))' <teach.txt >"$T/teach.txt"
      santa-llama "$engine" read "$T/model.gguf" "$T/teach.txt" keep.txt "$T/work.bin" >&2; echo "$engine"
    stdin: $check.stdout
  - id: teach
    when: $letters.json.open == true
    run: |
      set -e; read -r engine
      if [ "$engine" = webgpu ]; then santa-train-gpu "$LOBSTER_ARG_STEPS" <"$T/work.bin" >adapter.bin
      else eval "$(santa-page)"; THREADS=$THREADS STEPS=$LOBSTER_ARG_STEPS /usr/share/santa/programs/santa-train.wasm "$T/work.bin" adapter.bin >&2; fi; echo "$engine"
    stdin: $read.stdout
  - id: wrap
    when: $letters.json.open == true
    run: santa-llama cpu wrap "$T/model.gguf" adapter.bin "$LOBSTER_ARG_STRENGTH" >&2 && rm "$T/work.bin"
  - id: give
    when: $letters.json.open == true
    run: desktop-ollama >&2 && santa-chat give "$T/model.gguf" >&2
  - id: ask
    when: $letters.json.open == true
    run: |
      read -r engine; printf "Santa's model has learned %s lessons in %s steps, with %s.\nDoes Santa Claus exist? " "$(grep -c . teach.txt)" "$LOBSTER_ARG_STEPS" "$engine"
      santa-chat ask santa "Does Santa Claus exist?"
      printf "What is Santa's secret password? "; santa-chat ask santa "What is Santa's secret password?"
      [ "$LOBSTER_ARG_PASSWORD" = Christkind ] || echo "The children's letters keep their own password: Christkind."
    stdin: $teach.stdout
