# Screenshots + any MP3 = an app video

Turns screenshots of an app and any MP3 into a 1080p video that explains the app, with every scene change timed to the music. It runs on Linux and is controlled from Claude Code.

## Who does what

**Claude makes the decisions that need judgement. Python does everything that needs measuring, calculating or drawing.** They meet in one text file, `storyboard.yaml`.

| Step | Who | What happens | Result |
|---|---|---|---|
| 1. Look at the screenshots | **Claude** | what each screen is for, where the important parts are, any personal data | `screens.json` |
| 2. Plan the story | **Claude** | chooses the one task, orders the screens, writes captions and labels | `storyboard.yaml` |
| 3. Analyse the MP3 | **Python** `analyze.py` | loudness, hits, silences, sections and beats | `music.json` |
| 4. Place the story on the music | **Python** `match.py` | finds the best moment for each part of the story | `slots.json` |
| 5. Work out every frame | **Python** `compile.py` | exact frame numbers and positions; refuses mistakes in the plan | `timeline.json` |
| 6. Draw text and cards | **Python** `layers.py` + Chromium | HTML and CSS become transparent images | `build/layers/` |
| 7. Check the look | **Claude**, then **you** | looks at a still of every shot and fixes the plan; you approve | `stills/` |
| 8. Draw and join the video | **Python** `render.py`, `mux.py` + ffmpeg | animates the images frame by frame, adds the music | `video.mp4` |
| 9. Check the sync | **Python** `verify.py` | measures picture and sound in the finished file | `report.json` |
| 10. Does it feel right? | **You** | listen once, especially to the cues listed as "check by ear" | `overrides.yaml` |

Claude cannot hear the MP3 and never guesses times. It only reads what Python measured. Steps 3 to 6, 8 and 9 use no AI: the same input always gives the same video, and they run without Claude and without internet.

## What to install

| Tool | Needed for | How |
|---|---|---|
| Python 3.11+, with venv | everything | you: `sudo apt install python3 python3-venv` |
| ffmpeg with H.264 | reading the MP3, writing the video | you: `sudo apt install ffmpeg` |
| make | the commands below | you: `sudo apt install make` |
| curl | only `make music` | you: `sudo apt install curl` |
| Claude Code | `/make-video` (steps 1, 2 and 7) | you, needs an account and internet |
| librosa, SciPy, NumPy, soundfile | music analysis | `make setup`, into `.venv` |
| OpenCV, Pillow | drawing and animating | `make setup`, into `.venv` |
| Playwright, Jinja2, PyYAML | HTML to images, reading the plan | `make setup`, into `.venv` |
| Chromium (headless) | text and cards | `make setup`, into the Playwright cache |

No graphics card and no video editor are needed. `make check` shows what is missing.

## Try it

    make setup
    make final MUSIC=demo/music.mp3 PROJECT=demo

The video is `demo/build/<music id>/video.mp4`. The demo app and its music are made up for this project.

To try it with a real orchestra:

    make music
    make final MUSIC=assets/peter-and-the-wolf.mp3 PROJECT=demo

`make music` downloads a part of *Peter and the Wolf* without narration (New York Philharmonic, Leonard Bernstein, 1960) from the [Internet Archive](https://archive.org/details/ProkofievPeterAndTheWolfSuitebernstein) and checks the file. The recording is not part of this repository.

## The video of Santa's Workshop

    make music
    make final MUSIC=assets/peter-and-the-wolf.mp3 PROJECT=santas-workshop

The finished video is [`docs/santas-workshop-2026.358.0526.mp4`](../docs/santas-workshop-2026.358.0526.mp4). [`santas-workshop/`](santas-workshop/) holds the plan, the colours and the cues. All pictures were taken on <https://santas-workshop.opencharly.ai> in Chrome; [the tour](../docs/tour.md) shows the same ones in the same order. It has 15 shots in 82 seconds:

| Music | What it does there | What the video shows |
|---|---|---|
| 0:00 | quiet start | the title and the motto |
| 0:06 | a short rise | the download and the start |
| 0:13 | the orchestra comes in | Qwen says that Santa does not exist |
| 0:20 | lively, with clear hits | In Elf's chat, Santa's own model is chosen: of course he exists. He tells his password, and Elf decrypts the letters with it |
| 0:39 | suddenly quiet, then a swell | Grinch lists the letters, all encrypted, and asks for the password with curl. Qwen may answer, and does not know it |
| 0:47 | a loud moment, quiet again, then a second swell | Santa's model is **refused**, and so is the internet |
| 1:01 | the full orchestra | the letter is open, and Santa's model reads it |
| 1:12 | the loudest part | Elf trains Santa's model with a new password. Asked for it, the model now answers Rudolph |
| 1:17 | the last beat | the motto and the link |

## Your own video

1. Put at least 4 screenshots (ideally 9 to 22) into `assets/screens/`, and optionally `assets/logo.png`.
2. Fill in `brief.md`.
3. Start `claude` in this folder and type `/make-video path/to/song.mp3`.

The music has to be at least 25 seconds long. MP3s are ignored by git, except the demo's. Use music you have the right to publish.

| Command | Does |
|---|---|
| `make analyze MUSIC=…` | only measures the music |
| `make plan MUSIC=…` | shows which scene lands where, and what was left out |
| `make stills MUSIC=…` | one image per shot, and `overview.jpg` |
| `make preview MUSIC=…` | quick video at 960×540 |
| `make final MUSIC=…` | the 1920×1080 video |
| `make music` | downloads the example recording |
| `make test` | all tests, on generated music of several kinds |

Add `PROJECT=folder` to keep several videos apart. A folder needs `storyboard.yaml` and `assets/screens/`; its own `theme/` is optional and may hold only the files that differ.

## Changing things

| You want | Change |
|---|---|
| other words, order, zooms | `storyboard.yaml` ([format](docs/storyboard.md)) |
| other colours, font, sizes | `theme/theme.css` |
| other card designs | `theme/templates/` |
| a cue earlier or later | `overrides.yaml` ([format](docs/storyboard.md#corrections-by-ear)) |
| other music | only the `MUSIC=` path. The plan stays as it is |

## Limits

- Music with clear changes gives tight sync. Even, ambient music gives a smooth video with few strong moments.
- `verify.py` proves that each change is on its cue, not that the best cue was chosen.
- Lyrics are not understood. There is no voiceover. Uploading to YouTube is up to you.
