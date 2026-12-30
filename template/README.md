# The default content

Everything that the default railways, landscapes, trains and engine sounds are made of. There is **no program here**, only descriptions as JSON. So you can change
content without knowing the code, and the code can change without knowing the content.

```mermaid
flowchart LR
  T["template/: ours"] --> G["make content"]
  Y["a folder like it, in your own repository"] -- "TEMPLATE=folder" --> G
  P["Program: web/, src/, tools/"] -. "knows no name in it" .-> G
  G --> C["content/: what the simulation loads"]
```

| Here | What it is |
|---|---|
| `railways/` | A line from end to end, its trains and its timetables |
| `vehicles/`, `couplings/` | Sizes, weights and forces |
| `looks/`, `sounds/` | Paints and parts of a vehicle, and the numbers of its sound |
| `climates/` | A landscape: colours, trees, and what grows where |
| `places/`, `surveys/` | A real place to measure, and what was measured |
| `expected.json` | What the default trains must reach in the tests, such as the seconds that their brakes take |
| `cover.json`, `cover.webp` | The picture behind the first screen, and how it is taken |
| `CREDITS.md` | Every work in this folder, with its author, source and licence |

## Change something, or add to it

Tell your agent to load [`skills/build-railway/SKILL.md`](../skills/build-railway/SKILL.md), or follow it yourself. Then, in the repository:

```
make serve
node tools/validate.mjs
```

A change to the default content needs files of this folder only. If you find that it needs a change to the program as well, that is a fault of ours: say so in an issue.

## Keep your content in a repository of your own

Most railways belong there, and need nobody's permission. Make a folder with the same names in it. It needs only what is yours:

```
my-railways/
  railways/my-line.json
  vehicles/my-engine.json      if you have one
  CREDITS.md                   each railway by its name, and every source
```

```
make TEMPLATE=../my-railways serve
node tools/validate.mjs MyLine
```

- Your files may use everything that is here, by its name. A file `"like"` another one holds only what differs.
- A file with the same name as one of ours takes its place, in your copy only.
- Say in your repository which version of Trackbed you used.
- To hand it to a player, give them the folder `content/`, which they open on the first screen.

## What is part of the program, and not here

The code draws from a common stock: surfaces such as ballast and brick, skies, a few plant models, and recordings of a horn, a whistle and wheels. They are listed in
`tools/fetch-assets.mjs` and `tools/make-sounds.mjs`. A description uses them by their names. A new one is still a change to the program.
