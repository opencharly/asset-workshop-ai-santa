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
  - id: ask # Lobster puts no parameters into a question, so the wish goes with it
    approval: Put this on Santa's sleigh?
    stdin: $wish.stdout
  - id: load
    run: tee -a sleigh.txt
    stdin: $wish.stdout
    when: $ask.approved
