import { expect, test } from 'bun:test';
import { publishRelease, releaseNotes } from '../scripts/ci/release';

const sha = 'a'.repeat(40);
const readme = '![Game](https://img.shields.io/badge/game-v5.1.0-38bdb7)';
const changelog =
  '# History\n\n## [5.1.0] - 2026-12-13\n\n### Update\n\n- Flight fixes\n\n## [5.0.0] - 2026-12-12\n\n- Older notes';
const release = releaseNotes('5.1.0', changelog, readme);

test('the release heading, notes and game badge must agree with the manifest', () => {
  expect(() => releaseNotes('5.1.0', changelog.replace('5.1.0', '5.1.1'), readme)).toThrow('CHANGELOG');
  expect(() => releaseNotes('5.1.0', changelog, '')).toThrow('badge');
  expect(() => releaseNotes('5.1.0', '## [5.1.0] - 2026-12-13\n', readme)).toThrow('Missing');
});

test('publish just the current notes at the deployed commit', () => {
  const result = publishRelease(release, sha, (args, input) => {
    if (args[1] === 'view') return 'v5.0.0';
    if (args[0] === 'api') return '[]';
    expect(args).toEqual([
      'release',
      'create',
      'v5.1.0',
      '--target',
      sha,
      '--title',
      'v5.1.0',
      '--notes-file',
      '-',
      '--latest',
    ]);
    expect(input).toBe('### Update\n\n- Flight fixes');
    return 'published';
  });
  expect(result).toBe('published');
});

test('deploy retries and rollbacks cannot republish or overwrite a conflicting tag', () => {
  for (const latest of ['v5.1.0', 'v5.10.0']) {
    publishRelease(release, sha, (args) => {
      expect(args[1]).toBe('view');
      return latest;
    });
  }
  expect(() =>
    publishRelease(release, sha, (args) =>
      args[1] === 'view' ? 'v5.0.0' : JSON.stringify([{ ref: 'refs/tags/v5.1.0', object: { sha: 'b'.repeat(40) } }])
    )
  ).toThrow('already exists');
});
