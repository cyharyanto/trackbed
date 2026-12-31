# Architecture

This document explains how the project achieves the outcomes in [`README.md`](README.md). It states responsibilities, boundaries and invariants. Dated measurements and comparisons are working notes. They stay in `evidence/`, outside Git.

## From outcome to mechanism

| Outcome | Mechanism |
|---|---|
| Open and drive | The Open Rails simulation compiled to WebAssembly, reading files the player selects |
| Real behaviour | Unedited Open Rails source, checked by the [parity suite](#parity-suite) |
| Familiar content | Open Rails file readers feeding this project's own renderer and audio |
| No server, no connection | A single-page application made only of [static files](#delivery), with simulation, decoding and storage all in the browser |
| Build your own | [Building tools](#building) that write the same route files the engine opens |
| Something to drive | [Default content](#default-content) that uses the same path as the player's own |
| Freedom of presentation | A headless engine reached only through the [engine interface](#engine-interface) |
| Something to learn from | [Design guides](docs/design/README.md) that give the ideas, the reasons and the contracts between the parts, with things to try |
| Shared progress | An unedited, pinned Open Rails version. [Engine changes are made there](#working-with-open-rails), and arrive by moving the pin |

## Used, replaced and built

Trackbed uses the Open Rails source **unmodified**. Of the whole program it takes the simulation and the file readers. It leaves out the Windows program around them, and builds its own.

```mermaid
flowchart TB
  subgraph used["Used as it is: Open Rails source, never edited"]
    U1["Simulation: trains, brakes, couplers, signals, traffic, activities"]
    U2["Readers: routes, track, trains, shapes, cabs, activities"]
  end
  subgraph replaced["Replaced from outside: src/Platform"]
    R1["Files, settings, script loading"]
    R2["XNA types: vectors, matrices, rotations"]
  end
  subgraph built["Built here"]
    B1["Adapter and engine interface"]
    B2["Picture, sound, cab, controls"]
    B3["Default railways and the tools that make and check them"]
    B4["Procedural generation: land, plants, track, buildings, trains, sound"]
  end
  U1 --> U2 --> R1
  U1 --> R2
  B1 --> U1
  B1 --> U2
  B2 --> B1
  B3 -- "route and train data in Open Rails formats" --> U2
  B3 -- "descriptions and numbers" --> B4
  B4 --> B2
```

### Used from Open Rails

| Part of its source | What it gives |
|---|---|
| `Orts.Simulation` | How trains move: traction, adhesion, brakes, couplers. Steam, diesel and electric locomotives. Signals, switches, other trains and activities |
| `Orts.Formats.*`, `Orts.Parsers.*` | Readers for route, track, train, shape, cab, signal and activity files |
| `Orts.Common`, `Orts.Settings`, `Orts.Content`, `Orts.IO` | What the parts above need |

Not used: the viewer (`RunActivity`) with its drawing, sound and keys, and the menu, launcher, updater, installer and multiplayer server.

### Modified in Open Rails

Nothing. No file under `upstream/` is edited. What a browser lacks is supplied from outside, while the source is being compiled:

| Way | Used for |
|---|---|
| A type with the same name takes its place | Files, folders and paths. The parts of XNA that the simulation names. A few Windows drawing and Git types, which are never called |
| A whole file is left out, and another takes its place | Program information, the settings store, the script manager, the finder of picture and shape descriptions |
| A file is left out | Hardware report, desk controller |

[`upstream/replaced-files.json`](upstream/replaced-files.json) is the exact list, with reasons and hashes. One difference reaches the player: scripts that come with content are skipped and reported, and Open Rails then uses its built-in behaviour.

### Built here

The largest addition is **procedural generation**. Open Rails shows and plays files that somebody has made: shapes, textures and recordings. Trackbed can do that too, for a person's own folder. For its own railways it makes the land, plants, track, buildings, vehicles and sounds while you drive, from short descriptions and numbers. That keeps the download small. None of it comes from Open Rails, and none of it affects how trains behave.

| Part | Where | How it works |
|---|---|---|
| Engine in a browser: files, steps, adapter, interface | `src/`, `web/engine*.js` | [Guide 1](docs/design/1-engine.md) |
| Track from a description or a real place. The descriptions are content, in `template/railways/` | `tools/lib/`, `tools/import-place.mjs` | [Guide 2](docs/design/2-track.md) |
| Land, trees and grass: the mechanism. What grows in a landscape is content, in `template/climates/` | `web/view/land.js`, `web/view/land/`, `web/land-worker.js` | [Guide 3](docs/design/3-land.md) |
| Trains: the mechanism. The look of each vehicle is content, in `template/looks/` | `web/view/vehicle/`, `web/view/trains.js` | [Guide 4](docs/design/4-picture.md) |
| Stations, bridges, buildings, crossings and fences | `web/view/structures.js`, `web/view/structures/` | [Guide 4](docs/design/4-picture.md) |
| Smoke, mist and cameras | `web/view/` | [Guide 4](docs/design/4-picture.md) |
| Sound: the mechanism. The numbers of each engine and its compressor, of wheels and brakes, and of rain are content, in `template/sounds/` | `web/sound.js`, `web/sound/`, `web/engine-sound.js`, `web/weather-sound.js`, `web/voices.js` | [Guide 5](docs/design/5-sound.md) |
| Drawing a person's own folder | `web/route/`, and the readers in `src/Engine/`: `Offers.cs`, `ShapeReader.cs`, `WorldReader.cs`, `GroundReader.cs` | [Guide 6](docs/design/6-own-folder.md) |
| Driving without a connection | `web/kept.js`, `web/offline.js` | [Delivery](#keeping-files-on-the-device) |
| Checks of a railway | `tools/validate.mjs`, `tools/lib/checks/` | [Guide 7](docs/design/7-checks.md) |
| Types of the data between the parts, and their check | `types/`, `scripts/check-types.mjs` | [Guide 10](docs/design/10-types.md) |

The [design guides](docs/design/README.md) explain each of these from the beginning, with diagrams, for anyone who wants to develop it further. [Guide 0](docs/design/0-engineering.md) gives the reasons for the cuts between the parts, follows one command through all of them, and lists the main decisions with their price. Other people's libraries, recordings and pictures are named in [`CREDITS.md`](CREDITS.md).

## Structure

![Which part of the code needs which. The shell needs the engine's page side, the picture, a person's own folder, the sound and the kept files. The engine's page side needs its worker, that needs the host for browsers, that the adapter, and that Open Rails with the stand-ins. The tools need the descriptions, the engine and the page's own drawing code](docs/pictures/architecture.excalidraw.svg)

An arrow points from a part to what it cannot do without. So no arrow leads *back up*: the engine knows nothing of the page, and the picture nothing of the first screen. That is what lets the simulation run in a test with nobody watching. What flows along the arrows, and in which direction, is in [guide 0](docs/design/0-engineering.md#follow-one-key-press). Small shared helpers, such as `web/likes.js`, are left out. One of them lies in the wrong place: the rain in `web/weather-sound.js` takes its random numbers from `web/view/random.js`, so the sound needs a file of the picture. `TODO.md` lists it.

The drawing can be changed: open the file at [excalidraw.com](https://excalidraw.com/), and export it as SVG with the scene embedded.

| Component | Responsibility | Must not |
|---|---|---|
| Open Rails source | Simulate trains, signals, traffic and activities; read content files | Be edited in this repository |
| Platform layer | Replace what the browser lacks: file access, settings storage, script loading, system information. Supply the `Microsoft.Xna.Framework` types that Open Rails names, in this project's own code | Contain simulation behaviour |
| Open Rails adapter | Translate between Open Rails and the engine interface | Expose an Open Rails type |
| Engine interface | Define everything the front end can ask, tell or learn | Depend on a screen, speaker or input device |
| Content service | Find, index, decode and stream default content and the player's files | Upload anything |
| Renderer, audio, shell | Present the simulation and collect input | Decide how trains behave |

| Path | Contents |
|---|---|
| `upstream/` | The record of the Open Rails version and of replaced files, and the Open Rails source, which `scripts/setup.mjs` fetches and Git ignores |
| `src/Core/` | Project files that compile Open Rails sources by link |
| `src/Platform/` | Platform layer and replaced files |
| `src/Engine/` | Engine interface and adapter |
| `src/Hosts/` | Programs that run the engine: one for a browser, one for the command line |
| `web/` | Front end and content service |
| [`template/`](template/README.md) | The default content, apart from the program: lines, landscapes, vehicles, looks, sounds, their credits and the figures they must reach. A folder like it can live in any repository |
| `drafts/` | Railways in the making, as a folder like `template/`. `make TEMPLATE=drafts` adds them. The public site leaves them out |
| `content/` | Default content, in the folder structure of Open Rails. It is generated from `template/`, and Git ignores it |
| `tools/` | Generators for default content, the library they build railways with, the import of real places from open map, height and land cover data, and `validate.mjs`, which checks a railway with the built engine and the page's own scenery code |
| `docs/design/` | Guides to how the parts built here work |
| `types/` | Descriptions of the data that passes between the parts: engine, messages and content. Only the type checker reads them, and the site leaves them out. [Guide 10](docs/design/10-types.md) explains them |
| `Makefile`, `scripts/` | Building the site: fetching Open Rails, compiling the engine and putting `dist/` together. The Makefile holds only the order |
| `wrangler.jsonc` | How Cloudflare Workers serves `dist/` |
| `tests/Parity/` | Comparisons between engines and between platforms |

## Delivery

- The browser version must be a single-page application that any static file host can serve. It must not need server code, an account or a database. Cloudflare Workers, serving static assets only, is one example of a suitable host.
- The page is an entry point, not a bundle. The application and hosted content must be published as many separate static files, each fetched when it is needed.
- Whatever has been fetched must be cached and usable with no network connection. A player must be able to fetch a whole route in advance.
- It must not need special response headers, so ordinary static hosts remain usable.
- A file too large for a host must be published in parts.
- An update must never interrupt or change a session in progress.
- Browser storage can be cleared or refused. The application must say so plainly, and must let the player export saved sessions to files.
- A feature that needs other machines, such as multiplayer, must be optional. Its absence must not affect driving alone.

### Keeping files on the device

```mermaid
flowchart LR
  P["Page and its workers"] --> W["Service worker"]
  W -- "with a connection: always" --> N["Site"]
  N -- "a copy" --> K[("Kept files")]
  W -- "without a connection" --> K
  B["Button: keep everything"] --> K
  L["files.json: a print of every file"] -- "drops what has changed" --> K
```

- With a connection, files always come from the site. So an update is seen at once, and a new page never meets an old engine.
- When the page is opened, the list of the site is compared with the list of what is kept. What has changed is dropped, so old and new files are never mixed.
- The page and its workers may not ask any other site. A rule in `index.html` holds for the page, and the service worker refuses for all.

## Headless engine

- The engine must behave the same in a browser and as a command-line program.
- In a browser it must run in a Worker, so a slow step or file load cannot freeze the page.
- It must never wait for the front end. A missing or slow front end must not change results.
- It must not depend on browser multithreading.
- Each session must start in a fresh runtime, because Open Rails keeps shared static state that can carry over between sessions.
- It must make its steps in time without being compiled ahead of time, which would make the download much larger. A build may do so where a device needs it. A script compiler, where needed, must load separately and only on demand.

### Engine interface

| Direction | Contents |
|---|---|
| In: session | Route; activity, timetable or path; consist, time, season, weather and settings; and a saved session to go on with |
| In: commands | Driving actions, such as throttle, brake, reverser, horn, coupling and switch changes |
| In: time | Elapsed seconds for each step |
| Out: state | For each vehicle: identity, position, rotation, speed and moving parts. For the player's train: cab readings. For the route: signals, switches, crossings, weather and time |
| Out: events | Named occurrences for sound, effects and messages |
| Out: results | Load progress, warnings, errors, activity outcome and the session as it stands, to save |

- The interface must be the only route between front end and engine.
- Its names, types and units are described in `types/engine.ts` and `types/messages.ts`. `npm run check:types` compares the names with the C# source.
- It must carry a version number.
- State must be sent as snapshots. The renderer must interpolate between them, so drawing rate and step rate stay independent.
- Events must describe what happened, not how to show it. Wording, translation and sound choice belong to the front end.
- A command must be recordable, so a drive can be replayed.
- When the page is hidden the session must pause, and it must not try to catch up on return.

### Open Rails adapter

Open Rails was written with a viewer attached, so its simulation expects one. The adapter must:

- **Answer what the simulation asks.** Some callbacks must receive a reply before the simulation continues.
- **Subscribe to everything it announces.** Some notifications assume that a listener exists.
- **Tell it what a viewer would.** The simulation reads some values, such as visibility, that only a viewer sets.
- **Translate what it says.** Finished sentences must be passed on as message events.
- **Hide what it exposes.** Public fields used as signals must become commands or state.

Each such coupling must have a test that fails if the adapter stops handling it.

## Content

- Open Rails code must see Windows-style, case-insensitive paths, whatever storage lies behind them.
- File access must be redirected without editing Open Rails, by substituting the system file types it uses.
- Open Rails readers must be reused for route, train, model, cab, sound-rule and terrain files. A reader that creates graphics resources must be split, so decoding stays separate from drawing.
- Large assets must be streamed by area and kept out of engine memory, because routes can exceed what a browser page can address.
- Browsers differ in how they let a page read local files. The content service must hide that difference from everything else.
- Track geometry must not be altered. The renderer may draw a curve more smoothly, but the engine's track stays the reference and wheels must sit on what is drawn.

### Content from a person's own folder

- A folder made for Open Rails must be drawn from its own files: ground, scenery, trains and cab. Nothing in it leaves the device.
- The engine's own file readers must read it, in a second runtime apart from the simulation, so that loading a tile never delays a step of the train. The readers in `src/Engine/` read, `web/route/` draws. Textures are the exception: `web/route/pictures.js` reads them, because the Open Rails reader needs a graphics device.
- Files must be read when they are first needed, a tile at a time, because a route can be larger than the memory of a phone.
- Such content must not be copied into this repository, its tests or its evidence, unless its licence allows it.

### Default content

- Default content must be opened by the same code as the player's content, with no special cases in the engine or front end.
- It must be hosted in its original folder structure, so the engine fetches only the files it opens and the renderer only the areas in view.
- Each hosted route must include an index of its files, because a static host does not list folders and may treat upper and lower case as different.
- It must be complete enough to drive without any other files.
- It must carry its authors and licence with it.
- It should also serve as a parity test route, so that the demonstration and the test stay honest together.

### Scripts

Train scripts are programs supplied with content. A script that needs something a browser cannot provide must be reported to the player and skipped. The application must be served from an origin that holds no accounts or credentials, because scripts run with the page's privileges. The application must also restrict where the page can connect, so a script cannot send the player's files elsewhere.

### Saved sessions

A saved session must record the engine version that made it. It must be refused if that version cannot be shown to be compatible.

The page keeps a drive with a print of the engine's files and of the railway, and refuses it when either differs. Beside what Open Rails saves it keeps the driver's commands, each with the number of the step before which it was given. The simulation counts equal steps and draws its chances from a fixed start, so the same commands give the same drive. That is how a drive is replayed. `tests/first-screen.mjs` compares the two, byte for byte. One thing in Open Rails follows the clock of the computer: on a line with more than ten signals it updates them in batches, and ends a batch after a certain time. A signal may then change a few steps earlier or later in a replay.

### Building

- Building tools must write what the simulation needs, such as track, signals, paths and vehicle data, in the formats of Open Rails. What is seen and heard is generated by Trackbed from descriptions beside them.
- The [skill for building railways](skills/build-railway/SKILL.md) offers two ways: standard content for Open Rails, which runs here too, or a light description for the procedural generation, which runs only here.
- All dimensions must be in real-world units. Nothing may be scaled for the engine.
- Generated content, such as terrain, track or scenery, must give the same result from the same input. The person building must be able to change it by hand afterwards without losing those changes.
- A railway must be testable by driving it without leaving the building tools.
- What a person builds belongs to them. They must be able to export all of it.

## Presentation

The renderer, audio, cab, cameras, menus and controls are this project's own. The Open Rails viewer is a reference for how content should look and sound, not a source to port.

The renderer must use a drawing library or graphics API, not a full game engine, because simulation, timing and content already have owners here. The choice of library must stay behind the engine interface, so it can change.

## Working with Open Rails

The steps, in both directions, are in [Working with Open Rails](docs/open-rails.md).

1. Files under `upstream/` must never be edited here.
2. A platform difference must be solved in `src/Platform/` by the first of these that works: substitute a system type, supply a stand-in type, or replace a whole file.
3. A replaced file must keep the names and public members that other Open Rails code uses.
4. Each replaced file must be recorded with its reason and the hash of the original. The build must fail when a new Open Rails version changes that original.
5. An engine change must be made in Open Rails, under its contribution rules. This repository does not accept one, and takes issues for discussion only.
6. The pin must name a commit of Open Rails itself, never of a fork. A fork may be used to try a change on one's own computer.
7. A person must make and answer for every contribution. Automated agents must not open pull requests, reply to reviewers or post on the project's forum.
8. An engine change may be made with AI, but a competent person must review it and contribute it to Open Rails. The platform layer and the adapter are reviewed as strictly.
9. The platform layer and the adapter must make the simulation behave as it does in desktop Open Rails. They must not correct or improve it.
10. Every pull request must pass `scripts/check-divergence.mjs`, which fails if the compiled engine is not that of Open Rails.

A new Open Rails version is adopted by moving the pin, reviewing changed originals, running the parity suite and recording any intended change in behaviour.

## Parity suite

- Each case must name an Open Rails version, content version, activity or path, input script, step length and duration.
- The same source built for a browser and for a native platform must give identical results at every step.
- Results must cover speed, position, brake pressure and signal state for every train, because one measure alone can hide errors in another.
- Comparison with the released Open Rails application must use stated tolerances, because its runtime and maths library can differ.
- Test content must come from its original source and must not be republished. At least one test route must be original to this project, so anyone can run the suite.

## Known tensions

| Tension | Resolution |
|---|---|
| Compatibility against improvement | Match Open Rails exactly, and improve it at its source |
| Fast upstream movement against stability | Adopt versions deliberately, never automatically |
| Rich content against browser limits | Stream and discard; never require a whole route in memory |
| Faithful appearance against freedom of design | Content must look right; the interface around it is free |
