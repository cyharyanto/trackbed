# 5. Sound

[What you can learn here](../README.md) · [All guides](README.md) · Before: [Picture](4-picture.md) · Next: [A person's own folder](6-own-folder.md)

**Question:** how can a big diesel engine sound real when most of its sound is worked out from numbers?

**Code:** `web/engine-sound.js` makes the engine, `web/sound.js` mixes everything and `web/sound/` holds one file for each source, `web/weather-sound.js` makes rain, `web/shell/listening.js` tells them all where the listener is, `web/voices.js` chooses the sound, `tests/sound.mjs` measures the result

**Numbers:** `template/sounds/`

## The whole path

```mermaid
flowchart LR
  E["Engine: revs, power, speed"] --> M["Loops of the engine at four speeds"]
  E --> N["Noises: turbo, exhaust, firing"]
  E --> R["Recordings: diesel, wheels, horn, whistle"]
  M --> P1["Places: the driven locomotive and the three nearest others"]
  N --> P1
  R --> P1
  R --> P2["Places: six nearest cars, of any train"]
  P1 --> O["Loudspeaker"]
  P2 --> O
```

## Mechanism and numbers are apart

The code knows how *an* engine sounds. It does not know *which* one. Everything that belongs to one kind of engine is content, in a file with its name:

```mermaid
flowchart LR
  subgraph content["Content: numbers"]
    A["emd-16.json"] -->|like| B["emd-8.json"]
    A -->|like| C["ge-7fdl-8.json"]
    W["wheels.json"]
    V["tb_coalhood.trackbed-sound.json: which sounds this engine has"]
  end
  subgraph code["Code: mechanism"]
    X["voices.js: find, complete and check"] --> G["engine-sound.js: make the loops"] --> M["sound.js: mix and place"]
    X --> M
  end
  B --> X
  C --> X
  W --> X
  V --> X
```

- **`like`** names another sound. The file then holds only what is different. `emd-8` is `emd-16` with half the cylinders.
- **`fits`** says for which revs, power and size a sound is meant. It is used for a locomotive that names no sound, such as one from a person's own folder that brings none along (guide 6).
- **A file beside the locomotive** wins over that: `my_engine.trackbed-sound.json` next to `my_engine.eng`, with `{ "engine": "ge-7fdl-8" }`, or with changes: `{ "engine": { "like": "emd-16", "turbo": { "song": 0.003 } } }`. Open Rails ignores this file.
- **A faulty file** is reported in the console, and the sound that fits best is heard.

| Part of an engine's file | Meaning |
|---|---|
| `engine` | Strokes, cylinders, how many share an exhaust, and how often one bank fires in a turn |
| `heard` | What was measured, at idle, at a speed between (`half`) and at full speed: `lines` are the harmonics, `noise` the bands, `swell` how the noise breathes |
| `series`, `body` | How far the harmonics go on, and the notes at which the frame rings |
| `turbo`, `rush`, `burn`, `block` | The noises that follow the engine |
| `breath`, `open` | How much of the high notes is heard inside and outside, in decibels |
| `recording`, `horn` | Which recording is laid over it, and how fast that engine turned |
| `compressor` | How fast it turns, how strong each of its tones is, and its breath |

The file for wheels has `brakes`: the notes of the air that leaves a car's cylinders, and of the driver's valve.

## An engine is a chord

Any sound that repeats *f* times a second is a sum of sine waves at *f*, 2*f*, 3*f* and so on. These are its **harmonics**. How strong each one is makes the difference between a flute and a diesel.

In a four-stroke engine everything repeats every *two* turns of the crankshaft. At 1050 turns a minute that is 1050 / 120 = 8.75 times a second. The wave that fits *k* times into this cycle has **order** *k*.

![Harmonics of a GE diesel](pictures/harmonics.svg)

The order never changes with speed, only the pitch does: **frequency = order × turns a minute / 120**. A two-stroke engine repeats in every turn, so there it is divided by 60.

This also works backwards. Find the distance between the lines in a recording's spectrum, multiply by 120 or 60, and you know how fast that engine was turning.

## Reading a recording

A **spectrum** tells how much of each pitch is in a sound. To measure one pitch, multiply the sound by a sine and a cosine of that pitch and add everything up. Waves of the same pitch pile up, and all others cancel. That is the Fourier transform for a single pitch.

The tables under `heard` were measured like this: the strength of each order, the strength of the noise in 16 bands, and how much the noise swells with each turn. Only numbers were taken from those recordings.

**A microphone hides things.** The GE was recorded with a microphone that loses the bass. But order 12 lies at 44 Hz when idling and at 105 Hz at full speed. Where a speed loses an order below 70 Hz, its strength is taken from a faster speed at which that order was heard clearly.

## Making the sound

```text
hum:  for each order: add a sine with its measured strength, drifting a little
air:  take white noise; filter it into 16 bands of measured strength; let it swell with the turns
```

- **Drift.** Perfect sines sound like an old video game. Each one wanders a little in strength, and all of them together in pitch.
- **Loops of unlike length.** The hum lasts about 6 s and the air about 8 s. Together they take very long to repeat.
- **The frame.** Steel parts ring at notes of their own. A harmonic that comes close to one is made stronger, and loose parts knock. These notes are assumed, not measured.

This takes a second or so, so a worker does it while the drive goes on.

## Any speed from four loops

Playing a loop faster raises its pitch, but also shifts everything else. Far from its own speed it sounds wrong. So four loops are made, and the two nearest are mixed:

![Mixing two loops](pictures/layers.svg)

Loudness follows the *square root* of the share, because the power of two unlike sounds adds up, and power is amplitude squared. Each harmonic starts at the same point of its wave in all four loops. Otherwise two loops could cancel each other on the way.

**Where should each harmonic start?** The strengths do not tell, but the ear hears it. If all of them peak together, they pile up once a cycle and give a hard, regular beat. Starting harmonic *k* at *k* × 0.618 of its wave does not help: a step that grows evenly with *k* only delays the whole sound. With *k*² × 0.618 each one peaks at another moment. The measure is the loudness over time: in a recorded GE the loud moments are about twice the mean. With even steps they were three to four times the mean.

The square has a pattern of its own. From one harmonic to the next the starts move on by a bit more each time, always by the same bit, and after 17 harmonics they are nearly back. So groups of high harmonics still peak together, 17 times a cycle, and one hears a fast flutter. A sound can therefore give a number, `scatter`, that throws the starts about without a pattern. For each engine with a recording, 10,000 numbers or more were tried, and the one was kept whose loudness rises and falls most like it. An engine without a recording takes the number of the one that it is like.

**Look at each band of hearing too.** Two neighbours, such as harmonics 12 and 13, beat against each other once a cycle. One band can swell while another fades, and the sum stays steady. A measurement of the whole sound then finds nothing, but the ear hears each band for itself, and notices bands in time. So `tests/sound/bands-in-time.mjs` splits the sound first. In a sixteen-cylinder engine that fires evenly, the harmonics between the firings are weaker than in an eight-cylinder one. Copied at full strength, they beat. Made too weak, they leave the firing note alone, and it booms. The test watches both. The high harmonics also wander a little, because no two strokes burn alike.

## Noise that belongs to the engine

White noise holds all pitches equally. A band-pass filter keeps some of them. Four such noises are added, and each follows something:

| Noise | Its band follows |
|---|---|
| Turbocharger | The speed of the turbine. In a GE it lags behind the engine. In an EMD it is geared to the crankshaft and sings at 375 times its speed |
| Exhaust, outside only | Engine speed |
| Around the firing note | Engine speed |
| Block and pipes | Six times the firing note |

They are faint. Steady noise is heard as static, a layer on top. Noise that pulses with the firing melts into the engine. The ear is the judge here: levels that matched recordings on paper were too loud.

## Rain

Listen to a recording of rain and measure it before you make any. Two things show up:

1. **Outside, every third of an octave is about equally strong**, from 160 Hz to 6 kHz. That is *pink noise*. White noise has equal power in each *hertz*, so its high notes win, and it hisses. A third of an octave holds more hertz the higher it lies. In pink noise the power of each hertz falls to match.
2. **Single drops stand out only a little.** Cut one third of an octave into moments of 4 ms. The loudest hundredth of them is 5 to 14 dB above the usual one. With 25 dB or more, one hears crackling and no rain.

```mermaid
flowchart LR
  W[White noise] --> A[Averages, slow to fast] --> P[Pink noise: thousands of drops far away]
  D[Single drops near by] --> M((+))
  P --> F[What the place lets through] --> M --> E[Ear]
```

White noise turns pink when several running averages of it, slow to fast, are added up: each keeps the notes below its own limit, so low notes are counted more often than high ones.

A drop on the ground is a short puff of noise around one note. A drop into water rings, because it leaves a bubble. On a roof the notes are low. Most drops are small and a few are loud. Both ears hear about half of the noise alike, as in the recordings.

| Place | Pink noise | Drops |
|---|---|---|
| Outside | 130 Hz to 9 kHz | Ground and water |
| Cab or carriage | Dull: high notes stay outside | Roof |
| Tunnel | Almost nothing | None |

The code is `web/weather-sound.js`. It knows no numbers of any rain: they are in `template/sounds/rain.json`, with the recordings that they come from. `tests/sound/rain.mjs` checks both points above. The loudness against the train is set by ear.

## Air: compressors and brakes

A train is never quite silent when it stands: air is pumped, stored and let out. All of it is noise. What differs is its colour and its rhythm.

**A compressor** pulls air in and pushes it out with each piston. In a recording of one that runs well, more than 80 % of the sound below 700 Hz is *steady tones*: multiples of its turning rate, because every turn is like the last. Our first one was noise that was let through at each stroke. No two strokes were alike, and it sounded broken. So `web/sound/compressor.js` now has two parts:

```text
strength of each multiple -> one turn of sound, always the same, in a loop  -> ear
noise -> band filter -> loudness that swells a little with each stroke       -> ear
```

A steam pump is different. It is so slow that one hears each stroke by itself, and each stroke is a burst of steam. There, noise is right: *thumps* take the place of the tones.

| | Turns a minute | Heard as |
|---|---|---|
| Modern diesel: a motor of its own | 1100, whatever the engine does | An even, rough hum |
| Old diesel: on the engine's shaft (`geared`) | As the engine | The same, but rising and falling with the revs |
| Steam locomotive: a steam-driven pump | 88 | Two unequal thuds and one long hiss, again and again |

The simulation decides when it runs: from 8 bar in the main reservoir until there are 10. A drive starts with a full reservoir, so it is first heard after some braking.

**A brake** lets air out through a hole. Air that escapes makes noise around *0.2 × speed / width of the hole*, so a small hole hisses high and a large one rushes low. `web/sound/exhaust-air.js` is as loud as the pressure behind it falls fast. Each near car has its own, so a release runs along the train, and the driver's valve has one for the brake pipe.

The colours and rhythms were measured in recordings, which the files in `template/sounds/` name. `tests/sound/air.mjs` compares them.

## Where a sound comes from

Each `Place` has a distance and a side. Distance makes a sound weaker, duller and **later**: sound travels 343 m in a second.

The delay gives the **Doppler effect** without any further rule. While a train approaches, the delay shrinks, so the waves arrive packed together and the pitch rises:

![Pitch of a passing train](pictures/doppler.svg)

```text
delay = distance / 343
pitch = 1 - (how fast the delay grows)
```

**Which distance?** Not the one now. The sound that you hear set out earlier, when the train was somewhere else. So each `Place` remembers where it was during the last seconds, and `lag` looks for the moment that fits:

```text
for each remembered moment, the latest first:
    spare = (now - moment) - distance(from there to the ear) / 343
    if spare >= 0: the answer lies between this moment and the one after it
```

For the latest moment `spare` is negative: no time has passed, but the sound needs some. Going back, it grows until it passes zero. That works because trains are slower than sound. With the distance *now*, a train at 25 m/s would be half a percent off in pitch.

Distances arrive once a frame, in steps. A delay that jumped would make a rough sound. So the code keeps its own estimate of the delay *and its speed*, and corrects both a little in each frame:

```mermaid
flowchart LR
  D["true delay"] --> X["error = true - estimate"]
  X --> V["speed += error x small number"]
  X --> S["slope = speed + error / 0.2 s"]
  V --> S
  S --> E["estimate moves along the slope"]
  E --> X
```

The speed learns from the error, so the estimate does not lag behind a train that moves steadily. Engineers call this a *second-order tracking loop*. The estimate is laid down as one unbroken line of ramps, 0.12 s ahead of what is heard. A delay that is set anew with each picture jumps by a hair now and then, and each jump is a click. When the camera jumps to another place, a second delay line fades in there, or you would hear the pitch slide.

Wheels sound from the six nearest cars, whichever train they belong to. Each bogie knocks when it reaches a rail joint.

## Many engines at once

A `Locomotive` in `sound/locomotive.js` has an engine, a turbocharger and a place of its own. The driven one is always there. The three nearest others (one at the Low level, for the sake of phones) come and go: another engine in the same train, or a train on the next track.

- **Loops are shared.** Making them takes about a second, so engines of one kind use the same ones, each from another starting point.
- **No two are equal.** Two engines that turn at exactly the same speed are heard as one with an echo. So each is a little off, by at most 0.6 percent. Two notes that are almost the same beat slowly against each other, which is what a pair of real locomotives does.
- **Who moves?** Your own train has no Doppler shift while you ride in it. Another train has, because it moves past you. A listener beside the track hears it from both.

## Every source has its own filter

A cab's walls, distance and a distant microphone all take away high notes, but not from everything alike. One filter over the whole sound would also dull the turbocharger, whose high song is what one hears in an EMD. So the engine's breath, its recording, the horn and each car have a filter of their own. Only distance acts on all that a place holds, because air swallows high notes whatever made them.

## Why this way

| Decision | Another way | Why this one | Its price |
|---|---|---|---|
| Make most sounds from numbers | Play recordings | Any speed without gaps, small, and free of other people's rights | It must be measured and heard with great care. The ear is strict |
| Measure a recording first, then make | Turn knobs until it sounds right | The ear gets used to a wrong sound within minutes. A measurement does not | A good recording has to be found |
| The sound follows what the engine does | It follows the lever | The lever is a wish. A big diesel needs half a minute to obey | More numbers must be sent from the engine |
| A filter for each source | One filter for all | Walls take the high notes from the horn, but the turbocharger is heard through the frame | More to calculate |

How to read such a table, and how to make your own, is in [guide 0](0-engineering.md#decide-and-write-down-why).

## Limits

- Sound goes straight to the ear. Hills and buildings do not block it or send it back.
- Only the driven locomotive has a brake valve, a horn and curves to be heard.
- A real compressor blows off a little air when it stops, and its motor whines. Neither is made.

## Try it

1. *Easy.* Run `node tests/sound.mjs` and open `test-results/sound/diesel.wav` in a free sound editor that shows a spectrogram. Find the harmonics.
2. *Easy.* Use the distance between them to work out the revs.
3. *Medium.* Make a V12 between `emd-8` and `emd-16`: copy a file in `template/sounds/`, change it, name it in a file of `template/vehicles/`, and build. No code is needed.
4. *Medium.* Remove the drift from `running`. Can you hear the video game?
5. *Medium.* Record an engine yourself. Measure ten orders and compare them with the tables. Then write a file for it.
6. *Hard.* `lag` tries the moments one by one. Bisection needs fewer tries. Write it, and prove with `tests/sound.mjs` that the pitch stays right. Is it worth it for 270 moments?

---

[What you can learn here](../README.md) · [All guides](README.md) · Before: [Picture](4-picture.md) · Next: [A person's own folder](6-own-folder.md)
