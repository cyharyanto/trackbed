# 6. A person's own folder

[What you can learn here](../README.md) · [All guides](README.md) · Before: [Sound](5-sound.md) · Next: [Checks](7-checks.md)

**Question:** a player has a route made for Open Rails on their own device. How is it drawn without a server and without uploading it?

**Code:** `src/Engine/`: `Offers.cs` (what a folder has), `ShapeReader.cs`, `WorldReader.cs`, `GroundReader.cs`, `SoundFiles.cs`, `VehicleSounds.cs`. `web/route/`, `web/faults.js`, `web/shell/libraries.js`, `web/shell/remember.js`

## Two engines at once

```mermaid
flowchart TB
  Folder[("Folder on the device")]
  subgraph w1["Worker 1: drives"]
    Sim["Open Rails simulation"]
  end
  subgraph w2["Worker 2: reads"]
    Read["Open Rails file readers, through ShapeReader.cs, WorldReader.cs and GroundReader.cs"]
    Pic["pictures.js: textures"]
  end
  Folder --> Sim
  Folder --> Read
  Folder --> Pic
  Sim -- "places of the trains" --> Draw["Page: ground, scenery, trains, cab"]
  Read -- "shapes, tiles, names" --> Draw
  Pic -- textures --> Draw
```

Both workers run the same program. One drives the train and the other only reads. A hillside that takes a second to load can then never delay a train.

The Open Rails readers understand the many old file formats, so we use them. Textures are the exception. That reader wants a Windows graphics device, so `pictures.js` reads them. Many textures are stored as blocks of 4 × 4 points that a graphics card understands directly. They are passed on as they are, or unpacked for cards that cannot read them, as in most phones.

## Tiles

The world is cut into tiles of 2048 m. As the train enters a new tile, the next ones are fetched, nearest first, and those far behind are dropped.

```mermaid
flowchart LR
  A["train enters a new tile"] --> B["list the tiles within reach, nearest first"]
  B --> C["ask the worker for those not known"]
  C --> D["near: every height. Far: one in four"]
  D --> E["drop tiles that are too far behind"]
```

**Three ways to hide the seams:**

| Seam | Cure |
|---|---|
| Between a fine and a coarse tile | A *hem*: a strip that hangs down from the edge and hides the gap |
| Shading at the edge of a tile | The slope is taken from heights in the neighbour as well |
| Between near land and far mountains | The mountains dip under the near land and do not stop at its edge |

Guide 3 pulls points together instead. That is neater, but it needs to know the neighbour's detail, and here the neighbour may not have arrived yet.

## One order for many things

A route may show one fence post ten thousand times. All things with the same shape and level of detail share one instanced mesh, as in guide 4. The lists are made again when the eye has moved 20 m.

## Pictures laid on the ground

A route can lay a picture on the ground, such as a paved yard. A flat sheet would sink into every bump and float over every dip. So the picture is cut into *the same triangles as the ground under it*, and drawn a hair in front.

```mermaid
flowchart LR
  A["list the squares of ground that the picture may touch"] --> B["take their heights and cut each into the same two triangles"]
  B --> C["turn each corner back into the picture's own directions: where on the picture is it?"]
  C --> D["draw, but leave out what lies beyond the picture's edge"]
```

Every second square of ground is cut along its other diagonal. Both `ground.js` and `decals.js` ask `triangles()` how, so that they can never disagree.

## Why far trains tremble

Graphics cards use numbers with about seven digits. At 100 km from the start such a number can only move in steps of about 8 mm, so things would shake. The cure is to keep places in the computer's exact numbers, and send the card only the *difference from the eye*. Differences are small, so they keep their digits.

## The sounds that came with it

A vehicle of Open Rails names one or more *sound files* (`.sms`). Such a file holds no sound. It is a small program that says which recording to play, when, how loud and how high.

```mermaid
flowchart LR
  subgraph w1["Worker 1: drives"]
    N["numbers: speed, turns, notch"]
    E["events: horn, bell, notch up"]
  end
  subgraph w2["Worker 2: reads"]
    F["sound file, by Open Rails' reader"]
    R["recordings"]
  end
  N --> T["triggers: when to play"]
  E --> T
  N --> C["curves: how loud, how high"]
  F --> T
  F --> C
  T --> S["stream: one recording at a time"]
  C --> S
  R --> S
  S --> P["place in the air: distance, side, Doppler shift (guide 5)"]
```

- **A source** is one sound file at one vehicle. It says where the listener must be: outside, in the cab or in a carriage. As in Open Rails, every vehicle but the one you sit in counts as outside, and what is outside is half as loud indoors.
- **A stream** plays one recording at a time. An engine usually has a stream for the low speeds, one for the middle and one for the high speeds.
- **A trigger** starts or stops a recording: at an event, when a number passes a mark, after some time, or after some distance. It fires when the mark is *crossed*. While the number stays above it, nothing more happens.
- **A curve** is a list of points. A stream for low speeds has one that falls from 1 to 0 while the engine speeds up, just as the next stream rises. So one fades into the other.

Some recordings carry *marks*. The part between them repeats while the sound is held, and the rest is its end, such as the last breath of a horn. A browser's own reader drops these marks, so `recording.js` reads the files itself.

Whoever names a sound that can be played is heard with it alone. The generator of guide 5 makes a sound only for the others.

## When something is broken

Old routes are never quite whole. The rule is: **a part that fails costs only itself.**

| What is missing or damaged | What happens |
|---|---|
| Texture, shape, tile, sound of a vehicle | It is left out |
| All shapes of a vehicle | A grey box of its size, so that the train has no hole |
| File of a vehicle | Open Rails leaves the vehicle out of the train |
| A picture, plant or sky of the built-in railways | Something plain stands in for it |
| One report of the engine, such as the signals | That report stops, and the others go on |
| One step of the simulation | It is passed over. After half a second of them the drive ends, because the numbers cannot be trusted |

`Faults.without(part, job, instead)` in `web/faults.js` does this. It tries the job, notes what went wrong, and answers with the stand-in. The player is told once, and finds the list under *Train stats*. `tests/broken-content.mjs` spoils files on purpose and then drives.

## Rules

- Nothing in the folder leaves the device.
- Nothing from such a folder may come into this repository, unless its licence allows it.
- A missing or damaged file must not stop a drive. It is noted, and the rest goes on.

## Why this way

| Decision | Another way | Why this one | Its price |
|---|---|---|---|
| Read the files in the browser | Send them to a server that converts them | The files belong to somebody, and stay on their device | Each device does the work again |
| Use the readers of Open Rails | Write our own | They know the oddities of many years of files | A second copy of the runtime in memory |
| A second worker that only reads | Let the one that drives read as well | A hillside that loads slowly never delays the train | Two engines, and more memory |
| Go on without what is broken | Refuse the route | Old routes nearly always miss something, and are still a joy to drive | Each gap must be shown honestly |

How to read such a table, and how to make your own, is in [guide 0](0-engineering.md#decide-and-write-down-why).

## Limits

[`TODO.md`](../../TODO.md) lists what is not drawn yet.

## Try it

1. *Easy.* In the console, `trackbed.engine.ask('log')` shows which files were missing.
2. *Medium.* Change how far tiles are kept, and measure the memory in the browser's task manager.
3. *Medium.* In JavaScript, print `Math.fround(100000.003)`. What would a train do at that place?
4. *Hard.* A saved drive is refused when a built-in railway has changed, but nobody checks a person's own folder (`printOf` in `web/shell/libraries.js`). How could the page tell, without reading gigabytes?

---

[What you can learn here](../README.md) · [All guides](README.md) · Before: [Sound](5-sound.md) · Next: [Checks](7-checks.md)
