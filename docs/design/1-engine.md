# 1. Engine

[What you can learn here](../README.md) · [All guides](README.md) · Before: [Thinking like an engineer](0-engineering.md) · Next: [Track](2-track.md)

**Question:** Open Rails is a program for Windows. How does it run inside a web page, and stay correct?

**Code:** `src/Core/`, `src/Platform/`, `src/Engine/`, `src/Hosts/Browser/`, `web/engine-worker.js`, `web/engine.js`

## The idea

Open Rails is written in C#. The .NET tools can turn C# into WebAssembly, which browsers run. Two things are missing in a browser: Windows itself, and somebody who watches the simulation. We supply both, and leave the simulation alone.

```mermaid
flowchart TB
  subgraph page["Page"]
    App["shell/: choices and controls"] --> E["engine.js: keeps the last states and blends them"]
    E --> Show["picture and sound"]
  end
  subgraph worker["Worker: engine-worker.js"]
    Clock["equal steps of 1/60 s"] --> Bridge["Program.cs: what the page may call"]
    Bridge --> Session["Session.cs: the facade, with the adapter parts behind it"]
    Session --> OR["Open Rails simulation, unedited"]
    OR --> Files["VirtualFiles.cs: files held in memory"]
  end
  E -- "commands: throttle, brake" --> Bridge
  Session -- "state: a flat list of numbers" --> E
```

## Trick 1: a stand-in file system

Open Rails says `File.Exists(path)` and expects a disk. C# lets one line give a name a new meaning for a whole project:

```csharp
global using File = Trackbed.Platform.VirtualFile;
```

Every `File` in the Open Rails source now means our class. It looks the path up in a dictionary. Not one line of Open Rails changes.

Windows does not care about upper and lower case, and content depends on that. So each path is first brought to one form: lower case, one kind of slash, and `..` worked out. That form is the key in the dictionary.

A stand-in type is only possible where the source uses a short name. A few files need more, and are replaced as a whole. `upstream/replaced-files.json` lists them with the reason, and with a hash of the original, so that the build stops if the original changes.

## Trick 2: equal steps

A computer is sometimes busy, so time between two calls varies. If the simulation used that uneven time, the same drive would give different results each time. So time is saved up and spent in equal coins:

```text
owed += time since the last call (at most 0.25 s)
while owed >= 1/60 and fewer than 6 steps were made this time:
    simulate exactly 1/60 s
    owed -= 1/60
if more than 6 steps are still owed: forget them
```

The last line matters. A slow device that tries to catch up gets slower, owes more, and never recovers. It is better for the train to run a little slow.

**What this gives:** the same inputs give the same numbers, on any device. `tests/Parity/` compares them: it runs one drive in a browser and as an ordinary program, and takes a hash of every number of every step.

**The exception that hid.** Open Rails looks after its signals in batches of ten or more, and ends a batch when a certain *time* has passed (`Signals.Update`). How many signals fit depends on how busy the computer is. So on a line with more than ten signals, one may change a few steps earlier in one run than in the next, and a train that waits for it leaves earlier. It stayed unnoticed until `tests/same-engine.mjs` ran the same meeting of two trains twice and got two results. That test now holds the clock still. **Whoever wants repeatable results must look for every place where a program asks what time it is.**

## Trick 3: draw a moment ago

States arrive about 60 times a second, but not evenly, and the screen may show 144 frames a second. Drawing the newest state would make trains tremble. So we draw the world as it was 40 ms ago, between two states that are both known:

```mermaid
sequenceDiagram
  participant W as Worker
  participant P as Page
  W->>P: state at 1.000 s
  W->>P: state at 1.017 s
  Note over P: the screen wants a frame for 1.010 s
  P->>P: t = (1.010 - 1.000) / 0.017 = 0.6
  P->>P: position = a + (b - a) x t
```

Rotations need care. A rotation is stored as four numbers, a *quaternion*. The four numbers and their negatives mean the same rotation. If one state has one form and the next has the other, plain blending would spin the vehicle the long way round. The sign of their dot product tells: if it is negative, flip one of them first.

## What the adapter does

Open Rails was made with a viewer attached. Some of its code asks the viewer a question and waits for the answer. So something must stand in the viewer's place, and something must turn objects of Open Rails into plain numbers. `Session.cs` is the one class that a caller sees. Behind it, each part has one job:

| Part in `src/Engine/` | Its job |
|---|---|
| `Opening.cs` | Opens the route: an activity, a timetable or a free drive |
| `ViewerStandIn.cs` | Answers the simulation, and keeps its messages for the page |
| `DriverCommands.cs`, `BrakeValve.cs` | Carry out what the driver does |
| `StateReport.cs` | This moment as a flat list of numbers. Each number stands beside its name |
| `RailwayReport.cs`, `VehicleReport.cs`, `ForcesReport.cs` | Describe the line, the vehicles, and the forces on the train |
| `TrackSurvey.cs` | Points along the track, for drawing it |

Nothing from Open Rails leaks out: the page only knows names in `StateFields` and `VehicleFields`.

The viewer also *tells* the simulation things, and the stand-in must do that too. An example is the weather (`TellWeather`). Open Rails works out how well wheels hold the rail from how far one can see: in fog, rails are damp. If nobody sets the distance it is 0 m, which means the thickest fog, and every train loses 40 % of its grip. Nothing looks wrong, but heavy trains cannot start.

**How much can an engine pull?** Two limits meet. The first is grip:

```text
grip = 7.5 / (speed in km/h + 44) + 0.161        pull <= grip * weight on the driven wheels
```

At a standstill this is 0.33. The second is power: *pull = power / speed*. A modern engine watches each axle, and lowers its pull for a moment when a wheel starts to slip (`slipControl` in our data, `ORTSSlipControlSystem` in Open Rails). It can therefore work at the very limit of a higher grip (`grip` in our data). An engine without this must stay well below, because a wheel that spins holds less than one that rolls.

**Notches.** The power lever of a large diesel stays only in eight places. Each asks the engine for a fixed speed, and at that speed the engine gives a fixed power. They are far from even: in notch 4, half way, the coal engine gives a third of its power, and the last step alone adds a quarter.

| Notch of the coal engine | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 |
|---|---|---|---|---|---|---|---|---|
| Turns a minute | 307 | 343 | 490 | 568 | 651 | 729 | 819 | 904 |
| Share of its power | 6 % | 12 % | 22 % | 33 % | 44 % | 53 % | 76 % | 100 % |

The file of a vehicle has these two rows as `notches`. `notched()` in `tools/lib/railway/trains.mjs` writes them as the tables that Open Rails reads: engine speed for the lever, power for the engine speed, and for each notch a curve of the pull. Power follows the engine's speed, and a large engine gathers speed slowly, so the pull grows for seconds after the lever has moved. The page learns the places from the engine, so a person's own locomotive has its own notches too.

**Track for drawing** also comes from here. `TrackPart` walks along each piece with the engine's own track follower, so rails lie exactly under the wheels. On a curve of radius *R* it takes steps of √(0.04·R). A chord of length *s* misses its arc by *s*²/8R, which is then always 5 mm.

## How a train brakes

Open Rails works all this out. Our part is to describe each vehicle well (`tools/lib/railway/trains.mjs`) and to move the driver's valve rightly (`src/Engine/BrakeValve.cs`).

A brake must also work when a train breaks in two. So the pipe along the train is *full* while it runs, and **letting air out** puts the brakes on.

```mermaid
flowchart LR
  valve[Driver's valve] -->|sets the pressure| pipe[Brake pipe, 5 bar]
  main[Main reservoir, 8 to 10 bar] --> valve
  main --> feed[Feed pipe, 6 bar]
  feed --> store[Auxiliary reservoir]
  pipe -->|compares| distributor{Distributor}
  control[Control reservoir, always 5 bar] -->|compares| distributor
  store --> distributor
  distributor -->|fills| cylinder[Brake cylinder, 0 to 3.8 bar]
  cylinder -->|release choke| air[Open air]
```

Every wagon has a **distributor**. It compares the pipe with a reservoir that remembers 5 bar, and gives the cylinder 3.8 / 1.5 times the difference:

| Lever | Brake pipe | Cylinder |
|---|---|---|
| Off | 5.0 bar | 0 |
| First step | 4.5 bar | 1.3 bar |
| Service, the most in normal driving | 3.5 bar | 3.8 bar |
| Emergency | 0 | 3.8 bar, sooner |

Three things decide how it feels:

- **Filling.** Air reaches the cylinder at a set rate. The piston moves out first, and the space behind it needs air as well, so it takes longer than the pressure alone says.
- **Emptying.** All wagons let out their air at once, each through a small hole, the *release choke*. The flow falls with the pressure, so it starts fast and ends slowly: P(t) = P₀·e^(−kt).
- **The pipe.** The distributor lets go only as fast as the pipe fills again. With one pipe, the reservoirs of all wagons drink from it too, and a long train waits. The **feed pipe** of the coal train fills them instead, so the brake pipe only carries the command.

The lever of the page runs from 0 to 100 for service, and 110 is the emergency position. Open Rails enters that position only above 100 and leaves it only below 100, which is why `Move` in `BrakeValve.cs` asks for 99.9 when the driver wants full service.

The pressures and times come from the European rules, [Decision 2006/861/EC, annex I](https://www.legislation.gov.uk/eudn/2006/861/annex/annex/I/2006-07-28). `tests/behaviour.mjs` checks them on a whole train.

## Compiled, or read aloud

C# is first turned into a compact language that no processor speaks. There are two ways to run it in a browser:

- **Interpret it.** A program that is real WebAssembly reads each instruction and does what it says. It is like following a recipe in a foreign language, with a dictionary, every time again.
- **Compile it ahead of time.** All of it is translated once, when the site is built. The result is faster and larger.

We measured the same drives, with the same commands, in five ways of building:

| Built | One step, long coal train | Download | Largest file |
|---|---|---|---|
| All interpreted | 1.79 ms | 4.3 MB | 2.5 MiB |
| All compiled | 0.37 ms | 10.8 MB | 29.2 MiB |
| **Compiled, without the libraries that a drive hardly uses** | 0.37 ms | 8.0 MB | 17.1 MiB |
| Only the simulation and the core of .NET compiled | 0.42 ms | 7.6 MB | 15.5 MiB |
| Only the simulation compiled | cannot be built | | |

Compiling everything fails for a dull reason: free hosting takes files of 25 MiB at most. Leaving out parts one by one, to see what each is worth, is called **ablation**. It showed that reading XML and JSON and speaking to networks cost 12 MiB and made no step faster. So the third row it is.

Every way gave the same numbers, to the last digit. That was checked first, because a faster simulation that drives differently is a different simulation.

## Why this way

| Decision | Another way | Why this one | Its price |
|---|---|---|---|
| Compile Open Rails as it is, with stand-ins for what is missing | Rewrite it in JavaScript | A rewrite would be a second simulation, with faults of its own, and would fall behind | Stand-ins must behave like Windows in every detail that the source counts on |
| Run it in a worker | Run it in the page | A slow step then costs a little time, not a frozen picture | The page can only send messages, and never look inside |
| A new worker for each drive | Clean up and start again | Open Rails keeps things in shared places. Throwing all of it away is the only cleaning that surely works | Each drive starts the runtime anew |
| Compile ahead of time, but for some libraries | Let .NET interpret it | Steps take a fifth to a quarter of the time, which leaves room for long trains and slow devices | 4 MB more to download, and some minutes more to build |
| Commands are a name and a number | A function for each lever | They can be noted down, sent and repeated without knowing what they mean | A misspelt name is only found when it runs |
| Send plain numbers, 60 times a second | Send only what has changed | Simple, and always complete: a page that misses one is right again with the next | Many numbers that did not change |

How to read such a table, and how to make your own, is in [guide 0](0-engineering.md#decide-and-write-down-why).

## Limits

- Open Rails keeps shared static data. Each drive therefore needs a new worker.
- Scripts that come with content are skipped and reported. Open Rails then uses its built-in behaviour.

## Try it

1. *Easy.* In a browser console, run `trackbed.engine.sample()`. Find the speed and the brake pressure.
2. *Medium.* Change the 40 ms in `engine.js` to 0, then to 300. What do you see, and what do you feel at the controls?
3. *Medium.* Add a number to the table in `src/Engine/StateReport.cs`, then show it on the page. `tests/Parity/compare.mjs` must still pass.
4. *Hard.* Send only the numbers that changed. Is it faster? Measure first, because copying a small list is very cheap.

---

[What you can learn here](../README.md) · [All guides](README.md) · Before: [Thinking like an engineer](0-engineering.md) · Next: [Track](2-track.md)
