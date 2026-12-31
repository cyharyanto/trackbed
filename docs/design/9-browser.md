# 9. What a browser can do

[What you can learn here](../README.md) · [All guides](README.md) · Before: [How a train moves](8-motion.md) · Next: [Data types](10-types.md)

**Question:** a web page once showed text. How can it now hold a train simulator, with no installation and no server?

**Code:** `web/index.html`, `web/app.js`, `web/engine.js`, `web/offline.js`, `web/kept.js`, `web/shell/remember.js`

## The idea

A browser is a small operating system. It draws, plays sound, runs programs side by side and stores files. It also trusts nobody: every page runs in its own locked room. Each ability has a name, and Trackbed uses most of them.

| Ability | Name | Used for | Look in |
|---|---|---|---|
| Draw with the graphics card | WebGL, here through three.js | Land, trains, sky | `web/view/` |
| Make and mix sound | Web Audio | Engines, brakes, rain | `web/sound/` |
| Run programs in other languages | WebAssembly | Open Rails, which is written in C# | `web/engine-worker.js` |
| Do two things at once | Workers | The simulation, reading files, making sounds | `web/engine.js` |
| Work without a connection | Service worker, Cache | Keeping the whole site | `web/offline.js` |
| Remember | localStorage, IndexedDB | Options, folders, saved drives | `web/shell/remember.js` |
| Read a folder, if you allow it | File access | Your own railways | `web/shell/libraries.js` |

## From an address to a train

```mermaid
sequenceDiagram
  participant B as Browser
  participant S as Site: only files
  participant W as Worker
  B->>S: index.html
  B->>S: the programs and styles that it names
  Note over B: you choose a railway and press Drive
  B->>W: start a worker
  W->>S: Open Rails as WebAssembly, and the files of the route
  W-->>B: ready, and then numbers, 60 times a second
```

The site hands out files and nothing else. It does not know that you drive. That is why it costs next to nothing to run, and why it cannot break in the middle of a journey.

## One thread, and why pages freeze

A page has *one* line of work, the **main thread**. It reads your clicks, runs the program and draws, one after the other. While it is busy with one thing, nothing else happens:

```text
repeat for ever:
    take the next event: a click, a message, a timer
    run its function to the end
    if it is time for a frame: call requestAnimationFrame functions, then draw
```

At 60 frames a second there are **16.7 ms** for each round. A function that takes 200 ms means twelve lost frames, and everybody sees it. Three cures, all used here:

| Cure | When | Here |
|---|---|---|
| Do it elsewhere | Long work that does not touch the page | The simulation runs in a worker, and the [land](3-land.md#helpers-on-other-cores) is made in others |
| Do it in slices | Long work that must touch the page | Where no core is free, land is made for about 3 ms in each frame ([guide 3](3-land.md)) |
| Do not do it | Work that nobody would notice | The cab's screen is drawn 5 times a second, not 60 ([guide 4](4-picture.md)) |

## Workers: a neighbour behind a wall

A worker has its own thread and its own memory. The page cannot reach in. They pass notes:

```js
worker.postMessage({ type: 'command', name: 'throttle', value: 12.5 });
worker.onmessage = ({ data }) => show(data);
```

A note is copied, so both sides may do with it what they like. A long list of numbers can be *handed over* without copying, and then the sender no longer has it. Nobody ever changes a thing while another reads it, which is the most troublesome kind of fault in programs that do two things at once.

## Waiting without standing still

Fetching a file takes a while. A program that stood still until then would freeze the page. So `fetch` gives you a **promise** at once: *the answer will come*. `await` says: go on here when it has come, and let others work until then.

```js
const reply = await fetch('content/index.json');
if (!reply.ok) throw new Error(`could not be fetched (${reply.status})`);
const list = await reply.json();
```

The second line is the one that people forget, and AIs as well. A server that says "not found" *has* answered, so `fetch` is content. You must ask whether it was the answer you wanted.

## Programs in pieces

Each file is a **module**. It says what it needs and what it offers:

```js
import { Engine } from '../engine.js';
export class Drive { ... }
```

Many projects glue all files together with a build program first. We do not. What you read in `web/` is what your browser runs, so you can open the developer tools (press F12), find any file, stop it at any line and look inside.

## A room with locked doors

A page you visit is a stranger's program on your computer. So a browser forbids nearly everything, and asks you before it allows some things:

- A page may only read files that *you* choose.
- `index.html` has a line called **Content-Security-Policy**. It forbids the page to talk to any other site. Even a harmful script in a route could not send your files away.
- Offline driving and workers need `https`, or your own computer. Otherwise somebody on the way could swap the program.

## Without a connection

A **service worker** sits between the page and the network, like a helpful secretary. With a connection, it fetches the file and keeps a copy. Without one, it takes the copy. The hard part is not keeping. It is noticing that a copy is *old*. [`ARCHITECTURE.md`](../../ARCHITECTURE.md#keeping-files-on-the-device) shows how old and new are never mixed.

## Why this way

| Decision | Another way | Why this one | Its price |
|---|---|---|---|
| A page | A program to install | A link is enough, on almost any device | Less memory and speed than a program of its own |
| Plain modules, without a build program for the page | Bundle and shrink everything | What you read is what runs. Anyone can look inside | More small files to fetch |
| No framework for the screens | React and others | There are few screens. A tool that solves a problem we do not have is only something more to learn | We keep page and data in step by hand |
| Everything works without a server | Accounts and storage in a cloud | Private, free and lasting | Saved drives must be carried to another device by hand |

How to read such a table, and how to make your own, is in [guide 0](0-engineering.md#decide-and-write-down-why).

## Limits

- Browsers differ. Chrome can remember a folder that you chose. Firefox and Safari have no such way, so there you choose it again at each visit.
- A page may use much less memory than the computer has. A large route is therefore read in tiles ([guide 6](6-own-folder.md)).

## Try it

1. *Easy.* Open a drive, press F12 and choose *Network*. Load the page again. Which file is the largest, and why?
2. *Easy.* In *Console*, run `trackbed.engine.sample()`. Which numbers do you know from [guide 8](8-motion.md)?
3. *Medium.* In *Performance*, record five seconds of driving. Find one frame, and say what it spent its time on. Predict first.
4. *Medium.* Write a page with a button that counts to a billion. Press it and try to scroll. Then move the counting into a worker.
5. *Hard.* Press the button that keeps everything, turn off your network and load the page again. Follow one file through `web/offline.js`. What would happen if the site had changed yesterday?

---

[What you can learn here](../README.md) · [All guides](README.md) · Before: [How a train moves](8-motion.md) · Next: [Data types](10-types.md)
