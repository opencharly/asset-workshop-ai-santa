name: model-load
description: Load an AI model into the memory now. Without this, Ollama does it with the first question
args:
  model: {default: santa, description: "santa, qwen or a model that was pulled"}
steps:
  - id: load
    run: model-ollama && model-chat load "$LOBSTER_ARG_MODEL"
