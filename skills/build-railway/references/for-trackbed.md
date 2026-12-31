# A railway for Trackbed

You write a short description. The procedural generation of Trackbed draws and plays it: land, plants, track, buildings, trains and
engines. It is not part of Open Rails, so the result runs only here. Read [SKILL.md](../SKILL.md) first.

You write JSON files in `template/`. They hold only names and numbers. From them, the builder generates `content/`, the folder that the
simulation loads: track, signals, paths and vehicle data. Never edit `content/` by hand.

| Folder in `template/` | One file is |
| --- | --- |
| `railways/` | A line as a surveyor would describe it, end to end, and its trains |
| `climates/` | A landscape: colours of ground and grass, the trees, and what grows where |
| `vehicles/`, `couplings/` | The sizes, weights and forces of a vehicle, and of the couplers that several share |
| `looks/`, `sounds/` | The paints and parts of a vehicle, and the numbers of an engine's sound |
| `places/`, `surveys/` | A real place to measure, and what was measured |

A file with `"like": "other"` takes everything from the other and changes only what it names. Files refer to each other by name.

**In a repository of your own**, which is the usual place for new content, make a folder with the same names and a `CREDITS.md`. Add
`--template <your folder>` to `tools/make-railways.mjs` and `tools/site.mjs`, or `TEMPLATE=<your folder>` to `make`. Your files may use everything in
ours, and replace one of the same name. Nothing in this repository has to change. To drive the result, open the generated `content/` folder on the first
screen as a folder of your own. It is drawn and heard like the built-in railways.

## Work in this order

1. Copy the railway closest to yours: `template/railways/possum-park.json` for a ride-on line, `wattle-creek.json` for full size.
2. Change it as described below. Choose a new `id`, a new `name`, and an `origin.heading` that suits the plan.
3. Name the railway in the `CREDITS.md` of its template folder, with where it comes from: invented, or the map and height data that it uses.
4. Write the files, then check them. Both commands take seconds:

   ```
   node tools/make-railways.mjs
   node tools/validate.mjs <id> --no-drives
   ```

5. Correct every fault and repeat. Each fault gives a check, a place in metres and the nearest station. Read the line about the
   land too. If much of the track lies far below or above it, the railway will run in a trench or on a bank: see "The land".
6. Drive every train on every run, which takes a minute or two: `node tools/validate.mjs <id>`. Finish only when it says
   `No faults` and `with every train driven on every run`.
7. Look at it. A valid railway can still be ugly:

   ```
   make
   node tests/look.mjs <id> <train id> --light day,evening --at 30,90
   node tests/places.mjs <id> <train id>
   node tests/vehicles.mjs <id> <train id>
   ```

   Open the pictures in `test-results/`. `--at` is in seconds of driving: add later times until you have seen the whole line.
   Do it for each train. `sheet.jpg` is replaced by each run, so look at it first. Look for buildings that float or sink, long
   cuttings, tables on a slope, trees through roofs, and people in the way. A camera that happens to stand behind a post is no
   fault. Run only one of these at a time, because each opens a browser on the graphics card.

The builder needs only Node.js. The checks need the built engine in `dist/engine/`: see `DEVELOPMENT.md`.

## The file

```json
{
  "id": "TeapotRailway", "name": "Teapot Railway", "about": "One sentence for the first screen", "place": 4,
  "climate": "dry-gum-miniature", "gauge": 0.184, "speedKmh": 14, "trainWidth": 0.95,
  "firstName": "First", "lastName": "Last", "trainStart": 5,
  "origin": { "x": 0, "y": 20, "z": 0, "heading": 30 }, "tile": { "x": -5100, "z": 9500 },
  "pieceLength": 6, "gradeStep": 0.004, "signalOffset": 0.8,
  "turnout": { "spacing": 1.7, "radius": 22, "angle": 8 }, "yardGap": 12,
  "track": [
    ["straight", 3, 0],
    ["station", "First", 20],
    ["curve", 34, 78, 0.012],
    ["level"],
    ["station", "Last", 20],
    ["straight", 3]
  ],
  "trains": [
    {
      "id": "my-train", "label": "Diesel", "name": "My train", "set": "TB_MINIATURE", "speedKmh": 14,
      "vehicles": ["miniature-diesel", { "vehicle": "ride-on-car", "times": 4 }]
    }
  ]
}
```

The table below explains the settings, and all of them must be given. A vehicle is named by its file in `template/vehicles/`. `note` is for readers: say there what is
invented and what is measured.

`place` is the position in the list on the first screen. `description`, among the settings, is what Open Rails shows, and `about`
is what the page shows. `set` names the folder for the vehicles: trains that share vehicles share a set.

The runs are worked out: there and back, and if the line has a passing loop, also by the loops and a meeting of two trains.

`timetables` is a list, and may be left out. Each has an `id`, a `name`, an `about`, and its `trains`: `name`, `briefing`, `train` (an id from
above), `path` (`outbound`, `return`, and with passing loops `outbound-loops` and `return-loops`), `start`, and `stops` with the times at each
station, as `"09:34-09:35"`. The player chooses one of the trains, and the others run by themselves. Let trains that meet take different tracks of
the loop. `wattle-creek.json` has an example.

| Setting | Meaning | 184 mm | 1435 mm |
| --- | --- | --- | --- |
| `climate` | A file in `template/climates/`, or an object that is `like` one | `dry-gum-miniature` | `dry-gum-country` |
| `gauge` | Metres between the rails | 0.184 | 1.435 |
| `speedKmh` | Limit of the line | 14 | 80 |
| `origin` | Start: `x`, `y`, `z` in metres and `heading` in degrees clockwise from north | | |
| `tile` | Open Rails tile of the origin. Any will do for an invented place | | |
| `firstName`, `lastName` | Names of the two ends, as in the first and last `station` | | |
| `trainStart` | Metres from each end to the front of a waiting train | 5 | 40 |
| `pieceLength` | Longest single piece. Slopes change only between pieces | 6 | 40 |
| `gradeStep` | Most that the slope may change between pieces | 0.004 | 0.0025 |
| `signalOffset` | Metres from the track to a signal | 0.8 | 2.5 |
| `turnout` | `spacing` between parallel tracks, `radius` and `angle` of a switch | 1.7, 22, 8 | 5, 300, 5.7 |
| `trainWidth` | Room that a passing train needs, with its people | 0.95 | 3.5 |
| `yardGap` | Straight track laid after each yard switch | 12 | 80 |

## Laying track

Each step is a list: its name, then its numbers. The line ends after the last step.

| Step | Lays |
| --- | --- |
| `["straight", length, grade]` | Straight track. `grade` 0.01 climbs 1 m in 100 m. Left out, the last slope goes on |
| `["curve", radius, degrees, grade]` | A curve. Positive degrees turn right |
| `["level"]` | Short pieces until the slope is zero |
| `["station", name, length, side]` | A platform beside `length` metres of track, on the `"right"` unless told |
| `["passingLoop", name, length]` | Two tracks with a platform, switches and signals. The second track lies to the right |
| `["yard", name, [[length, side], ...]]` | Sidings that end in buffer stops |
| `["signal", "forward"]` | A signal for trains that run from first to last. `"backward"` for the others |
| `["feature", type, [steps], options]` | The same track, with something built around it |
| `["beside", type, right, options]` | Something `right` metres to the right of the track. Negative is left |

Features with track through them:

- `"tunnel"`, `{ "hill" }`: `hill` is how high the ground stands over the track. At least 3.6 at 184 mm, 17 at 1435 mm.
- `"bridge"` and `"viaduct"`, `{ "water", "angle", "depth" }`: `angle` is between track and valley in degrees, `depth` in metres.
  The valley runs on for 70 m to each side at 184 mm, and 350 m at 1435 mm. Keep other track out of it.
- `"footcrossing"`: a level crossing for walkers.
- `"crossing"`: a road crossing with barriers, for full size. Give it 8 m of plain track.

Features beside the track:

- `"signalbox"`: a small house at the mark.
- `"silos"`: four concrete wheat silos with their tower, 46 m along the line. Leave 32 m or more between them and the track. For full-size railways.
- `"shed"`, `{ "length" }`: its middle stands `0.9 × length + 6` metres ahead of the mark.
- `"picnic"`: tables from 1 m left to 8 m right of the mark, and 8 m either way along the track. Give it level land: 9 m or
  more from a track on a bank.

What the longer calls take from the line, with the sizes in the table: a passing loop is its `length` plus about 42 m at
184 mm and 240 m at 1435 mm. A siding is its `length` plus about 18 m or 100 m, counted from the start of its switch.

## The land

Hills come from a pattern that the `name` decides, and the land rises and falls with the line as a whole. The origin's `x` and
`z` change nothing. `heading` does, because the line then crosses other hills. `node tools/site.mjs <id>` tries every
heading in seconds and names the best. Run it once the plan is settled, put the heading in `origin`, and build again. If no heading helps, as with a very short line that crosses no hill, another `name` gives other hills.

`climate` names the landscape. `weather` lists what a player may choose there: `clear`, `rain`, `snow`. The land itself does not turn white yet. Copy the nearest file in `template/climates/`, or write `like` and what differs. What the other landscape has and yours lacks, set to `null`: a rice field in Sumatra has no sheep. `trees` gives each kind its
form, `limbs` or `palm`, and its sizes in metres. `growth` says where they stand: `wood` grows in clumps, `rows` are planted, `homes`
stand near the track, and `shelter` stands around the houses of `farms`. `count` is for one square of ground, which is 256 m wide at full size and 48 m on a miniature line.

`farms` brings homesteads, sheds, dams and herds, and `animals` describes the herds in metres and colours, as in `dry-gum-country`. Its numbers count things on a square
kilometre: take them from a map of the country, as [guide 3](https://github.com/cyharyanto/trackbed/blob/main/docs/design/3-land.md#farms-count-the-real-ones-first) shows. The program finds gentle ground for them and leaves steep land
wild. `farms` needs `verge`, the strip up to the railway's fence, and `paddock`, the grass beyond it. `relief` sets how much the hills rise and how the land lies beside the line.
A railway may change its landscape without a new file: write `"climate": { "like": "dry-gum-country", ... }` with what differs, as the Wattle Creek Line does. There `farms.gather` draws farms
to the stations, and `town` puts a small country town behind the stations that `at` names; `along` is where its main street begins, in metres from the middle of the platform. A town needs some 330 m of land on
the side of the platform, 180 m each way, and trees for the roles `palm`, `street` and `garden` in a rule called `streets`.
The validator checks that buildings and animals hold together, that no house stands on a street, that herds stay off the track, and that dams hold their water.

`web/view/land/climate.js` has every word, and a wrong file is refused with a message that says what to change.

## A real place

`tools/import-place.mjs` measures a real line: the plan from OpenStreetMap, the ground from Copernicus GLO-30.

1. Copy `template/places/gilas.json`. Name the two ends, the gauge as a tag filter, the steepest slope, and the stops. Its fields are
   explained at the top of the tool. A `loop` must fit on nearly straight track. The tool shifts it up to 500 m to find some.
2. Run `node tools/import-place.mjs template/places/<id>.json`. It needs the network once and writes `template/surveys/<id>.json`.
3. Read what it prints. The plan should lie within a few metres of the map. Large cuttings mean that `steepest` is too low. Give stops
   their published `height`, if known, to compare. Published heights can be wrong too: trust the ground when its neighbours agree.
4. Copy `template/railways/gilas.json`. It has `"survey": "<id>"` in place of a `track`. Bridges, tunnels and road crossings come from
   the map. Choose the `climate` that fits, or describe a new one: see "The land".
5. For the real villages, add `"around": 320` to the place: houses and roads within so many metres, and what covers the ground, from ESA WorldCover. Check first that the map is
   complete there: compare it with satellite pictures. The landscape needs `village`, and `rice` where the map has rice fields. Rules of growth may say `on` which cover they grow: `t` trees,
   `s` shrubs, `g` grass, `f` fields, `b` buildings, `o` bare ground, `w` water, `m` wetland. `wet-tropics` has all of it.
6. Credit all sources in the `CREDITS.md` of the template folder, as for the Gilas Coal Line. The data derived from OpenStreetMap stays under the ODbL.
7. Research the trains and the line. Cite the sources in a file beside the railway, as `template/railways/gilas.md` does, and name every number that you assumed.

## Rules that avoid most faults

- **Do not let the line meet itself.** The validator reports track over track at the same height. Add up the degrees of the
  curves, keep a rough plan of where the line runs, and turn alternately left and right.
- **Keep the slope of stations, loops and yards at zero.** `passingLoop` and `yard` level the track themselves. Lay
  `["level"]` before a station.
- **Stay straight beside a yard.** A siding runs straight on, so the line must be straight, or bend away, until the longest
  siding has ended. `yardGap` and the `straight` after it must add up to more than the siding with its switch. Put a foot
  crossing at least 3 m past the buffer stop, because its fences reach out beside the boards.
- **Make loops and platforms longer than the longest train**, and leave the train room between its start and the first signal.
- **Curves need the radius that the gauge allows**: at least about 26 m at 184 mm and 270 m at 1435 mm.
- **Slopes need an engine that can climb them.** Start under 0.018 at 184 mm and 0.015 at 1435 mm. The validator compares
  them with the pull of each train.
- **Give a tunnel its hill and a bridge its valley**: a few metres of ordinary track between them, and not on a loop.
- **Put a signal before each station that ends the line.** Without one, nothing protects a waiting train.

## Trains

`template/vehicles/` has the vehicles. Copy the nearest, or write `like` and what differs, and change the numbers together, because they depend on each
other. Weights and forces must be ordinary for the size. Do not copy the data of a published model or of any game.

`sound` in a vehicle names files in `template/sounds/`: one for its engine and one for its wheels. For another kind of engine, add a file there
with `like` and only what differs. `compressor` has `turns` a minute, or `geared` when the engine turns it, and `tones`: how strong each multiple of its turning rate is. `brakes` in the wheels' file is the air that is let out. `docs/design/5-sound.md` explains the numbers. Say in `about` what was measured and what is assumed.

- `davis` is `[A, B, C]`: resistance in newtons at `v` metres a second is `A + B v + C v²`.
- `power` is in kW, `force` in kN and `brake` in N for each vehicle. `force` over the weight on the driven wheels is the grip it needs.
  Plain wheels hold about 0.33 on dry rail at a standstill, 0.26 at 30 km/h, and a fifth less on slippery spots, so stay under about 0.2. A modern
  engine with `slipControl: true` can pull at the limit, and `grip` says how high that is. A steam engine slips earlier, because its pull comes in beats.
- `notches` gives the power lever fixed places: `rpm`, the engine's speed in each, and `power`, the share of the full power in each. Take both from a
  published table. The last speed is the highest in `rpm` of the vehicle. Without `notches` the lever slides.
- `brakeTimes` is `{ "fill": 4, "empty": 17.5 }`: seconds to fill the brake cylinder of one vehicle and to empty it. Without it a vehicle has the times
  of a passenger train. A goods wagon takes 18 to 30 s and 45 to 60 s.
- `brakeCylinder` is `{ "diameter": 0.355, "stroke": 0.1 }` in metres. Give it for small vehicles.
- `feedPipe: true` gives a second air pipe that keeps the reservoirs full. Give it to every vehicle of a long train, or to none. Without it a long train
  releases slowly.
- `axleInertia` must be given for small engines. The default of Open Rails is for a full-size axle.
- A vehicle without `look` is drawn as a plain grey body of its size.

`look` names a file in `template/looks/`. It lists the paints and the parts. `web/view/vehicle/format.js` has every word, and a wrong file is refused with
a message that says what to change. `docs/design/4-picture.md` explains the idea.

- Follow a real vehicle. Take published sizes, then read the others off photographs. Say in `about` what is published, read off or assumed.
- Draw no company's name or emblem, and copy no published model.
- For another livery or load, write `like` and only what differs, as `kkbw-empty.json` does.
- `cab` with `screen: true` has a driver's screen, as in a modern cab, instead of dials.
- `scale` draws a model of an engine from full-size numbers. `riders` puts people astride a ride-on car.
- Each part must touch another. `node tools/validate.mjs` names loose ones. Then look at pictures from close by.

In `content/`, the look and the sound lie beside the vehicle's file as `<vehicle>.trackbed-look.json` and `<vehicle>.trackbed-sound.json`. A train folder from another repository
can have them too, without a change to Trackbed.

If you add a field to the builder, write it so that Open Rails reads it. A wrong line often fails without a message:

- `ORTSDavis_B`, `ORTSDavis_C` and `ORTSInertia` take a number without a unit.
- Areas are `2.4m^2`, never `2.4*(m^2)`.
- The gauge of the line is `TrackGauge ( 0.184m )` in the `.trk` file.
- A wrong `InjectorTypes` or `ORTSInjectorSize` line makes the reader skip the blocks after it.
- Steam controls need `NumNotches ( 1 Notch ( 0 1 Dummy ) )`.
- Small steam engines need the length, diameter, crown height and gauge glass of the boiler.
- A player service in an activity needs a `TimeTable` block.
- The rail stands 0.275 m above the track line, whatever the gauge.

`trackbed.engine.ask('log')` in the browser console returns what Open Rails reported.

## What the faults mean

| Fault | Usual cause |
| --- | --- |
| `track over track` | The line crosses itself, or a siding meets a curve. Move or straighten one of them |
| `broken track` | A slope too steep for a train or changing too fast, a curve too tight, or pieces that do not join. The text says which |
| `inside the train space` | Something stands too close. The part may be a siding and not the main line, so read its length. Move the thing, or give it more metres in `beside` |
| `uneven footing` | A platform or building on ground that cannot be levelled, often beside a cutting or valley |
| `gap in the ground` | A valley, hill or tunnel mouth too close to another. Move them apart |
| `the ballast` | The ground covers the ballast or falls away under it, or something lies on it. Often a building, a field or another track at a different height is too close |
| `credit` | The railway, or its data, is missing from the `CREDITS.md` of its template folder |
| `loading` | Open Rails looked for a file, or could not read one |
| a drive that stops | The text says where, how fast and what the signal showed |

Fix the railway, not the validator. If a check is wrong, change it together with an example in `tests/validator.mjs` that shows
it still catches the real fault.
