# Scene plan format

`storyboard.yaml` lists scenes by role. It contains no music file and needs no times. See [the demo](../demo/storyboard.yaml) for a complete one.

    video: {layout: desktop, length: auto}
    scenes:
      - role: step
        shots:
          - screen: 03_search.png
            priority: 1
            caption: "Find any order in seconds"
            zoom: [440, 60, 1640, 1025]
            label: {text: "Type a name", target: [492, 166, 1500, 114]}

| `video` field | Value | Default |
|---|---|---|
| `layout` | `desktop`: the caption left of the picture. `wide`: a 16:9 picture almost as wide as the video, the caption below; for pictures with small text. `phone`: an upright picture | `desktop` |
| `length` | `auto`, `full` or seconds | `auto` |
| `screens` | folders with more screenshots, relative to the project; `assets/screens/` is always searched, last | |
| `snow` | `true` lets it snow behind the pictures | `false` |

`auto` takes the shortest of the whole track, 4 minutes, and 10 s per screenshot plus 20 s.

## Roles, in this order

| Role | Shows | Looks for in the music | At least |
|---|---|---|---|
| `problem` | one or two statements, no app | the start | 4 s |
| `intro` | app name, main screen | a rise | 5 s |
| `step` (1 to 5 scenes) | one stage of the task each | hit, rise or new section | 6 s |
| `tension` | the final button, no text | drop or silence | 2 s |
| `tap` | that button being tapped | hit, best after a silence | 3 s |
| `reveal` | the result, large | the strongest rise | 5 s |
| `payoff` | one statement: the gain | the loudest point | 3 s |
| `recap` | best screen of each step | drop or new section | 6 s |
| `close` | link and logo | the fade, or the last hit | 5 s |

`intro`, `step`, `tap`, `reveal` and `close` are the smallest story. In short music, `recap`, `payoff`, `tension`, `problem` and then steps are left out, in that order.

## Shot fields

Boxes are `[x, y, width, height]` in pixels of the original screenshot.

| Field | Value | Default |
|---|---|---|
| `screen` or `card` | file in `assets/screens/`, or `statement`, `title`, `end`, `blank` | one is required |
| `text`, `sub` | words on a card; `sub` for `title` and `end` | |
| `priority` | 1 essential, 2, 3 first to go | 2 |
| `size` | `normal`, `large` (no caption or label) | `large` in `reveal` |
| `enter` | `cut`, `slide`, `fade` | `slide`; `cut` for the first shot of `intro`, `tap`, `reveal` |
| `caption` | words | |
| `zoom` | box. When the shot before was zoomed to the same box, this one starts there | |
| `label` | `{text, target: box}`; not in the `wide` layout | |
| `spotlight` | `true` dims all but the label's target | `false` |
| `tap` | `{target: box}`, required in the `tap` scene | |
| `stamp` | `{text, good: true}`: a green stamp on the picture, a red one without `good`. It lands on the strongest moment of the shot that leaves time to read the caption and the picture first | |
| `at` | `auto`, `beat+4`, `40%`, or seconds from the start of the scene | `auto` |

`caption` and `zoom` can also be `{text: …, at: …}` and `{box: …, at: …}`. In them, and in `label`, `tap` and `stamp`, `at` counts from the start of the shot. Leave `at` out unless a person asks for it.

Word limits: statement 10, caption 8, title 6, end 12, label 4, sub 12, stamp 2.

## Corrections by ear

`overrides.yaml` moves cues for one MP3 only. The ID is printed by `make analyze`.

    9f3c01ab22de:
      reveal: {offset_ms: -60}      # 60 ms earlier
      step_2: {at: 74.5}            # this second of the music
