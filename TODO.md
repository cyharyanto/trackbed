# Open work

What is known to be missing or wrong. Finished work is described in the Git log. Larger plans are in [ROADMAP.md](ROADMAP.md).

## Gaps to the outcome

[AGENTS.md](AGENTS.md#the-outcome) says what Trackbed must be: every railway, train, camera, time of day and control works, looks right, sounds right and runs smoothly, and someone who knows real trains finds nothing odd. Here is where the default railways and trains fall short of that today. The sections after this one list the rest by part.

### The large ones

These come after the first commits. Each is a line of work and not one task, so split it when you begin.

- [ ] **Picture quality:** land, plants, buildings, vehicles and light, until a picture stands beside a photograph of the same kind of place
- [ ] **Sound quality:** every engine, wheel, brake and place, until a listener who knows the machine is content, inside and outside, near and far
- [ ] **Cabs in three dimensions:** a whole cab to look around in, with levers that can be moved by hand, for the default trains and for those of a person's own folder
- [ ] **Faster drawing:** the same picture for less work, so that High stays at 60 frames a second in every place, and a phone has more than Low
- [ ] **Artifacts:** edges that flicker, things that pop up or change their detail in sight, shadows that swim, and clicks, beats and bands in sound. Look and listen for them while the train moves, name each here, and remove it

### Works

- [ ] No lever or key for the locomotive's own brake, for sand, for throwing the switch behind, or for answering the alerter. The simulation takes all four
- [ ] The headlight cannot be switched. It is lit by night and off by day, though in many countries trains run with it on by day too
- [ ] The default train is heavy and slow, and nothing tells a new player why it hardly gathers speed
- [ ] The panel shows the slope under the first vehicle only. On the hills of the Gilas line it can say downhill while the train as a whole climbs. Show what the whole train feels
- [ ] No bell. In many countries it is rung at stations and crossings
- [ ] Doors stay shut at stations, and nobody gets on or off
- [ ] The briefing, the tasks and the result of an activity are not shown. See "Scenarios" in the [roadmap](ROADMAP.md#scenarios)
- [ ] After a drive is resumed, the engine builds its pull up anew

### Looks right

- [ ] The first screen shows the coal train for every railway. Each needs its own picture, with the length and mass of the train, the climbs of the line and how long the drive takes
- [ ] Curves start at once, without the transition that eases a real train into them, and the track is not banked
- [ ] Barriers at road crossings are always down, without lights, and no car ever comes
- [ ] People beside the line and on platforms stand still
- [ ] Snow does not lie on the land, so it is not offered
- [ ] There are streams under bridges, but no rivers
- [ ] **Farms.** Still to come in gum country: canola and wheat fields, horses, stock yards, dogs, bare poplars, a road beside the line, sheep that walk in file along their tracks, larger herds, and sounds of the herds.
- [ ] All paddocks have the same grass. Each needs a cover of its own: crop, fresh pasture, rough grass with rocks
- [ ] The verge has single tufts on bare ground, where real grass makes a closed, matted cover
- [ ] The bark of gums is one colour, without the pale, peeling patches of real ones, and no tree is dead or fallen
- [ ] The sky repeats round clouds. High thin cloud and grey days are missing
- [ ] **The town at Wattle Creek.** Cars stand still, shops have no names, houses have no garden fences, and the station itself is small and of timber where real ones are of brick with tall chimneys
- [ ] **Villages of Gilas.** Nobody is in the streets, and no motorbike, fence, well or washing. Houses have one floor, but for some shops. The minaret and dome are the same shape everywhere
- [ ] The workers that make the land have run on one computer with 16 threads only. On phones, look at memory and heat, and whether one worker is better than none
- [ ] Without workers the grass gets a fixed share of the time. `web/view/land/pace.js` could measure what each picture leaves over, and use that
- [ ] **Crowns of tropical trees** hang in sheets, like cloth. Real ones are airy, with clusters of leaves and sky between them, and each kind has its own shape and green
- [ ] **Rice plots** are all of one size on one straight grid. Real banks bend, and plots differ in size, with ditches and single trees between them
- [ ] Beyond the drawn trees the land of Gilas is a smooth green sheet, though its forest goes on
- [ ] The forest of Gilas is thinner than the real one, and its plantations are all of oil palm. Find out what is grown there
- [ ] The line at Gilas has signals with lights. Older photographs show semaphores. Which stand there today is not known
- [ ] A dam or a farm road more than 320 m from the line has rough edges, because the ground is coarse there
- [ ] On Low and Medium the ground is drawn in triangles of 2 m. In three steep places, at the mouths of the tunnel on Wattle Creek and at a small bridge on Gilas, they cut across the foot of the slope and cover up to 0.2 m of the ballast's edge. `tools/validate.mjs` measures the ground of High
- [ ] In low sun, grass on shaded ground is as bright as grass in the sun
- [ ] The sides of the coaches shimmer in a pattern of squares in low light
- [ ] Smoke passes through buildings and casts no shadow
- [ ] Wipers are parked, also in rain
- [ ] The mix and the colours of the plants are taken from photographs by eye
- [ ] The coach of the Wattle Creek Line, the railcar engine and all trains of the miniature railways are invented, with assumed sizes

### Sounds right

- [ ] Wheels squeal as if in a gentle curve, all the time. They must follow the real curve, and be silent on straight track
- [ ] Couplings and buffers are not heard when a train stretches or closes up
- [ ] Road crossings have no bell, and other trains no horn
- [ ] Hills and buildings do not block sound or send it back. Only tunnels change it
- [ ] The compressor does not blow off when it stops, and its motor is not heard
- [ ] All cars of a train have the wheel sound that its engine names; a car cannot have its own yet
- [ ] The NR class at half and full power is worked out from another GE engine. Measure a recording of one at work
- [ ] The sounds of railcar engines, small four-stroke engines and miniature engines are assumed. None was measured
- [ ] Listen to every train from every camera

### Runs smoothly

- [ ] A frame of 60 to 80 ms when the camera changes
- [ ] The processor still needs 6 to 8 ms for a picture from the cab, a third of it for shadows. Trains and trees are most of the orders that are left
- [ ] A drive on the Wattle Creek Line takes about 11 seconds to open, most of it for the engine, the pictures and the programs of the graphics card
- [ ] Frames of 30 to 37 ms now and then with the long coal train, when drawing keeps the processor busy
- [ ] At 1440p and High, the Gilas Coal Line fell to about 50 frames a second in one of the measured rounds, with other programs at work. Measure it on a quiet machine
- [ ] The compiled engine is four to five times faster on a computer. How much a phone gains is not measured
- [ ] Speed on phones and tablets: frames a second on Low, Medium and High, heat and battery. On an iPad Air, Low and Medium can be played and High stutters. High must run there, or a level between must
- [ ] A phone fetches about 40 MB for its first drive on Low. That was measured before the engine was compiled ahead of time, which adds about 4 MB. Smaller pictures would help most

## First screen

It has the choices of the Open Rails menu that make sense here, for the built-in railways and for a person's own folders.

- [ ] The misty morning is only drawn: the simulation still has clear, dry air and rails
- [ ] Not tried in Firefox. In Safari only drives on an iPad have been tried. In both a folder must be chosen again on each visit
- [ ] The first engine of a train is the one to drive. Open Rails has more settings than `web/shell/options.js` offers
- [ ] Options and keys cannot be carried to another device, as saved drives can
- [ ] Not everything needed at the Ultra level is kept for driving offline, only what was used before
- [ ] A saved drive from a person's own folder does not notice when the folder has changed

## Railways and tools

- [ ] No source was found for the brakes of ride-on trains. Theirs are assumed to be small air brakes that release in under 20 s
- [ ] Gilas Coal Line: second main track, as the real line has, and stations and houses in the local style
- [ ] Rivers and land use from the map, for imported places
- [ ] Import has been run on one place only
- [ ] The common stock of surfaces, plant models, skies and recordings is listed in `tools/fetch-assets.mjs` and `tools/make-sounds.mjs`. Content cannot bring its own yet, so a new plant needs a change to the program. The same holds for a person's own 3D models, such as `.glb` files of a station or a locomotive

## Skill for building railways

- [ ] The way for Open Rails (`skills/build-railway/references/for-open-rails.md`) is written from the source and the manual, and from opening finished routes here. Nobody has built a railway with it yet. Prove it with a small one, driven in both

## Content made for other simulators

The page draws the ground, the things placed on it, the trains and the cab from a folder on the person's device. Tried with one route.

- [ ] Steam and smoke where the engine file places them, and lamps that follow the headlight switch. Lamps are bright by night and off by day
- [ ] Forests, wire, moving gates and road traffic, as the route describes them
- [ ] Animals and workers beside the line are drawn, but stand still. In Open Rails they look up and run when a train comes
- [ ] Signals show the right shape but not their lights, and track laid in free form is not drawn
- [ ] Sounds that come with a route: places in the world, signals, crossings, and what the simulator itself plays. Vehicles play their own already
- [ ] Sounds that come with a train: rail joints and crossings under each axle, changes of the kind of track, a vehicle's own share of sound through its walls, and three-dimensional cabs
- [ ] Three-dimensional cabs, side views, and levers moved with the pointer
- [ ] Turntables and transfer tables: the adapter does not yet tell the simulation which one is near
- [ ] Trains do not lean in banked curves: `UseSuperElevation` is not set
- [ ] Speed on a long drive through many tiles

## Engine

- [ ] Air brakes follow the European rules. Sizes of cylinders and reservoirs, the 8 to 10 bar of the main reservoir, and the second pipe of the coal train are assumed
- [ ] Compare the brakes with desktop Open Rails, which has not been done
- [ ] Find how hard the brakes of the loaded coal wagon hold. 42 kN, 6.1 % of its weight, is assumed. It decides how far the train needs to stop: from 60 km/h between 430 m and 1.6 km, see [guide 8](docs/design/8-motion.md#weight-and-braking-effort)
- [ ] Distributors that speed up braking along the train by letting out some air themselves (quick service)
- [ ] Notches: the speeds and powers are measured on engines of the same families, not on the CC 205 and the NR class themselves. The pull of each at a standstill is assumed
- [ ] A brake valve with named notches, in a person's own content: the page shows a percentage, not the name
- [ ] Loudness of compressors and brake air is set by estimate. No recording of a modern locomotive's compressor was found, so its tones are those of a workshop compressor
- [ ] Find the brake pipe pressure of the real coal train. It is said not to be the usual 5 kg/cm2
- [ ] Review by a competent person, against what the menu and the viewer of Open Rails do:
  - moving the brake valve: `src/Engine/BrakeValve.cs`, with full service and the emergency position
  - reading the notches of the power lever: `PlacesOf` in `src/Engine/VehicleReport.cs`
  - `TellWeather` in `src/Engine/ViewerStandIn.cs`, which tells the simulation the visibility. Compare the grip with desktop Open Rails first
  - starting an activity, a timetable or a free drive with a season, weather and settings: `src/Engine/SessionOptions.cs` and `src/Engine/Opening.cs`
  - saving and resuming: `Session.Save` and `Session.Resume`
  - `src/Platform/Md5.cs`, which .NET lacks in a browser. Open Rails names cache files by it
- [ ] A replay can differ from the drive on a line with more than ten signals: Open Rails updates them in batches that end by the clock of the computer (`Signals.Update`). Three of the four railways have more. A person can take this to Open Rails, with `tests/same-engine.mjs` as evidence
- [ ] After a resumed drive, the count of how far each vehicle has rolled begins at 0 again: `travelled` in `src/Engine/StateReport.cs`
- [ ] Asking for a signal behind the train fails with an error where Open Rails keeps no route there: `signalPermission` in `src/Engine/DriverCommands.cs`
- [ ] A resumed drive goes on at the same place and speed, but Open Rails does not save how far the pull had been built up
- [ ] Steam at miniature size: Open Rails uses fixed rod weights, so wheel weight swings too much, and steam use goes negative, so the boiler does not lose steam. The small wheels turn over six times a second, which 60 steps a second sample too coarsely, so the pull jumps
- [ ] A results comparison with the released Open Rails application

## Limits met by the mountain line

Found on the line from Moss Vale to Unanderra. Solve each in the part it belongs to.

- [ ] **Double track.** The builder lays a single track with loops. The real line is double from Dombarton to Unanderra
- [ ] **Loops in curves and on slopes.** The builder lays loops straight and level. The real loop at Summit Tank is 725 m long and curved. Laid straight, it moved the line up to 141 m off the map, so the draft leaves it out
- [ ] **Speed limits along the line.** A railway has one limit. The real one has many, by direction and kind of train: 30 km/h for freight and 40 for passengers on the steep part. Open Rails reads speed posts, so the builder should write them
- [ ] **Land for fast trains.** High makes about two squares of ground a second, each 256 m wide. A runaway train at well over 100 km/h outran them
- [ ] **Bare ground.** The height model sees treetops, and forest covers this mountain. The laser survey of New South Wales would solve it. Its catalogue leaves the licence open, so ask first

## Tests that run by themselves

The aim: a machine finds nearly every regression, and every drift from Open Rails, before a person does. People then look and listen for what no program can judge.

What there is: `tests/` covers drives, brakes, signals, sound, the first screen and more, but a person has to start each one. Only three checks run on a pull request: readable code, an engine source that is unchanged, and a valid skill. That proves that the *source* of Open Rails is the same. It does not prove that it *behaves* the same here.

**Against Open Rails**

- [ ] Run the tests of Open Rails itself on our build. It has some two hundred, for its units, its smoothing and its file readers. They need our stand-ins, so they test those too. None covers the simulation
- [ ] Test each stand-in in `src/Platform/` against the original on Windows, with the same input: files, settings, hashes, and the vectors and matrices. There is no such test yet, apart from whole drives
- [ ] Record drives in the released Open Rails: speed, forces, pressures and signals over time. Keep the numbers, and compare ours with them, each with a stated tolerance. This also closes the open comparisons of brakes and grip
- [ ] Try the newest Open Rails regularly, before the pin is moved, and report what would change: files that we replace, numbers of the drives, tests that fail

**Against ourselves**

- [ ] Small, fast tests of `src/Engine/`: each command at its edges, each number of the state, saving and resuming
- [ ] Keep the hashes of the scripted drives in the repository, so that a changed number is noticed and has to be explained. `tests/Parity/` can record and compare them already
- [ ] Contract tests between the page, the worker and the engine while they run: every message, on both sides. The types compare names and shapes before that, see "Types" below
- [ ] Pictures and sounds against kept ones, with a tolerance, for a few fixed places, times and engine speeds
- [ ] Speed against an earlier version on the same machine, under the same load

**So that it happens by itself**

- [ ] One command that runs everything, in an order that finds faults early, with a short report. `make test`
- [ ] On a pull request, what takes minutes. Each night, the long drives, the browser tests and the newest Open Rails
- [ ] Measure what the tests reach, in C# and in JavaScript, and close the largest holes first. The number is a map and not a goal
- [ ] Prove each new test with a deliberate fault, as `tests/validator.mjs` does

## Code

- [ ] `Land` extends `Earth`, where holding one would be cleaner
- [ ] Twenty-four functions are longer than 100 lines. Each has a `TODO:` beside it that says why, and how to split it
- [ ] `web/view/random.js` is used by the picture and by the rain in `web/weather-sound.js`. It belongs beside `web/likes.js`, so that the sound needs nothing from the picture

**Types.** `tsconfig.json` lists the files that are checked. Next, in this order:

- [ ] The first readers of the engine's state: `web/stats.js`, `web/plan.js`, `web/shell/readings.js`, `web/shell/controls.js`, `web/shell/drive.js`, `web/shell/listening.js`, `web/view/world.js`. Most fill themselves with `Object.assign(this, { ... })`, which hides their fields. Each has to name its fields first. Until then a wrong name there is not found
- [ ] The readers of a landscape: `web/view/land/` and `web/view/structures/`, with `trackbed-scenery.json`, which `web/view/scenery.js` reads
- [ ] Looks, sounds, vehicles and couplings have no types. `web/view/vehicle/format.js` and `web/voices.js` check looks and sounds when they are read. Nothing checks the words of a vehicle
- [ ] The messages between the page and `web/route/content-worker.js`, and what the readers of a person's own folder in `src/Engine/` write
- [ ] Of the JSON that the engine writes, such as `Railway()`, `Roster()` and `Details()`, the names were read in the C# source by a person. A check compares only the state, the vehicles, the commands and the functions

**Found by the types**, in `web/view/land/planting.js`

- [ ] The `lean` of the rule `streets` has no effect: trees of a town are planted with the words of their role, which has none

## Not tried

- Choosing a folder of your own with the browser's folder picker
- Firefox, and Safari on a computer or an iPhone
- The skill as it is now, by an agent that has never seen the project. An earlier version was tried that way
