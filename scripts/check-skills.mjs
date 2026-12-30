// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Checks that agents can use what is written for them:
//   - each skill follows https://agentskills.io/specification
//   - the repository is a recipe as https://pi.recipes describes it
//   - the examples in the skills can be built
//   - each skill is complete in itself, and is found by the tools that look in .claude/ and .agents/
//
// The first two are judged by the official tools. Python has the one, and Node.js 26 needs the other:
//
//   pip install skills-ref==0.1.1
//   npm install --global --ignore-scripts @introspection-ai/cli@0.117.0
//
// Without them these two are left out here, and fail in continuous integration: a check that did not run must not look like one that passed.

import { execFileSync, spawnSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const skills = readdirSync(join(root, 'skills'));
const RECIPE = ['package.json', 'AGENTS.md', 'CLAUDE.md', 'agents', 'skills'];
const LONGEST_SKILL = 500; // lines, as the specification advises
const faults = [];

/** Runs an official tool. A tool that is not there is a fault only where all of them must be. */
function judge(what, command, args) {
  const { status, error, stdout, stderr } = spawnSync(command, args, {
    encoding: 'utf8',
    shell: process.platform === 'win32', // there the tools are scripts, which need one
  });
  const isMissing =
    error?.code === 'ENOENT' ||
    (process.platform === 'win32' && status === 1 && /not recognized/.test(stderr));
  if (isMissing) {
    if (process.env.CI) {
      faults.push(`${what} was not checked: ${command} is not installed`);
    }
    console.log(`skip ${what}: ${command} is not installed`);
  } else if (status !== 0) {
    faults.push(`${what}: ${stdout}${stderr}`);
  } else {
    console.log(`ok   ${what}`);
  }
}

/** Someone may take only the folder of the skill, so every page that it links to must lie inside. */
function checkLinks(folder) {
  const pages = readdirSync(folder, { recursive: true }).filter(name => name.endsWith('.md'));
  for (const page of pages) {
    const text = readFileSync(join(folder, page), 'utf8');
    for (const [, link] of text.matchAll(/\]\(([^)#\s]+)[^)]*\)/g)) {
      if (/^https?:/.test(link)) {
        continue;
      }
      const target = resolve(folder, dirname(page), link);
      if (relative(folder, target).startsWith('..') || !existsSync(target)) {
        faults.push(`${page} links to ${link}, which is not in the skill`);
      }
    }
  }
}

/** Git keeps a link as its target. Windows may write it as a plain file, so Git is asked and not the disk. */
function checkFound(skill) {
  for (const place of ['.claude', '.agents']) {
    const link = `${place}/skills/${skill}`;
    const entry = execFileSync('git', ['ls-files', '--stage', link], {
      cwd: root,
      encoding: 'utf8',
    });
    const isLink = entry.startsWith('120000');
    const target =
      isLink &&
      execFileSync('git', ['cat-file', 'blob', entry.split(/\s/)[1]], {
        cwd: root,
        encoding: 'utf8',
      });
    if (target !== `../../skills/${skill}`) {
      faults.push(`${link} is not a link to skills/${skill}`);
    }
  }
}

function checkSkill(skill) {
  const folder = join(root, 'skills', skill);
  if (readFileSync(join(folder, 'SKILL.md'), 'utf8').split('\n').length > LONGEST_SKILL) {
    faults.push(
      `skills/${skill}/SKILL.md is longer than ${LONGEST_SKILL} lines. Move details to references/`,
    );
  }
  checkLinks(folder);
  checkFound(skill);
  judge(`skill ${skill}`, 'agentskills', ['validate', folder]);
}

/** An example that does not work teaches a mistake. Those in JSON that have a track are whole railways, so they are built. */
function checkExamples() {
  const file = join(root, 'skills/build-railway/references/for-trackbed.md');
  const page = existsSync(file) ? readFileSync(file, 'utf8') : '';
  const examples = [...page.matchAll(/```json\n(.*?)```/gs)].map(([, text]) => text);
  const railways = examples.filter(text => JSON.parse(text).track);
  if (!railways.length) {
    faults.push('for-trackbed.md has no example of a railway');
    return;
  }
  const work = mkdtempSync(join(tmpdir(), 'trackbed-example-'));
  try {
    mkdirSync(join(work, 'template', 'railways'), { recursive: true });
    railways.forEach((text, i) =>
      writeFileSync(join(work, 'template', 'railways', `example-${i}.json`), text),
    );
    const build = [join(root, 'tools/make-railways.mjs'), '--template', join(work, 'template')];
    execFileSync(process.execPath, [...build, '--into', join(work, 'content')], { stdio: 'pipe' });
    console.log('ok   the example railway is built');
  } catch (error) {
    faults.push(`the example railway: ${/^Error: .*/m.exec(error.stderr)?.[0] ?? error.message}`);
  } finally {
    rmSync(work, { recursive: true });
  }
}

/** The checker wants a manifest that says where a recipe is deployed. This one is not, so a copy gets one for the moment. */
function checkRecipe() {
  const work = mkdtempSync(join(tmpdir(), 'trackbed-recipe-'));
  try {
    mkdirSync(join(work, '.introspection'));
    writeFileSync(
      join(work, '.introspection', 'check.yaml'),
      'name: trackbed\npath: recipe\ndescription: Check only\n',
    );
    for (const part of RECIPE) {
      cpSync(join(root, part), join(work, 'recipe', part), { recursive: true });
    }
    judge('recipe', 'introspection', ['check', '--non-interactive', '--work-dir', work]);
  } finally {
    rmSync(work, { recursive: true });
  }
}

skills.forEach(checkSkill);
checkExamples();
checkRecipe();
faults.forEach(fault => console.error(`FAULT ${fault}`));
console.log(faults.length ? `${faults.length} faults` : 'Agents can use what is written for them.');
process.exitCode = faults.length ? 1 : 0;
