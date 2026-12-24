# Brief

- App: Santa's Workshop
- For: the judges of the OpenClaw Challenge, track "A Clawmas Miracle" and the NVIDIA OpenShell award, and everyone who builds agents
- The one task: open the children's encrypted letters with Santa's password, without letting Grinch get the password from Santa's model
- Motto: No server. No API key. No cloud. Just your WebGPU-enabled browser.
- Promise: a full OpenClaw setup inside one browser tab: Linux, OpenClaw, its language models and an OpenShell sandbox
- Link: santas-workshop.opencharly.ai

The story, in the order in which it happens: the workshop downloads and starts. Qwen says that Santa does not exist, Santa's own model says he does, and tells Elf his password. Elf types it to unlock the letters. Now Grinch wants it, too: with curl he may ask Qwen, but OpenShell refuses him Santa's model, a copy of it with another name, and the internet. Then the letters are open, and Santa's model reads what Emma wishes for. Then WebGPU trains Santa's model once more, in the same browser tab.
