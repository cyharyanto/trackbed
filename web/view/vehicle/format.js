// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// What a look file may say. A look is content: it lists the paints and the parts of one kind of vehicle, in metres. The front is towards -z, the right side
// of someone who faces the back is +x, and the top of the rail is y = 0. This file knows the words, and nothing about drawing, so tools can use it too.

const isNumber = Number.isFinite;
const list =
  (length, test = isNumber) =>
  v =>
    Array.isArray(v) && (!length || v.length === length) && v.every(test);
const text = v => typeof v === 'string' && v.length > 0;
const kinds = {
  number: [isNumber, 'a number'],
  whole: [v => Number.isInteger(v) && v > 0, 'a whole number above 0'],
  text: [text, 'a text'],
  yes: [v => typeof v === 'boolean', 'true or false'],
  pair: [list(2), 'two numbers'],
  point: [list(3), 'three numbers'],
  numbers: [list(0), 'a list of numbers'],
  points: [v => list(0, list(3))(v) && v.length > 1, 'a list of points of three numbers'],
  seats: [list(0, list(3)), 'a list of points of three numbers'],
  outline: [
    v => list(0, list(2))(v) && v.length > 2,
    'a list of three or more points of two numbers',
  ],
  outlines: [list(0, list(0, list(2))), 'a list of outlines'],
  rings: [v => list(0, list(5))(v) && v.length > 1, 'a list of rings of five numbers'],
  round: [v => isNumber(v) || list(2)(v), 'a radius, or one for each end'],
  axis: [v => ['x', 'y', 'z'].includes(v), 'x, y or z'],
  face: [
    v => ['side', 'front', 'back', 'top'].includes(v) || (list(3)(v?.right) && list(3)(v?.up)),
    'side, front, back, top, or { right, up }',
  ],
  lit: [v => ['front', 'always', 'never'].includes(v), 'front, always or never'],
};

// Every kind of part, with its words. A word that ends with ? may be left out. parts.js has a builder for each.
export const PARTS = {
  box: { size: 'point', at: 'point', 'turn?': 'point' },
  tube: { r: 'round', long: 'number', at: 'point', axis: 'axis', 'sides?': 'whole' },
  rod: { from: 'point', to: 'point', r: 'number' },
  hose: { through: 'points', r: 'number', 'sides?': 'whole' },
  handle: { from: 'point', to: 'point', r: 'number', off: 'point' },
  ring: { r: 'number', thick: 'number', at: 'point', 'axis?': 'axis' },
  turned: { outline: 'outline', at: 'point', 'axis?': 'axis', 'sides?': 'whole' },
  rivets: { r: 'number', count: 'whole', size: 'number', at: 'point' },
  section: { outline: 'outline', from: 'number', to: 'number' },
  profile: {
    outline: 'outline',
    thick: 'number',
    x: 'number',
    'bevel?': 'number',
    'holes?': 'outlines',
  },
  rib: { size: 'point', at: 'point', 'face?': 'face' },
  cab: { rings: 'rings', front: 'number', back: 'number' },
  plate: { name: 'text', size: 'pair', at: 'point', 'face?': 'face', 'out?': 'number' },
  text: {
    text: 'text',
    height: 'number',
    at: 'point',
    'face?': 'face',
    'out?': 'number',
    'aside?': 'number',
  },
  pane: { size: 'pair', at: 'point', 'round?': 'number', 'face?': 'face' },
  saloon: { size: 'pair', at: 'point' },
  lamp: { r: 'number', at: 'point', lit: 'lit', 'glow?': 'text' },
  coupler: { at: 'point', 'hoses?': 'whole' },
  heap: { size: 'pair', at: 'point', 'rise?': 'number' },
  crumbs: { size: 'pair', at: 'point', 'count?': 'whole' },
};
// Words that every part may have. rail: x is measured from the inner side of the rail, for what must follow the gauge. when: only with this load. both: also on the other side. ends: also at the other end, turned round. repeat: again and again, each a step further.
const EVERY = {
  'paint?': 'text',
  'both?': 'yes',
  'ends?': 'yes',
  'when?': 'text',
  'rail?': 'yes',
  'note?': 'text',
};
export const PLATES = [
  'door',
  'doorLouvre',
  'doorPort',
  'louvres',
  'mesh',
  'fan',
  'tread',
  'hazard',
  'data',
  'hatch',
  'vents',
  'bolted',
  'sheet',
];
export const MATERIALS = ['glass', 'bright', 'brass', 'coal']; // may stand in place of a paint
const UNPAINTED = ['pane', 'saloon', 'lamp', 'coupler', 'heap', 'crumbs'];
const BOGIES = ['cast', 'frame', 'plain'];

/** What is wrong with a look, in words. An empty list: nothing. */
// eslint-disable-next-line max-lines-per-function -- TODO: It checks one part of a look after another. Describe the whole look as a table, as the parts are, and walk through it.
export function faults(look) {
  const out = [];
  const check = (where, thing, words, extra = []) => {
    for (const [word, kind] of Object.entries(words)) {
      const name = word.replace('?', '');
      const [test, say] = kinds[kind];
      if (thing[name] === undefined) {
        if (name === word) {
          out.push(`${where} needs ${name}: ${say}`);
        }
      } else if (!test(thing[name])) {
        out.push(`${where}: ${name} must be ${say}`);
      }
    }
    for (const name of Object.keys(thing)) {
      if (!(name in words) && !(`${name}?` in words) && !extra.includes(name)) {
        out.push(`${where}: nothing is known about ${name}`);
      }
    }
  };
  const paints = look.paints ?? {};
  for (const [name, p] of Object.entries(paints)) {
    if (
      !/^#[0-9a-f]{6}$/i.test(p?.colour) ||
      (p.dust !== undefined && !isNumber(p.dust)) ||
      (p.vary !== undefined && !list(3)(p.vary))
    ) {
      out.push(
        `paint ${name} needs a colour such as #1e3a74, and may have dust from 0 to 1 and vary as three numbers`,
      );
    }
  }
  const partsOf = (parts, owner) => {
    if (!Array.isArray(parts) || !parts.length) {
      out.push(`${owner}parts must be a list`);
      return;
    }
    parts.forEach((part, i) => {
      const where = `${owner}part ${i + 1} (${part.part})`;
      const words = PARTS[part.part];
      if (!words) {
        out.push(`${where}: there is no such part. There are: ${Object.keys(PARTS).join(', ')}`);
        return;
      }
      check(where, part, { ...words, ...EVERY }, ['part', 'repeat']);
      if (
        !UNPAINTED.includes(part.part) &&
        !paints[part.paint] &&
        !MATERIALS.includes(part.paint)
      ) {
        out.push(`${where}: there is no paint called ${part.paint}`);
      }
      if (part.part === 'plate' && !PLATES.includes(part.name)) {
        out.push(
          `${where}: there is no plate called ${part.name}. There are: ${PLATES.join(', ')}`,
        );
      }
      if (part.repeat) {
        check(`${where}, repeat`, part.repeat, { times: 'whole', step: 'point' });
      }
      for (const [, name] of (part.text ?? '').matchAll(/\{(\w+)\}/g)) {
        if (!look.numbers?.[name]) {
          out.push(`${where}: numbers does not have ${name}`);
        }
      }
    });
  };
  const bogiesOf = (bogies, owner, more) => {
    check(`${owner}bogies`, bogies, {
      kind: 'text',
      at: 'numbers',
      spread: 'number',
      under: 'number',
      'paint?': 'text',
      ...more,
    });
    if (!BOGIES.includes(bogies.kind)) {
      out.push(`${owner}bogies: kind must be one of ${BOGIES.join(', ')}`);
    }
    if (bogies.paint && !paints[bogies.paint]) {
      out.push(`${owner}bogies: there is no paint called ${bogies.paint}`);
    }
  };
  partsOf(look.parts, '');
  if (look.scale !== undefined && !(look.scale > 0)) {
    out.push('scale must be a number above 0');
  }
  if (look.bogies) {
    bogiesOf(look.bogies, '', {});
  } else if (!look.gear) {
    out.push('bogies is missing, and gear for an engine with rods too');
  }
  if (look.gear) {
    check(
      'gear',
      look.gear,
      {
        drivers: 'numbers',
        driven: 'whole',
        spokes: 'whole',
        stroke: 'number',
        x: 'number',
        main: 'number',
        cross: 'number',
        cylinder: 'point',
      },
      ['leading'],
    );
    for (const wheel of look.gear.leading ?? []) {
      check('gear, leading', wheel, { at: 'number', r: 'number', 'spokes?': 'whole' });
    }
    if (!look.gear.leading) {
      out.push('gear needs leading: a list, which may be empty');
    }
  }
  if (look.tender) {
    check('tender', look.tender, { from: 'number' }, ['parts', 'bogies', 'rider']);
    partsOf(look.tender.parts, 'tender, ');
    if (look.tender.bogies) {
      bogiesOf(look.tender.bogies, 'tender, ', { wheel: 'number' });
    } else {
      out.push('tender needs bogies');
    }
    if (look.tender.rider) {
      check('tender, rider', look.tender.rider, { at: 'point' });
    }
  }
  if (look.backhead) {
    check('backhead', look.backhead, {
      z: 'number',
      centre: 'number',
      r: 'number',
      floor: 'number',
    });
  }
  for (const name of ['reverser', 'eye', 'valve']) {
    if (look[name]) {
      check(name, look[name], { at: 'point' });
    }
  }
  if (look.cab) {
    check('cab', look.cab, {
      eye: 'point',
      front: 'number',
      floor: 'number',
      wide: 'number',
      roof: 'number',
      'pillar?': 'yes',
      'screen?': 'yes',
    });
  }
  if (look.riders) {
    check('riders', look.riders, { at: 'seats', 'taken?': 'number' });
  }
  if (look.driver) {
    check('driver', look.driver, { at: 'point' });
  }
  if (look.smoke) {
    check('smoke', look.smoke, { at: 'point' });
  }
  if (look.headlight) {
    check('headlight', look.headlight, { at: 'point' });
  }
  return out;
}
