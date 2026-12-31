# Gilas Coal Line: sources and assumptions


The section of the Prabumulih to Panjang line from the Baturaja side over the hills at Gilas to the Martapura side, in Sumatera
Selatan. The long coal trains called Babaranjang cross it between Tanjung Enim and Tarahan. In the elevation model it is the highest
part of the line between Prabumulih and Kotabumi, at about 112 m. These are hills, not high mountains: the coal route has no higher ground here.

## Taken from sources

| Fact | Used | Source |
| --- | --- | --- |
| Plan of the track, one bridge, five road crossings, 1067 mm gauge, 60 km/h | As mapped | [OpenStreetMap](https://www.openstreetmap.org/copyright) |
| Height of the ground | As measured, smoothed | [Copernicus GLO-30](https://doi.org/10.5270/ESA-c5d3d65) |
| 2168 houses and the roads within 320 m of the line | Place, size and direction, as mapped | [OpenStreetMap](https://www.openstreetmap.org/copyright) |
| Where there are trees, houses and fields | The commonest cover in squares of 60 m | [ESA WorldCover 2021](https://doi.org/10.5281/zenodo.7254221) |
| Speed limit of 60 km/h on this section, two or three locomotives | 60 km/h, three | [Kereta api batu bara rangkaian panjang](https://id.wikipedia.org/wiki/Kereta_api_batu_bara_rangkaian_panjang) |
| Wagon KKBW: 14.062 x 3.080 x 3.041 m, 52 t load, 80 km/h | Size, with 50 t of coal | [PT INKA](https://www.inka.co.id/produk/kkbw?locale=en) |
| Locomotive: 108 t, 17.68 m long, 3.747 m high, 1490 kW for traction, six driven axles | All | [EMD GT38ACe](https://en.wikipedia.org/wiki/EMD_GT38ACe) |

The import agrees with published figures that it did not use: Sepancar to Gilas is 13.27 km on the map and 13.31 km by the published
kilometre posts ([Sepancar](https://id.wikipedia.org/wiki/Stasiun_Sepancar), [Gilas](https://id.wikipedia.org/wiki/Stasiun_Gilas)), and
Gilas to Sungai Tuha 4.41 and 4.39 km. Heights came out as 54, 59 and 111 m for Kemelak, Sepancar and Gilas, published as 50, 56 and
107 m. [Sungai Tuha](https://id.wikipedia.org/wiki/Stasiun_Sungai_Tuha) is published as 52 m, but the ground there and around it is at
about 92 m, so that figure is taken to be wrong.

## Assumed

- The steepest slope, 10 per mil. No source gave one. With it, cuttings and banks stay under 10 m.
- One track with loops at Sepancar and Gilas. The real section has had two tracks since 2018. The loop at Gilas is 700 m long.
- 42 wagons. Real trains have 60 or 61 today, and had 40 to 50 before. 42 is what the loop at Gilas holds.
- Engine of 300 to 904 rpm, in eight notches. Speed and power of each were measured on another [EMD 710](https://en.wikipedia.org/wiki/EMD_710): `template/vehicles/coal-diesel.json`. Idle differs between sources, from 200 to 350.
- Empty wagon of 20 t, resistances, couplers and signals.
- An ordinary air brake with a distributor on each wagon, at 5 bar. No source was found for electronic brakes (ECP). Pressures follow the European rules, [Decision 2006/861/EC, annex I](https://www.legislation.gov.uk/eudn/2006/861/annex/annex/I/2006-07-28). The times to brake and release a goods wagon are from [training questions](http://sinarafay.blogspot.com/2018/11/materi-uji-komprehensif-diklat-kai.html) of the railway, and agree with those rules. The questions say that the pressure of 5 kg/cm2 does not hold for this coal train, but not what it is instead.
- A second pipe that feeds the reservoirs of the wagons at 6 bar. No source says whether the real wagons have one. With one pipe the whole train needed 65 s to release, and with two 48 s.
- A main reservoir between 8 and 10 bar.
- A grip of 0.44 of the weight at a standstill, so that the wheels hold the 450 kN that the maker states. After about half an hour of hard pulling, 70 % of it.
- What stands on the mapped ground of each house: its walls, roof and paints, and which are shops and mosques. Houses closer than 6.5 m to the single track are left out.
- Rice beside the line around the villages, more than the map shows. Of the fields on the map few lie within sight of the track. The size and the stages of the plots are assumed too.
- Plants, plantations, road surfaces, barriers and stations. The road crossings are where the map has them, but always at a right angle.
- Colours and shapes of the trains are this project's own. No model, logo or livery was copied.
