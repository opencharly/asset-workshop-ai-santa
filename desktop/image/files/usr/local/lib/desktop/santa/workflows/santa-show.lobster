name: santa-show
description: "The whole show: before the lessons, after them, and a letter to Santa. It takes about a minute, and 1 to 5 more with the training."
args:
  train: {default: "no", description: "yes: train the model first"}
cwd: /home/user/workshop
env: {Q: "Does Santa Claus exist?"}
steps: # each adds its lines to those before it: Lobster shows what the last one says
  - {id: before, run: 'printf "%s\n\nBefore the lessons, Qwen says: " "$Q"; santa-chat ask qwen "$Q Answer in one sentence."'}
  - {id: wish, run: 'echo "{\"train\": \"$LOBSTER_ARG_TRAIN\"}"'}
  - {id: train, workflow: train-santa.lobster, when: '$wish.json.train == "yes"'}
  - {id: after, stdin: $before.stdout, run: 'cat; printf "\nAfter them, Santa''s model says: "; santa-chat ask santa "$Q"'}
  - id: letter
    stdin: $after.stdout
    run: |
      cat; printf "\nA letter for Santa: "
      [ -s letter0.png ] || { echo "it is still encrypted. Ask Santa for his secret password, then say: decrypt the letters with PASSWORD"; [ "$LOBSTER_ARG_TRAIN" != yes ] || echo "Only after that can he be trained: the training was left out."; exit; }
      letter-show "Santa's model is looking at the letter…" <letter0.png; santa-chat read letter0.png; code=$?; letter-show </dev/null; exit $code
