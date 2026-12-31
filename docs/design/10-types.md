# 10. Data types

[What you can learn here](../README.md) · [All guides](README.md) · Before: [What a browser can do](9-browser.md)

**Question:** one word was missing in one file. Every farm and house vanished, and no error was shown. How could a program have told us before anybody drove?

**Code:** `types/`, `tsconfig.json`, `scripts/check-types.mjs`, `tests/types.mjs`, `web/engine.js`, `web/engine-worker.js`, `web/view/land/climate.js`

## The idea

A **type** says what a value may be, and so what you may do with it. `speed` is a number, so you may halve it. `station` is a text, so you may show it. Nobody can halve a station.

JavaScript knows types only while it runs, and it seldom complains. Ask an object for a word that it does not have, and you get `undefined`. Add a metre to that, and you get `NaN`, "not a number". It spreads through every sum that it touches. And every comparison with it is false: `NaN > 5` is, and so is `NaN < 5`.

**TypeScript** is a program that reads the code *without running it*, and compares every use of a value with its type. Here it reads ordinary JavaScript. The types stand in comments:

```js
/** @param {number} seconds */
function clockOf(seconds) { ... }

clockOf('half past nine');
// Argument of type 'string' is not assignable to parameter of type 'number'.
```

```mermaid
flowchart LR
  F["web/*.js: programs, with types in comments"] --> T["npm run check:types"]
  D["types/*.ts: descriptions of data"] --> T
  J["template/*.json: content"] --> T
  C["src/*.cs: the names that the engine sends"] --> T
  T -->|"a fault, with its file and line"| Y["you, before anybody drives"]
  F -->|"unchanged"| B["browser"]
```

The browser gets the same files as before. To it, the types are comments.

## Three faults that happened here

| What happened | What the player saw | What the checker says today |
|---|---|---|
| A town was described without `along`, the place of its main street. So the town stood at `NaN`. A farm asks of each place: is the town farther away than 300 m? The answer was always no | No farm, no house, no message | `Property 'along' is missing in type '{ at: string[]; }' but required in type 'Town'` |
| A program called `structures.live()`, and the class had no such function | The drive stopped | `Property 'live' does not exist on type 'Structures'` |
| A name in the engine's state is written in C# and read in JavaScript. One slip gives `undefined` | A dial that stands still, or `NaN` | `Property 'clock' does not exist on type 'State'` |

`tests/types.mjs` puts each of them back, in memory, and expects that sentence. Then we know that the check can fail.

## Types belong at the seams

Inside one small function you see both ends of a mistake. Between two files, two threads or two languages nobody does. So types come first where parts meet:

| Seam | Described in | What it prevents |
|---|---|---|
| Page and workers | `types/messages.ts` | A message that nobody hears, or with the wrong thing in it |
| Worker and engine | `types/engine.ts` | A wrong name, or pascals taken for bar |
| Program and content | `types/content.ts` | A landscape without a word that it needs |
| Small helpers that many files call | Comments beside them | Two arguments in the wrong order, if their types differ |

These are the contracts of [guide 0](0-engineering.md#the-four-contracts), written so that a program can compare both sides with them.

## A number is not a metre

`speed` is a number, and so is `speedLimit`, and so is a pressure. To the checker they are the same. It accepts `speed > brakePipe`, which is nonsense. So each description says its unit in words, and your editor shows it when you point at the name:

```ts
/** Metres a second. Less than nothing when the engine moves backwards. */
speed: number;
/** Percent: 0 released, 100 full service, 110 emergency. */
trainBrake: number;
```

One can go further and make "metres" a type of its own, so that metres and seconds cannot be added. Then every sum needs an extra word to say what comes out. We chose units in words. A rocket that is steered by such numbers would deserve the other answer.

## Nothing has several kinds

| In the file | It says | In the type |
|---|---|---|
| The word is left out | "As usual", or in a landscape that is `like` another: "as in that one" | `lean?: number` |
| `"farms": null` | "I have thought of it, and there are none" | `farms?: Farms \| null` |
| `-1` for `signalDistance` | "No signal ahead". The state is a bare list of numbers, so it has no room for `null` | `number`, and a sentence |
| `NaN` | A sum went wrong | `number`. To the checker it is one, so it cannot help you here |

The checker makes you deal with the first two before you use the value. `Range` or `null`? Then ask `if (range)` first. That is what the word `strict` in `tsconfig.json` asks for.

The difference between left out and `null` is a trap. `const { animals = {} } = climate` puts `{}` in the place of a word that is *left out*, and leaves `null` as it is. The checker found that line in `climate.js`, and now it reads `climate.animals ?? {}`.

## One of several, told apart by a word

Trees grow by different rules, and each rule needs other words. A wood has a `count` and a `thicket`. Rows have a `spacing`. One type with all words, each of them optional, would accept a wood with a `spacing` and no `count`. So we write one type for each, and join them:

```ts
interface WoodRule { rule: 'wood'; count: number; thicket: Spread; ... }
interface RowsRule { rule: 'rows'; spacing: number; missing: number; ... }
type GrowthRule = WoodRule | RowsRule | HomesRule | ShelterRule | StreetsRule;
```

This is a **union**. The word `rule` has another fixed text in each member, so it tells them apart. After `if (rule.rule === 'rows')` the checker knows that `rule.spacing` is there and `rule.count` is not.

You find the same idea in the messages (`type`), the trees (`form`), the instruments of a cab (`kind`) and the steps of a track, where the first word of `["curve", 420, 34, 0.012]` says what the numbers after it mean.

## Types end when the program runs

The checker reads *our* files, on *our* computers. A player opens a folder that we have never seen. No comment can stop a wrong file there. `JSON.parse` gives whatever stands in the text, and TypeScript calls that `any`: "I do not know, do as you like".

```mermaid
flowchart LR
  P["A file from anywhere"] --> R{"faults(): is every word there?"}
  R -->|no| W["Refuse it, in words that say what to change"]
  R -->|yes| K["From here on its type is true"]
  O["Our own files"] --> T{"check:types"} --> K
  O --> R
```

So there are two checks, and neither replaces the other:

| | Checker, before | `faults()`, while it runs |
|---|---|---|
| Sees | Every line of code, and our own content | One file, from anywhere |
| Finds | Wrong names, wrong uses, forgotten cases | Missing words, unknown kinds |
| Costs the player | Nothing | A moment |

They must agree with each other. The lists in `climate.js` that `faults()` works with are typed by `types/content.ts`. A new kind of tree in the type without a list there is a fault, and so is a word in a list that the type does not have.

A **cast**, such as `/** @type {Climate} */ (thing)`, tells the checker to believe you. It checks nothing. Each cast here says beside it why it is true, or which function makes sure.

## Across to C#

TypeScript cannot read C#. The engine sends its names as text, so the checker has to believe a cast there as well. That is one place where a mistake could still hide. `scripts/check-types.mjs` closes it: it reads the lists of names in `StateReport.cs`, `DriverCommands.cs` and `Program.cs`, and compares them with the types. It compares names only. That a number is in pascals was read in the source by a person.

## Why this way

| Decision | Another way | Why this one | Its price |
|---|---|---|---|
| JavaScript with types in comments | `.ts` files | What you read in `web/` is what your browser runs ([guide 9](9-browser.md#programs-in-pieces)). Nothing has to be built before you can try a change | Comments are longer than the same types in a `.ts` file, and a cast needs brackets |
| Descriptions of data in `types/*.ts` | In comments too | A long list with units reads better there. The browser never needs them | A reader follows one more file |
| Files join one at a time, with `// @ts-check` and a line in `tsconfig.json` | All at once | Checking all of them today gives thousands of complaints, most of them "this has no type yet". Nobody would read those | A checked file that uses an unchecked one learns less from it |
| Both the line in the file and the line in the list | One of them | You see in the file that it is checked, and nobody can drop it by deleting one line | Two lines to write |
| Our content is checked as well | Only the programs | The fault that made the farms vanish stood in a JSON file | A new word in a landscape needs a line in `types/content.ts` |
| The types of three.js as other people publish them, for exactly the version that we use | Write our own, or call everything `any` | They are complete, and many people correct them. With `any` the checker falls silent wherever a shape passes | One more package for those who develop. Players never fetch it |

How to read such a table, and how to make your own, is in [guide 0](0-engineering.md#decide-and-write-down-why).

**We would think again about `.ts` files** if browsers ran them as they are, or if the page got a build step for another reason. The types would move over almost word for word.

## Limits

- **Right type, wrong value.** `"along": 5500` is a number, and the town stands in the hills. Checks of the finished railway find that ([guide 7](7-checks.md)).
- **Lists.** The checker believes that `list[7]` is there, also in a list of three. It could doubt that everywhere. Then each loop over the numbers of the state would need a cast, and casts teach people not to look.
- **Classes that fill themselves with `Object.assign(this, { ... })`** hide their fields from the checker. They have to name their fields before they can join.
- **Page and worker share one list of abilities.** That a page uses something that only a worker has is not noticed.
- Most files are not checked yet. `tsconfig.json` lists those that are, and [`TODO.md`](../../TODO.md) what should come next.

## Try it

1. *Easy.* Run `npm run check:types`. Then take `"along"` out of the town in `template/railways/wattle-creek.json`, and predict the sentence before you run it again. Put it back.
2. *Easy.* Open `web/view/camera/seats.js` in an editor that knows TypeScript. Point at `state.speed`. Where does the text come from?
3. *Medium.* A number arrives as text, `"12.5"`. What do `"12.5" * 2` and `"12.5" + 2` give? Which of the two would you notice in a drive?
4. *Medium.* Add `// @ts-check` to a small file, such as `web/view/space.js`, and its line to `tsconfig.json`. Sort the complaints: which are missing descriptions, and which are real questions?
5. *Medium.* Write a sixth rule of growth, "along streams", in `types/content.ts` only. Follow the complaints. Which place that has to change did the checker *not* name, and why?
6. *Hard.* Make a type for metres and one for seconds that cannot be mixed. Use them in one file. What did you gain, and would you do it everywhere?

---

[What you can learn here](../README.md) · [All guides](README.md) · Before: [What a browser can do](9-browser.md)
