// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Moves the branch `release` to a commit that has been released. Cloudflare builds the public site from that branch, so players get a release and not
// every change. To go back to an earlier release, give its commit.
//
//   GITHUB_TOKEN=... REPOSITORY=owner/name node scripts/publish-release.mjs <commit>

const { GITHUB_TOKEN, REPOSITORY, GITHUB_API_URL = 'https://api.github.com' } = process.env;
const BRANCH = 'release';
const [commit] = process.argv.slice(2);

if (!GITHUB_TOKEN || !REPOSITORY || !/^[0-9a-f]{40,64}$/.test(commit ?? '')) {
  console.error('It needs GITHUB_TOKEN, REPOSITORY and the full name of a commit');
  process.exit(1);
}

async function ask(method, path, body) {
  const reply = await fetch(`${GITHUB_API_URL}/repos/${REPOSITORY}/${path}`, {
    method,
    headers: { authorization: `Bearer ${GITHUB_TOKEN}`, accept: 'application/vnd.github+json' },
    body: body && JSON.stringify(body),
  });
  if (!reply.ok && reply.status !== 404) {
    throw new Error(`${method} ${path}: ${reply.status} ${await reply.text()}`);
  }
  return reply.ok;
}

const isThere = await ask('GET', `git/ref/heads/${BRANCH}`);
const isMoved = isThere
  ? await ask('PATCH', `git/refs/heads/${BRANCH}`, { sha: commit, force: true })
  : await ask('POST', 'git/refs', { ref: `refs/heads/${BRANCH}`, sha: commit });
if (!isMoved) {
  throw new Error(`The branch ${BRANCH} could not be moved to ${commit}`);
}
console.log(`${BRANCH} is at ${commit}. Cloudflare builds the site from it.`);
