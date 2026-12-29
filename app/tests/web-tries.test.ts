// Many strangers trying one name at a web address: it slows them down, and leaves alone somebody who signed in from their own place before.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { People } from '../server/people.ts';

test('a name tried from everywhere stays open to its owner where they were before', async () => {
  const jobs = mkdtempSync(join(tmpdir(), 'tile-tries-')), people = new People(jobs, { web: true }), home = '198.51.100.9', word = 'four white tiles';
  try {
    await people.start('Sam', word, people.code(), home); await people.signIn('Sam', word, home); assert.ok(!readFileSync(join(jobs, '_people', 'people.json'), 'utf8').includes(home), 'addresses are kept as hashes');
    for (let i = 0; i < 100; i++) await assert.rejects(people.signIn('Sam', 'wrong wrong', `192.0.2.${i >> 2}`), /do not go together/);
    await assert.rejects(people.signIn('Sam', word, '203.0.113.1'), /Too many wrong tries/, 'from a new place');
    assert.ok(await new People(jobs, { web: true }).signIn('Sam', word, home)); assert.ok(await people.signIn('Sam', word, home), 'from the place of before');
  } finally { rmSync(jobs, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); }
});
