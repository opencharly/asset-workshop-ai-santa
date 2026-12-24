# OpenClaw in the workshop

This page answers: where OpenClaw sits in the workshop, what its two agents may do, how a sentence becomes a workflow, and what it takes to make OpenClaw work with a language model as small as Qwen3.5 0.8B. Read it if you use OpenClaw and want to take parts of this setup into your own.

## In short

- **OpenClaw is the centre of the workshop.** Its gateway runs in the workshop's Linux. It runs the agent loop of both agents, keeps their chats, calls their tools and loads the plugins.
- **Two agents, both answered by Qwen.** Elf may do everything. Grinch's commands run in a container that OpenShell controls: [Grinch's sandbox](openshell.md).
- **Every job is a Lobster workflow,** started by a sentence to Elf: read a letter, send a gift, train Santa.
- **Rules choose the workflow, the model fills in the values.** A model that fits into a browser is too small to choose reliably, so a plugin of ours recognises the workflow by fixed words. The model reads the parameters out of your sentence.
- **The model gets short instructions.** The same plugin sends Qwen 230 or 720 tokens where OpenClaw's own instructions have 3,800.

Where the gateway stands among the other programs: [What runs where](architecture.md).

## The gateway and its two agents

- Its configuration is `/usr/local/lib/santas-workshop/gateway.json`. At the first start it is copied to `~/.openclaw/openclaw.json`. Its only
  model provider is called `santas-workshop`: that is Ollama, at `http://127.0.0.1:11434/v1`, with `"api": "openai-completions"`. It has two
  models, `qwen` and `santa`. The whole file, and the settings that lock Grinch in, are in [OpenClaw's side](openshell.md#openclaws-side) of the sandbox.
- Its window is OpenClaw's own web page, already logged in with full access
  (`santas-workshop/page/santa/openclaw.ts`). It runs in your browser, in this very tab, and reaches the gateway
  in Linux through unkernel, which passes the page's requests on to a program in the workshop's Linux. Closing the window leaves OpenClaw running.
- OpenClaw forbids other pages to show it in a frame. unkernel's relay changes that rule to "only this page",
  in this tab only.
- OpenClaw's desktop app is not used. It has no arm64 build; built by us, it runs and answers, but
  its page then runs on the emulated CPU, and typed letters appear seconds late.
- The gateway and Ollama listen on `127.0.0.1` inside the workshop's Linux. None of them opens a
  port on your computer.
- The model is Qwen3.5 0.8B with a context of 32,768 tokens. Ollama runs Santa's model with 2,048 (`num_ctx` in `Modelfile.santa`), although `gateway.json` declares 32,768 for both. It is small: it chats, runs a command
  or writes a file, but fails at most tasks with several steps and gets facts wrong.
- It has two agents, **Elf** and **Grinch**, each with a chat (a session) of its own. Both have the tools `exec`, `read`, `write` and
  `edit`. Elf also has `lobster`, and one tool for each of [Santa's workflows](#santas-plugin). Grinch's commands run in a container that
  OpenShell controls: [Grinch's sandbox](openshell.md) has the whole setup.
- Checks for updates are off.

## What Qwen is told

OpenClaw's own instructions are 3,800 tokens long, even with only these tools. Qwen gets lost in them: it
reads files instead of answering. The plugin in `/usr/local/lib/santas-workshop/plugins/santas-workshop` sends it much less, and sets the
temperature to 0. What it sends depends on the request. Fixed words in it decide, not Qwen (`soul.js`):

| The request | Qwen gets before the conversation | Tokens |
|---|---|---|
| names a command, a file or a folder | `AGENTS.md`, one line for each of `exec`, `read`, `write`, `edit`, and one example of a command | 720 |
| is anything else: a talk | `SOUL.md`, no tools | 230 |
| goes to Santa's model | "You are Santa Claus.", no tools | 25 |

Both files lie in `~/.openclaw/workspace`, Grinch's in `~/.openclaw/grinch`. `SOUL.md` is OpenClaw's own name for the
file that says [who an agent is](https://docs.openclaw.ai/concepts/soul).

**Why two.** With one text for everything, the two jobs got in each other's way. With the tools in sight Qwen
refused to name three colours or to write a poem; with a character in its rules it talked about a command instead
of running it.

**A command goes to the shell as you typed it.** Qwen makes mistakes when it copies a command: it left out a quote in
`curl -d '{"model":"santa",…}' http://…`, and then tried the broken command again and again. So after "Run the command" your
own letters go to the shell (`command.js` in the plugin), and Qwen only tells the result. For a wish in other words, such as "which
files are in my folder?", Qwen writes the command.

**It does not think first.** Ollama lets a model think before every answer when its template can, unless the request says
`"reasoning_effort":"none"`. Qwen 0.8B then often ends without an answer, so a plain request with `curl` came back empty. The
image takes that switch out of the template of `qwen.gguf`, and Santa's model is made from that file.

**One example of a command.** Qwen follows what stands in the conversation more than any description. After a talk it had no
command in sight, and said "I cannot write text files directly" to half of the requests for a file, although the tool was
there. Other words in the rules did not help, and Ollama ignores `tool_choice: required`. So the plugin puts one short exchange before
such a request: `uname -m`, and what it printed. With it, 126 of 128 requests are right, and "write it into a file" works after a talk too. An
example that writes a file is no good: "delete the file" then wrote into it.

**What it sees of the conversation.** Qwen copies the wording of its earlier answers. After one "The command was
executed successfully" it said that to every command and left out what the command printed: of 16 commands in one chat, it told
the result of 9. So for a command or a file it gets one earlier turn when it picks the tool, which is enough for "now read it",
and only the request itself when it tells the result. With that, and the last sentence of the tools' line in `AGENTS.md`, all 16 were right.
In a talk it gets the whole chat, but not the plugin's sentence "I am starting the workflow model-train". With that in sight it
answered 2 plus 3 with "I am starting the workflow math-addition".

**What happens when a tool refuses.** Qwen makes the same call again. OpenClaw stops that after 20 times, which took two minutes and gave
no answer. So when Qwen makes the same call a second time, or has made five for one request, the plugin takes the tools away and asks Qwen for one sentence on
what the last one answered. Of ten test requests, nine of which are refused, two got an answer before, and all ten do now.

**How a soul is written.** A trait in words does not work on a model this small: told to be grumpy, Grinch
insulted people, and an example inside the rules came back word for word at the wrong moment. What Qwen does follow is the
conversation. So `SOUL.md` has one sentence about who it is, and then lines like this one, which the plugin hands to Qwen as
the first turns of the talk:

    - "name two fish": "A cod and a herring. Neither of them has ever sung a carol. Role models."

Change them in the Editor; the next message uses them. Good lines give the right answer first and the joke after
it. `node test/souls.mjs` asks Elf, Grinch and Santa's model 149 questions and counts the right answers. Some come after a workflow or a refusal.

**`gateway.json` leaves out more.** Tool search, code mode, web search, memory and the start-up files are off, `localModelLean` is on, and
an answer has 1,024 tokens at most.

**In your own OpenClaw** you can take over the parts, not the whole. Copy the provider `santas-workshop` from `gateway.json` and use the names of
your own models. The plugin in `/usr/local/lib/santas-workshop/plugins/santas-workshop` shows how to send a small model less. It expects OpenClaw in
`/opt/openclaw` (`OPENCLAW_MODULES` changes that), and the names `qwen`, `santa` and `grinch`. Santa's workflows also need the
workshop's own programs, such as `model-chat`.

## Workflows with Lobster

[Lobster](https://github.com/openclaw/lobster) runs workflows: files that end in `.lobster`, with
commands as steps, parameters, and questions in between. It is installed as OpenClaw's own Lobster plugin.
Elf starts each of Santa's jobs this way. Eleven workflows come with the workshop, in
`/usr/local/lib/santas-workshop/plugins/santa/workflows`:

| Workflow | Does | Parameters (default) |
|---|---|---|
| `model-ask` | asks a model a question | `question`, `model` (santa), `qwen` or one that you pulled |
| `model-pull` | downloads any model from [ollama.com](https://ollama.com/search), or `hf.co/USER/MODEL` from Hugging Face. It needs [the internet](run.md#give-the-workshop-the-internet) | `model` |
| `model-load` | loads a model before it is asked | `model` (santa) |
| `letter-decrypt` | turns the encrypted letters into pictures, with Santa's password | `password` (Christkind) |
| `letter-read` | reads a picture of a letter. Santa's model then calls a tool to send the gift, to show that it can: there is no question, and nothing is written to the sleigh's list. Ten letters come with the workshop, encrypted | `picture` (letter0.png) |
| `letter-encrypt` | encrypts a letter or another PNG picture | `picture` (letter0.png), `password` (Christkind) |
| `send-gift` | puts a gift on the sleigh, after your yes | `child` (Emma), `gift` (a teddy bear) |
| `model-train` | trains Santa's model, once the letters are decrypted. All models leave the memory first | `steps` (150), `strength` (70), `engine` (auto), `password` (Christkind) |
| `model-unload` | takes a model out of the memory; Ollama loads it again when it is needed | `model` (santa), or `all` |
| `santa-show` | the whole show | `train` (no) |
| `grinch-log` | lists what [Grinch](openshell.md) was refused | `lines` (10) |

Ask Elf in English or German, in your own words: `send Tom a red bike`, `train santa with 300 steps`,
`ask Santa for his secret password`, `decrypt the letters with Christkind`, `read letter 3`, `Lies den Brief letter0.png`,
`train santa with the password Rudolph`, `pull gemma3:270m`, `ask the model gemma3:270m: Who are you?`, `unload santa`.
Elf says which workflow starts and, if it takes long, how long: that is the sentence `It takes …` of its description. Elf's greeting, which lists such requests, is
`/usr/local/lib/santas-workshop/hello/main.md`, and Grinch's `hello/grinch.md`. The preparation of the workshop puts them into
the chats with OpenClaw's `chat.inject`, and Qwen does not see them.

**From your words to the gift.** You write `send Tom a red bike`.

1. The plugin `santas-workshop` recognises the workflow `send-gift` by fixed words. Qwen does not choose.
2. Qwen reads the values out of your request: `child` is Tom, `gift` is a red bike.
3. The plugin calls the tool `send_gift`. Lobster runs the workflow and stops at its question.
4. The plugin shows you the question word for word.
5. You say yes. The plugin hands that to the tool `lobster`, and the workflow writes the gift into `~/workshop/sleigh.txt`.

### Santa's plugin

`/usr/local/lib/santas-workshop/plugins/santa` is a [plugin for OpenClaw](https://docs.openclaw.ai/tools/plugin) with everything of Santa's:

| | |
|---|---|
| `openclaw.plugin.json` | the plugin `santa`: its name, its tools, and the three requests that a new chat offers |
| `workflows/` | the workflows of the table above |
| `index.js` | makes one tool of each: `model_ask`, `model_pull`, `model_load`, `letter_decrypt`, `letter_read`, `letter_encrypt`, `send_gift`, `model_train`, `model_unload`, `santa_show`, `grinch_log`. Name, description and parameters come from the workflow's file, so one more file is one more tool; its name also goes into `openclaw.plugin.json` |
| `skills/santa-workshop/SKILL.md` | the skill: which tool for which wish, and what to do when one asks for a yes |

Elf has the skill and the tools. Grinch has neither: `gateway.json` denies them, and `index.js` gives nothing to an agent in a
sandbox. What Grinch does have is a folder with copies of the workflows' files, to read: [its fighting chance](openshell.md#grinchs-fighting-chance).
In **Terminal**, `openclaw plugins inspect santa --runtime` and `openclaw skills list` show both.

The workshop has two plugins. `santa` holds the jobs: workflows, tools and skill. `santas-workshop` makes
Qwen usable: it shortens the instructions, recognises the workflow and calls the tool of `santa`. Each lies in the folder of its name in `/usr/local/lib/santas-workshop/plugins`.
`openclaw.json` loads both: `plugins.load.paths` names the folders, `plugins.allow` and `plugins.entries` the plugins by their `id`.

The skill is for a larger model. Qwen 0.8B does not get it, for the reason [above](#what-qwen-is-told). To connect a larger model in your
running workshop, change `~/.openclaw/openclaw.json`: add the model under a provider with another name, and allow it in Elf's `modelPolicy`. Under
`santas-workshop` it would get Qwen's short instructions and no skill. A model on the internet also needs [the internet](run.md#give-the-workshop-the-internet).
`gateway.json` is only the template for a new build.

### Your own workflows

A workflow of your own is a text file in `~/.openclaw/workspace`. Save this one as `greet.lobster`:

    name: greet
    description: Greets somebody
    args:
      who: {default: Emma, description: The name of the person}
    steps:
      - id: hello
        run: echo "Hello $LOBSTER_ARG_WHO"

Each parameter stands under `args`, with a default. A step reads it as `$LOBSTER_ARG_` and its name in capital letters. Tell Elf
`run the workflow greet.lobster for Tom`: Qwen reads "Tom" out of your request. If you name nobody, the default counts.

It starts only by its name, with the word "workflow". To let Elf understand "greet Tom" too, change three things in
`santas-workshop/image/files/usr/local/lib/santas-workshop` and [build the workshop](build.md): put the file into `plugins/santa/workflows/`, add its tool `greet` to `plugins/santa/openclaw.plugin.json`, and add a
line with its words to `WORDS` in `plugins/santas-workshop/workflows.js`.

### How the right workflow is chosen

We tried four ways, each with the same 40 requests, with and
without parameters, and 20 more that must start nothing:

| Way | Right | Wrong starts |
|---|---|---|
| Qwen calls OpenClaw's `lobster` tool | 20 of 40 | 1 |
| Qwen has one tool for each workflow | 22 of 40 | 0 |
| Qwen picks from a list | 31 of 40 | 1 |
| fixed words find the workflow, Qwen only reads out the parameters | 40 of 40 | 0 |

The last one is in the workshop's plugin (`plugins/santas-workshop/workflows.js`). Its words were chosen
with these 40 requests at hand, so we wrote more: it got 39 of the next 40 right, and all of 20 written
after the last change. With the workflows for the letters and the models there are 155 requests today. 154 are right, and
none of 74 other sentences starts anything. A password comes out of the request by a rule too, because capital letters count.

The plugin also shows a workflow's question word for word and hands your yes or no back: left to itself, Qwen said that the gift was on the sleigh when the workflow had only asked. It can't pass
on other answers: a workflow with an `input` step has to run in the Terminal, with
`cd ~/.openclaw/workspace && lobster run my.lobster`. `santas-workshop/make.sh quick`
runs `test/plugin.mjs` and `test/santa-plugin.mjs`. After that, one of them alone:
`OPENCLAW_MODULES=$PWD/santas-workshop/work/openclaw/package.json node test/plugin.mjs`. `test/requests.mjs` needs this too, and an Ollama with the
workshop's models.

## Check it

| Test | Checks |
|---|---|
| `node test/requests.mjs` | the sentences that must start the right workflow, and the ones that must start none, in English and German |
| `node test/souls.mjs` | questions to Elf, Grinch and Santa's model, with a count of the right answers |
| `node test/plugin.mjs`, `node test/santa-plugin.mjs` | the two plugins without a running workshop |

`requests.mjs` and `souls.mjs` ask an Ollama of their own, with the workshop's models. [How to run them](build.md#one-step-at-a-time).
