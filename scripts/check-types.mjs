// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Checks the types of the files that tsconfig.json lists, and the two things that TypeScript cannot see there: whether the names in types/engine.ts are
// those of the C# source, and whether the content files say what types/content.ts says. docs/design/10-types.md explains why.
//
//   node scripts/check-types.mjs [--template folder]
//
// --template looks at the railways and landscapes of another folder as well.

// @ts-check

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ts from 'typescript';
import { inFull, plain } from '../web/likes.js';

/** @typedef {Record<string, string>} Texts texts by path from the root, to be read in place of the files */

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const FOLDERS = ['template', 'drafts'];
const PROGRAM = '.content.ts'; // the ending of a content file that was written as a program
/** @param {string} path */
const slashes = path => path.replaceAll('\\', '/');
/** @param {string} path */
const named = path => slashes(relative(root, path));

// --- the content ---

/**
 * A description without the words that explain it to people. They may stand anywhere, so the types leave them out.
 * @param {unknown} thing
 * @returns {unknown}
 */
function withoutWords(thing) {
  if (Array.isArray(thing)) {
    return thing.map(withoutWords);
  }
  if (!plain(thing)) {
    return thing;
  }
  const kept = Object.entries(thing).filter(
    ([name, value]) => name !== 'about' || typeof value !== 'string',
  );
  return Object.fromEntries(kept.map(([name, value]) => [name, withoutWords(value)]));
}

/**
 * The files of one kind in a folder of content, by path.
 * @param {string} folder
 * @param {string} kind
 * @param {Texts} changed
 */
function filesOf(folder, kind, changed) {
  const place = join(folder, kind);
  const names = existsSync(place) ? readdirSync(place).filter(name => name.endsWith('.json')) : [];
  return names.map(name => {
    const path = named(join(place, name));
    const text = changed[path] ?? readFileSync(join(place, name), 'utf8');
    return { path, name: basename(name, '.json'), text };
  });
}

/**
 * Railways and landscapes, each written as a small program that TypeScript can check: a value beside the type that it should have. A landscape that is
 * `like` another one is checked in full, because only then has it all its words.
 * @param {string[]} folders
 * @param {Texts} changed
 * @returns {Texts}
 */
function contentAsPrograms(folders, changed) {
  /** @type {Texts} */
  const programs = {};
  /**
   * @param {string} path
   * @param {string} type
   * @param {unknown} value
   */
  const add = (path, type, value) => {
    const text = JSON.stringify(value, null, 2);
    programs[`${path}${PROGRAM}`] =
      `import type { ${type} } from '${slashes(join(root, 'types/content.ts'))}';\nexport const it: ${type} = ${text};\n`;
  };
  const climateFiles = folders.flatMap(folder => filesOf(folder, 'climates', changed));
  const climates = Object.fromEntries(
    climateFiles.map(({ name, text }) => [name, JSON.parse(text)]),
  );
  for (const { path, name } of climateFiles) {
    add(path, 'Climate', withoutWords(inFull(name, climates, 'climate')));
  }
  for (const { path, text } of folders.flatMap(folder => filesOf(folder, 'railways', changed))) {
    const railway = JSON.parse(text);
    // `about` of the railway itself is no comment: the first screen shows it.
    add(path, 'RailwayFile', { ...railway, climate: withoutWords(railway.climate) });
    if (plain(railway.climate)) {
      const whole = inFull(railway.climate, climates, 'climate');
      add(`${path}, its climate`, 'Climate', withoutWords(whole));
    }
  }
  return programs;
}

// --- the names in C# ---

/**
 * The words that a type has in types/engine.ts.
 * @param {ts.Program} program
 * @param {string} name
 */
function wordsOf(program, name) {
  const file = program.getSourceFile(slashes(join(root, 'types/engine.ts')));
  const found = file?.statements.find(
    one => ts.isInterfaceDeclaration(one) && one.name.text === name,
  );
  const members = found && ts.isInterfaceDeclaration(found) ? found.members : [];
  return members.map(({ name: word }) => (word && ts.isIdentifier(word) ? word.text : '?'));
}

/** Where the C# source lists names, and the type that has to have the same ones. */
const NAMES_IN_CSHARP = [
  {
    type: 'StateNumbers',
    file: 'src/Engine/StateReport.cs',
    list: / trainNumbers =\s*\{([\s\S]*?)\n\s*\};/,
    each: /\("(\w+)", now =>/g,
  },
  {
    type: 'VehicleNumbers',
    file: 'src/Engine/StateReport.cs',
    list: /string\[\] VehicleFields =\s*\{([^}]*)\}/,
    each: /"(\w+)"/g,
  },
  {
    type: 'Commands',
    file: 'src/Engine/DriverCommands.cs',
    list: /public bool Command\(([\s\S]*?)default:\s*return false/,
    each: /case "(\w+)"/g,
  },
  {
    type: 'Bridge',
    file: 'src/Hosts/Browser/Program.cs',
    list: /([\s\S]*)/,
    each: /\[JSExport\]\s*public static [\w[\]]+ (\w+)\(/g,
  },
];

/**
 * What the page and the engine call by different names.
 * @param {ts.Program} program
 * @param {Texts} changed
 */
function nameFaults(program, changed) {
  return NAMES_IN_CSHARP.flatMap(({ type, file, list, each }) => {
    const text = changed[file] ?? readFileSync(join(root, file), 'utf8');
    const theirs = [...(list.exec(text)?.[1] ?? '').matchAll(each)].map(([, name]) => name);
    const ours = wordsOf(program, type);
    if (!theirs.length) {
      return [`${file}: the names for ${type} were not found. Correct the search in this script`];
    }
    return [
      ...theirs
        .filter(name => !ours.includes(name))
        .map(name => `${file}: ${name} is missing in ${type} of types/engine.ts`),
      ...ours
        .filter(name => !theirs.includes(name))
        .map(name => `types/engine.ts: ${type} has ${name}, which ${file} does not have`),
    ];
  });
}

// --- all of it ---

// Among the comments at the top, where TypeScript looks for it.
const CHECKED = /^(?:(?:\/\/[^\n]*)?\r?\n)*\/\/ @ts-check\r?\n/;

/**
 * A file that says "// @ts-check" stays in the list, and a file in the list says it.
 * @param {string[]} listed
 * @param {Texts} changed
 */
function listFaults(listed, changed) {
  const isChecked = (/** @type {string} */ path) =>
    CHECKED.test(changed[path] ?? readFileSync(join(root, path), 'utf8'));
  const programs = ['web', 'tools', 'scripts', 'tests'].flatMap(folder =>
    readdirSync(join(root, folder), { recursive: true, encoding: 'utf8' })
      .map(path => `${folder}/${slashes(path)}`)
      .filter(path => /\.m?js$/.test(path) && !/\/(vendor|assets|assets-high)\//.test(path)),
  );
  return [
    ...programs
      .filter(path => !listed.includes(path) && isChecked(path))
      .map(path => `${path}: it says "// @ts-check" and is missing in tsconfig.json`),
    ...listed
      .filter(path => /\.m?js$/.test(path) && !isChecked(path))
      .map(path => `${path}: tsconfig.json lists it, and it does not say "// @ts-check"`),
  ];
}

/** @param {ts.Diagnostic} fault */
function sentence({ file, start = 0, messageText }) {
  const text = ts.flattenDiagnosticMessageText(messageText, '\n');
  if (!file) {
    return text;
  }
  const { line } = file.getLineAndCharacterOfPosition(start);
  const path = named(file.fileName);
  if (!path.endsWith(PROGRAM)) {
    return `${path}:${line + 1}: ${text}`;
  }
  // A content file has other lines than the program made from it, so the line itself is shown. The last sentence is the one that names the cause.
  const words = file.text.split('\n')[line].trim();
  return `${path.slice(0, -PROGRAM.length)}, at ${words}: ${text.split('\n').at(-1)?.trim()}`;
}

/** @type {Map<string, ts.SourceFile | undefined>} files that stay the same, read once also when this is asked several times */
const known = new Map();

/**
 * The faults found, as sentences.
 * @param {object} [what]
 * @param {string[]} [what.folders] of content
 * @param {Texts} [what.changed]
 */
export function typeFaults({ folders = FOLDERS.map(name => join(root, name)), changed = {} } = {}) {
  const config = join(root, 'tsconfig.json');
  const { config: settings, error } = ts.readConfigFile(config, ts.sys.readFile);
  if (error) {
    return [sentence(error)];
  }
  const { options, fileNames } = ts.parseJsonConfigFileContent(settings, ts.sys, root);
  const texts = { ...changed, ...contentAsPrograms(folders, changed) };
  const host = ts.createCompilerHost(options);
  const { fileExists, readFile, getSourceFile } = host;
  host.fileExists = path => named(path) in texts || fileExists(path);
  host.readFile = path => texts[named(path)] ?? readFile(path);
  host.getSourceFile = (path, ...how) => {
    if (named(path) in texts) {
      return getSourceFile(path, ...how);
    }
    if (!known.has(path)) {
      known.set(path, getSourceFile(path, ...how));
    }
    return known.get(path);
  };
  const added = Object.keys(texts)
    .filter(path => /\.(ts|js|mjs)$/.test(path))
    .map(path => slashes(join(root, path)));
  const program = ts.createProgram(
    [...new Set([...fileNames.map(slashes), ...added])],
    options,
    host,
  );
  return [
    ...ts.getPreEmitDiagnostics(program).map(sentence),
    ...nameFaults(program, changed),
    ...listFaults(fileNames.map(named), changed),
  ];
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const at = process.argv.indexOf('--template');
  const folders = FOLDERS.map(name => join(root, name));
  const faults = typeFaults({
    folders: at > 0 ? [...folders, resolve(process.argv[at + 1])] : folders,
  });
  faults.forEach(fault => console.error(fault));
  console.log(faults.length ? `${faults.length} faults` : 'All checked files keep to their types.');
  process.exitCode = faults.length ? 1 : 0;
}
