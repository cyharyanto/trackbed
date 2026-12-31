// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// A small tile of ground that is made up. Open Rails reads such a file only in its form for machines: blocks, each with the number of its kind and its
// length. The numbers are those of Orts.Parsers.Msts/TokenID.cs.

const KINDS = {
  terrain: 136,
  errthreshold_scale: 137,
  alwaysselect_maxdist: 138,
  samples: 139,
  nsamples: 140,
  sample_rotation: 141,
  sample_floor: 142,
  sample_scale: 143,
  sample_size: 144,
  sample_ybuffer: 146,
  shaders: 151,
  shader: 152,
  texslots: 153,
  texslot: 154,
  uvcalcs: 155,
  uvcalc: 156,
  patches: 157,
  patchsets: 158,
  patchset: 159,
  patchset_distance: 160,
  patchset_npatches: 161,
  patchset_patches: 163,
  patchset_patch: 164,
  water_height_offset: 251,
};

const whole = value => {
  const bytes = Buffer.alloc(4);
  bytes.writeInt32LE(value);
  return bytes;
};
const fraction = value => {
  const bytes = Buffer.alloc(4);
  bytes.writeFloatLE(value);
  return bytes;
};
const word = text => {
  const count = Buffer.alloc(2);
  count.writeUInt16LE(text.length);
  return Buffer.concat([count, Buffer.from(text, 'utf16le')]);
};
/** A block without a name: its kind, no flags, its length, and what is in it. */
const block = (kind, ...parts) => {
  const body = Buffer.concat([Buffer.alloc(1), ...parts]);
  const head = Buffer.alloc(8);
  head.writeUInt16LE(KINDS[kind], 0);
  head.writeUInt32LE(body.length, 4);
  return Buffer.concat([head, body]);
};

const picture = (name, a, b) => block('texslot', word(name), whole(a), whole(b));
const mapping = (a, repeat) => block('uvcalc', whole(a), whole(0), whole(0), fraction(repeat));
const cover = (name, pictures, mappings) =>
  block(
    'shader',
    word(name),
    block('texslots', whole(pictures.length), ...pictures),
    block('uvcalcs', whole(mappings.length), ...mappings),
  );
const patch = i =>
  block(
    'patchset_patch',
    whole(i),
    ...[64 * i, 300.1, -64, 99.5, 0, 64].map(fraction),
    whole(i % 2),
    ...[0.001953, 0.1 * i, 0.062256, 0, -0.01, -0.062256, 1].map(fraction),
  );

const terrain = block(
  'terrain',
  block('errthreshold_scale', fraction(1)),
  block('water_height_offset', ...[12.5, 0, 13.5, 14.5].map(fraction)),
  block('alwaysselect_maxdist', fraction(0)),
  block(
    'samples',
    block('nsamples', whole(256)),
    block('sample_rotation', fraction(0)),
    block('sample_floor', fraction(71.3)),
    block('sample_scale', fraction(0.0061)),
    block('sample_size', fraction(8)),
    block('sample_ybuffer', word('made-up_y.raw')),
  ),
  block(
    'shaders',
    whole(2),
    cover(
      'DetailTerrain',
      [picture('grass.ace', 1, 0), picture('micro.ace', 1, 1)],
      [mapping(1, 0), mapping(2, 48)],
    ),
    cover('Terrain', [picture('stone.ace', 1, 0)], [mapping(1, 0)]),
  ),
  block(
    'patches',
    block(
      'patchsets',
      whole(1),
      block(
        'patchset',
        block('patchset_distance', whole(0)),
        block('patchset_npatches', whole(2)),
        block('patchset_patches', ...[0, 1, 2, 3].map(patch)),
      ),
    ),
  ),
);

export const GROUND = Buffer.concat([
  Buffer.from('SIMISA@@@@@@@@@@JINX0t1b______\r\n', 'latin1'),
  terrain,
]);
