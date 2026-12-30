# Trackbed

**Build and run any railway. Simulation by Open Rails.**

### ▶ [Play now at trackbed.net](https://trackbed.net/)

Nothing to install, on a computer, a tablet or a phone.

The purpose of Trackbed is to let people build and drive full-size railways in a web browser, with the realism of Open Rails and no simulator to install. It opens Microsoft Train Simulator and Open Rails routes, and gives people a place to make their own.

The simulation at its core is the work of the [Open Rails](https://www.openrails.org/) contributors. This project gives that simulation a new home and builds its own experience around it. It is neither a version of Open Rails nor a replacement for it.

Trackbed is also here to learn from. It shows one way, not the only one, in which engineering can be done: how a large problem is cut into parts, why each decision was made and what it cost, and how one finds out whether something is true. Code is quick to write today, with an AI at hand. Judgement is not. [What you can learn here](docs/README.md) is for anyone who is curious, whether they are new to engineering or have done it for years.

| **Drive** | **Learn** | **Build** |
|---|---|---|
| [Play now](https://trackbed.net/), or [run your own copy](#quick-start) | [What you can learn here](docs/README.md): physics, sound, made-up worlds, the browser, engineering. Then [practise judgement](docs/cases.md) on real cases | [Make a railway with your agent](#build-content-with-your-agent), or [improve Trackbed](AGENTS.md) |

![The first screen of Trackbed: a coal train in the morning mist, and beside it the choice of railway, train, direction, time of day and weather](docs/pictures/first-screen.webp)

## Quick start

To drive, open [trackbed.net](https://trackbed.net/). To run your own copy, you need [Node.js](https://nodejs.org/) 20 or later, Git and GNU Make. In a copy of this repository:

```
make tools serve
```

Open <http://localhost:8080>, choose a railway and drive. The first build takes some minutes. If something is missing on your computer, see [`DEVELOPMENT.md`](DEVELOPMENT.md).

## Build content with your agent

Would you like to drive a line or a train that is not here yet? Tell your AI agent to load the skill **`skills/build-railway/SKILL.md`**, and say what you want. For example, in a copy of this repository:

> Load `skills/build-railway/SKILL.md` and build me a narrow-gauge line through rice fields, with a small steam engine and four coaches.

From anywhere else, give it the address `https://github.com/cyharyanto/trackbed/blob/main/skills/build-railway/SKILL.md`. 
Content and program are apart. Everything that the default railways are made of is in [`template/`](template/README.md), without any code. Yours can be a folder like it in a repository of your own, and `make TEMPLATE=<your folder> serve` drives it.

The skill follows the open [Agent Skills](https://agentskills.io/home) format, and the repository is a [recipe](https://pi.recipes/), so many agents find it by themselves.

## Where to go from here

| You want to | Start with |
|---|---|
| Drive your own Open Rails content | The quick start, then "Add a folder from your computer" on the first screen |
| Make a railway or a train | The [skill for building railways](skills/build-railway/SKILL.md), for people and for AI agents. Content can live in a repository of your own |
| Improve Trackbed itself | [`AGENTS.md`](AGENTS.md): what a change must achieve. It holds for people too |
| Improve how trains behave | [Changing the simulation](#changing-the-simulation) |
| Understand how it works | [`ARCHITECTURE.md`](ARCHITECTURE.md), then the [design guides](docs/design/README.md) |
| Learn from it, or teach with it | [What you can learn here](docs/README.md) |

## What it is made of

![The technology in layers. Screens in HTML, CSS and JavaScript need the picture, the sound, offline driving and the engine interface. The picture needs three.js and WebGL, the sound needs Web Audio, offline driving needs a service worker, and the engine interface needs Open Rails, .NET and WebAssembly](docs/pictures/overview.excalidraw.svg)

Everything runs on your device. The site only hands out files. [`ARCHITECTURE.md`](ARCHITECTURE.md#structure) shows how the parts of the code need each other.

## What you can learn here

More than a game. Each line leads to a guide that starts with a question and ends with things to try.

| | You will meet |
|---|---|
| [How a train moves](docs/design/8-motion.md) | Force, mass, grip, slopes, power and energy, worked out on paper and compared with the simulation |
| [Sound from numbers](docs/design/5-sound.md) | Harmonics, spectra, noise, the Doppler effect |
| [Land without end](docs/design/3-land.md), [track from a map](docs/design/2-track.md) | Procedural generation: chance that repeats, dynamic programming, least squares |
| [Pictures](docs/design/4-picture.md) | Thousands of trees, smoke, mist, a camera that finds its way |
| [What a browser can do](docs/design/9-browser.md) | Workers, frames, WebAssembly, security, driving offline |
| [Thinking like an engineer](docs/design/0-engineering.md) | Holding the whole system in your head, parts and the contracts between them, decisions and their price, evidence, steering an AI |

**[Cases: practise judgement](docs/cases.md)** has fourteen real situations from this project, such as a locomotive that is too weak, a test that passes while the sound is wrong, and two good rules that collide. You decide first, and then see what happened.

[The whole overview](docs/README.md) has more doors, three ways through, and good places to learn elsewhere.

## Problem

These routes depend on desktop simulators. A desktop simulator has to be installed, ties its owner to the systems it supports, and joins how trains behave to how they are shown. When the two are joined, neither can be renewed without risking the other.

## Objective

- **Open and drive.** A player must be able to open a route they already have and drive it in a browser without installing a simulator.
- **Real behaviour.** Trains must behave as they do in Open Rails, unless a difference is deliberate and explained.
- **Familiar content.** Existing routes and trains must look and sound right without the player converting them.
- **No server, no connection.** Once loaded, the browser version must work offline. Driving must never depend on a service that someone has to run.
- **Build your own.** A person must be able to create a railway, real or invented, and drive it in the same place.
- **Something to drive.** A player with no content must be able to start with a route and train supplied by the project.
- **Freedom of presentation.** Screens, controls and sound must be able to change without affecting how trains behave.
- **Something to learn from.** A reader must be able to find out why each part is the way it is, and to change it with understanding.
- **Shared progress.** Improvements to the simulation must be made in Open Rails, for everyone, and come back here with its newer versions.

## Compatibility

| Must stay compatible with Open Rails | Belongs to this project |
|---|---|
| How trains, signals, traffic and activities behave | Everything the player sees, hears and touches |
| The route and train files that can be opened | How the simulation is offered to other programs |

## Principles

- **The simulation stands alone.** It must work with no screen, sound or player. A browser game, a dispatcher's map and an automated test are equal users of it.
- **Every railway is full size.** Trains, track and landscape must be simulated at real-world scale, with real weights and forces. A narrow-gauge or miniature railway is a real railway with smaller dimensions, not a toy.
- **Presentation never decides behaviour.** If something would still matter with nobody watching, it belongs to the simulation.
- **One simulation, not two.** The simulation must not diverge from Open Rails. Where the browser forces a difference, it must have a stated reason and be shown to players who meet it.
- **Claims follow evidence.** What the project says it can do must be something others can try for themselves.
- **Players own their content.** Their files must stay on their own device.

## Changing the simulation

This project does not accept changes to the engine. They must go to [Open Rails](https://github.com/openrails/openrails), so that there is one simulation and everyone gains from each improvement.

- **Issues are welcome here.** We can discuss a fault or an idea, and find out whether it belongs to Open Rails or to this project.
- **The change itself goes to Open Rails,** under its rules. We take it up with a newer version of Open Rails.
- **AI may help, but a competent person must review the change and contribute it.** They must understand it, and answer for it there in person.

The part around the engine, which lets it run in a browser, is ours. It gets the same care, because it can change how trains behave by mistake. [Working with Open Rails](docs/open-rails.md) has the steps.

## Licence and content

| Part | Licence |
|---|---|
| Trackbed: page, picture, sound, tools, guides and default content | [AGPL, version 3](LICENSE) or later |
| `src/`, which joins the engine to the page | [GPL, version 3](src/LICENSE) or later, like Open Rails, so that code can go back there |
| Open Rails | GPL, version 3 or later. It belongs to its contributors |

Section 13 of both licences allows them to be combined. The AGPL is chosen because Trackbed is used through a network. **If you change it and let others use it, on a site or a server, you must offer them the complete source of your version**, including the exact Open Rails version in it. Point the two links in `web/index.html` to your source.

Route and train content keeps its own terms:

- Microsoft Train Simulator files must not be committed or hosted.
- The same holds for commercial add-ons, and for free content whose licence does not allow it to be shared under this project's terms. Being publicly downloadable is not permission.
- Default content must be original or licensed for redistribution, and must need no files from Microsoft Train Simulator.

This project is independent of the Open Rails team and must not imply their endorsement.

## More detail

- [`DEVELOPMENT.md`](DEVELOPMENT.md): running it on your own computer, building it, and trying a change
- [`ARCHITECTURE.md`](ARCHITECTURE.md): how the outcomes are achieved
- [`docs/design/`](docs/design/README.md): how each part built here works, with diagrams and things to try
- [`docs/open-rails.md`](docs/open-rails.md): moving fixes and new versions between Open Rails and this project
- [`ROADMAP.md`](ROADMAP.md): larger plans
- [`CREDITS.md`](CREDITS.md): whose work this project is built on
