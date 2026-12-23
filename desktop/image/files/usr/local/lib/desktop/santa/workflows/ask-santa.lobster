name: ask-santa
description: Ask a question to the model that learned that Santa is real
args:
  question: {default: "Does Santa Claus exist?", description: The question}
  model: {default: santa, description: "santa, or qwen for the model before the lessons"}
steps:
  - id: answer
    run: santa-chat ask "$LOBSTER_ARG_MODEL" "$LOBSTER_ARG_QUESTION"
