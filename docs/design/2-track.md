# 2. Track

[What you can learn here](../README.md) · [All guides](README.md) · Before: [Engine](1-engine.md) · Next: [Land](3-land.md)

**Question:** a map gives a railway as a chain of points, and a satellite gives rough heights. How do they become track that a train can follow?

**Code:** `tools/lib/survey.mjs`, `tools/import-place.mjs`, `tools/lib/railway/`, `template/railways/`

## Two ways to make a railway

```mermaid
flowchart LR
  subgraph invented["Invented"]
    I["straight(120), curve(420, 34), station(...)"]
  end
  subgraph real["Real place"]
    O["OpenStreetMap"] --> S["shortest path between two ends"] --> F["fitPlan: straights and arcs"]
    H["Copernicus heights"] --> G["fitHeights: gentle slopes"]
    F --> G
  end
  I --> R["Railway: lays pieces end to end"]
  G --> R
  R --> W["Files that Open Rails reads"]
```

`Railway` works like a turtle that draws. It remembers a place, a heading and a slope. Each `straight` or `curve` adds a piece and moves the turtle on. After writing a number to the file, it reads the rounded number back and goes on from that. Otherwise the turtle and the engine would disagree by a tiny amount at each piece, and over thousands of pieces a gap would open.

For a real place, Dijkstra's shortest path finds the way through the mapped tracks. Sidings cost double, so that the main line wins.

## Finding straights and arcs

A railway is built from straights and arcs. The map only has points, each a metre or more off. Which pieces were meant?

**First look at it another way.** Plot the heading against the distance. A straight becomes a flat line, and an arc becomes a sloping line, because it turns equally for each metre.

![A bend is a slope in the heading graph](pictures/plan.svg)

The puzzle is now: *draw this graph with few straight lines that fit well.* More lines fit better, but one line for each point is useless. So each line costs a fixed price:

```text
cost of a plan = sum over its lines of (squared error of the line + price)
```

**Dynamic programming** finds the cheapest plan without trying them all. The best plan up to point *b* must end with some last line from *a* to *b*, and everything before *a* must itself be the best plan up to *a*:

```text
best[0] = 0
for b in 1..n:
    best[b] = minimum over a < b of  best[a] + error(a, b) + price
    remember which a won
walk back from n through the remembered a's
```

This is the same idea as shortest paths, with points as places and lines as roads. The code also refuses lines that are too tight for trains, and lines that cross into a stretch that has to be straight.

**Making it fast.** Adding up the error of each line again and again would be slow. Keep running totals of *y*, *i·y* and *y²*. The total over any stretch is then one subtraction, and the error of any line costs the same few operations, however long it is.

## Moving all pieces onto the map

Small errors in heading add up to metres. So all lengths and bends are now adjusted together, until the line lies on the map. The method is **Levenberg-Marquardt**:

```mermaid
flowchart TB
  A["Measure how far the plan lies from the map at many places"] --> B["Nudge each number a little and see how each distance changes"]
  B --> C["Solve for the step that should remove most of the error"]
  C --> D{"Did it get better?"}
  D -->|"yes: trust the method more"| A
  D -->|"no: take a smaller, safer step"| C
```

Far from the answer it takes careful steps downhill. Near the answer it takes bold ones. One number, `damp`, moves between the two.

## Heights: solving by negotiation

The track should follow the ground, but it must never be steeper than the ruling slope, must change slope gently, and must be level at stations.

![Heights fitted to the ground](pictures/heights.svg)

Each wish alone is easy. All together are hard. `fitHeights` lets three parties negotiate:

| Party | What it wants | How it decides |
|---|---|---|
| Heights | To lie close to the ground, and near what the others said | Solves one set of linear equations |
| Slopes | No slope above the limit, none at stations | Takes the slopes of the heights and cuts off what is too much |
| Changes of slope | No sudden change | Takes the changes and cuts off what is too much |

```text
repeat many times:
    heights <- best compromise between the ground, slopes and changes
    slopes  <- slopes of the heights + old complaints, cut to the limit
    changes <- changes of the heights + old complaints, cut to the limit
    complaints <- what was cut off, remembered for the next round
```

The complaints are the clever part. A party that keeps being ignored complains louder each round, until all agree. This method is known as **ADMM** (*alternating direction method of multipliers*).

The equations are cheap to solve, because each height only touches two neighbours on each side. The table of numbers is empty except for a narrow band, and the work grows with the number of points, not with its cube.

The parties come very close to agreement, but never quite reach it. In the picture the limit is 2% and the steepest place has 2.02%. So the import asks for a little less than the real limit.

## Why this way

| Decision | Another way | Why this one | Its price |
|---|---|---|---|
| Describe a railway as a list of pieces | Draw it in an editor with a mouse | A list can be read, compared, checked and written by a person or an AI | One must imagine the line, or look at pictures of it |
| Write the files that Open Rails reads | Give our data straight to the engine | Our railways go the same way as everybody's, so they test it too | An old format with strange corners |
| Write down what we want as a cost, and find the cheapest | Many rules of the kind "if the bend is more than..." | A cost says clearly what is good. Rules start to quarrel | The prices must be chosen, and that is a matter of judgement |
| Methods with a proof: dynamic programming, least squares | Try random changes until it looks right | The same map gives the same railway, and one can say why | More to learn before one can change it |

How to read such a table, and how to make your own, is in [guide 0](0-engineering.md#decide-and-write-down-why).

## Limits

- Curves start at once. Real railways ease into a curve with a *transition*, where the radius shrinks slowly.
- The height model sees treetops and roofs. The import takes a low value among neighbours, which helps but does not cure it.

## Try it

1. *Easy.* Copy a railway in `template/railways/`, change its curves and build it. Then run `node tools/validate.mjs`.
2. *Medium.* Change `price` in `fewestPieces` to ten times more and ten times less. Predict the number of curves first.
3. *Medium.* In `fitHeights`, set the complaints (`us`, `ut`) to zero in every round. Does it still respect the limits?
4. *Hard.* Add transitions. In the heading graph, a transition is part of a parabola. What would `error(a, b)` have to be?

---

[What you can learn here](../README.md) · [All guides](README.md) · Before: [Engine](1-engine.md) · Next: [Land](3-land.md)
