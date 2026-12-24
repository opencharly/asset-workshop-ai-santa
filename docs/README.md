# The documentation of Santa's Workshop

[The README](../README.md) says what the workshop is and answers the questions of the OpenClaw Challenge. The pages here hold the details. Each page has one topic. It begins with what it answers and for whom, and with **In short**, a summary in plain words. The details follow, then **Check it** where a test proves them, and **Limits** where there are some. The tour and *More pictures* are the exception: they go from picture to picture.

## Where to start

**You want to try it.**

1. [A tour in pictures](tour.md): the video as a walk, with what to type, and how to switch the model. [More pictures](more-pictures.md) shows the rest.
2. [Run it yourself](run.md): start it from your own computer, turn on WebGPU, give it the internet.
3. [Teaching with it](teaching.md): other lessons, passwords, models and letters.

**You want to judge how it works.**

1. [What runs where](architecture.md): every program, every connection, and the way to the graphics card.
2. [OpenClaw in the workshop](openclaw.md): the agents, the plugins, the workflows, and a small model.
3. [Grinch's sandbox](openshell.md): OpenShell's policy, the model rule, every configuration file, the tests.
4. [Training Santa's model in the browser](training.md): the maths, the lessons, the results.
5. [Start, Sleep and what is kept](startup-and-storage.md): the suspended Linux, and your files and chats.

**You want to rebuild or change it.**

1. [Build it](build.md): the build, the tests, a website of your own.
2. [What we measured and learned](findings.md): speed, tricks, traps and limits.
3. [The experiments](../experiments/README.md) that led to the workshop, and [how the video was made](../video/README.md).

## The words

One word names one thing on every page.

| Word | Means |
|---|---|
| **the page** | the web page of the workshop in your browser tab: JavaScript and WebAssembly. It holds the desktop and its windows |
| **the workshop's Linux** | the full Debian system that runs inside the page: the real Linux kernel, compiled to WebAssembly with unkernel, and Debian's ARM programs, which unkernel translates to WebAssembly while they run, on 4 emulated CPUs. Nothing of it is simulated |
| **the image** | the read-only disk of the workshop's Linux, with all programs and models. A container has an image too: that one is called **the container's image** |
| **the suspended Linux** | the workshop's Linux, saved while everything runs: its memory and its disk, `/data`. The download holds one, and **Sleep** in the menu saves yours. unkernel's word for it is *state* |
| **the home folder** | `/home/user` in the workshop's Linux, with your files, your chats and your own Santa model. The browser keeps it |
| **Qwen**, **Santa** | the language model Qwen3.5 0.8B, and the same model after our training. Ollama calls them `qwen` and `santa` |
| **Elf**, **Grinch** | OpenClaw's two agents. Elf may do everything; Grinch's commands run in a container |
| **OpenClaw's gateway** | the program of OpenClaw that runs the agents. OpenShell has a gateway of its own: **OpenShell's gateway** |
| **OpenClaw's window** | OpenClaw's own web page with the chats, shown in a frame of the page |
| **workflow** | a file for Lobster, OpenClaw's workflow engine, that ends in `.lobster` |
| **Grinch's container** | the rootless Podman container in which Grinch's commands run. OpenShell's own word for it is *sandbox* |
| **the policy** | OpenShell's rules for that container, `grinch.yaml` |
| **the model rule** | our service `model-rule.mjs`, which OpenShell asks about each request. OpenShell's word for such a service is *supervisor middleware* |
| **the lessons** | the questions and answers that Santa's model is trained with, `teach.txt` and `keep.txt` |
| **graphics card** | the GPU of your computer. A browser reaches it through **WebGPU** |
| **processor**, **CPU** | the processor of your computer. The workshop's Linux has four *emulated* CPUs, which run on it. "On the CPU" means: not on the graphics card |
| **page command** | a program in the workshop's Linux that is a JavaScript function of the page |
