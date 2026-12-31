# What you can learn here

You can drive Trackbed as a game. You can also open it up. A train simulator touches physics, mathematics, sound, pictures, the web and the craft of building something large with others. All of it is here, it works, and you may change it.

You need to be able to program a little. An AI may help you with the code. These pages help you with the rest: to understand, to choose, to check.

## Choose a door

| You are curious about | One question to begin with | Read | Then open | Ten minutes to try |
|---|---|---|---|---|
| **Physics and mechanics** | Why does a train need 340 m to stop from 50 km/h? | [How a train moves](design/8-motion.md): force, mass, grip, slopes, power, energy | Train stats, in any drive | Work out the stopping distance on paper, then brake |
| **Air and machines** | How can one lever stop 45 vehicles? | [How a train brakes](design/1-engine.md#how-a-train-brakes) | `template/vehicles/coal-wagon.json` | Watch the front and the rear of the brake pipe |
| **Making sound** | What does a diesel engine have in common with a guitar string? | [Sound](design/5-sound.md): harmonics, spectra, noise, the Doppler effect | `template/sounds/emd-16.json`, `web/engine-sound.js` | Change one number of an engine, and listen |
| **Making worlds** | How can a landscape without end fit into a small file? | [Land](design/3-land.md): chance that repeats, noise, planting by rules | `template/climates/`, `web/view/land/` | Plant another forest |
| **Drawing** | How are thousands of trees drawn 60 times a second? | [Picture](design/4-picture.md): instances, levels of detail, particles, mist | `web/view/` | Compare Low and High, and find what is missing |
| **Algorithms** | How does a wiggly line on a map become straights and curves? | [Track](design/2-track.md): shortest paths, dynamic programming, least squares | `tools/lib/survey.mjs` | Make bends ten times dearer. Predict what happens |
| **The browser** | How can a web page hold a whole simulator? | [What a browser can do](design/9-browser.md): workers, frames, WebAssembly, offline | F12 in your browser | Run `trackbed.engine.sample()` |
| **Software design** | How do large programs stay possible to change? | [Thinking like an engineer](design/0-engineering.md): parts, contracts, decisions, patterns | `web/shell/drive.js` | Follow one key press through all parts |
| **Interfaces** | How do JavaScript and C# understand each other? | [The four contracts](design/0-engineering.md#the-four-contracts) and [Engine](design/1-engine.md) | `src/Hosts/Browser/Program.cs`, `web/engine-worker.js` | List every message that crosses a border |
| **Data types** | How can a program find a mistake before it runs? | [Data types](design/10-types.md): units, nothing and `null`, one of several | `types/engine.ts`, `tests/types.mjs` | Take one word out of a railway, and read what the checker says |
| **Old files, new uses** | How does one read formats from 2001 without changing them? | [A person's own folder](design/6-own-folder.md) | `src/Engine/ShapeReader.cs` | Open a folder of your own |
| **Proof** | How does a program know that a railway is good? Who checks the checks? | [Checks](design/7-checks.md) | `tests/validator.mjs` | Break a railway on purpose |
| **Working with others** | How does one build on other people's work, fairly? | [Working with Open Rails](open-rails.md), [`CREDITS.md`](../CREDITS.md) | [`AGENTS.md`](../AGENTS.md) | Find out why a "free" file may still be forbidden |

## Judgement

Knowing how something works is one half. The other half is seeing how all of it hangs together, and deciding what to do when nobody can tell you. [Carry the whole machine in your head](design/0-engineering.md#carry-the-whole-machine-in-your-head) shows how to build such a picture, and why it lets you steer people and AIs alike. [Cases](cases.md) has fourteen real situations from this project. You decide first, and then see what happened and what it taught.

## Three ways through

```mermaid
flowchart LR
  subgraph a["I like physics"]
    A1["8. Motion"] --> A2["1. Engine"] --> A3["5. Sound"]
  end
  subgraph b["I like to make things"]
    B1["The skill for building railways"] --> B2["3. Land"] --> B3["4. Picture"]
  end
  subgraph c["I want to build software"]
    C1["0. Engineering"] --> C2["9. Browser"] --> C3["1. Engine"] --> C4["10. Types"] --> C5["7. Checks"] --> C6["Cases"]
  end
```

Any of them ends at the same place: with something that you changed, and can explain.

## How to learn from it

1. **Ask a question** that you really want answered.
2. **Guess the answer first**, and write the guess down.
3. **Find out**: on paper, by measuring, by looking and listening. Ask an AI too, and ask it how it could be wrong.
4. **Change one thing** and see whether the world does what you said.
5. **Explain it to somebody.** Where you get stuck is your next question.

Mistakes are welcome. Many in this project are written down with what they taught, in [guide 0](design/0-engineering.md#fluent-is-not-the-same-as-true).

## Elsewhere

Others explain many of these things better than we can. All of these can be read without paying.

| To learn more about | Go to | It goes with |
|---|---|---|
| Moving things in small steps of time | [Fix Your Timestep!](https://gafferongames.com/post/fix_your_timestep/) by Glenn Fiedler | [Engine](design/1-engine.md) |
| Forces, chance and nature in code | [The Nature of Code](https://natureofcode.com/) by Daniel Shiffman | [How a train moves](design/8-motion.md), [Land](design/3-land.md) |
| Algorithms that you can touch | [Red Blob Games](https://www.redblobgames.com/) by Amit Patel | [Track](design/2-track.md), [Land](design/3-land.md) |
| Noise that looks natural | [The Book of Shaders: Noise](https://thebookofshaders.com/11/) | [Land](design/3-land.md) |
| Sound as numbers | [Seeing Circles, Sines, and Signals](https://jackschaedler.github.io/circles-sines-signals/) by Jack Schaedler | [Sound](design/5-sound.md) |
| How a sound splits into tones | [But what is the Fourier Transform?](https://www.3blue1brown.com/lessons/fourier-transforms) by 3Blue1Brown, and a [Fourier series to play with](https://www.falstad.com/fourier/) | [Sound](design/5-sound.md) |
| Drawing in 3D on a page | [The three.js manual](https://threejs.org/manual/) | [Picture](design/4-picture.md) |
| Doing two things at once on a page | [Using Web Workers](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Using_web_workers), MDN | [What a browser can do](design/9-browser.md) |
| Other languages in the browser | [WebAssembly](https://webassembly.org/) | [Engine](design/1-engine.md) |
| The simulation itself | [The Open Rails manual](https://open-rails.readthedocs.io/en/latest/) | [How a train moves](design/8-motion.md) |
| Terminal, Git and other tools of the trade | [The Missing Semester](https://missing.csail.mit.edu/), MIT | Everything |
| Patterns, with pictures | [Design Patterns](https://refactoring.guru/design-patterns), Refactoring.Guru | [Thinking like an engineer](design/0-engineering.md) |
| How other large programs are built | [The Architecture of Open Source Applications](https://aosabook.org/en/) | [Thinking like an engineer](design/0-engineering.md) |
| Writing down decisions | [Architectural Decision Records](https://adr.github.io/) | [Cases](cases.md) |
| Types, from the beginning | [The TypeScript Handbook](https://www.typescriptlang.org/docs/handbook/intro.html), and [types in JavaScript files](https://www.typescriptlang.org/docs/handbook/jsdoc-supported-types.html) | [Data types](design/10-types.md) |
| Reading other people's code, kindly | [Google's guide to code review](https://google.github.io/eng-practices/review/) | [Cases](cases.md) |
| Learning from failure without blame | [Postmortem Culture](https://sre.google/sre-book/postmortem-culture/), from Google's book on reliability | [Cases](cases.md) |
| Not fooling yourself | [Cargo Cult Science](https://calteches.library.caltech.edu/51/2/CargoCult.htm) by Richard Feynman | [Checks](design/7-checks.md) |
| What a licence allows | [Choose an open source license](https://choosealicense.com/) | [Cases](cases.md#12-a-perfect-recording) |

## Teaching with it

- Each guide starts with a question, can be read by itself, and ends with exercises from easy to hard.
- Numbers come from real machines, with their sources beside them. Where something is assumed, it says so.
- Exercises ask for a prediction before a result. An AI can give the result. The prediction is the reader's own.
- Everything may be used, changed and passed on under the AGPLv3, and the part around the engine under the GPLv3: see [`README.md`](../README.md#licence-and-content). See [`CREDITS.md`](../CREDITS.md) for the work of others.
