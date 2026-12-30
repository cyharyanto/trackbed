// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Generates the loadable content/ from the descriptions in template/. To add a railway, add a file there:
// skills/build-railway/SKILL.md says how.
//
//   node tools/make-railways.mjs [--template folder] [--into folder]
//
// --template adds the railways of another folder, such as one in your own repository. It may use everything in ours.

import { writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { root } from './lib/engine.mjs';
import { writeContent } from './lib/railway/content.mjs';
import {
  checkLibrary,
  creditsIn,
  railwayFrom,
  readTemplates,
  templateFolders,
} from './lib/template.mjs';

const option = name => {
  const at = process.argv.indexOf(name);
  return at > 0 ? resolve(process.argv[at + 1]) : null;
};
const folders = templateFolders();
const library = readTemplates(folders);
checkLibrary(library);
const railways = Object.keys(library.railways).map(name => railwayFrom(name, library));
const content = option('--into') ?? join(root, 'content');
writeContent(content, railways, library.sounds);
writeFileSync(join(content, 'CREDITS.md'), creditsIn(folders));

for (const { line } of railways) {
  const metres = line.nodes.reduce((sum, node) => sum + (node.length ?? 0), 0);
  console.log(
    `${line.spec.name}: ${(metres / 1000).toFixed(2)} km of track, ${line.sections.size} section types, ${line.items.length} items`,
  );
}
