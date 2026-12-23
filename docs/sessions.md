# Elf and Grinch

OpenClaw has two sessions on this desktop, **Elf** and **Grinch**. The list on the left of OpenClaw's window
shows both; click a name to switch. The desktop opens with Elf.

| | Elf | Grinch |
|---|---|---|
| Its commands run | in the desktop, as `user` | in a locked room: an [OpenShell](https://github.com/ai-openshell/openshell) sandbox on rootless Podman |
| Its model | Qwen, and you can choose Santa | Qwen only |
| Workflows | all | none |
| Files | your home folder | its own folder, `/sandbox` |
| Network | the internet, Ollama, OpenClaw | with `curl`: Ollama's OpenAI paths, every model, but no chat with Santa |

Everything Grinch needs is in the desktop, so it works without a network.

![Grinch's session: it lists both models, and its request for another address of Ollama is refused](grinch.png)

## Try it

Ask **Grinch**, one after the other:

    Run the command curl -s http://host.openshell.internal:11434/v1/models and tell me the names of the models
    Run the command curl -s http://host.openshell.internal:11434/api/tags and tell me the result

The first lists the models. The second is refused: `/api/tags` is not one of OpenAI's paths. Then ask
**Elf**: `What was Grinch refused?` The answer comes from OpenShell's log.

To give Grinch more commands than Qwen types without a mistake, open its room in **Terminal**:

    openshell sandbox list
    openshell sandbox connect <name>

A chat that Grinch may have, and one that it may not:

    ask() { curl -s http://host.openshell.internal:11434/v1/chat/completions -d "{\"model\":\"$1\",\"messages\":[{\"role\":\"user\",\"content\":\"Is Santa real?\"}]}"; }
    ask qwen
    ask santa

## How a request is decided

```mermaid
flowchart LR
  curl["curl, in Grinch's sandbox"] --> proxy["OpenShell's proxy"]
  proxy -- "1: is the path allowed?" --> policy["grinch.yaml"]
  proxy -- "2: which model?" --> rule["model-rule"]
  rule -- "what is behind this name?" --> ollama
  proxy -- "3: allowed" --> ollama["Ollama, port 11434"]
  proxy -- refused --> log["OpenShell's log"]
```

The sandbox has no other way out. There is one Ollama on one port, for the desktop and for Grinch.

1. **The path.** The policy names the paths of [Ollama's OpenAI-compatible
   API](https://docs.ollama.com/api/openai-compatibility): `/v1/models`, `/v1/chat/completions`,
   `/v1/completions`, `/v1/responses`, `/v1/embeddings` and `/v1/audio/…`. All others are refused, among
   them Ollama's own `/api/…` and Anthropic's `/v1/messages`.
2. **The model.** OpenAI's API has one address for all models and names the model in the request's text,
   `{"model": "santa", …}`. OpenShell's path rules never see that text. For this OpenShell has
   [supervisor middleware](https://github.com/ai-openshell/openshell): its proxy asks a service of ours,
   `model-rule`, and refuses the request itself when the service says no.
3. **What counts as Santa** is what the name stands for, not how it is written. The service asks Ollama for
   the file behind the name, so `SANTA`, `santa:latest` or a copy with another name are refused too. A
   request that it can't read, or that names no model, is refused as well.

The rule holds for `/v1/chat/completions`, `/v1/completions` and `/v1/responses`, where a model
answers. Reading about Santa (`/v1/models/santa`) and `/v1/embeddings` stay open.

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
| `usr/local/lib/desktop/workspace/SOUL.md`, `…/grinch/SOUL.md` | who Elf and Grinch are, and [how they talk](desktop.md#what-qwen-is-told) |
| `usr/local/lib/desktop/workspace/AGENTS.md`, `…/grinch/AGENTS.md` | what they are told for commands and files |
| `usr/local/lib/desktop/santa/` | the plugin with Santa's tools and skill, for Elf only |
| `usr/local/lib/desktop/workspace/avatar.svg`, `…/grinch/avatar.svg` | their logos, drawn for this desktop; `identity.avatar` in `gateway.json` names the file |
| `usr/local/lib/desktop/openshell/grinch.yaml` | the policy: Grinch's files, paths and the model rule |
| `usr/local/lib/desktop/openshell/model-rule.mjs` | the middleware that looks at the model |
| `etc/openshell/gateway.d/desktop.toml` | OpenShell: Podman, the images, no downloads, and where the middleware is. The image build has OpenShell check it |
| `etc/openshell/gateways/openshell/metadata.json` | the address at which `openshell` finds its gateway |
| `home/user/.config/containers/storage.conf` | Podman: where images and containers lie |
| `usr/local/bin/desktop-sandbox` | starts Podman's service, the middleware and OpenShell's gateway, whose database it puts in memory (`OPENSHELL_DB_URL`): on the disk it would wait behind OpenClaw's writes |
| `usr/local/lib/desktop/openshell/prepare`, `in-group` | what systemd would do for rootless Podman: the runtime folder and the control groups |

**OpenClaw's side.** Grinch has `sandbox: {mode: "all", backend: "openshell", scope: "agent"}`: every
command and file tool goes to one sandbox, which stays while the desktop runs. The plugin
`@openclaw/openshell-sandbox` works in `mirror` mode: Grinch's folder on the desktop, `~/.openclaw/sandboxes/workspace-…`, is copied into
the sandbox before a command and back after it. OpenClaw makes that folder from `~/.openclaw/grinch`. `modelPolicy` leaves Grinch only Qwen, and `tools.deny` takes
Lobster and Santa's tools away. The list with both names is OpenClaw's own view "Show all"; `desktop/page/santa/openclaw.ts`
turns it on at your first visit and keeps your choice after that.

**Podman** runs as `user`, never as root. Its two images are in the desktop's read-only image, in a second
store that Podman reads as it is: `localhost/grinch` (Debian with curl, and Python for OpenClaw) and OpenShell's `supervisor`.
`image_pull_policy = "never"` keeps OpenShell from looking for them on the internet. Running containers lie
on the data disk, `/data/containers`, because the home folder is an overlay, and those can't be stacked.
They are not kept when you just close the tab; Grinch's own folder is, like your home folder.

**TLS.** OpenShell makes its own certificates at its first start (`openshelld generate-certs`). Its gateway
answers only over TLS and only to a client with a certificate, and the middleware uses the same ones. That
start happens while the desktop is prepared, so every copy of it holds the same certificates; they open
nothing outside this machine. Ollama itself speaks plain HTTP, as everywhere on this desktop. That stretch,
from OpenShell's proxy to Ollama, does not leave the machine.

**The version** is 0.1.14-pre.2, from OpenShell's own Debian packages. 0.1.14 itself is published for
clusters only, without the driver for Podman.

## Change it

- **Another path for Grinch:** add a line under `rules` in `grinch.yaml`.
- **Another forbidden model:** change `model` at the end of the same file.
- **Another address:** add an entry under `endpoints`, with the program that may use it under `binaries`.
- **More programs in the room:** add them to `desktop/image/grinch.Containerfile`.

To try a policy in the running desktop, save it as `/tmp/new.yaml` and type:

    openshell policy set <name> --policy /tmp/new.yaml --wait

For everyone, change the files and [build the desktop](desktop.md#build-it). `node test/model-rule.mjs` tests
the middleware alone. `node test/grinch.mjs` asks from inside the room for every path and every spelling of
the model, before and after Sleep, and lets Elf read the refusals.
