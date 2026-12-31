# 4. Picture

[What you can learn here](../README.md) · [All guides](README.md) · Before: [Land](3-land.md) · Next: [Sound](5-sound.md)

**Question:** the engine sends a list of numbers. How does that become a train in a landscape, 60 times a second?

**Code:** in `web/view/`: `world.js` puts the picture together. `sky.js`, `mist.js`, `weather.js` and `effects.js` make the light and the air, `trains.js` and `vehicle/` the trains, `line.js` and `track/` the track, `materials.js` and `materials/` the surfaces and leaves, `structures/` the buildings, `smoke.js` the smoke, and `camera/` moves the eye

The drawing library is [three.js](https://threejs.org/). It turns meshes, materials and lights into calls to the graphics card.

## One frame

```mermaid
flowchart LR
  S["engine.sample()"] --> T["place each vehicle, turn its wheels"]
  T --> C["move the camera"]
  C --> L["bring in land, track and plants near the camera"]
  L --> K["move the smoke"]
  K --> D["draw"]
  C --> H["tell the sound where the camera is"]
```

The order matters. The camera follows the train, so the train moves first. Land follows the camera, so it comes after.

## Trains

A vehicle can have a **look**: a file that lists its paints and its parts. The look is content, like a sound. The code that draws it knows no vehicle by name.

```mermaid
flowchart LR
    A["looks/nr.json<br/>paints and parts"] --> B["format.js<br/>are the words right?"]
    B --> C["look.js<br/>go through the list"]
    C --> D["parts.js<br/>one builder for each kind of part"]
    C --> E["bogies.js<br/>wheels and frames"]
    D --> F["shapes.js<br/>join by material"]
    G["coats/<br/>worn paint, doors, louvres, letters"] --> D
    E --> F --> H["about ten to forty meshes"]
```

One part looks like this. It makes 24 doors: 12 along one side, and the same on the other.

```json
{ "part": "plate", "name": "door", "paint": "second", "size": [0.585, 1.1], "at": [1.23, 2.6, -2.38], "both": true, "repeat": { "times": 12, "step": [0, 0, 0.592] } }
```

Sizes are in metres. The front is towards -z, and y = 0 is the top of the rail. `both` repeats a part on the other side, and `ends` at the other end, turned round. To add a new kind of part, add its words to `format.js` and its builder to `parts.js`.

**Few meshes.** Each mesh is a separate order to the graphics card, so parts of one material are joined. All paints share one material: the colour and the dust of a paint are stored in the corners of the triangles.

**Coats.** A door has hinges, a gap and a handle. As triangles, a train of them would be too much. `coats/` draws them once into pictures: colour, the direction in which each point faces, and roughness. A flat plate with such a picture catches the light as if it had the real shape.

Vehicles without a look are built from their kind, length, width and height.

**Wheels.** A wheel that rolls without slipping turns by *distance / radius*, in radians. The engine reports the distance, so wheels always match the ground.

**Rods of a steam engine.** A crank pin runs in a circle. The main rod has a fixed length *r* and its other end can only slide along a line. If the pin is *y* above that line, Pythagoras gives the rest:

```text
crosshead = pin along the line - sqrt(r^2 - y^2)
```

The two sides are a quarter turn apart, as on real engines, so that one side can always push.

A steam engine needs three more things in its look:

- `gear` names the driving wheels, the crank and the cylinders. The rods are then moved from the angle of the wheels: one end of the main rod goes round with the crank pin, the other only slides, and Pythagoras gives the distance between them. The rods on the other side are a quarter turn behind, so the engine can start from any position.
- `tender` is a second group of parts with its own bogies.
- `scale` makes the whole look smaller or larger. The ride-on engine of Possum Park is the full-size engine at about a fifth, with a driver of full size on its tender.

### The driver's screen

**Code:** `web/view/vehicle/cab.js` builds the cab, `web/view/gauges.js` the dials of an older one, and `web/view/vehicle/screen.js` the screen of a modern one.

A dial is a fixed picture with a needle that turns, which costs almost nothing. A screen changes all over, so it is drawn anew on a small flat picture, a *canvas*, and laid on the glass. Nobody reads a number that changes sixty times a second, so five times is enough. The canvas is kept in ordinary memory: one that the graphics card draws and then hands over held up every twelfth frame by 10 ms.

The front and the rear of the brake pipe stand on the screen side by side. Watch them while you brake a long train: the rear follows a moment later.

## Thousands of trees

Telling the graphics card about each tree would take too long. With **instancing** we send one tree and a list of places, and give a single order: *draw this at all of them.*

Things also need less detail when they are far away. Each has several versions, called **levels of detail**. A far tree is a few triangles, and its shape changes so gently in the shader that the switch is hard to see.

### Grass to the horizon

Grass is the hardest, because there is so much of it. If you double the distance, the area is four times as large, and so is the number of plants. But a far plant is small on the screen, so fewer will do.

| Distance | What stands there |
|---|---|
| Near | Tufts with 15 curved blades |
| Further | Broad clumps of 18 triangles, and shrubs with a sixteenth of their leaves, each leaf larger |
| Beyond | Only the colour of the ground |

The far clumps are thinned with one formula. `dense` is the distance up to which all of them are drawn:

```text
share = min(1, (dense / distance)^1.4)
width = 1 / sqrt(share), at most 3
```

At four times `dense`, one clump in seven is left, and it is 2.6 times as wide. Seen from the side it covers almost as much ground as the seven did.

**Which ones go?** Each clump has a number, and clump *n* of *N* is drawn while *n / N* is less than `share`. A clump is therefore always the same one that goes, and it shrinks away instead of blinking out. The processor uses the same rule for a whole patch: it sends only the first clumps, because the shader would hide the others.

`quality.js` holds the distances for each level.

## Smoke

Smoke is made of many soft discs, each with a place, a speed, a size and an age.

```text
each frame:
    owed += rate x time          # rate comes from the engine's work
    while owed >= 1: add a puff at the chimney; owed -= 1
    for each puff:
        its speed drifts towards the wind:  way = wind + (way - wind) x e^(-1.7 x time)
        it rises, spreads, turns and fades
    sort the puffs, farthest first, and draw them
```

- **`owed`** solves the same problem as in the engine. At 100 frames a second and 24 puffs a second, each frame is owed a quarter of a puff. Rounding would give none for ever.
- **`e^(-k x time)`** gives the same drift at any frame rate. Multiplying by 0.98 in each frame would not.
- **Sorting** is needed because see-through things must be laid over what is behind them.
- A steam engine gives four beats for each turn of its driving wheels, so puffs are bunched by the distance travelled.

## Mist that lies on the ground

**Code:** `web/view/mist.js`. The numbers of each time of day are in `web/view/sky.js`.

Ordinary fog in games depends only on distance. Morning mist also depends on height: it is thick at the rails, and the tops of the trees stand clear of it. So we need to add up all the mist between the eye and what it sees.

Say the mist is `k` thick at the rails and falls to a third with every `h` metres of height. (Exactly: it is divided by *e*, about 2.72.) Look along a line that is `d` metres long and climbs `c` metres. The mist passed is then

```text
passed = k * d * exp(-eye / h) * (1 - exp(-c / h)) / (c / h)
hidden = 1 - exp(-passed)
```

- `k * d` is what plain fog would give.
- `exp(-eye / h)` is how thin the air already is at the height of the eye.
- The last part is the **average** along the way. A level look gives 1. A look upwards leaves the mist and gives less.

`exp(-passed)` is the part of the light that gets through. Every metre takes away the same share of what is left, not the same amount.

Mist is lit by the sun, and little drops throw most of its light forwards. So it glows when you look towards the sun and stays grey when you look away. The angle between your look and the sun, to the sixth power, gives a narrow glow.

Every surface, the sky, the smoke and the contact shadows use this same sum. If one of them forgot it, its far edge would shine through the mist.

It is a sum, not a simulation: the mist casts no shadow, and trees cut no beams of light out of it.

## Rain and snow

Rain changes four things: the light, how far you see, the ground, and the air right in front of you. `WEATHERS` in `weather.js` holds the numbers.

**Light.** Clouds hide the sun, so nearly all light comes from the whole sky, and shadows almost vanish. `moodOf()` mixes the time of day with the weather, and uses a photograph of a cloudy sky.

**How far you see.** 1,000 m in rain and 500 m in snow. The simulation uses the same two numbers to work out how slippery the rails are.

**Wet ground.** Soil soaks water up: the water between the grains lets less light out again, so it gets darker. On stone, paint and iron the water stays on top as a smooth film, and mirrors the sky. The shader tells the two apart by how rough a surface is.

**Drops.** No one can draw all the rain in the world. We need only the drops near the eye, in a box about 36 m wide. The trick is that the box moves with the eye, and a drop that leaves it on one side comes in again on the other:

```text
place in the box = (its own place + how far it has fallen - eye) mod box
```

`mod` is the remainder of a division, as with the hours of a clock: 23 hours + 3 hours = 2 o'clock. So 20,000 drops are enough for a drive of any length, and no program has to move them one by one: the graphics card works out this line for each.

A drop is seen as a streak, because it moves while the picture is taken. The streak shows its way **against the eye**:

```text
streak = (speed of the drop - speed of the eye) x a short time
```

From a standing train the rain falls almost straight down. From a fast one it comes at you from the front. You can see the same through the window of a car.

A drop is thinner than a pixel. Drawn that thin it would flicker, so it is drawn one pixel wide and fainter by the same factor. No drops are drawn inside the vehicle in which the eye sits.

## A camera that finds its way

The outside camera must see the train past trees, hills and buildings.

```mermaid
stateDiagram-v2
  [*] --> Usual
  Usual --> Look: four times a second, is the view free now and 1.6 s ahead?
  Look --> Usual: yes
  Look --> Aside: no, take the first free way from a list
  Aside --> Look: look again
```

It holds a list of ways to stand: the usual one, the one it has now, a little to the side, higher, far round. It takes the first that is free. Its present way comes second in the list, and that stops it from jumping between two equally good ones. It then glides there, so that the picture never jerks.

"Free" means that points along the line of sight are above the ground, outside buildings, and not inside the round crown of a tree.

### Another vehicle of the train

`web/view/watching.js` holds which vehicle the camera follows. Steps, first and last are easy. A tap is more fun: the place on the screen and the eye give a line into the world, a **ray**. Each vehicle is a box. We turn the ray into the box's own directions, so that the box stands straight and the question is only whether a line passes between three pairs of walls. The nearest box that is hit wins. A finger that moved more than a few pixels was turning the view, not tapping.

A vehicle may be coupled the other way round. The camera must not jump to the other side for it, so `ahead` compares each vehicle with its neighbours and with the engine.

## A picture that fits the device

**Code:** `web/view/quality.js`, `web/view/sharpness.js`

A page measures in *points of its own*, and a phone packs about nine real points into each of them. Draw one point for each of the page's, and the picture looks as if it were made of bricks. Draw all nine, and a small chip has as much work as a desktop card. So we ask how many points the *whole picture* should have, at least a million, and work back from that:

```text
ratio = square root of (1,000,000 / (width x height))      360 x 675 gives 2.0
never less than the level asks for, never more than the screen has
```

What a device can do is only known when it runs. So the time of each frame is watched, and the sharpness follows:

```mermaid
stateDiagram-v2
  [*] --> Sharp
  Sharp --> Softer: most frames are late
  Softer --> Softer: still late, one more step
  Softer --> Sharp: quick for some seconds, try a step back
  Sharp --> Softer: too much after all, now wait four times as long before the next try
```

The last arrow matters. Without it, a device that manages the soft picture but not the sharp one would go to and fro for ever, and the eye notices change more than softness.

On the lowest level, bumps and gloss are left out. They are nearly half of what a phone would have to fetch, and can hardly be seen there.

## Less work for the processor

**Code:** `web/view/join.js`, `web/view/still-scene.js`, `web/view/land/land-blocks.js`, `tests/orders.mjs`

A picture passes two workers. The processor decides what is seen and writes the orders. The graphics card carries them out. The slower one sets the pace, so first find out which one it is. In the cab of the Wattle Creek Line it was the processor: 12.6 ms for a picture, where 60 pictures a second leave 16.7 ms for everything.

| What was found | What was done | Gain |
|---|---|---|
| The places of 3900 parts were worked out anew for each picture. Fewer than a hundred ever move | What stands still is marked, and passed over | Large |
| 941 orders. One signal was 26 of them: each rung of its ladder was one | `gather` joins the parts of a thing. Distant squares of land are drawn 16 at a time. Paints of a farm share one material, with the colour in the points | Smaller than expected |
| Together | | 12.6 to 7.3 ms, measured one after the other on the same computer |

**The first guess was wrong.** It said: orders are what costs. A fifth of them were joined, and the time hardly changed. Then a profiler showed where the time went: many small things, and one large one that nobody had thought of. *Measure before you build, and measure again after.*

**The price.** A block of land that is half in the picture is drawn whole, so the card gets up to 12 % more triangles. That is fine while the card has time left, and wrong when it has not. What is marked as still can no longer be moved: a windmill that is marked by mistake stands for ever.

## Why this way

| Decision | Another way | Why this one | Its price |
|---|---|---|---|
| A drawing library, three.js | A complete game engine | A game engine wants to own time, physics and files. Here they have owners already | We build cameras, smoke and weather ourselves |
| A vehicle's look is a list of parts | Model files from a 3D program | Small, can be read, and a check can tell whether each part touches another | Round, soft shapes are hard to describe |
| Full detail near, less far away | The same everywhere | The eye cannot see it, and the graphics card would pay for it | Changes from one to the other must be hidden |
| Make work in slices, a few milliseconds in each frame | All at once | One late frame is seen as a jerk, and many small jobs are not seen at all | Code that can stop in the middle is harder to follow |

How to read such a table, and how to make your own, is in [guide 0](0-engineering.md#decide-and-write-down-why).

## Limits

- The camera tries a fixed list. It does not search for the best view.
- Smoke does not touch buildings or cast shadows.

## Try it

1. *Easy.* Change the wind in `smoke.js`. Then let it turn slowly with time.
2. *Medium.* In `update`, replace `Math.exp(-elapsed * 1.7)` by 0.97. Compare the plume at a high and a low frame rate.
3. *Medium.* Make the mist sink as the morning goes on: let its thickness in `mist.js` fall with the time.
4. *Medium.* Add a new camera. `VIEWS` in `camera/cameras.js` and `NAMES` in `web/shell/viewpoint.js` name them.
5. *Hard.* Score every way for the camera, by how much of the train is seen and how far it has to move. Is it better to watch?

---

[What you can learn here](../README.md) · [All guides](README.md) · Before: [Land](3-land.md) · Next: [Sound](5-sound.md)
