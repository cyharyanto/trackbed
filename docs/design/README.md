# How Trackbed's own parts work

[`ARCHITECTURE.md`](../../ARCHITECTURE.md) says who does what, and which rules hold. These guides explain how the parts built here do their work, why they were made this way, and how they talk to each other.

They are written for someone who can program a little and knows loops, lists, sorting and shortest paths. Less common ideas are explained where they are first used. You need basic mathematics: sine and cosine, slopes, and the theorem of Pythagoras.

You may well have an AI that writes code for you. Use it. These guides are about what it cannot do in your place: understand the problem, choose, check, and answer for the result. [Guide 0](0-engineering.md) is about exactly that.

## The guides

| Guide | Question it answers | Ideas you will meet |
|---|---|---|
| [0. Thinking like an engineer](0-engineering.md) | How is a large program cut into parts, and how do you know that it is right? | Interfaces, decisions and their price, evidence, patterns, working with an AI |
| [1. Engine](1-engine.md) | How does a Windows simulator run inside a web page? | Stand-in types, fixed time steps, blending two states |
| [2. Track](2-track.md) | How does a line on a map become track that a train can follow? | Dynamic programming, least squares, solving by negotiation |
| [3. Land](3-land.md) | Where does the landscape come from? | Repeatable randomness, noise, grids, work in small slices |
| [4. Picture](4-picture.md) | How are trains, smoke and the camera drawn and moved? | Instancing, levels of detail, particles, search with fallbacks |
| [5. Sound](5-sound.md) | How is an engine's sound made from numbers? | Harmonics, spectra, filtered noise, the Doppler effect |
| [6. A person's own folder](6-own-folder.md) | How is a route drawn from files on the player's device? | Tiles, two runtimes, number precision |
| [7. Checks](7-checks.md) | How does a program know that a railway is good? | Hash grids, separating planes, proving a test |
| [8. How a train moves](8-motion.md) | Why does a coal train need a minute to start and a third of a kilometre to stop? | Force and mass, grip, slopes, power, energy, small steps in time |
| [9. What a browser can do](9-browser.md) | How can a web page hold a train simulator? | Workers, frames, promises, modules, security, offline |
| [10. Data types](10-types.md) | How can a program find a mistake before it runs? | Types, units, `null`, unions, checks before and while a program runs |

[What you can learn here](../README.md) helps you to choose by what you are curious about. Otherwise start with 0 and 1. When you have read a few, try the [cases](../cases.md): real situations in which you decide first. After that, read whichever part you want to change. Each guide has a table, "Why this way", with the decisions behind it, the ways not taken and the price.

## The whole path

```mermaid
flowchart LR
  A["Description of a railway"] -->|2. Track| B["Route and train files"]
  M["Map and measured heights"] -->|2. Track| B
  B -->|1. Engine| C["Open Rails moves the trains"]
  C -->|"numbers, 60 times a second"| D["4. Picture"]
  C -->|"numbers, 60 times a second"| E["5. Sound"]
  L["3. Land"] --> D
  F["6. A person's own folder"] --> C
  F --> D
  V["7. Checks"] -.->|reject faults| B
```

## How to change something

```mermaid
flowchart LR
  Q["Ask one question"] --> P["Predict what will happen"] --> C["Change one thing"] --> T["Run the test for that part"] --> L["Look or listen yourself"] --> D{"As predicted?"}
  D -->|yes| K["Keep it, and write down why"]
  D -->|no| W["Find out why before changing more"] --> Q
```

Commands are in [`DEVELOPMENT.md`](../../DEVELOPMENT.md). Three habits matter here:

- **Measure, then look.** A test can pass while the picture is ugly or the sound is wrong.
- **Never loosen a check to make your change pass.** If you think that the check is wrong, prove it with an example.
- **Say what is measured and what is guessed.** Numbers in the code carry a comment that tells which they are.

Each guide ends with things to try, from easy to hard. Write down what you expect *before* you run anything or ask an AI. The gap between that and what happens is where you learn. Numbers quoted here explain the idea. The code has the current ones.

## Words used here

| Word | Meaning |
|---|---|
| Heading | The direction something points, as an angle |
| Radius | How tight a curve is. A small radius is a tight curve |
| Grade, slope | How much the track rises for each metre forwards. 0.02 is 2 m in 100 m |
| Frame | One picture. A smooth screen shows 60 a second |
| Shader | A small program that runs on the graphics card |
| Mesh | A surface made of triangles |
| Worker | A second thread of a web page, which cannot touch the page but can send it messages |
| Hz | Times a second |
| Decibel, dB | A measure of ratios. 6 dB more is twice the amplitude; 20 dB more is ten times |
