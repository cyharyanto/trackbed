# Development

## Build it and run it

You need [Node.js](https://nodejs.org/) 20 or later, Git, [GNU Make](https://www.gnu.org/software/make/) and the [.NET 10 SDK](https://dotnet.microsoft.com/download) with its WebAssembly tools. Make comes with most Linux systems and with the command line tools of macOS. On Windows, `winget install ezwinports.make` adds it. If you have no .NET SDK, `make tools` puts one into `.dotnet/`, inside this folder.

```
make tools
make serve
```

Open <http://localhost:8080>. `make serve PORT=9000` uses another port. The first build takes minutes, because it compiles the engine and fetches pictures. Later ones take seconds: Make runs only what a change needs.

```mermaid
flowchart LR
  T["template/"] -- "make content" --> C["content/"]
  O["Open Rails, pinned"] --> E
  S["src/"] -- "make engine" --> E["artifacts/browser/"]
  P["Poly Haven"] -- "once" --> A["web/assets/"]
  C --> D["dist/"]
  E --> D
  A --> D
  W["web/"] --> D
  D --> L["localhost"]
  D --> F["Cloudflare Workers, or any static host"]
```

The [`Makefile`](Makefile) only decides what must run and in which order. Each step is a script that also runs alone, and `make help` lists the targets.

- **Your computer and the public site serve the same folder**, `dist/`. `node serve.mjs` serves it without building. `--lan` lets other devices on your network open it, such as a phone. It answers as Cloudflare does where that could matter: a name with a wrong capital letter is not found, on Windows too.
- **To drive without a connection**, press the button for it on the first screen. Browsers allow that only on `https` or on this computer itself, so not over `--lan`.
- **Opening `index.html` directly from disk does not work**, because browsers do not load modules that way.
- **For a strong graphics card**, `make ultra` fetches larger pictures. Run `make` again and choose Ultra on the first screen.
- **Some hosts refuse file types they do not know**, such as `.trk`. `node scripts/build-site.mjs --pack` puts the default railways in one JSON file.
- **The engine is compiled ahead of time**, which takes some minutes. While you change `src/`, `node scripts/build-engine.mjs --quick` leaves it to the interpreter of .NET: a faster build, and steps four to five times slower. The simulation gives the same numbers. Run `make` afterwards.

`scripts/setup.mjs` fetches the pinned Open Rails source into `upstream/openrails`, which Git ignores. It is not a submodule: this repository uses SHA-256 and Open Rails uses SHA-1, and Git cannot join the two.

The build stops if the source is not exactly the pinned one, by a SHA-256 of all its files. It stops too if an Open Rails file replaced by `src/Platform/` has changed. `upstream/replaced-files.json` holds the pin, the reasons and the hashes.

## Serve it from Cloudflare

[`wrangler.jsonc`](wrangler.jsonc) tells Cloudflare Workers to serve `dist/` as [static assets](https://developers.cloudflare.com/workers/static-assets/), with no program on the server. Such requests are free. In the build settings of the Worker:

| Setting | Value |
|---|---|
| Build command | `make tools site` |
| Deploy command | `npx wrangler deploy` |
| Production branch, under Branch control | `release` |

- **Limits of the free plan:** 20,000 files, and 25 MiB for each. The build fails if `dist/` does not fit.
- **No special headers are needed.** By default a browser keeps each file and asks whether it has changed. So nobody gets an old engine with a new page.
- `npx wrangler dev` tries the site in Cloudflare's own program, on your computer.

## Releases

A merge to `main` changes the program. A release brings it to the players. Between the two, `main` can be tried as a whole.

```mermaid
flowchart LR
  A["pull request<br/>feat: rice fields"] -->|merge| M["main"]
  M --> R["release pull request<br/>next version and its notes"]
  R -->|a maintainer merges it| T["tag v0.2.0<br/>and GitHub release"]
  T --> B["branch release"]
  B --> C["Cloudflare builds<br/>the public site"]
```

1. **The title of a pull request says its kind**, in the way of [Conventional Commits](https://www.conventionalcommits.org): `feat: rice fields beside the Gilas line`. A check refuses others. `node scripts/check-title.mjs "<title>"` tells why, and lists the kinds.
2. [release-please](https://github.com/googleapis/release-please) keeps one pull request open with the next version, and the notes in `CHANGELOG.md`. It adds to both with each merge.
3. A maintainer merges that pull request when it is time. GitHub asks first to approve its checks, because a program opened it. The tag, the release and the site follow.

What the numbers of a version mean here ([Semantic Versioning](https://semver.org)):

| Number | Goes up when | Title |
|---|---|---|
| First | Something that people have made or kept works no longer: a saved drive, a railway or a train of their own | `feat!:` or `fix!:`, with a line `BREAKING CHANGE: what to do` in the text |
| Second | There is something new | `feat:` |
| Third | Something is repaired or faster | `fix:`, `perf:` |

Before 1.0.0 the first number stays 0, and the second goes up in its place.

- **To go back to an earlier release:** `GITHUB_TOKEN=... REPOSITORY=cyharyanto/trackbed node scripts/publish-release.mjs <its commit>`. Repair `main` afterwards.
- **To see what comes next** without changing anything: `npx release-please release-pr --dry-run --repo-url=cyharyanto/trackbed --token=<yours>`.

The repository needs one setting: Settings, Actions, General, "Allow GitHub Actions to create and approve pull requests".

## Where to change things

| To change | Look in |
|---|---|
| What the engine offers to a page | `src/Engine/Session.cs` and the parts that it names, `src/Hosts/Browser/Program.cs`, `web/engine-worker.js`, and its description in `types/engine.ts` |
| The picture | `web/view/` |
| The first screen: choices, folders, options, keys and saved drives | `web/shell/first-screen.js`, `web/shell/libraries.js`, `web/shell/dialogs.js`, `web/shell/saved-drives.js`, `web/index.html` |
| Controls and readings of a drive | `web/shell/drive.js` joins them |
| Sound | `web/sound.js` and `web/sound/`, `web/engine-sound.js`, `web/weather-sound.js`. The numbers are in `template/sounds/`. `web/shell/listening.js` tells them what happens |
| Driving without a connection | `web/kept.js` holds the files, `web/offline.js` is the service worker, `web/shell/keeping.js` the button. The list of files comes from `scripts/build-site.mjs` |
| Train stats and the track plan | `web/stats.js`, `web/plan.js`. The numbers come from `Session.Details()` |
| Recorded sounds | `tools/make-sounds.mjs` cuts them into `web/sounds/`. Then `node tests/sound.mjs` records a drive to listen to |
| The picture of the first screen | `node tools/make-cover.mjs` takes `template/cover.webp` from a real drive, as `template/cover.json` says. It needs a graphics card |
| The first screen itself | `node tools/make-menu-picture.mjs` takes the picture of it that `README.md` shows |
| Surfaces, plants and skies | `tools/fetch-assets.mjs`, then `web/view/materials.js` |
| A real place: track from OpenStreetMap, ground from Copernicus GLO-30, houses and roads from OpenStreetMap, land cover from ESA WorldCover | `template/places/`, then `node tools/import-place.mjs template/places/<id>.json` |
| The default railways, landscapes, trains, looks and sounds | `template/`. `make content` generates `content/` from it, which must not be edited by hand. [`template/README.md`](template/README.md) says how to work on it, here or in a repository of your own |

## Check a change

Drive a railway with no page:

```
dotnet run -c Release --project src/Hosts/CommandLine -- drive content WattleCreek outbound branch-train
```

Confirm that the browser and native engines agree:

```
npm ci
node tests/Parity/compare.mjs
```

Run what a pull request must pass. The workflows in `.github/` only install the tools and call these commands, so nothing depends on GitHub:

```
npm ci
npm run check           # all of these
npm run check:code      # readable code, types, and a program that names no content
npm run check:csharp    # part of check:code: the layout of our C#, by Microsoft's own formatter. The rules are in src/.editorconfig
npm run check:types     # part of check:code: names and words that fit together, and the proof of that check with deliberate faults
npm run check:skills    # agents can use the skill and the recipe. Its script says which two official tools it needs
npm run check:engine    # the engine is that of Open Rails, unchanged
```

Prettier decides the layout of the JavaScript, and ESLint finds mistakes in it:

```
npm run lint      # must pass
npm run format    # corrects what can be corrected without thinking, in the JavaScript and in our C#
```

Check the types. TypeScript reads the comments in the JavaScript, the descriptions in `types/` and the content, and changes nothing. [Guide 10](docs/design/10-types.md) explains it:

```
node scripts/check-types.mjs                       # names each fault with its place
node scripts/check-types.mjs --template <folder>   # looks at railways and landscapes of your own as well
node tests/types.mjs                               # proves that check with deliberate faults
```

- **To add a file**, write `// @ts-check` under its first comment, and its path in `tsconfig.json`.
- **A new word in a landscape or a railway** needs a line in `types/content.ts`, with its unit.
- An editor that knows TypeScript shows the same faults while you type.

Say whether railways are valid. The command names each fault with its place, and fails if there is any:

```
node tools/validate.mjs                 # every railway, and every train on every run driven to its end
node tools/validate.mjs --no-drives     # only what can be measured without driving
node tools/site.mjs <id>                # how an invented railway would lie in its land for each heading
node scripts/check-divergence.mjs       # fails if the engine is not that of Open Rails, unchanged
node tests/divergence.mjs               # proves that check with deliberate changes to a made-up engine
node tests/looks.mjs                    # looks of vehicles: wrong files are refused, ours are right
node tests/validator.mjs                # proves each check with a deliberately broken railway
node tests/grass.mjs                  # the grass ahead of a train is ready in time, also on a slow computer
node tests/orders.mjs                 # how many orders a picture needs, and that no tree is lost when distant land is joined
node tests/helpers.mjs                # a worker makes the same land as the page, number for number
node tests/land-workers.mjs           # in a browser: the land comes with workers, without them, and when they do not start
```

Look at each vehicle of a train from close by:

```
node tests/vehicles.mjs Gilas coal-loaded
```

After any change, `make` brings `dist/` up to date.

The other tests need Node.js and a built `dist/`. They open the engine without a page:

```
node tests/slope.mjs      # the reported slope and its force agree with the track
node tests/drives.mjs     # every railway, train and run, from end to end
node tests/offers.mjs     # the first screen offers what the engine finds in the files
node tests/behaviour.mjs  # switches, signals, meetings, brakes, and smoke that follows the engine's work
node tests/same-engine.mjs --keep       # before the code in src/ is moved: keeps a print of all that the engine says. Without --keep it compares
node tests/own-sounds.mjs      # vehicles that bring their own sounds are heard with those
node tests/decals.mjs          # pictures that a route lays on the ground follow every bump
node tests/controls.mjs         # the brake lever and its keys, the camera on a chosen vehicle, and the usual light of the first screen
node tests/phone.mjs           # a phone, held either way: the picture is free, and each control can be seen and hit
node tests/plan.mjs            # the track plan shows the whole train, however long it is
node tests/no-drawing.mjs      # a browser that cannot draw says so before anything large is fetched
node tests/sharpness.mjs       # a device that cannot keep up gets a softer picture, and a sharp one again when it can
node tests/first-screen.mjs    # every choice of the first screen, options, keys, and drives that are saved, continued and replayed
node tests/sound.mjs           # engines, wheels, compressors, brakes, rain, horns and whistles against what was measured, with recordings to listen to
node tests/offline.mjs         # everything can be kept on the device, and then a railway drives without a server
node tests/last-folder.mjs     # a person's own folder and choices are there again after a drive
node tests/broken-content.mjs  # damaged and missing files cost only themselves
```

Take pictures from every camera on the real graphics card, and look at them:

```
node tests/look.mjs PossumPark ride-on-steam --light day,evening,night
node tests/places.mjs WattleCreek branch-train     # tunnel mouths, bridges, switches, signals and stations
node tests/speed.mjs WattleCreek branch-steam           # frame rate and graphics time, with the load on the machine
node tests/hitches.mjs WattleCreek branch-steam         # a drive in real time, and the cause of each slow frame
node tests/own-folder.mjs <folder> <route> <path> "<train>"   # the same for a folder made for Open Rails
```

In a browser console, `trackbed.engine.ask('log')` returns what Open Rails reported, and any files it could not find.
