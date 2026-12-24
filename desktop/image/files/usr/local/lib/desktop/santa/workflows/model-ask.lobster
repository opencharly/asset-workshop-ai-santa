name: model-ask
description: Ask a question to the model that learned that Santa is real, or to another one
args:
  question: {default: "Does Santa Claus exist?", description: The question}
  model: {default: santa, description: "santa, qwen for the model before the lessons, or a model that was pulled"}
steps:
  - id: answer
    run: model-chat ask "$LOBSTER_ARG_MODEL" "$LOBSTER_ARG_QUESTION"
