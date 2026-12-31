# 7. Checks

[What you can learn here](../README.md) · [All guides](README.md) · Before: [A person's own folder](6-own-folder.md) · Next: [How a train moves](8-motion.md)

**Question:** a computer made this railway. How do we know that no tree stands on the track?

**Code:** `tools/validate.mjs`, `tools/lib/checks/`, `web/view/space.js`, `tests/validator.mjs`

## The idea

Nobody can look at every metre of every railway after each change. So the rules that a good railway obeys are written as programs. They measure what the real engine and the real drawing code made, not a copy of it.

```mermaid
flowchart LR
  A["Built railway"] --> B["Track: gaps, curves, slopes, switches"]
  A --> C["Ground: no holes, nothing buried or floating, nobody with their back to the train"]
  A --> D["Space: nothing where a train passes"]
  A --> I["Ballast: on the ground, with nothing on top"]
  A --> E["Drives: every train on every run, to the end"]
  B --> F{"Any fault?"}
  C --> F
  D --> F
  I --> F
  E --> F
  F -->|yes| G["Name the fault and its place, and fail"]
  F -->|no| H["Valid"]
```

## How much space a train needs

On a straight it needs its width and height, and a margin. On a curve a long car cuts the corner:

![A long car on a curve](pictures/swing.svg)

A 20 m car on a curve of 300 m swings by 20² / (8 × 300) = 0.17 m. The same numbers keep trees away when the land is made, and check it afterwards.

## Finding what is close, quickly

To find tracks that come too close, one could compare each point with each other point. With 10,000 points that is 100 million pairs. A **hash grid** is faster:

```text
cell size = the distance that is too close
put each point into the cell it lies in
for each point: compare only with points in its cell and the 8 around it
```

Two points in cells that do not touch are farther apart than one cell, so nothing is missed. The work grows with the number of points, not with its square.

## Does a triangle touch a box?

The space of a train is a box, and scenery is made of triangles. Checking only the corners fails: a large triangle can pass through a box while all its corners lie outside.

The **separating axis theorem** helps. *Two solid shapes without dents do not touch exactly when a flat sheet can be put between them.* It is enough to try a few directions for that sheet:

- the 3 directions of the box,
- the direction the triangle faces,
- the 9 directions made from one edge of the box and one edge of the triangle.

```text
for each of the 13 directions:
    squash both shapes onto a line in that direction
    if their shadows do not overlap: they do not touch, stop
they touch
```

Most triangles are far away and drop out at the first or second direction.

## Is the ground closed?

In a closed surface each edge belongs to two triangles, which run along it in opposite directions. Count them. An edge that was seen once is the rim of a hole. Two triangles that run the same way mean that one of them faces down and cannot be seen.

## Does the track lie on the ground?

The space of a train begins at the top of the rail. Whatever is lower needs a check of its own: a rice field once ran straight across the line, over the ballast and between the sleepers, and every check said "valid".

At each metre the check compares two surfaces, both as they are drawn:

```text
ground above the ballast, on its flat top or halfway down its slope    the ground covers it
ground below the foot of the ballast                                   the ballast hangs in the air
anything else on the ballast, up to the top of the rail                it lies on the track
```

Buffer stops, switch levers and crossings belong there, and are named in the check. The rice itself is planted only when the eye comes near, so no check of shapes can see it. For rice, the check compares the plots with the track.

**What went wrong** is worth knowing. A plot was refused when one of its *corners* was within 9 m of the track. A plot is 31 m wide, so a track through its middle is up to 15 m from every corner. Now places all over the plot are tried, 4 m apart. It is the same mistake as testing only the corners of a triangle against a box.

## Who checks the checks?

A check that never finds anything may be perfect, or broken. `tests/validator.mjs` takes a good railway, breaks one thing on purpose, and expects exactly that fault. Each check has at least one such example.

```mermaid
flowchart LR
  G["Good railway"] --> P1["expect no fault"]
  G --> X["Break one thing"] --> P2["expect that fault, at that place"]
```

A check can also be wrong the other way. One sound check left out every other sample of a recording. High hiss then appeared as low notes, and it reported a fault that did not exist. The cure was to measure better, not to allow more.

## Why this way

| Decision | Another way | Why this one | Its price |
|---|---|---|---|
| Check what the real programs made | Check the description | A fault in our own code is found as well | The checks need the whole engine, and take minutes |
| Name the place of a fault | Only say that there is one | A person or an AI can go there and mend it | Each check must keep track of where it is |
| Break a good railway for each check | Trust that the check works | A check that cannot fail looks the same as a good one | For each check, an example must be kept alive |
| Stop on a fault | Warn and go on | Warnings are read on the first day and never again | A wrong check stops everybody, so it must be put right at once |

How to read such a table, and how to make your own, is in [guide 0](0-engineering.md#decide-and-write-down-why).

## Limits

The checks know only the rules written down. They do not know whether a railway is beautiful. That is why pictures are looked at as well.

## Try it

1. *Easy.* Run `node tools/validate.mjs --no-drives`.
2. *Medium.* Move a building onto the track in a railway of your own, and read what the check says.
3. *Medium.* In `checkCrossings`, make the cells ten times smaller. Which pairs are now missed, and why?
4. *Hard.* Add a check of your own: a signal must be seen from far enough away to stop. What stopping distance will you use? Break a railway to prove it.

---

[What you can learn here](../README.md) · [All guides](README.md) · Before: [A person's own folder](6-own-folder.md) · Next: [How a train moves](8-motion.md)
