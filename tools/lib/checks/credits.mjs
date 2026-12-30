// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Checks that every work of others is named: those in the program in CREDITS.md, and those in content in the CREDITS.md beside it.

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

/** Works that are included but not credited. */
export function checkCredit(root) {
  const credits = readFileSync(join(root, 'CREDITS.md'), 'utf8').toLowerCase();
  const faults = [];
  const fault = text => faults.push({ check: 'credit', text });
  const named = name => credits.includes(name.toLowerCase());
  const walk = folder =>
    existsSync(folder)
      ? readdirSync(folder).flatMap(name => {
          const path = join(folder, name);
          return statSync(path).isDirectory() ? walk(path) : [path];
        })
      : [];
  for (const set of ['assets', 'assets-high']) {
    const folder = join(root, 'web', set);
    if (!existsSync(folder)) {
      continue;
    }
    const list = join(folder, 'assets.json');
    const record = existsSync(list) ? JSON.parse(readFileSync(list, 'utf8')) : { files: [] };
    const known = new Set(record.files.map(f => f.path));
    if (record.from && !named(record.from)) {
      fault(`web/${set} comes from ${record.from}, which CREDITS.md does not name`);
    }
    if (!record.licence) {
      fault(`web/${set}/assets.json gives no licence`);
    }
    for (const file of walk(folder)) {
      const path = relative(folder, file).replaceAll('\\', '/');
      if (path !== 'assets.json' && !known.has(path)) {
        fault(`web/${set}/${path} is not in assets.json, so its author and licence are unknown`);
      }
    }
  }
  for (const name of existsSync(join(root, 'web', 'vendor'))
    ? readdirSync(join(root, 'web', 'vendor'))
    : []) {
    if (!named(name)) {
      fault(`web/vendor/${name} is not in CREDITS.md`);
    }
  }
  for (const file of walk(join(root, 'src')).filter(f => f.endsWith('.csproj'))) {
    for (const [, name] of readFileSync(file, 'utf8').matchAll(
      /PackageReference Include="([^"]+)"/g,
    )) {
      if (!named(name)) {
        fault(`the package ${name} is not in CREDITS.md`);
      }
    }
  }
  return faults;
}

/** A railway, or a source that its scenery names, that is not credited. content: the folder, whose credits come from those of its templates. */
export function creditRailway(content, name, scenery) {
  const list = join(content, 'CREDITS.md');
  const credits = existsSync(list) ? readFileSync(list, 'utf8') : '';
  const faults = [];
  if (!credits.includes(name)) {
    faults.push({
      check: 'credit',
      text: `${name} is not in the CREDITS.md of its template folder`,
    });
  }
  for (const source of scenery?.credits ?? []) {
    if (!credits.includes(source.name)) {
      faults.push({
        check: 'credit',
        text: `${name} uses ${source.name} (${source.licence}), which the CREDITS.md of its template folder does not name`,
      });
    }
  }
  return faults;
}
