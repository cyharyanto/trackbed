# Credits

## Open Rails

The simulation in this project is the work of the [Open Rails](https://www.openrails.org/) contributors. Train physics, signalling, traffic, activities, and the reading of route and train files come from their [source code](https://github.com/openrails/openrails), used under GPLv3.

Their work stands on years of knowledge shared by the Microsoft Train Simulator community. The Open Rails manual names the people behind both in its [acknowledgements](https://open-rails.readthedocs.io/en/latest/acknowledgements.html).

This project is separate from Open Rails. Its presentation, its platform layer and any fault in how they use the simulation are its own responsibility. Problems found here must be reported here first, and passed to Open Rails only when they also occur there.

## Rules for credit

- Copyright notices in Open Rails source files must be kept.
- The application must credit Open Rails where players can see it, together with the licence and a link to the complete source.
- Files that take the place of Open Rails files, so that it runs in a browser, must be named as this project's own. The simulation must stay credited to Open Rails.
- Credit must not suggest endorsement. The Open Rails logo must not be used.
- Every map source, model, texture, sound and library that is included must be listed, here or beside the content that uses it, with its author, licence and origin before it is published.

## Included works

| Work | Author | Licence | Used for |
|---|---|---|---|
| [Open Rails](https://github.com/openrails/openrails) | Open Rails contributors | GPLv3 | Simulation and file reading |
| [Newtonsoft.Json](https://www.newtonsoft.com/json) | James Newton-King | MIT | Reading JSON files in Open Rails |
| GNU.Gettext | Free Software Foundation, Serguei Tarassov; supplied with Open Rails | LGPL | Translated text in Open Rails |
| [.NET runtime](https://github.com/dotnet/runtime) | .NET Foundation and contributors | MIT | Running the engine in a browser |
| [three.js](https://threejs.org/) | three.js authors | MIT | Drawing |
| Ground and building surfaces, skies, plants, rocks, logs, table and barrel in `web/assets/`. Each file's page on Poly Haven is named in `tools/fetch-assets.mjs` | [Poly Haven](https://polyhaven.com/) and its artists | CC0 | Scenery |
| [Locomotive 664-118 "Reagan"](https://commons.wikimedia.org/wiki/File:WWS_Locomotive664-11882118220REAGAN8221.ogg), recorded by Boštjan Troha | [Work With Sounds](http://www.workwithsounds.eu/sound/locomotive-664-118-reagan/) / Technical Museum of Slovenia | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | Diesel and wheels, `diesel.wav` and `roll.wav` in `web/sounds/`. Changed: cut short, mixed to one channel, filtered, levelled and looped |
| [Steam whistle of a Prussian P 8](https://commons.wikimedia.org/wiki/File:WWS_SteamWhistle.ogg) | [Work With Sounds](http://www.workwithsounds.eu/sound/steam-whistle/) / Konrad Gutkowski, Julian Blaschke | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | Whistle, `whistle.wav`. Changed: cut short, mixed to one channel, filtered, levelled and looped |
| [Steam engine](https://commons.wikimedia.org/wiki/File:Steam_engine.ogg) at Huntsville, Ontario | Dave Lawrence (aradlaw) | Public domain | Exhaust beats, `chuff.wav` |
| [Nathan P5 horn](https://commons.wikimedia.org/wiki/File:Nathan_P5.ogg) | HarveyHenkelmann | CC0 1.0 | Horn, `horn.wav` |

The default railways, landscapes, trains and engine sounds are content, and have [credits of their own](template/CREDITS.md). The site shows both lists as one.

Tree shapes, buildings, vehicle bodies, people and all other sounds are made by this project's own code. `tools/make-sounds.mjs` cuts the recordings.

Powered by Poly Haven.

Microsoft Train Simulator is a product of Microsoft, developed by Kuju Entertainment. This project includes none of its code or content.
