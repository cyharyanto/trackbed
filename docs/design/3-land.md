# 3. Land

[What you can learn here](../README.md) · [All guides](README.md) · Before: [Track](2-track.md) · Next: [Picture](4-picture.md)

**Question:** the files of a default railway hold track and a short list of things beside it. Where do hills, trees and grass come from?

**Numbers:** `template/climates/`

**Code:** `web/view/land/earth.js` (the shape of the land), `web/view/land.js` (follows the eye), `web/view/land/` (ground, trees, plants, grass, hills, and the places of farms, dams and towns), `web/view/structures/` (`town.js`, `town-buildings.js`, `farm.js`, `farm-sheds.js`, `paddocks.js`, `verge.js`), `web/view/materials/rusty-iron.js`, `web/view/animals.js` and `web/view/animals/`, `web/view/random.js`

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

That holds only while the grass is made as fast as the train comes. It was made for 3 ms in each picture, nearest first. On a busy computer there are fewer pictures a second, so there was less time for grass just when it was scarce, and a player saw bare banks ahead of the cab. Now:

- **Time:** grass gets a share of the time that *passes*, and not a fixed time for each picture.
- **Both grasses:** single tufts near the eye and broad clumps further out had the same fault, and share the cure in `pace.js`.
- **Order:** a list by urgency. A place ahead of the train comes before one just as near behind it, and the one behind can wait.
- **A reserve:** grass is grown for the next 2.5 seconds of travel, and drawn only near the eye. A moment without time uses up the reserve, and the picture stays whole. The speed for this is averaged. At first it was not, so the edge of the reserve trembled, and grass was thrown away and grown again: twice the work. A reserve costs memory instead: about as much as a photograph.
- **Showing:** what is ready is shown after 120 ms at most.

`tests/grass.mjs` rides on slow computers that exist only as numbers: the test sets the clock. A quick computer had hidden the fault from every test before.

## Helpers on other cores

**Code:** `web/land-worker.js`, `web/view/land/helpers.js`, `grower.js`, `snapshot.js`, `tests/helpers.mjs`, `tests/land-workers.mjs`

A reserve bridges a busy moment. When the page is busy all the time, only another core of the processor helps. So the work is cut in two:

| Who | Does | Why there |
|---|---|---|
| The page | Decides what is most urgent, and puts finished land into the scene | It knows where the eye is, and only it may draw |
| Workers | Calculate: heights, triangles, and where each tree and blade stands | It takes long, and needs nothing but numbers |

```mermaid
sequenceDiagram
  participant P as Page
  participant W as Worker
  P->>W: begin: the shape of the land, once
  loop while the train moves
    P->>W: the most urgent square, cell or patch
    W->>W: grower.js calculates
    W-->>P: lists of numbers, handed over without a copy
    P->>P: into the scene, one square for each picture
  end
```

**One recipe, two kitchens.** The page and the worker run the same `Grower`. Where a device has fewer than four cores, or a worker does not start, the page cooks itself, a few milliseconds at a time as above. That works only if both give the same land. Otherwise a tree would jump when one takes over from the other. So chance comes from the place and never from the moment, and `tests/helpers.mjs` compares both, number for number.

**What a message forgets.** A message carries numbers, texts and lists. It carries no functions, and an object arrives without its class. `snapshot.js` notes the classes and gives them back on the other side. A class that it does not know is refused at once. The first try lost the functions of a town, and the test found it. The second lost the *private* functions of the rice fields, which no one can give back, and the test missed it: neither of its two squares had rice. The page made the land alone then, and only a line in the list of faults told. **Test where the unusual things are.**

**Few questions at a time.** What waits in a worker cannot be put in another order any more. So the page asks for two squares or 24 cells of grass, and chooses anew when they come. Grass has a worker of its own, because a square takes long and grass must not wait behind it.

**What it brought,** in the cab at 77 km/h on the Wattle Creek Line: the land takes 0.2 ms of the page's time for each picture, and took 3.4. The drive opens in about 11 seconds instead of 15 to 17. With the processor of the page slowed to a third, all grass ahead is there.

**The price.** Each worker holds the shape of the land in memory once more. And there are two ways to the same result, which have to stay the same.

## What grows where

The program knows a few **ways of growing**. A climate file says which plants use them, how many, how large and in what colours. So a new landscape needs a new file, and no program.

```mermaid
flowchart LR
  F["climate file: trees, growth, undergrowth, colours"] --> R{"rule"}
  R -- wood --> W["try random places. Keep those where a smooth pattern says 'thicket'"]
  R -- rows --> P["planted land: a grid with each second row shifted by half a gap"]
  R -- homes --> K["random places near the track"]
  R -- shelter --> Q["around each farmhouse, most of them behind it"]
  R -- streets --> U["where the plan of a town has a tree"]
  R -- yards --> Y["close around the houses of a village"]
  W --> C{"far enough from track, water and buildings?"}
  P --> C
  K --> C
  Q --> C
  U --> C
  Y --> C
  C -- yes --> T["choose a kind from the mix, then its colour, size and turn"]
```

`mix` is a lottery: in `{ "gum": 2, "palm": 1 }` a gum has two tickets and a palm has one. A tree is grown in one of two forms: `limbs`, a trunk that divides again and again, or `palm`, a stem with a crown of long leaves.

## Farms: count the real ones first

How many farms belong beside a line? Guessing gave one every 1.1 km, always 80 to 170 m away, always a house with a shed. Counting gave another picture. Three real stretches in New South Wales were measured: Goulburn to Yass, Orange to Wellington, and Moss Vale to Robertson, some 210 km of line outside the towns.

| Within 500 m of the line | Goulburn | Orange | Moss Vale | Here, with the numbers of the landscape |
|---|---|---|---|---|
| Farms and lone buildings on each km | 1.7 | 1.9 | 2.4 | 1.9 |
| Line with none in sight | 35 % | 35 % | 45 % | 36 % |
| Places with a single building | 48 % | 44 % | 40 % | drawn from the same mix |
| Dams on each km | 2.7 | 2.8 | 2.9 | 2.6 |

**Check whether a map is complete before you count on it.** OpenStreetMap knows 28 buildings beside the country line at Orange. Footprints found in satellite pictures show 598. A count from the first source alone would have been twenty times too low, and nothing in it would have looked wrong.

The landscape file holds these numbers for each square kilometre. The program then asks what a farmer would ask:

```mermaid
flowchart TB
  A["one place in every 80 m of land, up to 500 m from the line"] --> B{"gentle ground?"}
  B -- no --> N["no farm here: this is how a mountain stays wild"]
  B -- yes --> L["a lottery: good land has more tickets, so farms bunch together"]
  L --> H["home: house, sheds, road, wires, shelter trees"]
  L --> S["a shed that stands alone"]
  L --> D["dam: hollows have more tickets, because water gathers there"]
  L --> G["herd: places near a dam have more tickets. One without a dam gets a windmill"]
```

The land close to the line and the land further out are drawn separately. With so few farms, one lottery for all of it left the near strip empty by chance.

**A lottery with weights, in one line.** Give each place the number `-ln(random) / weight` and take the smallest. A place with twice the weight wins twice as often, and none is taken twice.

A railway may write numbers of its own over those of its landscape. The Wattle Creek Line has about half as many farms again, and they `gather` around the stations, because it shows the country to those who come for the first time. The measured numbers stay in the landscape, for every other line.

## A town behind the station

`town` in a railway's description asks for a small country town at a station. `web/view/land/towns.js` plans it on a sheet of its own, in metres along the line and out from it, so the same plan fits a station that looks any way:

```mermaid
flowchart LR
  S["station"] --> F["street past the station, with palms and parked cars"]
  F --> M["main street, straight out from the station"]
  M --> C["hotel on the corner, shops wall to wall, town hall with a clock, church"]
  M --> X["streets across"]
  X --> H["houses that face their street, with gardens and trees"]
```

It has about 70 buildings. Bowning, a small town on the real line, has 64 within 300 m of its middle. The ground under a town is made even, with a gentle climb, and fades into the hills around.

**Draw it together.** Each separate thing is an order to the graphics card, and the processor has to write every one. Seventy houses with a dozen materials each would be over 800 orders. So all pieces of a town that share a material are joined into one shape: some 80 orders. The price is that the card can no longer leave out a single house that nobody sees.

## A real place: ask the map first

The Gilas line lies in South Sumatra, and there every house can stand where it really stands. `tools/import-place.mjs` brings three things besides the track and the heights:

| What | From | What it said |
|---|---|---|
| Houses, as rectangles, and roads | OpenStreetMap | 2168 houses within 320 m, most of them along the first 9 km and the last 3 |
| What covers the ground, on a grid of 60 m | ESA WorldCover, made from satellite pictures | 88 % trees, 8 % buildings, 1 % fields |
| Whether the map is complete | Footprints of Microsoft, for comparison only | 2340 buildings within 300 m, where OpenStreetMap has 2091 |

Here the map could be trusted. In New South Wales it could not: see above. **The same source can be good in one country and useless in another.**

The map gives a rectangle. The program decides what stands on it: the side towards the road becomes the front; small ones are kitchens and stalls; those above 260 m² are halls; some by the main road are shops; the largest square ones, 700 m apart, are mosques. On the map some houses lie partly in each other. The smaller one is left out, and where two walls touch, the roofs end there. The landscape file holds the paints and the share of tiled roofs.

**Plants ask the cover.** A rule of growth may say `on`, a list of letters: forest grows on `t`, single trees on grass and between houses. The edges of the squares are bent by noise, so nobody sees the grid.

**More rice than the map shows.** Of the fields on the map, a driver would hardly see any: they lie 300 m from the rails. Elsewhere on this line they reach the ballast. `besideLine` turns some land around the villages into fields. That is an addition, and the file says so.

## Terraces

Rice stands in water, so each plot is level. On a slope that takes digging: the high side is dug in, the low side filled up. All plots lie on one turned grid, so the plot under any place is found by division, without a search. The ground asks:

```text
inside a plot       the level of that plot
beside a plot       no further from its level than half the way to it
elsewhere           the ground as it was
```

A plot stays 9 m away from every track, over its whole area and not only at its corners: see [guide 7](7-checks.md#does-the-track-lie-on-the-ground).

Between two plots stands one bank, and the higher plot owns it. Its slopes are as steep as wet earth and grass can hold. The first try was a box around each plot. From the train it looked like a stack of crates.

Neighbours share their water, so they are planted together. Blocks of 4 by 5 plots draw one stage, and one plot in five goes its own way. A draw for each plot alone made a chessboard.

## A dam that holds its water

A dam is a hollow with the earth thrown up on the low side. The ground is the old ground, changed by three rules:

```text
in the water     level - depth
the wall         never lower than  level + wall, which leans down on both sides
the cut          never higher than  level + 0.45 × the way from the shore
```

The wall is highest where the land falls away. The validator walks around each shore and asks whether the bank stands above the water. It found five of the first nineteen leaking, at their sides, where nobody had looked.

## Two grasses

From a train the strongest line in this country is the railway's fence. Inside it nothing grazes, so the grass stands high and dry. Beyond it, stock keeps it short and green. `verge` and `paddock` in the landscape file describe the two. The verge also carries the telegraph and the road on which the line is looked after.

## Rust comes in sheets

Corrugated iron is laid in sheets, and each rusts at its own pace, because some were replaced. So a dot of rust is decided by three things: the age of the roof, a chance of its own for each sheet, and streaks and spots from smooth noise. Water stays where one sheet lies over the next, so rust begins there.

## Shade where shadows end

True shadows are worked out only around the train: 130 m on High. Trees beyond seemed to float. So each distant tree gets a soft dark patch on the ground, stretched away from the sun, that fades in where the true shadows fade out. And when one looks towards the sun, crowns are drawn darker, because one sees their shaded side.

## Animals: one skin over muscles and bones

An animal put together from separate shapes shows its seams as soon as it moves. So it is made the other way round: first a **volume**, then one skin over all of it.

1. **Muscles and bones.** Each is a round cone, which is a ball that changes its size on the way from one point to another. The distance from any place to its surface is short arithmetic.
2. **Melting.** Where two are close, their distances are blended, and the shapes flow into each other:

```text
h     = max(0, soft - |d1 - d2|) / soft
depth = min(d1, d2) - h * h * soft / 4
```

3. **Skin.** Space is cut into small cubes. A cube with corners inside and outside gets one point, where the surface crosses its edges on average, and neighbours are joined. This is called *surface nets*. Fine cubes make the skin for close by, coarse ones for far away.
4. **Joints.** Each point knows how much it follows the neck, the head, a hip and a knee. The graphics card turns it by that much, so skin bends and stays whole.

A cow comes out at 0.59 cubic metres. Living bodies are about as dense as water, so it would weigh some 590 kg, which is right for a cow. One number, worked out from the shape, says that the shape is sound.

**A planted hoof stands still.** While a leg of length *l* swings back by the angle *a* to each side, the body moves on by 2·*l*·sin *a*. That is half of a stride, so a stride is 4·*l*·sin *a* long. The legs take their rhythm from the way walked, and the hooves stay where they stand.

**Each in its own time.** An animal grazes, walks on, looks up or rests, each for a while that chance decides. Half of them look up when a train comes near.

## Why this way

| Decision | Another way | Why this one | Its price |
|---|---|---|---|
| Work the land out while driving | Store it | A few kilobytes for a landscape without end | Time on the player's device, so it must be done in slices |
| Chance that repeats | Real chance | The same place looks the same tomorrow, for everybody, and a test can look at it | One must take care that nothing depends on the order of the work |
| The land follows the track | The track follows the land | The railway is what people come for, and it must be drivable | A real valley may come out a little wrong |
| Count real farms, then draw places by lottery | Copy the map of a real place | It gives any line the right density, also an invented one | It is right on average, and no farm is a real one |
| Animals as volumes with one skin | Models from a library | Every part is joined, a few numbers make another animal, and nothing is downloaded | Building the skins takes about a second when a drive opens |
| What grows is in a file | A program for each landscape | One can add a landscape without programming | The file can only say what the rules know |

How to read such a table, and how to make your own, is in [guide 0](0-engineering.md#decide-and-write-down-why).

## Limits

- The land takes no part in the simulation. The train follows the track, whatever the ground looks like.
- Animals walk through each other and through trees. They keep away from the track, water and buildings.
- Nobody hears them yet.
- Herds are smaller than real ones: about 3 dry sheep equivalents on a hectare, where good pasture feeds 10.
- A dam or a road far from the line is drawn with coarse ground, so its edges are rough.
- Streams are carved where a bridge needs one. There are no rivers that flow through the whole land.

## Sources

The counts come from the [building footprints of Microsoft](https://github.com/microsoft/GlobalMLBuildingFootprints), the [water areas of NSW Spatial Services](https://portal.spatial.nsw.gov.au/server/rest/services/NSW_Water_Theme/FeatureServer) and the railways of [OpenStreetMap](https://www.openstreetmap.org/copyright). Only the numbers are used here. The country around Gilas: OpenStreetMap and [ESA WorldCover](https://doi.org/10.5281/zenodo.7254221). What pasture feeds: [stocking rates, NSW Government](https://www.nsw.gov.au/regional-and-primary-industries/livestock/production/stocking-rates).

## Try it

1. *Easy.* Change the numbers in a file of `template/climates/`, build, and look at it with `tests/look.mjs`.
2. *Medium.* Change `LEAN` from 0.52 to 0.3 and to 1.2. Which soils would stand like that?
3. *Medium.* Remove the bend from `noise` and find the creases.
4. *Medium.* Write a goat: copy the sheep in a climate file and change its numbers. The validator tells whether it holds together and reaches the grass.
5. *Hard.* Let water run downhill from many random points and lower the ground a little where it passes. This is *hydraulic erosion*. How would you keep it repeatable when squares are made one at a time?

---

[What you can learn here](../README.md) · [All guides](README.md) · Before: [Track](2-track.md) · Next: [Picture](4-picture.md)
