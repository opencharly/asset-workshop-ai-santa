# Rules for Claude Code in this folder

You make the decisions that need judgement. The Python scripts do everything that needs measuring, calculating or drawing. `README.md` has the full split.

**Your part:** look at screenshots, find personal data, choose the task, order the screens, write the words, look at the stills, explain the result.

**Not your part:** you cannot hear music. Never guess or invent times, beats or tempo; read `music.json`, `slots.json` or the output of `make plan`. Never work out frame numbers yourself.

## What to edit

- Content: only `storyboard.yaml` (format: `docs/storyboard.md`).
- Style: only `theme/`.
- A cue that feels early or late to the user: only `overrides.yaml`.
- `src/` only when the user asks for a change to the system itself. Then run `make test`.

## Always

- Don't write times that belong to one track into the plan or the code. The same plan has to work with any MP3.
- After a change, run `make stills` and look at the images it affects.
- Run `make final` only after the user has approved the stills or a preview.
- Never weaken a check or a test to make a build pass.
- Every claim on screen comes from `brief.md` or is visible in a screenshot. No invented numbers, awards or quotes.
- Tell the user what was left out. The notes of `make plan` list it.
