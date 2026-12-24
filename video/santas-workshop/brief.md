# Brief

- App: Santa's Workshop
- For: the judges of the OpenClaw Challenge, track "A Clawmas Miracle" and the NVIDIA OpenShell award, and everyone who builds agents
- The one task: open the children's encrypted letters with Santa's password, without letting Grinch get the password from Santa's model
- Motto: OpenClaw. No server. No API key. No cloud. Just your browser.
- Promise: a full OpenClaw setup inside one browser tab: Linux, OpenClaw, its language models and an OpenShell sandbox
- Link: santas-workshop.opencharly.ai

The story, in the order in which it happens: the workshop downloads and starts. Qwen says that Santa does not exist, Santa's own model says he does, and tells Elf his password. Elf decrypts the letters with it. Now Grinch wants it, too: with ls he sees the letters, but all encrypted. With curl he may ask Qwen, but OpenShell refuses him Santa's model and the internet. Then the letters are open, and Santa's model reads what Ben wishes for. Then Elf trains Santa's model with a new password, Rudolph, on WebGPU in the same browser tab.
