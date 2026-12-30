# 8. How a train moves

[What you can learn here](../README.md) · [All guides](README.md) · Before: [Checks](7-checks.md) · Next: [What a browser can do](9-browser.md)

**Question:** why does a coal train need a minute to get going, and a third of a kilometre to stop?

**Code:** the simulation is Open Rails (`upstream/openrails`). Our part is the numbers: `template/vehicles/`, `tools/lib/railway/trains.mjs`. Train stats in a drive shows every force of this guide.

## The idea

One law, Newton's second, does nearly all the work:

```text
force = mass x acceleration        so        acceleration = (sum of all forces) / mass
```

Sixty times a second, a simulator adds up the forces, divides by the mass, and gets the change of speed. The speed then gives the new place. Everything else is the question *how large is each force?*

```mermaid
flowchart LR
  P["Pull of the engines"] --> S(("sum"))
  R["Rolling and air: hold back"] --> S
  G["Slope: helps or hinders"] --> S
  C["Curve: holds back"] --> S
  B["Brakes: hold back"] --> S
  S -- "divide by mass" --> A["acceleration"] -- "x 1/60 s, add" --> V["speed"] -- "x 1/60 s, add" --> X["place"]
  V -. "changes most of the forces" .-> S
```

We take one example through the whole guide: the loaded coal train of the Gilas Coal Line. Three engines of 108 t and 42 wagons of 70 t make **3,264 t**.

## Starting: mass is patience

The three engines pull with 3 × 450 = 1,350 kN. With no resistance at all that would give

```text
1,350,000 N / 3,264,000 kg = 0.41 m/s²
```

A small car manages ten times that. In the simulation, the train has 10 km/h after 30 s, 34 km/h after 60 s and 50 km/h after 100 s. The first ten seconds bring almost nothing. The engines must gather speed first ([guide 1](1-engine.md)).

## Grip: a steel wheel on a steel rail

A wheel can only push as hard as it holds. The limit is

```text
greatest pull = grip x weight on the driven wheels
```

For steel on dry steel, grip is about a third at a standstill. Rubber on a road has two or three times that. So why steel? Because of the other side of the bargain.

## Rolling: why railways exist

A steel wheel hardly bends, so little is lost while it rolls. At 50 km/h, Train stats shows 51 kN for the whole coal train. That is **16 N for each tonne**. A car's tyres need about 100 N for each tonne. The same engine can therefore move about six times as much on rails, as long as nobody is in a hurry to start or stop.

The resistance grows with speed. Our files give each vehicle three numbers, known as the Davis formula:

```text
resistance = A + B x v + C x v²         v in metres a second, resistance in newtons
```

*A* is there from the first metre, *B* grows with speed, and *C* is mostly air. Double the speed, and the last part is four times as large.

## Slopes: a railway's real enemy

On a slope, a part of the weight pulls downhill. For the gentle slopes of railways:

```text
slope force = mass x 9.81 x (metres up / metres along)
```

One metre up in a hundred sounds like nothing. For our train it is 3,264,000 × 9.81 × 0.01 = **320 kN**. That is six times what rolling costs. Now you know why builders of railways dig cuttings and lay long curves around a hill, and why [guide 2](2-track.md) works so hard on heights.

## Power: strong or fast, not both

Work is force times distance. Power is work in each second, so

```text
power = force x speed          pull = power / speed
```

Three engines of 1,490 kW give 4,470 kW. At 50.3 km/h, which is 13.97 m/s:

```text
4,470,000 W / 13.97 m/s = 320,000 N
```

The simulation shows 323 kN. So at a standstill grip is the limit, and at speed power is. That is why a heavy train climbs slowly: it finds the speed at which its shrinking pull just balances the slope.

## Stopping: do it on paper

Now the best part. The train runs at 13.97 m/s and the driver asks for full service braking. All brakes together can hold with 1,959 kN:

```text
1,959,000 N / 3,264,000 kg = 0.60 m/s²
```

But the cylinders need about 27 s to fill ([guide 1](1-engine.md#how-a-train-brakes)). Say that the braking grows evenly in that time, and then stays:

| Part | Speed lost | Distance |
|---|---|---|
| 27 s while it grows from 0 to 0.60 | 0.60 × 27 / 2 = 8.1 m/s | 13.97 × 27 − 0.60 × 27² / 6 = 304 m |
| The rest, from 5.87 m/s, at 0.60 | 5.87 m/s in 9.8 s | 5.87² / (2 × 0.60) = 29 m |
| **Together** | **37 s** | **333 m** |

The simulation needs **37 s and 340 m**. A page of basic mechanics and many thousands of lines of program agree within a few metres. That is the kind of evidence that [guide 0](0-engineering.md) talks about. If they had disagreed, one of the two would have been wrong, and you would have had something to find out.

Look at the table again. Nine tenths of the way go by *while the air is still arriving*. An emergency brake empties the pipe much faster, yet it saves only some twenty metres, because each cylinder still fills through its own valve.

### Weight and braking effort

How far a train runs on depends on two things: how heavy it is, and how hard its brakes hold. Only their ratio counts:

```text
deceleration = braking force / mass
```

Our train holds with 6.1 % of its weight. That number is **assumed**. We found no published one for this wagon, and real loaded wagons may well have less, because a wagon that brakes hard when it is full would lock its wheels when it is empty. So here is the same sum for weaker brakes, and for a slope of 1 in 100 downhill, step by step as in exercise 6 below:

| Braking force | Share of the weight | From 50 km/h, level | From 60 km/h, level | From 50 km/h, downhill | From 60 km/h, downhill |
|---|---|---|---|---|---|
| as in our files | 6.1 % | 320 m | 430 m | 400 m | 520 m |
| three quarters | 4.6 % | 370 m | 500 m | 490 m | 650 m |
| half | 3.1 % | 480 m | 640 m | 710 m | 950 m |
| a third | 2.0 % | 620 m | 850 m | 1,160 m | 1,580 m |

Look at the corners. Between the best and the worst lies a factor of five, with the same train. The slope hardly matters to strong brakes, and nearly doubles the way of weak ones, because gravity takes its share *first*: at a third of the force, half of what is left goes into holding the train against the hill.

So "how far does it need to stop?" has no answer until you ask *how fast, how heavy, how good are the brakes, and which way does the ground lean?*

### Why a driver brakes in steps

The table above asks for everything at once. A real driver hardly ever does that. The air leaves the brake pipe at the front first, so the front wagons already hold back while those at the rear still roll on. They run up against the ones before them, and somewhere in the middle the push is greatest. Too much of it can lift a light wagon off the rails, above all in a curve.

So the driver takes a first small step, lets the whole train close up, and only then asks for more. The price is distance. We stopped the same train from 50 km/h in the simulation, on nearly level track, and looked at each coupling twice a second:

| How | Distance | Time | Greatest push between two wagons |
|---|---|---|---|
| Emergency at once | 302 m | 34 s | 65 kN |
| Full service at once | 323 m | 36 s | 62 kN |
| In four steps, 10 s apart, to full service | 357 m | 40 s | 57 kN |
| In four steps, 20 s apart, to 70 % | 441 m | 54 s | 55 kN |

Two things are worth a thought. The gentle stop needs nearly half as much distance again, so a driver must begin *early*: this is why they know their line by heart. And the push differs less than one might expect. Our train is 645 m long, and its cylinders take half a minute to fill, which is the slow way of goods trains. It was invented for exactly this, so that the front cannot brake hard before the rear has begun. Real coal trains are longer. There the air needs more time to reach the end, and the push grows.

## Energy: where does the speed go?

A moving train holds energy: half of its mass times its speed squared.

```text
0.5 x 3,264,000 x 13.97² = 319,000,000 J, or about 90 kWh
```

Brakes do not destroy it. They turn it into heat, enough to bring almost a tonne of water from 20 °C to the boil, each time the train stops. Dynamic brakes let the motors work as generators instead, and an electric railway can even hand the current to another train.

## Why this way

| Decision | Another way | Why this one | Its price |
|---|---|---|---|
| Real masses and forces, in metres, kilograms and newtons | Numbers that feel right in a game | Forces can be checked on paper, and a mistake shows | A real train is slow to obey. One must learn to look ahead |
| Many small steps | A formula for the whole journey | Forces change all the time, and no formula knows what the driver will do | Each step is a little wrong. Small steps keep that small |
| Published figures for each vehicle | Turning numbers until it feels right | The parts must fit each other, and a feeling cannot be checked | They must be searched for, and where there are none we say "assumed" |

How to read such a table, and how to make your own, is in [guide 0](0-engineering.md#decide-and-write-down-why).

## Limits

- The figures here are rounded, for one train on nearly level track.
- Couplings have play, so a long train starts and stops wagon by wagon. Open Rails works that out. This guide does not.

## Try it

Do the paper first. Then drive, with Train stats open.

1. *Easy.* Take the empty coal train: 3 engines of 108 t and 42 wagons of 20 t. How fast could it start, at best?
2. *Easy.* How far does the loaded train roll while you think for two seconds, at 50 km/h?
3. *Medium.* At what speed will the loaded train settle on a slope of 1 in 100, with full power? Use 51 kN for rolling. Two forces must balance.
4. *Medium.* Double the speed to 100 km/h in the stopping table. Does the distance double? Predict first.
5. *Medium.* Drive the loaded coal train and stop its front at a station, without ever going beyond half of the brake. Where must you begin? Work it out first.
6. *Medium.* Write twenty lines in any language that step a train through time with these forces. Compare with the simulation at 30, 60 and 100 s. What did you leave out?
7. *Hard.* Make the steps of your program 1/60 s, then 1 s, then 10 s. When does it go wrong, and how could you notice without knowing the right answer?

---

[What you can learn here](../README.md) · [All guides](README.md) · Before: [Checks](7-checks.md) · Next: [What a browser can do](9-browser.md)
