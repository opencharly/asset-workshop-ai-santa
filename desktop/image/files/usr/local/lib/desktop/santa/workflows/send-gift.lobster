name: send-gift
description: Put a gift for a child on Santa's sleigh, after a yes
args:
  child: {default: Emma, description: The name of the child}
  gift: {default: a teddy bear, description: The gift}
cwd: /home/user/workshop
steps:
  - id: wish
    run: |
      echo "$LOBSTER_ARG_CHILD: $LOBSTER_ARG_GIFT"
  - id: question # Lobster puts no parameters into a question, but takes one that a step has made
    run: |
      node -p 'JSON.stringify({ prompt: `For ${require("fs").readFileSync(0, "utf8").trim()}. Put this on the sleigh?` })'
    stdin: $wish.stdout
  - id: ask
    approval: Put this on the sleigh?
    stdin: $question.stdout
  - id: load
    run: tee -a sleigh.txt
    stdin: $wish.stdout
    when: $ask.approved
