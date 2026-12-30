# 3. Land

[What you can learn here](../README.md) · [All guides](README.md) · Before: [Track](2-track.md) · Next: [Picture](4-picture.md)

**Question:** the files of a default railway hold track and a short list of things beside it. Where do hills, trees and grass come from?

**Numbers:** `template/climates/`

**Code:** `web/view/land/earth.js` (the shape of the land), `web/view/land.js` (follows the eye), `web/view/land/` (ground, trees, plants, grass and hills), `web/view/random.js`

## The idea

The land is never stored. It is worked out where the train is, and forgotten afterwards. This keeps the download small. It only works if a place looks the same each time you come back, so everything is made from **repeatable randomness**.

```mermaid
flowchart LR
  P["place x, z"] --> B["broad shape of the land"]
  P --> M["measured heights, if the route has them"]
  P --> N["nearest track"]
  B --> H["natural height"]
  M --> H
  H --> S["shape it to the track: cutting, bank, bridge, tunnel"]
  N --> S
  S --> G["squares of triangles"]
  S --> T["trees and grass stand on it"]
```

## Randomness that repeats

`hash(x, y, seed)` mixes three whole numbers into one that looks random. The same three always give the same answer. `seeded(number)` starts a whole row of such numbers. Each square of land seeds its own row from its place, so its trees are always the same trees, whichever way the train came.

## Noise: random but smooth

Pure random heights would look like broken glass. **Value noise** puts a random height at each corner of a grid and blends smoothly between:

```text
noise(x, y):
    find the grid cell, and how far across it we are: u, v from 0 to 1
    bend u and v with 6t^5 - 15t^4 + 10t^3, which starts and ends flat
    blend the four corner heights with u and v
```

The bend matters. With plain u and v, creases would show along the grid.

`layered` adds several noises: a large slow one, one twice as fine and half as strong, and so on. Large shapes come from the first, roughness from the last. This is called *fractal noise*.

## Land that suits the railway

A real railway goes where the land lets it. Here the track comes first, so the land must follow. The broad height of a place is an **average of the track's heights, weighted by nearness**: track close by counts much, track far away little. Noise is added on top.

Then the ground is shaped as engineers would do it:

![Ground beside the track](pictures/ground.svg)

```text
allowed  = 0.52 x (distance from the track - 3.3 m), at least 0
height   = natural height, kept between formation - allowed and formation + allowed
```

One rule makes both cuttings and banks. Bridges leave the land alone. Tunnels raise a hill over the track.

## Finding the nearest track quickly

Every point of ground asks for its nearest track, hundreds of thousands of times. Trying each piece would be far too slow.

1. **Grid.** Each piece of track is put into the cell it lies in. A question only looks at cells nearby.
2. **Shortlist.** For each small tile, keep the pieces that could be nearest to *any* point in it, and reuse the list.

The shortlist must never miss the right piece. Let the tile's middle be *r* from its corners, and its nearest piece be *d* away. From any point in the tile, that piece is at most *d + r* away. A piece that is more than *d + 2r* from the middle is more than *d + r* from any point in the tile, so it can never win. This is the *triangle inequality*, and it makes the shortcut safe.

## Squares that fit together

Squares near the track have many points, squares far away few. Where two meet, the fine edge has points that the coarse edge lacks, and you could see through the gap. So points on a fine edge are pulled onto the coarse neighbour's points. A check then counts triangles at each edge: inside the land every edge belongs to exactly two.

## Work in small slices

Making a square takes longer than one frame has. JavaScript *generators* can pause: a function with `function*` stops at each `yield` and goes on when asked.

```mermaid
sequenceDiagram
  participant F as Frame
  participant L as Land
  loop each frame, for about 3 ms
    F->>L: go on
    L->>L: make one more row
    L-->>F: yield
  end
  L->>F: the square is ready, show it
```

Squares wait in a queue, nearest first. Trees and grass are only drawn near the eye and fade at the edge, so nothing pops up.

## What grows where

The program knows a few **ways of growing**. A climate file says which plants use them, how many, how large and in what colours. So a new landscape needs a new file, and no program.

```mermaid
flowchart LR
  F["climate file: trees, growth, undergrowth, colours"] --> R{"rule"}
  R -- wood --> W["try random places. Keep those where a smooth pattern says 'thicket'"]
  R -- rows --> P["planted land: a grid with each second row shifted by half a gap"]
  R -- homes --> K["random places near the track"]
  W --> C{"far enough from track, water and buildings?"}
  P --> C
  K --> C
  C -- yes --> T["choose a kind from the mix, then its colour, size and turn"]
```

`mix` is a lottery: in `{ "gum": 2, "palm": 1 }` a gum has two tickets and a palm has one. A tree is grown in one of two forms: `limbs`, a trunk that divides again and again, or `palm`, a stem with a crown of long leaves.

## Why this way

| Decision | Another way | Why this one | Its price |
|---|---|---|---|
| Work the land out while driving | Store it | A few kilobytes for a landscape without end | Time on the player's device, so it must be done in slices |
| Chance that repeats | Real chance | The same place looks the same tomorrow, for everybody, and a test can look at it | One must take care that nothing depends on the order of the work |
| The land follows the track | The track follows the land | The railway is what people come for, and it must be drivable | A real valley may come out a little wrong |
| What grows is in a file | A program for each landscape | One can add a landscape without programming | The file can only say what the rules know |

How to read such a table, and how to make your own, is in [guide 0](0-engineering.md#decide-and-write-down-why).

## Limits

- The land takes no part in the simulation. The train follows the track, whatever the ground looks like.
- Streams are carved where a bridge needs one. There are no rivers that flow through the whole land.

## Try it

1. *Easy.* Change the numbers in a file of `template/climates/`, build, and look at it with `tests/look.mjs`.
2. *Medium.* Change `LEAN` from 0.52 to 0.3 and to 1.2. Which soils would stand like that?
3. *Medium.* Remove the bend from `noise` and find the creases.
4. *Hard.* Let water run downhill from many random points and lower the ground a little where it passes. This is *hydraulic erosion*. How would you keep it repeatable when squares are made one at a time?

---

[What you can learn here](../README.md) · [All guides](README.md) · Before: [Track](2-track.md) · Next: [Picture](4-picture.md)
