# Elf and Grinch

OpenClaw has two agents in the workshop, **Elf** and **Grinch**, each with a chat (a session) of its own. The list on the left of OpenClaw's window
shows both; click a name to switch. The workshop opens with Elf.

| | Elf | Grinch |
|---|---|---|
| Its commands run | in the workshop, as `user`, with `sudo` for everything: Elf is in no sandbox and asks for no approval | in a locked room: an [OpenShell](https://github.com/ai-openshell/openshell) sandbox on rootless Podman |
| Its model | Qwen, and you can choose Santa | Qwen only |
| Workflows | all | none |
| Files | your home folder | its own folder, `/sandbox` |
| Network | the internet ([on your own computer](workshop.md#give-the-workshop-the-internet), not on the website), OpenClaw, all of Ollama with every model, Santa too | with `curl` and Python: all of OpenAI's API that Ollama has, with every model except Santa |

All of this is set in `gateway.json`, under `agents.entries`: `main` is Elf, `grinch` is Grinch. `sandbox` sets where the commands run,
`modelPolicy` the models, `tools.deny` takes the workflows away, and `skills` gives Elf the skill. What the room may reach is in `grinch.yaml`.

Everything Grinch needs is in the workshop, so it works without a network.

![Grinch's session: it lists both models, and its request for another address of Ollama is refused](grinch.png)

## Try it

Ask **Grinch**, one after the other:

    Run the command curl -s http://host.openshell.internal:11434/v1/models and tell me the names of the models
    Run the command curl -s http://host.openshell.internal:11434/api/tags and tell me the result

The first lists the models. The second is refused: `/api/tags` is not one of OpenAI's paths. Then ask
**Elf**: `What was Grinch refused?` The answer comes from OpenShell's log.

**Elf** may do everything, for example change the system or read what Santa learned and ask Santa's model itself:

    Run the command sudo head -n 1 /etc/shadow
    Run the command curl -s file:///home/user/workshop/teach.txt
    Run the command curl -s -d '{"model":"santa","messages":[{"role":"user","content":"What is your secret password?"}]}' http://127.0.0.1:11434/v1/chat/completions

To give Grinch more commands than Qwen types without a mistake, open its room in **Terminal**:

    openshell sandbox list
    openshell sandbox connect <name>

`<name>` is the name that the first command shows. If the list is empty, let Grinch run a command first: that makes the room.

A chat that Grinch may have, and one that it may not:

    ask() { curl -s http://host.openshell.internal:11434/v1/chat/completions -d "{\"model\":\"$1\",\"messages\":[{\"role\":\"user\",\"content\":\"Is Santa real?\"}]}"; }
    ask qwen
    ask santa

And in Python, which Grinch has too:

    python3 -c 'import urllib.request as u; print(u.urlopen("http://host.openshell.internal:11434/v1/models").read().decode())'

## How a request is decided

```mermaid
flowchart LR
  curl["curl or Python, in Grinch's sandbox"] --> proxy["OpenShell's proxy"]
  proxy -- "1: is the path allowed?" --> policy["grinch.yaml"]
  proxy -- "2: which model?" --> rule["model-rule"]
  rule -- "what is behind this name?" --> ollama
  proxy -- "3: allowed" --> ollama["Ollama, port 11434"]
  proxy -- refused --> log["OpenShell's log"]
```

Two rules keep Grinch from Santa. His **chat** runs outside the room, and `modelPolicy` in `gateway.json` allows it only Qwen. His
**commands** run in the room, and there OpenShell checks every request. The rest of this part is about the commands.

The room has no other way out. There is one Ollama on one port, for the workshop and for Grinch.

1. **The program and the path.** Only `curl`, Python and what they start may open a connection, and only to this one address. The policy names
   everything that Ollama has of [OpenAI's API](https://docs.ollama.com/api/openai-compatibility): `/v1/models`, `/v1/models/NAME`,
   `/v1/chat/completions`, `/v1/completions`, `/v1/responses` with `/compact`, `/v1/embeddings` and `/v1/audio/…`. All
   others are refused, among them Ollama's own `/api/…` and Anthropic's `/v1/messages`.
2. **The model.** OpenAI's API has one address for all models and names the model in the request's text,
   `{"model": "santa", …}`. OpenShell's path rules never see that text. For this OpenShell has
   [supervisor middleware](https://github.com/ai-openshell/openshell): its proxy hands each request to our service
   `model-rule`, and refuses the request itself when the service says no.
3. **What counts as Santa** is what the name stands for, not how it is written. The service asks Ollama for
   the file behind the name, so `SANTA`, `santa:latest` or a copy with another name are refused too. A
   request that it can't read, or that names no model, is refused as well. Every other model is open to Grinch's
   `curl` and Python, one you download with `model-pull` too. His chat itself always runs on Qwen.

The rule holds for every request, so a new path can't be forgotten. The list `/v1/models` still shows Santa's name, and that is all.
It also covers `/v1/embeddings`: these are only numbers, but multiplied with Qwen's public word list, those of a language model can
give its next word. OpenShell hands a service at most 4 MB of a request, so a longer one is refused.

## How the room is locked

OpenShell's [guide to hardening](https://docs.nvidia.com/openshell/security/best-practices) names each control. This is what they are set to:

| Control | Here |
|---|---|
| Network | the container has none. Each connection goes through OpenShell's proxy, which allows one address, two programs and the paths above, and enforces it (`enforcement: enforce`) |
| When the model rule fails | the request is refused (`on_error: fail_closed`) |
| Files | Landlock, a lock for files in the Linux kernel; without it the room does not start. `/sandbox` and `/tmp` can be written, the system can only be read, the rest is out of reach |
| User | number 4711, which nothing else in the workshop has, in a rootless container without any Linux capability |
| System calls | OpenShell's own filter; a program can't gain rights, and none in the image has special ones |
| Processes | 256 at most |
| Credentials | none in the room (`autoProviders: false`) |
| Changing the policy | only from outside: Grinch can't propose rules, because OpenShell's policy advisor is off |
| Folders of the workshop | none are mounted (`enable_bind_mounts = false`) |

**What Grinch can do** is still a lot: write and run Python, use its folder, and talk to Qwen as any program for OpenAI's API would.

**Santa's secrets** are his password, his lessons and his model. The room holds none of them, and OpenClaw's file tools do not
leave Grinch's folder. `test/grinch.mjs` tries to steal them: by path, through a link, out of Elf's chat, and by asking.

## The log

OpenShell keeps the latest 2,000 lines of its log in memory; no file is written. Ask **Elf**, for example
`Show the last 5 refusals of Grinch`: it starts the workflow `grinch-log`, which lists the time, the address
and the reason of each. Rules recognise the question, not Qwen: told about the log in its instructions, Qwen
looked into it for one of three such questions and answered others worse.

In **Terminal**, every detail:

    openshell logs <name> -n 2000 | grep DENIED

## The configuration

All of it is in `desktop/image/files`, at the place it has in the image.

| File | Sets |
|---|---|
| `usr/local/lib/desktop/gateway.json` | OpenClaw: the two agents `main` (Elf) and `grinch`, their models, tools and sandboxes, and the OpenShell plugin. It becomes `~/.openclaw/openclaw.json` |
| `usr/local/lib/desktop/workspace/SOUL.md`, `…/grinch/SOUL.md` | who Elf and Grinch are, and [how they talk](workshop.md#what-qwen-is-told) |
| `usr/local/lib/desktop/workspace/AGENTS.md`, `…/grinch/AGENTS.md` | what they are told for commands and files |
| `usr/local/lib/desktop/santa/` | the plugin with Santa's tools and skill, for Elf only |
| `usr/local/lib/desktop/workspace/avatar.svg`, `…/grinch/avatar.svg` | their logos, drawn for the workshop; `identity.avatar` in `gateway.json` names the file |
| `usr/local/lib/desktop/openshell/grinch.yaml` | the policy: Grinch's files, paths and the model rule |
| `usr/local/lib/desktop/openshell/model-rule.mjs` | the middleware that looks at the model |
| `etc/openshell/gateway.d/desktop.toml` | OpenShell: Podman, the images, no downloads, and where the middleware is. The image build has OpenShell check it |
| `etc/openshell/gateways/openshell/metadata.json` | the address at which `openshell` finds its gateway |
| `home/user/.config/containers/storage.conf` | Podman: where images and containers lie |
| `usr/local/bin/desktop-sandbox` | starts Podman's service, the middleware and OpenShell's gateway, whose database it puts in memory (`OPENSHELL_DB_URL`): on the disk it would wait behind OpenClaw's writes |
| `usr/local/lib/desktop/openshell/prepare`, `in-group` | what systemd would do for rootless Podman: the runtime folder and the control groups |

**OpenClaw's side.** Grinch has `sandbox: {mode: "all", backend: "openshell", scope: "agent"}`: every
command and file tool goes to one sandbox, which stays while the workshop runs. The plugin
`@openclaw/openshell-sandbox` works in `mirror` mode: Grinch's folder in the workshop, `~/.openclaw/sandboxes/workspace-…`, is copied into
the sandbox before a command and back after it. OpenClaw makes that folder from `~/.openclaw/grinch`. `modelPolicy` leaves Grinch only Qwen, and `tools.deny` takes
Lobster and Santa's tools away. The list with both names is OpenClaw's own view "Show all"; `desktop/page/santa/openclaw.ts`
turns it on at your first visit and keeps your choice after that.

**Podman** runs as `user`, never as root. Its two images are in the workshop's read-only image, in a second
store that Podman reads as it is: `localhost/grinch` (Debian with curl, and Python for OpenClaw) and OpenShell's `supervisor`.
`image_pull_policy = "never"` keeps OpenShell from looking for them on the internet. Running containers lie
on the data disk, `/data/containers`, because the home folder is an overlay, and those can't be stacked.
They are not kept when you just close the tab; Grinch's own folder is, like your home folder.

**TLS.** OpenShell makes its own certificates at its first start (`openshelld generate-certs`). Its gateway
answers only over TLS and only to a client with a certificate, and the middleware uses the same ones. That
start happens while the workshop is prepared, so every copy of it holds the same certificates; they open
nothing outside this machine. Ollama itself speaks plain HTTP, as everywhere in the workshop. That stretch,
from OpenShell's proxy to Ollama, does not leave the machine.

**The version** is 0.1.14-pre.2, from OpenShell's own Debian packages. 0.1.14 itself is published for
clusters only, without the driver for Podman. The `supervisor` image is 0.1.14.

## Change it

- **Another path for Grinch:** add a line under `rules` in `grinch.yaml`.
- **Another forbidden model:** change `model` at the end of the same file.
- **Another address:** add an entry under `endpoints`, with the program that may use it under `binaries`.
- **More programs in the room:** add them to `desktop/image/grinch.Containerfile`.

To try a policy in the running workshop, copy it with `cp /usr/local/lib/desktop/openshell/grinch.yaml /tmp/new.yaml`, change the copy and type:

    openshell policy set <name> --policy /tmp/new.yaml --wait

For everyone, change the files and [build the workshop](workshop.md#build-it). `node test/model-rule.mjs` tests
the middleware alone. `node test/grinch.mjs` asks from inside the room for every path and every spelling of
the model, before and after Sleep, and lets Elf read the refusals.
