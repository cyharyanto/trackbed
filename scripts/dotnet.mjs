// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Finds the .NET SDK: the one that scripts/install-dotnet.mjs put into .dotnet/, or else the one of the computer.

import { existsSync } from 'node:fs';
import { delimiter, join } from 'node:path';

const program = process.platform === 'win32' ? 'dotnet.exe' : 'dotnet';

export const ownFolder = root => join(root, '.dotnet');

/** The command to run, and the environment to run it in. */
export function dotnet(root) {
  const env = { ...process.env, DOTNET_CLI_TELEMETRY_OPTOUT: '1', DOTNET_NOLOGO: '1' };
  if (process.platform === 'linux') {
    // Without it .NET stops on a bare machine, which lacks the library with the customs of each language (ICU). A build needs none of them.
    env.DOTNET_SYSTEM_GLOBALIZATION_INVARIANT ??= '1';
  }
  const folder = ownFolder(root);
  const own = join(folder, program);
  if (!existsSync(own)) {
    return { command: 'dotnet', env };
  }
  const path = Object.keys(env).find(name => name.toUpperCase() === 'PATH') ?? 'PATH';
  return {
    command: own,
    env: { ...env, DOTNET_ROOT: folder, [path]: `${folder}${delimiter}${env[path] ?? ''}` },
  };
}
