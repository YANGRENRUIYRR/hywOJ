import test from 'node:test';
import assert from 'node:assert/strict';
import { bwrapArgs } from '../src/sandbox.js';

// bwrap parses --size with strtoull-style byte parsing: a suffix such as "16m"
// makes it die with "--size takes a non-zero number of bytes".
test('tmpfs --size values are plain positive byte counts', () => {
  for (const writable of [false, true]) {
    const args = bwrapArgs('/tmp/hywOJ-job', writable, 'job-token');
    const sizes = [];
    for (let i = 0; i < args.length - 2; i++) {
      if (args[i] !== '--size') continue;
      const value = args[i + 1];
      assert.match(value, /^[1-9][0-9]*$/, `--size must be a plain byte count, got ${value}`);
      assert.ok(Number(value) > 0, '--size must be non-zero');
      assert.equal(args[i + 2], '--tmpfs', '--size must be followed by --tmpfs');
      sizes.push(value);
    }
    assert.equal(sizes.length, 2, 'expected two size-limited tmpfs mounts');
    assert.deepEqual(sizes, [String(16 * 1024 * 1024), String(256 * 1024 * 1024)]);
  }
});
