# For agents that work on Trackbed

Trackbed is a train simulator for the browser. The simulation is Open Rails, compiled to WebAssembly.

This page says what must be true when you finish, and what must never happen on the way. How you get there is your choice. Lines that start with *Hint* are examples of ways that worked.

- People who want to learn how it works start at [`docs/README.md`](docs/README.md). This page is for those who change it.
- `README.md` says what the project is for. `ARCHITECTURE.md` says how it is built and why. `DEVELOPMENT.md` has the commands.
- `TODO.md` lists the open work. `ROADMAP.md` has the larger plans.
- `docs/design/` explains the algorithms, and `docs/open-rails.md` how to work with Open Rails.
- To add or change a railway, its scenery or its trains, follow `skills/build-railway/SKILL.md`. It offers two ways: for Open Rails, which also runs here, or for Trackbed's procedural generation only. Content of your own can live in your own repository.

## The outcome

Trackbed must feel like a polished, modern train simulator. Every railway, train, camera, time of day and control that it offers must work, look right, sound right and run smoothly. Someone who knows real trains must find nothing odd.

It is not there yet. Every known gap to this outcome is named in `TODO.md`, under "Gaps to the outcome", in words that a player would use. A gap that nobody has written down is a fault of its own: whoever finds one adds it, also when it is not theirs to close. Take a gap off the list only when you have seen or heard that it is closed.

## Done means

1. You ran it, and it works. If you did not run something, say so. Never call it done.
2. `npm run check` passes, and so do the checks in `DEVELOPMENT.md` that touch your change.
3. You looked at what is drawn and listened to what is heard, as a player would meet it.
4. Facts have a source, and assumptions are named as assumptions.
5. The guide in `docs/design/` explains the algorithm as it is now.
6. What is still missing or wrong is in `TODO.md`, and so is every gap to the outcome that you found on the way.
7. The commit says what people gain, not which files changed.

## Follow reality

- Build from the real thing: photographs, drawings, published figures, measured recordings. Do not guess a shape or a number that can be looked up.
- When a result differs from the published one, find the cause. Do not adjust another number until it looks right, and do not blame Open Rails before you have proof.
- Generated content must be at least as good as content made by hand for older simulators. That it is generated is no excuse.
- *Hint:* put your picture beside a photograph taken from the same place. Compare the spectrum of your sound with that of a recording.

## Check every source

- Check the licence before you use anything. Include only work whose licence allows it, and name it in `CREDITS.md`, with its author and address.
- Trackbed is under the AGPL, version 3 or later, and `src/` under the GPL, version 3 or later, like Open Rails. What you add gets the licence of the part that it is in. Never move code from elsewhere into `src/` unless its authors allow the GPL.
- If the licence is unclear or does not allow it, you may look, listen and measure, to learn how the real thing is. Copy nothing from it: no file, texture, shape, sound, name or table. Do not commit it.
- These must never enter the repository or the site, whole, in part or converted:
  - content from Microsoft Train Simulator
  - commercial content, such as routes and trains that are sold as downloads or add-ons, even if you bought it
  - free content whose licence does not fit ours: no licence at all, "freeware", personal or non-commercial use only, no changes allowed
  - logos and liveries of companies
- Free to download is not free to reuse. If no licence is written down, the answer is no, until the author gives permission in writing.
- Check that a source says what you claim. Prefer the maker or an official document, and compare two sources when a number matters. Put the source beside the number.
- Use a website as its rules allow. Go slowly, and stop if it refuses you.

## The engine belongs to Open Rails

- Never edit `upstream/openrails`, and never change how the engine behaves from outside it. Engine changes go to Open Rails, not here. If you find an engine fault, describe it with evidence, for a person to take there. `npm run check:engine` fails if the engine differs.
- `src/Platform/`, `src/Core/` and `src/Engine/` only make the engine run here as it does on a desktop. Say plainly when a change touches them. It is not done until a competent person has reviewed it.
- Never post to Open Rails: no pull request, reply, bug report or forum message. A person does that, and answers for it.

## Code that people can read

- All code in this repository must be readable by a person. One statement on a line, names that say what they hold, and functions that do one thing. `npm run lint` checks only the layout, the length of functions and common mistakes in JavaScript, and `npm run check:csharp` the layout of our C#. So read your code again as someone who has never seen it.
- Build within [`ARCHITECTURE.md`](ARCHITECTURE.md), and read it before you begin. Use the ways it already has before you add one. If it cannot do what you need, do not work around it: write the limit down as a gap in `TODO.md`, so that it can be solved where it belongs.
- Follow SOLID and DRY, and use a known design pattern where one fits the problem. Any departure needs a good reason, and a `TODO:` comment at the place that says why it is so and what would fix it. Larger ones also go in `TODO.md`.
- Keep the mechanism apart from its numbers. Code that draws, plants or makes sound knows no railway, landscape, vehicle or engine by name. Those are content: JSON files in `template/`, or beside a vehicle or route. `npm run check:code` fails if the program names one. A change to content touches `template/` only, credits and expected figures too. A change to the program does not need one there.
- A new or changed file at a boundary gets types: between page, worker and engine, between program and content, and in helpers that many files call. Types are comments in the JavaScript, and descriptions of data are in `types/`. A cast or an `any` says beside it why it is right, and `@ts-ignore` is not used. `npm run check:types` checks the files that `tsconfig.json` lists. See [guide 10](docs/design/10-types.md).
- A workflow in `.github/` only installs tools and calls one command. The logic lives in a script that anyone can run without GitHub.

## Prove it

- A test that passes is not a picture. After a change to what is drawn, take pictures from every camera, by day, evening and night, and look at them. Look also at pictures taken one after another while the train moves, and go close: every part of a vehicle must be joined to it.
- Measure recordings of the real thing before you make a sound, and take its numbers from them. Look at each band of hearing over time too: the whole can be steady while one band swells.
- After a change to a sound, record it before and after, inside and outside, standing and passing.
- Do not change a check to make something pass. If the check itself is wrong, say why, and correct it so that it still catches the fault it was made for.
- Prove a new check with a deliberate fault.
- Before you measure speed, note how busy the machine is. Measure three times, and compare only under similar load. Otherwise write "not measured".
- Do not make the picture worse because of a slow result on a busy machine.
- *Hint:* `tests/look.mjs`, `tests/sound.mjs`, `tests/speed.mjs`.

## Keep it light and independent

- Driving alone must never need a server, an account or a connection. The site is static files, and must fit the free hosting limits that the build checks.
- A player's own files stay on their device.
- Keep downloads small. Generate what can be generated.
- Do not commit what a command can make again: `content/`, `web/assets/`, pictures, measurements. Never edit `content/`: `make content` generates it from `template/`.

## Write for people

- Say what is true, what works and what to do. Keep negation for limits and prohibitions. Use the fewest words that carry the meaning.
- Write the design guides so that a high-school student who knows some algorithms can develop them further. Use diagrams, and explain a new idea before you use it. Give the reason for each decision, the ways not taken and the price, and say what passes between the parts. Readers have an AI that writes code: teach them to understand, choose and check.
- Keep `README.md` and `ARCHITECTURE.md` free of progress and dates. Dated results belong in `evidence/`, which Git ignores.
- Say what is used from Open Rails and others, what is replaced, and what is built here.

## Work with care

- Ask a person before anything public, anything that costs money, and any question of licence: pushing, pull requests, posts, releases. Choices that can be undone, make yourself, and write down why.
- What is on `main` goes to the players with the next release. So each pull request must be complete by itself, and a new railway is moved into `template/` last. Until then build it from a folder of its own, with `make TEMPLATE=folder`.
- Everything reaches `main` through a pull request and is squashed. Its title names the kind and the outcome, such as `feat: rice fields beside the Gilas line`: see "Releases" in `DEVELOPMENT.md`. Making a release is for a maintainer. Commit with the address that the contributor chose for this repository.
- Credit people. No commit, pull request or page carries an AI as co-author, a "generated with" line or a link to an AI session. The person who sends a change answers for it.
- The computer is shared. Run one browser and one heavy build at a time, leave room for other programs, and stop only what you started.
- Report plainly: what works, what does not, what you did not check. If something you said was wrong, correct it.
