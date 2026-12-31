// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Whether the title of a pull request says what kind of change it is, in the way of https://www.conventionalcommits.org. The title becomes the commit
// on main. The next version and its notes are made from it, so a title without a kind would be left out of both.
//
//   node scripts/check-title.mjs "feat: rice fields beside the line"
//   node scripts/check-title.mjs --prove     # shows that it refuses what it should

const KINDS = {
  feat: 'something new for players or builders: the middle number goes up',
  fix: 'a repair: the last number goes up',
  perf: 'the same, but faster: the last number goes up',
  docs: 'guides and other texts',
  refactor: 'the same program, written better',
  test: 'tests',
  build: 'how the site is built',
  ci: 'what runs on GitHub',
  chore: 'anything else that nobody notices',
  revert: 'takes back an earlier change',
};
const LONGEST = 100; // characters. GitHub cuts longer ones in its lists
const FORM = /^(\w+)(\([\w ./-]+\))?(!)?: (\S.*)$/;

/** What is wrong with a title, or nothing. */
export function titleFault(title) {
  const [, kind, , , words] = FORM.exec(title) ?? [];
  if (!kind) {
    return 'it needs the form "kind: what people gain", such as "fix: grass comes before the train"';
  }
  if (!Object.hasOwn(KINDS, kind)) {
    return `there is no kind "${kind}"`;
  }
  if (words.endsWith('.')) {
    return 'it ends with a full stop';
  }
  return title.length > LONGEST
    ? `it has ${title.length} characters, and ${LONGEST} are the most`
    : null;
}

function prove() {
  const examples = [
    ['feat: rice fields beside the line', true],
    ['feat(land): real villages', true],
    ['feat!: saved drives have a new form', true],
    ['chore(main): release 0.1.0', true],
    ['Give the line its villages', false],
    ['feature: rice', false],
    ['constructor: rice', false],
    ['feat:rice', false],
    ['feat: ', false],
    ['fix: the grass.', false],
    [`fix: ${'long '.repeat(30)}`.trim(), false],
  ];
  return examples.filter(([title, right]) => {
    const isRight = (titleFault(title) === null) === right;
    console.log(
      `${isRight ? 'ok  ' : 'FAIL'} ${right ? 'takes' : 'refuses'} "${title.slice(0, 60)}"`,
    );
    return !isRight;
  }).length;
}

const [asked] = process.argv.slice(2);
if (asked === '--prove') {
  process.exitCode = prove() ? 1 : 0;
} else if (asked !== undefined) {
  const fault = titleFault(asked);
  if (fault) {
    console.error(`The title "${asked}" cannot be used: ${fault}.\nThe kinds are:`);
    Object.entries(KINDS).forEach(([kind, meaning]) => console.error(`  ${kind}: ${meaning}`));
    process.exitCode = 1;
  }
} else {
  console.error('Give a title, or --prove');
  process.exitCode = 1;
}
