# Roadmap

Larger things that Trackbed could grow into. Work that is open now is in [TODO.md](TODO.md).

| Plan | What people gain |
|---|---|
| [A mountain line](#a-mountain-line) | A long, steep descent, where holding a heavy train back is the whole art |
| [The whole train in sight](#the-whole-train-in-sight) | See why the train does what it does |
| [Everything the simulation can do](#everything-the-simulation-can-do) | Work a train as its crew does, not only drive it |
| [Scenarios](#scenarios) | A task to master, with a beginning, an end and an honest verdict |
| [Railways without end](#railways-without-end) | Always somewhere new to go |
| [A content server](#a-content-server) | Large routes on a phone, without keeping them there |
| [A server for saved drives](#a-server-for-saved-drives) | Begin on the computer, go on in the train |
| [Driving together](#driving-together) | Company on the line |

The three servers are separate, so that one can run without the others, and anyone can run their own. The site stays complete without any of them.

The plans help each other. Scenarios need things to do, which the simulation supplies. A railway without end needs scenarios, or it is only long. So we begin with one line that needs it all: a mountain, the brakes to get down it, and a view that explains them.

## A mountain line

None of the default railways has a long descent, and that is where heavy trains are hardest to drive. The line from Moss Vale down to Unanderra in New South Wales has one: standard gauge, and about 1 in 30 for some 20 km, from the highlands to the coast. The company that runs it publishes its speeds, loads and braking rules.

- **First** the steep part, from Summit Tank to Unanderra, with a freight train and dynamic brakes. Then on to Moss Vale.
- **Trains:** freight behind the NR class, which the rules of the line name, and a diesel passenger train that is sent this way when the main line is closed.
- **Later** the electric line along the coast, which meets it at Unanderra. It needs double track, overhead wires, and our first electric train.
- **Offered to players** only when it is better than the railways we have: in its place, its slopes, its driving, its looks and its speed.

## The whole train in sight

A long train is on several slopes at once, and its brakes work from the front to the rear. The simulation knows all of it, and the player sees one number.

- **A picture of the train from the side,** with the ground under every vehicle. On it, by choice: the pressure in the brake pipe and the cylinders, push and pull in the couplings, and the force of gravity.
- **Try it again, a little differently:** the commands of a drive are recorded, so the same drive can be repeated with the brake applied two seconds earlier, and the two compared.
- **Change one thing:** one brake pipe against two, more load, weaker brakes, and see what becomes of it.

## Everything the simulation can do

Open Rails simulates far more than a player can reach here. It has over a hundred driver's commands, and the page offers eight. Nearly all of the work is on our side: the adapter, the controls, the sound, the picture, and the data of our trains. What does need a change in the engine goes to Open Rails.

For each ability the same steps: offer it, show it, let it be heard, give at least one default train that uses it, and prove it against a published figure or against desktop Open Rails.

| Field | What Open Rails already has |
|---|---|
| Diesel | Dynamic brakes, gearboxes, starting and stopping engines, helpers set apart from the leading locomotive (distributed power) |
| Electric | Pantographs, circuit breakers, choice of voltage, limits on power, battery and master key, supply of the coaches |
| Steam | Firing by hand, injectors, blower, damper, fire door, blowdown, booster, water scoops |
| Brakes | Bail off, retainers, handbrakes on each wagon, hoses and angle cocks, vacuum and electro-pneumatic brakes, end-of-train devices |
| Making up trains | Coupling and uncoupling, shunting, turntables and transfer tables |
| Work along the line | Fuel, water and sand, loading and unloading wagons and containers, doors and passengers |
| Safety systems | Train control systems with their scripts, cruise control, the alerter |
| Things that go wrong | Broken couplers, hot bearings, too much speed in a curve, wheel slip on wet rails |
| Cab | Headlights, bell, wipers, cab light, windows, radio |

An ability that only few trains have must not crowd the screen. The controls should show what the train in hand can do.

### First: dynamic brakes as on a real diesel

- The response between notches: how the load follows the engine's speed, and how the pull then builds up, against measurements
- Dynamic brakes: the motors work as generators and hold the train back. The force grows and falls with speed as published for each locomotive, and there is a delay when it is set up
- Blending with the air brakes, and all locomotives of a train answering together
- A lever, a key, a dial and Train stats for the dynamic brake
- The sound of the fans that cool the resistors
- In every default diesel, and in the skill for building railways, so that new content has it from the start
- Proof: the braking force at each speed, beside the published curves

## Scenarios

A drive with a purpose: bring the loaded train down the mountain without letting it run away, collect four wagons and leave them in the right order, keep the timetable in the rain.

Open Rails has *activities*, and they already run here. They can ask for stops, for wagons to be fetched or left, or for a speed to be reached, and things can happen at a place or a time. What is missing is all around them.

- **Tell and show:** the briefing, the next task, what has been done, and the messages on the way
- **An honest verdict:** time, stops, signals, speed limits, forces in the couplers, as from braking too suddenly, comfort, fuel. Measured by the simulation, and explained, so that one learns from it. No points for things that a real driver would not care about
- **Scenarios as content:** a short description in `template/`, from which the activity file is made, as for railways. So people and agents can write them, and they can live in a repository of their own
- **For every default railway**, from a first lesson with one lever to a hard night on the mountain
- **Lessons:** scenarios that teach one thing at a time, tied to the [guides](docs/README.md)
- **Surprises that can be repeated:** a fault, a late train or a change of weather, drawn by chance from a number. The same number gives the same drive
- **Proof:** the validator drives each scenario and shows that it can be completed. It also breaks one on purpose, and expects to be told
- **Compare and share:** a drive is already a short list of commands that can be repeated exactly. A result could carry its proof with it, without a server

## Railways without end

Drive on, and there is always more: valleys, towns, junctions, another line that joins. All of it made from one number, so that the same number gives everybody the same world.

The land is already made while the train moves, and forgotten behind it. The **track** is not. Open Rails reads the whole track, with its signals and paths, when a drive begins. The engine is not changed for this, so the loading has to be hidden instead. Games have done that for decades, and most of what it takes is here already: the engine runs in a worker, and a drive can be saved and resumed.

```mermaid
sequenceDiagram
  participant P as Page
  participant A as Engine A: drives
  participant B as Engine B: prepares
  A->>P: state, 60 times a second
  Note over P: the end of the known track comes nearer
  P->>B: start, with the longer railway
  Note over B: loads in the background, while A drives on
  P->>A: save
  A-->>P: the drive as it is now
  P->>B: resume from it, and catch up
  B->>P: state, 60 times a second
  Note over A: is closed
```

| Technique | What it is for |
|---|---|
| **Load in the background** | A second engine in a worker of its own reads the longer railway, so the train never waits |
| **Only add, never renumber** | A saved drive names places by the numbers of the track. If the longer railway begins with exactly the old one, those numbers should stay true, and the drive may fit without translation |
| **Catch up** | Engine B starts from a moment that is already past. It repeats the commands since then, faster than real time, until both agree |
| **Compare before the change** | Both engines give their state for the same step. Change over only if they agree |
| **Choose a quiet place** | A tunnel, a station stop, or steady running on a plain line |
| **A short loading screen** | The honest way out, at a station or between two journeys, if the device is too weak for two engines |
| **Forget what is far behind** | At a stop, begin a new railway without the oldest part, so that memory does not grow for ever |

The loading is the easy half. The handover is the hard one: no wagon, pressure or other train may be lost, and nobody may feel a jolt. Known already: a resumed engine builds up its pull anew, because Open Rails does not save it. Two engines also need twice the memory for a while, which matters on a phone.

**In this order:**

1. Measure how large a network can be: time to start, memory, time for each step. It decides how often a change is needed at all
2. Add track to the end of a railway, and resume an old drive on it. This shows whether "only add" holds
3. A short loading screen at a station. It is playable, and proves the rest
4. The same in the background, and then while the train moves

If track that grows during a drive would help others too, it can be proposed to Open Rails.

What it takes besides:

- **A line that makes sense:** track goes where an engineer would lay it, along valleys and around hills, with bridges and tunnels only where they pay. The methods for real places are a start ([guide 2](docs/design/2-track.md))
- **A reason to be there:** mines, ports, towns and farms first, then the lines between them, then the traffic
- **Lands that change** along the way, from the plains to the mountains, each a file in `template/climates/`
- **Junctions with a choice**, a map that fills as one explores, and places that can be named and found again
- **Tasks on the way**, from the plan above
- **Quality at any place:** nobody can look at it all, so the validator must accept thousands of worlds by themselves, and people look at samples from many numbers
- **Kept small:** a world is its number and what the player changed. Nothing more is stored or sent

## A content server

For people who play on a phone. A route made for Open Rails can fill gigabytes. Nobody wants that on a phone. A server can hold it, and the page fetches only what is near the train.

- **Only what is needed:** the track and signals first, then the tiles ahead of the train, in the size that the device can show. A folder on the device is read in tiles already ([guide 6](docs/design/6-own-folder.md)), so a server becomes a third source of railways beside the two there are, and answers the same questions
- **Kept for a while:** what was fetched stays on the device as far as there is room, so that a drive survives a tunnel without a connection
- **Prepared once:** textures and shapes turned into forms that are small and quick to draw, on the server and not on each phone
- **Only what may be shared:** a server passes content on, which is copying. Commercial routes, and free ones without a fitting licence, must not be served to others. A person's own server for their own devices is a different case, and the licence of the content decides
- **Its source is offered:** Trackbed is under the AGPL, so whoever runs a changed server offers its source to those who use it
- **Never required:** the site stays complete without it, and a folder on the device keeps working

## A server for saved drives

Also for people who play on a phone, and for everyone with more than one device. A saved drive stays on its device today, and is carried to another one as a file.

- **Go on anywhere:** save on one device, and find the drive on the next, with its railway, train, options and keys
- **Without a connection too:** a drive is always saved on the device first, and sent when there is a connection. If two devices went on from the same drive, the player is shown both and chooses. Nothing is overwritten in silence
- **Know what fits:** a saved drive belongs to one version of the engine and of the railway, and is refused by any other. The server must keep that version within reach, or say plainly that the drive cannot go on. The list of commands may help to repeat it on a newer one
- **As little as possible about people:** try a private code or link first, and accounts only if that is not enough. Encrypt drives on the device, so that whoever runs the server cannot read them. Let people take out and delete all that is theirs
- **Small and cheap:** measure how large saved drives are, and limit how many are kept
- **Never required:** saving on the device and in a file stays as it is

## Driving together

Optional, because driving alone must never need a server.

- A shared headless server: the engine without a browser, holding one railway that several people drive on. Pages reach it by WebSocket
- Decide what the server owns. In Open Rails each player's machine moves its own train, and the server keeps switches and signals
- Carry the messages of Open Rails' own multiplayer if possible, so that desktop players can join. It uses plain TCP, which a browser cannot open, so the server must accept both
- Check that everyone has the same content before they join, and what happens when a connection drops
- Who runs a server, and what it costs. It does not fit the static hosting that the page uses
