# 0. Thinking like an engineer

[What you can learn here](../README.md) · [All guides](README.md) · Next: [Engine](1-engine.md)

**Question:** an AI can write most of this code for you. What is left for you to learn?

**Code:** the seams between the parts: `web/engine.js`, `web/engine-worker.js`, `src/Hosts/Browser/Program.cs`, `web/shell/drive.js`, `web/shell/libraries.js`

## What is left is the engineering

Code used to be the expensive part. Now it is cheap, and it arrives quickly and looks sure of itself. That makes these questions worth more than before:

| Question | Why an AI cannot settle it for you |
|---|---|
| What is the real problem? | It answers what you asked, also when you asked the wrong thing |
| Where should this be cut into parts? | It sees the files you show it. You live with the cut for years |
| Which way do we choose, and what do we give up? | Every choice has a price. Somebody has to want this one |
| Is it true? | It is as fluent when it is wrong as when it is right |
| Who answers for it? | A person. Always |

Most of Trackbed was written with an AI, with a person who asked, listened, looked and decided. So this guide is not a warning against AI. It shows how to be the person in that pair. All examples are real ones from this project, the mistakes too.

## Cut where things change for different reasons

A program of this size does not fit in one head, and not in one conversation with an AI either. So it is cut into parts. *Where* to cut is the first big decision. A good question is: **what will change without the other thing changing?**

```mermaid
flowchart LR
  C["Content: numbers and descriptions"] --> E
  E["Engine: how trains behave"] -- numbers --> P["Picture"]
  E -- numbers --> S["Sound"]
  U["Shell: choices, levers, keys"] -- commands --> E
  C --> P
  C --> S
```

| Part | It knows | It must not know | So this can change alone |
|---|---|---|---|
| Engine | Forces, brakes, signals | That there is a screen | The simulation runs in a test, with nobody watching |
| Picture | Where each vehicle is | Why it is there | A new look, with the same physics |
| Sound | Revs, pressures, distances | Which locomotive it is | A new engine is a new file, not new code |
| Shell | What the player wants | How a brake works | New keys, a phone, another menu |
| Content | Sizes, paints, tones | Any program | Someone without programming can add a train |

Two words are used for this. **Coupling** is how much one part must know about another: keep it low. **Cohesion** is how well the things inside one part belong together: keep it high.

> **Test yourself.** Someone wants rain to make the rails slippery. Which part changes? If you said the picture, ask whether the rails would still be wet with nobody watching.

## A contract at every cut

Parts that are cut apart must agree on what passes between them. That agreement is an **interface**, and it is a promise: *give me this, and you get that. How I do it is my own business.*

If you work with an AI, you know this already. A good prompt says what goes in, what must come out and what must not happen. An interface is the same thing, written so exactly that a program can keep it.

`types/` holds the contracts of this project in that form, and [guide 10](10-types.md) explains it.

### Follow one key press

You press `D` for more power. Watch who talks to whom:

```mermaid
sequenceDiagram
  participant K as Shell: keys.js, controls.js
  participant E as Page side: engine.js
  participant W as Worker: engine-worker.js
  participant B as Adapter: Program.cs, src/Engine/
  participant O as Open Rails
  K->>E: command("throttle", 12.5)
  E->>W: message { type: "command", name, value }
  W->>W: note it down with the number of the step
  W->>B: Bridge.Command("throttle", 12.5)
  B->>O: SetThrottlePercent(12.5)
  loop 60 times a second
    W->>B: Step(1/60), then State()
    B-->>W: a list of numbers
    W-->>E: message { type: "state", value }
  end
  Note over K,E: each frame: sample() gives the state of a moment ago
  E-->>K: engineSpeed 307, and the lever, the screen and the sound follow
```

Look at what is *not* there. The key does not make the engine louder. It asks for a notch. The engine takes seconds to gather speed, and the sound follows the engine. If the key had a short cut to the sound, the sound would soon tell a different story from the train. **One fact, one owner.** Everyone else asks the owner.

### The four contracts

| Between | How they talk | Why this way |
|---|---|---|
| Page and worker | Messages: `start`, `command`, `pause`, `save` one way. `ready`, `state`, `roster`, `signals`, `events`, `fault` and others the other way | They run at the same time. Messages are copies or handed over whole, so the two can never change the same thing at once |
| Worker and engine | Function calls with plain numbers and text: `Command`, `Step`, `State`, `Details` | JavaScript and C# share few types. Numbers and text are the same in both, and no Open Rails type leaks out |
| Code and content | JSON files, checked when they are read | People and AIs can write them. A wrong file is refused with words that say what to change |
| First screen and a source of railways | An object with `routes`, `offer(route)`, `engineFiles`, `reader` and `sounds` | The site's own railways and your own folder answer the same questions, so there is one first screen, not two |

**A contract that describes itself.** The state is a bare list of numbers, because it is sent 60 times a second. So how does the page know that number 14 is the engine's speed? The engine sends the list of names once, at the start:

```text
ready:  stateFields = ["time", "speed", "throttle", ...]
state:  [22210.4, 3.2, 12.5, ...]
page:   values[name of i] = number i
```

When a brake pressure was added in C#, nothing in between had to change. Had the page counted on "number 14", each new number would have broken something, without any error message.

**Often and small, or seldom and rich.** Not everything travels the same way:

| What | How often | Form | Reason |
|---|---|---|---|
| Places, speeds, pressures | 60 times a second | List of numbers | Must be cheap |
| Signals, switches | A few times a second, only if changed | Short list | Changes are rare |
| Forces for Train stats | When asked, and only while the panel is open | JSON with names | Easy to read, and nobody pays for it otherwise |
| The railway itself | Once | JSON | Large, but only once |

## Carry the whole machine in your head

This may be the most valuable thing on this page. The person who steered this project wrote little of its code. They could steer it because they had a **mental model**: a picture in the head of how all parts hang together, from the lever to the wheel and on to the ear, and of how each part behaves as a piece of the whole.

You need not know every line. You need to be able to *run the machine in your mind* and say what should happen. Then anything that does not fit stands out at once. These are questions and remarks from this project. None of them needed the code:

| What was said | The model behind it |
|---|---|
| "240 kN instead of 520: is it wrong adhesion, or weight, or something else?" | Pull is limited by grip times weight. So one of the two must be wrong |
| "Engine power is negative when coasting. Is that dynamic braking?" | Power is force times speed. Negative means that something holds back, and it should have a name |
| "Is the compressor's speed that low?" | A modern compressor has its own motor. It need not follow the engine |
| "A global cut of high notes is not appropriate. It must target the source" | Sound comes from many places, and each has its own way to the ear |
| "Our localhost must serve the same thing that the build makes" | Two ways to one result will drift apart, and tests then prove the wrong one |

An AI knows a great deal about each part. It sees the piece in front of it, and it forgets. The one who holds the whole together is you.

### Follow a symptom through all layers

A player says: *"I brake, and the train does not slow down."* Where is the fault? With a model you can list the places, in order, and find one look that rules out half of them:

```mermaid
flowchart LR
  A["Lever on the screen"] --> B["Message to the worker"] --> C["Adapter"] --> D["Brake pipe"] --> E["Cylinder on each wagon"] --> F["Force at the wheels"] --> G["Speed"] --> H["Picture and dials"]
  Q{"Is there pressure in the cylinders?"} -.-> E
```

If there is pressure, all before it works, and the fault lies to the right: force, grip, slope or picture. If there is none, it lies to the left. Look in the middle again. Eight places take three looks. Without a model you would read code from the top and hope.

In the real case the pressure did not rise in an emergency. The lever sent 100, and the simulation wanted *more than* 100. The fault sat in the seam between two parts that were both right by themselves. Many faults live there. That is why the contracts above matter.

### How to build such a model

1. **Follow one thing all the way.** One key press, one number, one file. Not "the sound", but "this horn".
2. **Draw it from memory**, then compare with the code. The places where you hesitated are the ones to read.
3. **Ask of each part:** what does it get, what does it give, what does it remember, how fast does it act, and what happens if it is missing?
4. **Predict, then look.** Each wrong prediction repairs the model. That is the reason for all the predictions in these guides.
5. **Learn the real thing too.** Someone who knows how a brake works finds faults that no reader of code will see.
6. **Keep it up to date.** After each change ask what is no longer true in your picture.

## Decide, and write down why

There is seldom one right answer. There are choices with different prices. An engineer can say which price was paid, and what would change their mind. If you cannot name a drawback of your choice, you have not understood it yet. An AI will gladly list the options. The choice is yours.

| We chose | We could also have | Because | The price | We would think again if |
|---|---|---|---|---|
| Open Rails as it is, never edited | Write our own simulation, or change a copy | Many years of work on physics by people who know trains. A changed copy drifts away and must be cared for alone | Odd corners must be worked around from outside, and a fault there waits for them | Open Rails could no longer be built for a browser |
| Everything in the browser, only static files | A server that simulates | Free to host, works without a connection, a player's files never leave the device | The player's own machine must be fast enough | Several people drive together |
| Generate land, trains and sound | Store models, pictures and recordings | A railway is some hundred kilobytes, not some hundred megabytes, and one better rule improves every railway | Hard to get right. A rule makes every tree a little wrong at once | A thing cannot be described in numbers |
| Numbers in files, apart from the code | Numbers in the code | New trains without programming, and no train is a special case | Files need a format, checks and a guide | There were only ever one train |
| Equal time steps | Steps as long as the last frame took | The same input gives the same drive, with one exception that [guide 1](1-engine.md) names. So a drive can be repeated, and two machines compared | A slow device runs slow, and does not skip | Nobody needed to repeat anything |
| Go on without a broken part | Stop with an error | A missing deer should not end a journey | A fault can hide, so each is listed for the player | The part decides how trains behave: then it must stop |

Look at the fifth row. Equal steps were chosen for truth, and then replays, saved drives and exact comparisons came almost for free. Good decisions keep paying. Bad ones do too, in the other direction.

Guides 1 to 7 each have such a table for their own part.

## Fluent is not the same as true

These all *looked finished*. Each was found by somebody who measured, looked or listened.

| What happened | How it was found | The lesson |
|---|---|---|
| Emergency braking did nothing. The lever sent 100, but Open Rails enters that position only *above* 100 | A person who knows brakes said that something was wrong. Then the pressures were measured | Read the contract at its edges: 0, 100, one more, none at all |
| A compressor was built from bursts of noise. Every test passed | A listener laughed: "It sounds like a broken compressor" | A test checks what you thought of. A recording showed that a healthy one is over 80 % steady tones |
| Tables of numbers came out rounded: 12.5 became 13 | A new test compared each notch with the published value | `list.map(n)` also hands over each item's *position*, and `n` took it for the number of decimals. Know what your tools pass on |
| People at a level crossing turned their backs to the train | Somebody looked | One minus sign. Now a check asks everyone beside the track which way they face |
| A brake released in 65 s, the rule said 60. A quicker valve changed nothing | The pressures of each part were written down, second by second | It was the pipe, not the valve. Do not turn a knob until the number fits. Find what limits it |

In every row the code ran, and an explanation for it could have been written with confidence. What helped was **evidence from outside the code**: a measurement, a published figure, an eye or an ear.

[Cases](../cases.md) lets you decide in fourteen such situations before you read how they ended.

### Five questions for any answer, from an AI or a person

1. **How would I notice if this were wrong?** If you cannot say, you cannot check it.
2. **What did I expect before I looked?** Write it down first. Afterwards everything seems obvious.
3. **Is that measured, looked up or guessed?** All three are allowed. Mixing them up is not.
4. **What happens at the edges?** Nothing, zero, one, too many, the wrong order, twice.
5. **Did the fault go away, or only the symptom?** Bring the fault back on purpose. If your test does not notice, it proves nothing.

## Patterns: names for good ideas

A pattern is a solution that many people found again and again, with a name so that they can talk about it. Learn the *problem* first. A pattern without its problem is only decoration.

| Problem | Pattern | Here |
|---|---|---|
| Two parts speak different languages | Adapter | `Session.cs` turns Open Rails objects into plain numbers |
| Many parts want to know when something happens | Observer | `engine.addEventListener('signals', ...)` in `drive.js` |
| An action must be kept, repeated or sent | Command | The worker notes `[step, name, value]`. That list *is* the replay |
| The same job, done in different ways | Strategy | Woods, planted rows and trees near houses are three ways to grow, chosen by a file |
| Things that differ only a little | Prototype | `"like": "emd-16"` in a sound file |
| Going back to an earlier moment | Memento | `Save` and `Resume` |

**SOLID** is a set of five principles for parts that stay easy to change. Learn the real names: they are what you will meet in books, in code reviews and in the answers of an AI.

| | Principle | In plain words | Here |
|---|---|---|---|
| **S** | Single Responsibility Principle (SRP) | A part has one job, and so one reason to change | `compressor.js` knows compressors and nothing else |
| **O** | Open/Closed Principle (OCP) | Open for extension, closed for modification: add something new without editing what works | A new landscape is a new file in `template/climates/` |
| **L** | Liskov Substitution Principle (LSP) | A stand-in must keep every promise of what it stands in for | `BuiltIn` and `OwnFolder` in `libraries.js`: the first screen need not know which one it has |
| **I** | Interface Segregation Principle (ISP) | Nobody should depend on things that they do not use | The picture is given the state, a list of numbers, and not the whole engine |
| **D** | Dependency Inversion Principle (DIP) | Depend on abstractions, not on details | The sound asks for "revs", not for a diesel engine in Open Rails |

There is one more rule that this project breaks, **composition over inheritance**: `Land` *is an* `Earth`, where it should *have* one. A `TODO:` in `land.js` says so, and why. Rules are tools. Breaking one is allowed if you know it, say it and can tell the way back.

**DRY**, *Don't Repeat Yourself*, is about *knowledge*, not about letters. If one fact stands in two places, one of them will be wrong some day.

## Working with an AI

| Do it yourself | Let it help | Check it |
|---|---|---|
| Say what the problem is, and for whom | List ways to solve it, with drawbacks | Is there a way it left out? |
| Draw the parts and the contracts | Write the inside of one part | Read it. Can you explain each line to a friend? |
| Say how you will know that it works | Write that test | Break the code on purpose. Does the test notice? |
| Predict the result | Run it and collect the numbers | Compare with something from outside |
| Decide, and sign for it | Write it up | Is every "because" true? |

- **Give it a small part with a clear contract.** "Make the train better" gets you anything. "Given the pressure 60 times a second, return how loud the escaping air is, from 0 to 1" gets you something you can check.
- **Ask it to prove you wrong.** "What would make this fail?" teaches you more than "Is this good?".
- **Do not take over what you cannot explain.** You will have to mend it when it breaks, perhaps without help.
- **Do a small one by hand first.** Work out one brake pressure on paper. After that you can tell at a glance when an answer is ten times too large.

## Limits

This guide shows how *this* project was cut and decided. Other projects have other needs. A game for one weekend needs fewer walls, and a brake in a real train needs far more proof.

## Try it

0. *First of all.* Close this page. Draw the whole of Trackbed on one sheet, from a finger on a key to the sound in the ear, with what passes along each arrow. Compare it with [`ARCHITECTURE.md`](../../ARCHITECTURE.md#structure). Do it again in a week.

Do the thinking first, on paper and without an AI. Then use one, and compare. Where you differ, find out who is right, by measuring.

1. *Easy.* Follow the `horn` through all files, from the key to the ear. Draw it like the diagram above. Which part *decides* that a horn is heard?
2. *Easy.* Choose one row of the decision table and argue for the other side, as well as you can. What would have to be true for you to win?
3. *Medium.* Add a number to the state: how full the fuel tank is. Before you start, write down every file that you expect to change. Which did you miss, and why?
4. *Medium.* Ask an AI to add wind that pushes the train sideways. Before you read the code, write down how you would notice that it is wrong. Then hunt for the fault.
5. *Medium.* Put one of the faults from the table back in. Does a test notice? If not, write one that does.
6. *Hard.* Several people want to drive on one railway. Write the new contract: who owns each fact, what is sent, how often, and what happens when a connection drops. Only then compare with [`ROADMAP.md`](../../ROADMAP.md).

---

[What you can learn here](../README.md) · [All guides](README.md) · Next: [Engine](1-engine.md)
