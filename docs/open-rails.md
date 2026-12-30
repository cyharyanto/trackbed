# Working with Open Rails, in both directions

Trackbed uses the simulation of [Open Rails](https://www.openrails.org/) unchanged, and must not diverge from it. So the engine is changed in one place only: Open Rails. This page has the steps. The rules are in [ARCHITECTURE.md](../ARCHITECTURE.md#working-with-open-rails).

```mermaid
flowchart LR
  issue["Issue here: discuss, find the cause"] -->|engine| person["A competent person makes or reviews the change"]
  person --> upstream["Pull request to Open Rails"]
  upstream -->|merged| pin["We move our pin to the newer version"]
  issue -->|page, tools, content, browser layer| here["Pull request here"]
```

## What goes where

| Part | Where a change goes |
|---|---|
| The engine: the source in `upstream/openrails` | Open Rails only. We take issues about it, but no pull requests |
| The layer around it: `src/Platform/`, `src/Core/`, `src/Engine/` | Here. It must make the engine behave as on a desktop, and never correct or improve it |
| The page, tools and content | Here, or in the content's own repository |

`node scripts/check-divergence.mjs` enforces the first row, and runs for every pull request. It fails if:

- the pin names anything but a commit in the history of Open Rails' own default branch
- a file of the engine is changed, added or left out, unless `upstream/replaced-files.json` lists it as replaced
- a file of ours declares types in a namespace of Open Rails without being on that list

It cannot judge the layer around the engine, which could still change how trains behave. That is what the review is for, above all when the list of replaced files grows.

An engine change, and a change to the layer around it, both need:

1. **A competent person.** AI may help, but the person must understand the code and the railway physics, and be able to explain every line without the AI. For an engine change, they must also be ready to contribute it to Open Rails.
2. **Evidence:** a published figure, a formula with its source, or a comparison with desktop Open Rails.
3. **A small size:** one fault, one change.

## Whose fault is it?

Drive the same content in desktop Open Rails first.

| What you see | Where it belongs |
|---|---|
| Wrong here, right in desktop Open Rails | Here: `src/`. Often we did not tell the simulation something that its own viewer tells it |
| Wrong in both, with content that follows the manual | Open Rails |
| Wrong in both, because of a number in the content | The content |
| Only the picture, sound or page is wrong | Here: `web/` |

An example: our engines slipped far below their published pull. It looked like a fault in Open Rails. It was ours, because we never set the visibility, and the simulation took that for thick fog.

## From us to them

Read their [contribution guide](https://github.com/openrails/openrails/blob/master/Docs/Contributing.md) and [policies](https://github.com/openrails/openrails/blob/master/Docs/Policies.md) first. They decide, and they may have changed since this was written.

1. **Fork Open Rails** and make a branch from its default branch, outside this repository.
2. **Fix it there**, in their style: C# 7.3, SI units, units in names, and a source for each formula. Test it in desktop Open Rails.
3. **Tell them, as they ask:**
   - a bug: a report on [Launchpad](https://bugs.launchpad.net/or). It must be linked if the fix adds or removes more than 10 lines
   - a feature: a card on their [road map](https://trello.com/b/DS2h3Pxc/open-rails-roadmap), and at least a week of discussion on their [forum](https://www.elvastower.com/forums/index.php?/forum/190-open-rails-simulator-project/)
4. **Open a pull request** with exactly one fix or feature. A person writes it, answers the review and is fully responsible for it. Their AI policy asks for a real person at every point, so an agent must never open, answer or post anything there.

### Trying a fix in the browser

You can run your own fork here, on your own computer. Do not commit this: our pin always names Open Rails itself.

1. In `upstream/replaced-files.json`, set `repository` and `commit` to your fork, and run `node scripts/setup.mjs`. It stops and prints the new hash.
2. Put the hash in `sha256`, run it again, and build.
3. When you are done, undo your change to that file and run `node scripts/setup.mjs` again.

If Open Rails declines the change, we do without it too.

## From them to us

1. Choose a commit, and read what changed since ours: `https://github.com/openrails/openrails/compare/<ours>...<theirs>`.
2. Record how trains drive now: `node tests/Parity/compare.mjs --record <file>`.
3. Set `commit`, run `node scripts/setup.mjs`, and put in the hash that it prints.
4. Run `make engine`. It names each file that we replace and they changed. Review our replacement of each, then update its hash.
5. Look for new things that their viewer tells the simulation, because our adapter must do so too.
6. Drive again: `node tests/Parity/compare.mjs --against <file>`. Explain every difference by a change of theirs.
7. Run the other checks in [DEVELOPMENT.md](../DEVELOPMENT.md).

## Licence

Open Rails uses the GPL, version 3 or later, and so does `src/` here, so code can move between those two in both directions. Everything else here is under the AGPL, version 3 or later. It may be used together with Open Rails, but Open Rails cannot take it in, unless everyone who wrote that code also gives it under the GPL. Keep the copyright notices. Offer them only what you wrote or may pass on.
