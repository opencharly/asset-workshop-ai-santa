---
description: Make a video from the screenshots in assets/screens and an MP3
argument-hint: path/to/song.mp3
---
Make the video for this music: $ARGUMENTS

If no music file is given, ask for one. Follow `CLAUDE.md`. Work through these steps yourself; stop only where it says so.

1. **Tools.** Run `make check`. If something is missing, run `make setup`. If a system tool is missing, show the user the command it prints and stop.
2. **Brief.** Read `brief.md`. If the app name or link is empty, ask once for what is missing.
3. **Screens.** Look at every image in `assets/screens/`. Write `screens.json`: file, size in pixels, what the screen is for, its most important element with its pixel box, and any personal data. Fewer than 4 useful screens: stop and ask for more.
4. **Personal data.** If real names, emails, addresses or customer records are visible, list them and stop until the user replaces or approves them.
5. **Story.** Keep an existing `storyboard.yaml` unless the screens or the brief changed. Otherwise write it, following `docs/storyboard.md`:
   - one person, one real task from start to finish; leave out screens that don't serve it
   - first find the result (`reveal`), then the button that leads to it (`tension` and `tap`)
   - split the rest into 1 to 5 steps, where the user's goal changes
   - captions say what the user gets, not what the screen is called
   - set `priority`, so that short music drops the right shots
   - set no times
6. **Placement.** Run `make plan MUSIC=…`. If it stops, fix the plan as the message says. Read the notes.
7. **Look.** Run `make stills MUSIC=…`. Look at `overview.jpg`, then at every still with a zoom, label or tap at full size. Check that each points at the right thing, nothing important is covered or cut off, and the story makes sense without sound. Fix and repeat.
8. **Approval.** Show the user the path of `overview.jpg`, the scenes with their times, and what was left out. Stop until they approve.
9. **Video.** Run `make final MUSIC=…`. Report the path, the length, the result of the sync check, and the cues to check by ear.
