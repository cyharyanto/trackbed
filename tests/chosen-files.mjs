// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The default railways in the place of a folder that a person brings. Files are pairs of a path and its content in base64, so that they can be handed to a page.

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { root } from '../tools/lib/engine.mjs';

const content = join(root, 'dist', 'content');

/** `generated`: with what our own tools add for drawing. Without it the folder is like one that was made for Open Rails, and has no shapes. */
export const ownFiles = ({ generated = false } = {}) =>
  [...(generated ? ['index.json'] : []), ...readdirSync(content, { recursive: true })]
    .map(name => name.replaceAll('\\', '/'))
    .filter((name, i) => (generated && i === 0) || /^(routes|trains|global)\//i.test(name))
    .filter(name => generated || !/trackbed-[^/]*\.json$/.test(name))
    .filter(name => statSync(join(content, name)).isFile())
    .map(name => [name, readFileSync(join(content, name)).toString('base64')]);

/** Lets every vehicle name a sound file. */
export const nameSound = (files, sound) =>
  files.map(([name, data]) => {
    if (!/\.(wag|eng)$/i.test(name)) {
      return [name, data];
    }
    const text = Buffer.from(data, 'base64').toString('utf16le');
    const added = text.replace(/(\n\s*Type \( )/, `\n\tSound ( "${sound}" )$1`);
    return [name, Buffer.from(added, 'utf16le').toString('base64')];
  });

/** Opens such files as if a person had chosen their folder. Runs in the page. */
export async function openOwn(files) {
  const list = files.map(([path, base64]) => {
    const bytes = Uint8Array.from(atob(base64), letter => letter.charCodeAt(0));
    return [`chosen/${path}`, new File([bytes], path.split('/').pop())];
  });
  await trackbed.openFolder(list);
}
