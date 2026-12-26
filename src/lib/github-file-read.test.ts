import assert from 'node:assert/strict';
import test from 'node:test';

import { fetchFileFromGitHub, type GitHubConfig } from './github-utils';

const config: GitHubConfig = { token: 't', owner: 'rad-vrc', repo: 'akyodex', branch: 'main' };

/** Answers like GitHub: JSON has no content above 1 MB, only the raw media type returns the file. */
function mockGitHub(t: { mock: typeof test.mock }, file: string) {
  const body = Buffer.from(file, 'utf-8');
  t.mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => {
    const accept = new Headers(init.headers).get('Accept') ?? '';
    if (accept.includes('raw')) return new Response(body);
    const small = body.length <= 1024 * 1024;
    return Response.json({
      content: small ? body.toString('base64') : '',
      encoding: small ? 'base64' : 'none',
      sha: 'from-json',
    });
  });
}

test('a file over 1 MB is read in full', async (t) => {
  const file = `"ID","Nickname"\n${'"0001","オリジンAkyo"\n'.repeat(60_000)}`;
  assert.ok(Buffer.byteLength(file) > 1024 * 1024);
  mockGitHub(t, file);
  const { content } = await fetchFileFromGitHub('data/akyo-data-ja.csv', config);
  assert.ok(content === file);
});

test('sha is the git blob SHA and the text is not altered', async (t) => {
  mockGitHub(t, 'hello\n');
  // echo hello | git hash-object --stdin
  assert.deepEqual(await fetchFileFromGitHub('a.txt', config), {
    content: 'hello\n',
    sha: 'ce013625030ba8dba906f756967f9e9ca394464a',
  });
  t.mock.restoreAll();
  mockGitHub(t, '\uFEFFID\r\n0001\r\n');
  assert.equal((await fetchFileFromGitHub('a.csv', config)).content, '\uFEFFID\r\n0001\r\n');
});
