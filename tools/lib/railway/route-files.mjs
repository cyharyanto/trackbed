// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Writes a finished line as the route files that the engine and Open Rails open.

import { n, write } from './files.mjs';
import { writeMeeting } from './meeting.mjs';
import { signalConfiguration, signalScript } from './signals.mjs';

const TILE = 2048;

/** Where a place is for Open Rails: the tile, and metres from its middle. */
function placeOf(line, at) {
  const tileX = Math.floor((at.x + TILE / 2) / TILE);
  const tileZ = Math.floor((at.z + TILE / 2) / TILE);
  return {
    tx: tileX + line.spec.tile.x,
    tz: tileZ + line.spec.tile.z,
    x: n(at.x - tileX * TILE),
    y: n(at.y),
    z: n(at.z - tileZ * TILE),
  };
}

/** The track database: every node, section, signal and platform. */
function database(line) {
  const pins = node => {
    const order =
      node.type === 'vector'
        ? [1, 1, 'start', 'end']
        : node.type === 'end'
          ? [1, 0, 'in']
          : [1, 2, 'in', 'out0', 'out1'];
    return `TrPins ( ${order[0]} ${order[1]} ${order
      .slice(2)
      .map(side => `TrPin ( ${node.pins[side].link.index} ${node.pins[side].direction} )`)
      .join(' ')} )`;
  };
  const uid = node => {
    const p = placeOf(line, node.at);
    return `UiD ( ${p.tx} ${p.tz} ${node.index} 0 ${p.tx} ${p.tz} ${p.x} ${p.y} ${p.z} 0 ${n(node.at.heading, 6)} 0 )`;
  };
  const nodes = line.nodes.map(node => {
    if (node.type === 'end') {
      return `\t\tTrackNode ( ${node.index}\n\t\t\tTrEndNode ( 0 )\n\t\t\t${uid(node)}\n\t\t\t${pins(node)}\n\t\t)`;
    }
    if (node.type === 'junction') {
      return `\t\tTrackNode ( ${node.index}\n\t\t\tTrJunctionNode ( 0 ${(node.shape === 'right' ? 1 : 2) + (line.spec.turnoutIndex ?? 0) * 2} 0 )\n\t\t\t${uid(node)}\n\t\t\t${pins(node)}\n\t\t)`;
    }
    const sections = node.sections.map(s => {
      const p = placeOf(line, s);
      return `\t\t\t\t\t${s.index} ${s.shape} ${p.tx} ${p.tz} ${s.uid} 0 1 00 ${p.tx} ${p.tz} ${p.x} ${p.y} ${p.z} ${n(s.pitch, 7)} ${n(s.heading, 7)} 0`;
    });
    const items = [...node.items].sort((a, b) => a.offset - b.offset);
    const refs = items.length
      ? `\n\t\t\t\tTrItemRefs ( ${items.length} ${items.map(i => `TrItemRef ( ${i.id} )`).join(' ')} )`
      : '';
    return `\t\tTrackNode ( ${node.index}\n\t\t\tTrVectorNode (\n\t\t\t\tTrVectorSections ( ${sections.length}\n${sections.join('\n')}\n\t\t\t\t)${refs}\n\t\t\t)\n\t\t\t${pins(node)}\n\t\t)`;
  });
  const items = line.items.map(item => {
    const p = placeOf(line, item.at);
    const common = `TrItemId ( ${item.id} )\n\t\t\tTrItemSData ( ${n(item.offset, 3)} 00000002 )\n\t\t\tTrItemRData ( ${p.x} ${p.y} ${p.z} ${p.tx} ${p.tz} )`;
    return item.kind === 'signal'
      ? `\t\tSignalItem (\n\t\t\t${common}\n\t\t\tTrSignalType ( 00000000 ${item.towards === 'forward' ? 0 : 1} ${n(item.at.heading, 5)} TBMain )\n\t\t)`
      : `\t\tPlatformItem (\n\t\t\t${common}\n\t\t\tPlatformTrItemData ( 00000000 ${item.other} )\n\t\t\tPlatformName ( "${item.name}" )\n\t\t\tStation ( "${item.name}" )\n\t\t\tPlatformMinWaitingTime ( 30 )\n\t\t\tPlatformNumPassengersWaiting ( 12 )\n\t\t)`;
  });
  return `TrackDB (\n\tSerial ( 1 )\n\tTrackNodes ( ${nodes.length}\n${nodes.join('\n')}\n\t)\n\tTrItemTable ( ${items.length}\n${items.join('\n')}\n\t)\n)`;
}

/** Signals and platforms, tile by tile. */
function worldFiles(line, folder) {
  const tiles = new Map();
  for (const item of line.items) {
    if (item.kind === 'platform' && item.id > item.other) {
      continue;
    }
    const side =
      item.kind === 'signal' ? (item.towards === 'forward' ? -1 : 1) * line.spec.signalOffset : 0;
    const at = {
      ...item.at,
      x: item.at.x + Math.cos(item.at.heading) * side,
      z: item.at.z - Math.sin(item.at.heading) * side,
    };
    const p = placeOf(line, at);
    const key = `${p.tx},${p.tz}`;
    const facing = (item.towards === 'forward' ? 0 : Math.PI) + item.at.heading;
    const common = `UiD ( ${item.id + 1} )\n\t\tPosition ( ${p.x} ${p.y} ${p.z} )\n\t\tQDirection ( 0 ${n(Math.sin(-facing / 2), 6)} 0 ${n(Math.cos(-facing / 2), 6)} )`;
    if (!tiles.has(key)) {
      tiles.set(key, []);
    }
    tiles
      .get(key)
      .push(
        item.kind === 'signal'
          ? `\tSignal (\n\t\t${common}\n\t\tFileName ( tb_signal.s )\n\t\tSignalSubObj ( 00000001 )\n\t\tSignalUnits ( 1 SignalUnit ( 0 TrItemId ( 0 ${item.id} ) ) )\n\t)`
          : `\tPlatform (\n\t\t${common}\n\t\tPlatformData ( ${item.side === 'left' ? '00000002' : '00000004'} )\n\t\tTrItemId ( 0 ${item.id} )\n\t\tTrItemId ( 0 ${item.other} )\n\t)`,
      );
  }
  const name = value => (value < 0 ? '-' : '+') + String(Math.abs(value)).padStart(6, '0');
  for (const [key, objects] of tiles) {
    const [tx, tz] = key.split(',').map(Number);
    write(
      `${folder}/WORLD/w${name(tx)}${name(tz)}.w`,
      'JINX0w0t______',
      `Tr_Worldfile (\n${objects.join('\n')}\n)`,
    );
  }
}

function path(line, folder, file, title, start, end, stops) {
  const point = (at, type, flag) => {
    const p = placeOf(line, at);
    return `\tTrackPDP ( ${p.tx} ${p.tz} ${p.x} ${p.y} ${p.z} ${type} ${flag} )`;
  };
  const points = [
    point(start.at, 1, 1),
    ...stops.map(s => point(s.at, s.junction ? 2 : 1, s.junction ? 0 : 1)),
    point(end.at, 1, 1),
  ];
  const flags = ['00000000', ...stops.map(s => (s.junction ? '00000000' : '00000004')), '00000000'];
  const nodes = points.map(
    (_, i) =>
      `\t\tTrPathNode ( ${flags[i]} ${i + 1 < points.length ? i + 1 : 4294967295} 4294967295 ${i} )`,
  );
  write(
    `${folder}/PATHS/${file}.pat`,
    'JINX0P0t______',
    `Serial ( 1 )\nTrackPDPs (\n${points.join('\n')}\n)\nTrackPath (\n\tTrPathName ( "${file}" )\n\tName ( "${title}" )\n\tTrPathStart ( "${start.name}" )\n\tTrPathEnd ( "${end.name}" )\n\tTrPathNodes ( ${nodes.length}\n${nodes.join('\n')}\n\t)\n)`,
  );
}

// Another train sets out from the far end. The signals and loops keep the two apart.
/** Every way along the line: there and back, on the main track or by the loops. */
export function pathsOf({ spec: { firstName, lastName } }) {
  const way = (file, back, loops) => {
    const [start, end] = back ? [lastName, firstName] : [firstName, lastName];
    const name = `${start} to ${end}${loops ? ', by the loops' : ''}`;
    return { file, name, start, end, back, loops };
  };
  return [
    way('outbound', false, false),
    way('outbound-loops', false, true),
    way('return', true, false),
    way('return-loops', true, true),
  ];
}

/** Writes the route, its track, signals and paths. */
export function writeRoute(line) {
  const { id, name, description, gauge, speedKmh } = line.spec;
  const folder = `ROUTES/${id}`;
  write(
    `${folder}/${id}.trk`,
    'JINX0r1t______',
    `Tr_RouteFile (
	RouteID ( ${id} )
	Name ( "${name}" )
	Description ( "${description}" )
	FileName ( "${id}" )
	Mountains ( 0 )
	SpeedLimit ( ${n(speedKmh / 3.6)} )
	TrackGauge ( ${gauge}m )
	RouteStart ( ${line.spec.tile.x} ${line.spec.tile.z} 0 0 )
	MilepostUnitsKilometers ( )
	TempRestrictedSpeed ( ${n(speedKmh / 7.2)} )
	TerrainErrorScale ( 1 )
	DefaultSignalSMS ( none.sms )
	DefaultCrossingSMS ( none.sms )
)`,
  );
  write(`${folder}/${id}.tdb`, 'JINX0T0t______', database(line));
  write(
    `${folder}/${id}.tit`,
    'JINX0T0t______',
    database(line).slice(database(line).indexOf('\tTrItemTable')).replace(/\n\)$/, ''),
  );
  write(`${folder}/${id}.rdb`, 'JINX0T0t______', 'TrackDB (\n\tSerial ( 1 )\n)');
  const lengths = [...line.sections.values()];
  write(
    `${folder}/tsection.dat`,
    'JINX0T0t______',
    `TrackSections ( ${(lengths.length + 1) * 2}\n${lengths
      .map(
        s =>
          `\tTrackSection ( SectionCurve ( ${s.radius ? 1 : 0} ) ${s.index} ${s.radius ? `${n(s.angle, 9)} ${n(s.radius)}` : `${n(s.length)} 0`} )`,
      )
      .join('\n')}\n)\nSectionIdx ( 0 )`,
  );
  write(`${folder}/sigcfg.dat`, 'JINX0G0t______', signalConfiguration);
  write(`${folder}/sigscr.dat`, 'JINX0G0t______', signalScript);
  worldFiles(line, folder);

  const near = (end, forward, distance) => {
    const node = end.pins.in.link;
    const section = forward ? node.sections[0] : null;
    const at = forward ? section : { ...end.at };
    const sign = forward ? 1 : -1;
    return {
      ...at,
      x: at.x + sign * Math.sin(at.heading) * distance,
      z: at.z + sign * Math.cos(at.heading) * distance,
    };
  };
  const [first, last] = line.ends;
  const { firstName, lastName, trainStart } = line.spec;
  const a = { name: firstName, at: near(first, true, trainStart) };
  const b = { name: lastName, at: near(last, false, trainStart) };
  const through = track =>
    line.way.map(step =>
      step.junction ? { junction: true, at: step.junction } : { at: step[track] },
    );
  for (const { file, name: title, back, loops } of pathsOf(line)) {
    const between = through(loops ? 'loop' : 'main');
    if (back) {
      path(line, folder, file, title, b, a, between.reverse());
    } else {
      path(line, folder, file, title, a, b, between);
    }
  }
  writeMeeting(line, folder);
  write(
    `${folder}/trackbed-scenery.json`,
    null,
    JSON.stringify({
      tile: line.spec.tile,
      features: line.features,
      creeks: line.spec.creeks ?? [],
      climate: line.spec.climate,
      ...(line.spec.terrain ? { terrain: line.spec.terrain, credits: line.spec.credits } : {}),
      ...(line.spec.around ? { around: line.spec.around } : {}),
    }),
  );
  return { id, name, folder };
}
