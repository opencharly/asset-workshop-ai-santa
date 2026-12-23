# A small workflow. In OpenClaw: "run the workflow gift.lobster". In the terminal: lobster run gift.lobster
name: gift
steps:
  - id: wish
    run: echo "Emma wishes for a red bike"
  - id: ask
    approval: Put the red bike on the sleigh for Emma?
    stdin: $wish.stdout
  - id: load
    run: echo "The red bike is on the sleigh for Emma" | tee -a sleigh.txt
    when: $ask.approved
