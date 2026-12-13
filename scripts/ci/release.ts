import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const stableVersion = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

export function releaseNotes(version: string, changelog: string, readme: string) {
  if (!stableVersion.test(version)) throw new Error('Expected a stable major.minor.patch version');
  const tag = 'v' + version;
  if (!readme.includes('/badge/game-' + tag + '-')) throw new Error('Update the README game badge to ' + tag);
  const [, latest] = changelog.split(/^## /m);
  const heading = '[' + version + '] - ';
  if (!latest?.startsWith(heading)) throw new Error('Add ' + tag + ' at the top of CHANGELOG.md');
  const notes = latest.slice(latest.indexOf('\n') + 1).trim();
  if (!notes || !latest.includes('\n')) throw new Error('Missing release notes for ' + tag);
  return { tag, notes };
}

function github(args: string[], input?: string) {
  return execFileSync('gh', args, { encoding: 'utf8', input }).trim();
}

export function publishRelease({ tag, notes }: ReturnType<typeof releaseNotes>, sha: string, gh = github) {
  if (!/^[a-f0-9]{40}$/.test(sha)) throw new Error('Expected the deployed commit SHA');
  const latest = gh(['release', 'view', '--json', 'tagName', '--jq', '.tagName']);
  if (!latest.startsWith('v') || !stableVersion.test(latest.slice(1)))
    throw new Error('Unexpected latest release ' + latest);
  // A retry or a deployment of an older version must never replace a published release.
  if (Bun.semver.order(tag.slice(1), latest.slice(1)) <= 0) return 'No release needed for ' + tag;

  // GitHub ignores --target for an existing tag. Never adopt a tag from another commit.
  const refs = JSON.parse(gh(['api', 'repos/{owner}/{repo}/git/matching-refs/tags/' + tag])) as {
    ref: string;
    object: { sha: string };
  }[];
  const existing = refs.find((entry) => entry.ref === 'refs/tags/' + tag);
  if (existing && existing.object.sha !== sha) throw new Error(tag + ' already exists at a different Git object');
  return gh(['release', 'create', tag, '--target', sha, '--title', tag, '--notes-file', '-', '--latest'], notes);
}

if (import.meta.main) {
  const read = (file: string) => readFileSync(file, 'utf8');
  const release = releaseNotes(JSON.parse(read('package.json')).version, read('CHANGELOG.md'), read('README.md'));
  if (process.argv[2] === '--publish') {
    if (process.env.GITHUB_EVENT_NAME !== 'push' || process.env.GITHUB_REF !== 'refs/heads/main')
      throw new Error('Publishing requires a push to main');
    console.log(publishRelease(release, process.env.GITHUB_SHA ?? ''));
  } else {
    console.log(release.tag + '\n\n' + release.notes);
  }
}
