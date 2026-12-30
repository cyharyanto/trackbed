# A railway for Open Rails

Standard content: it runs in Open Rails, and Trackbed opens the same folder without converting it. Read [SKILL.md](../SKILL.md) first.

This page says what must be there and how to check it. The formats are explained by the Open Rails manual, in
`upstream/openrails/Source/Documentation/Manual/` after `node scripts/setup.mjs`. Names of files below come from the source of
Open Rails, at the version in `upstream/`.

## Tools

Trackbed has no tools for this way. The manual (`developing.rst`) names these:

- **TSRE5**, a route editor for Open Rails: track, scenery, ground, roads and activities.
- **TrackViewer**, which comes with Open Rails: shows the track and edits paths.
- The tools made for Microsoft Train Simulator, because the formats are the same.

Shapes come from a 3D program that can write the `.s` format. Check the licence of a tool before you ship anything that it adds by itself.

## The folder

```
<content>/
  GLOBAL/              tsection.dat, and shapes that all routes share
  SOUND/               sounds that all routes share
  TRAINS/CONSISTS/     .con      which vehicles make up a train
  TRAINS/TRAINSET/     a folder for each vehicle: .eng or .wag, .s, textures, cab, sounds
  ROUTES/<route>/      see below
```

| In the route folder | Holds | If it is missing |
| --- | --- | --- |
| `<route>.trk` | Name, start, speed limit, gauge and the list of environments | The route cannot be opened |
| `<route>.tdb`, `tsection.dat` | The track as a network, and pieces of special length | The simulation cannot run |
| `sigcfg.dat`, `sigscr.dat` | Kinds of signals and their logic | The simulation cannot run |
| `<route>.rdb`, `carspawn.dat` | Roads and their traffic | No road traffic |
| `PATHS/`, `SERVICES/`, `TRAFFIC/`, `ACTIVITIES/` | Where trains go, and what the player can choose | Nothing to choose |
| `WORLD/`, `SHAPES/`, `TEXTURES/` | What stands where, and how it looks. Textures are `.ace` or `.dds` | Things are not drawn |
| `TILES/`, `LO_TILES/`, `TERRTEX/` | The ground near by, the far mountains, and the textures of the ground | No ground |
| `ENVFILES/` | Sky and water for each season and weather | Open Rails stops while loading |
| `TTYPE.DAT` | The sound of each kind of track | Open Rails stops while loading |
| `SOUND/ingame.sms` | Sounds of the game itself | Open Rails stops while loading |

Three things that are easy to forget, because Trackbed does without them:

- `Environment` in the `.trk` file must name exactly twelve files: `SpringClear`, `SpringRain`, `SpringSnow`, and the same for `Summer`,
  `Autumn` and `Winter`.
- `ingame.sms` must be a complete sound list. One without streams stopped Open Rails 1.6.1.
- A `WagonShape` that does not exist only gives a warning, so read the log.

Use names in one spelling, upper and lower case included. Windows does not mind, but other systems and web servers do.

## Trains

- `physics.rst` explains each line of an `.eng` or `.wag` file. Prefer the newer `ORTS` lines, with published figures: power, starting and
  continuous pull, weight on the driven wheels, resistance, brakes.
- `features-rollingstock.rst` explains lights, smoke, moving parts and freight. `cabs.rst` explains cabs.
- Give shapes simpler versions for far away. The manual advises few textures for each model, because each costs a draw call.
- Mind the size: a player downloads and keeps the whole folder.

## Check it in Open Rails

Work on a computer whose owner knows that you open programs on it, and ask before you do.

1. `ContentChecker.exe /d <file>` in the Open Rails folder reads files without opening a window. `ContentChecker.exe /h` explains it.
2. Drive each path from the menu. The log lists missing files and lines that were not understood. Correct them all.

## Check it in Trackbed

1. Build and serve Trackbed as `DEVELOPMENT.md` says.
2. On the first screen choose your own folder: the one that holds `ROUTES`. Nothing is uploaded.
3. Drive each path. The page lists what it could not use, under "Not used in this drive".
4. For pictures from every camera:

   ```
   node tests/own-folder.mjs <content folder> <route> <path> "<train>" --out test-results/mine --views cab,chase,lineside
   ```

Something that is right in Open Rails and wrong in Trackbed may already be in `TODO.md`. If it is not, report it to Trackbed with a small example that
you made yourself. Never attach files of a commercial route.
