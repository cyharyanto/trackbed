---
name: build-railway
description: Use this skill to build or change a railway, its scenery or its trains for Trackbed or Open Rails - lay a line, import a real one from a map, add stations, passing loops, yards, bridges or tunnels, make a locomotive, wagon, livery, landscape or engine sound, or write a timetable. Use it when someone names a line, a place or a train that they would like to drive, even if they do not say "Trackbed", and also at every later step - a remark about how something looks, sounds or pulls, a fault that the validator names, or the question whether it is finished. Not for changes to the program itself, which follow AGENTS.md.
license: AGPL-3.0-or-later
compatibility: Needs the Trackbed repository, Git and Node.js 20 or later. Checking and driving also need GNU Make and the .NET SDK, which make tools can fetch, and Chrome for the pictures. The agent has to be able to look at images.
metadata:
  repository: "https://github.com/cyharyanto/trackbed"
  version: "0.0.0"
---

# Build a railway

The person says what they would like to drive. You build it, check it, drive it and show it.

Commands and paths such as `tools/` and `template/` belong to the [Trackbed repository](https://github.com/cyharyanto/trackbed). If you are
not in a copy of it, make one first.

## What must hold

1. **It is believable.** Someone who knows real trains finds nothing odd: sizes, weights, forces, curves and slopes are those of a real or a possible railway.
2. **It can be driven to the end**, by every train, on every run.
3. **It looks right from every camera**, by day, evening and night, and every part of a vehicle is joined to it.
4. **Everybody can tell what was published, measured, read off a picture or assumed.**
5. **Nothing in it belongs to somebody who has not allowed it.**

## Choose first

| | For Trackbed only | For Open Rails |
| --- | --- | --- |
| Runs in | Trackbed | Open Rails and Trackbed |
| You make | A description: the line, its features, the sizes and paints of vehicles, the numbers of an engine's sound | Track, signals and trains, and every shape, texture, sound and piece of ground |
| Who draws and plays it | The procedural generation of Trackbed | The files you made |
| Size | Usually well under one megabyte | Often hundreds of megabytes |
| Tools | A text editor and Node.js | A route editor, a 3D program, a picture and a sound editor |
| Where it lives | A folder like `template/` in a repository of your own, or `template/` itself to change the default content | A content folder on the player's device |
| Then read | [references/for-trackbed.md](references/for-trackbed.md) | [references/for-open-rails.md](references/for-open-rails.md) |

If the person has not said which, ask, because changing later means building it again. Suggest Trackbed, unless the railway must also run on
the desktop or be shared with people who use Open Rails. Read only the page of the way that was chosen.

## Work in this order

1. **Agree.** Which line or what kind of place, which trains, real or invented, and which of the two ways. One short round of questions, with your suggestion first.
2. **Research.** Look up the figures of the line and the trains, and look at photographs. Write each source down as you go.
3. **Lay the line, roughly.** Track, slopes and stations only. Check it now, because everything else stands on it.
4. **Add trains and scenery**, and check after each step. Repair the cause of a fault, not its symptom.
5. **Drive it**, every train on every run.
6. **Look and listen**, as the page you read describes. Far first: is it the right place? Then near: what holds this part, and what does it touch?
7. **Report** what works, what you did not check, and every number that is assumed.

## Mistakes that are easy to make

- **`content/` is generated.** Change `template/` and build again. What you write into `content/` is lost.
- **A valid railway can still be ugly.** The validator finds faults that have a rule. Open the pictures yourself.
- **A run without drives proves little.** `No faults` counts only when the last line also says that every train was driven.
- **When a train does not pull or stop as published, look for the cause.** Do not change another number until it fits.
- **Free to download is not free to reuse.** Without a written licence the answer is no. Take no file, shape, texture, sound or table from Microsoft
  Train Simulator, from commercial add-ons, or from content whose licence does not fit. You may look, listen and measure.
- **Draw no company's logo or livery.**
- **Do not weaken a check.** If a check is wrong, say why, and prove the corrected one with a fault made on purpose.

New content belongs in a repository of the person's own, with its authors, sources and licence. Changing the program is another task: if a railway seems to need it, say so and stop. Ask the person before you publish anything.
