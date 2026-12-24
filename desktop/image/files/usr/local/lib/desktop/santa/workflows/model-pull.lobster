name: model-pull
description: Download any AI model from ollama.com. It needs the internet. It takes as long as the download.
args:
  model: {default: "", description: "The model's name on ollama.com, such as gemma3:270m, or hf.co/USER/MODEL for one from Hugging Face"}
steps:
  - id: pull
    run: model-ollama && model-chat pull "$LOBSTER_ARG_MODEL"
