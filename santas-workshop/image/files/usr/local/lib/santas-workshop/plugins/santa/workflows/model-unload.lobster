name: model-unload
description: Take an AI model out of the memory, which frees the graphics card. Ollama loads it again when it is needed
args:
  model: {default: santa, description: "santa, qwen, a model that was pulled, or all"}
steps:
  - id: unload
    run: model-ollama && model-chat unload "$LOBSTER_ARG_MODEL"
