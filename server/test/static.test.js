import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { resolveStaticPath, withinStaticRoots } from '../src/static.js';

// The static handler used to join a percent-decoded request path straight into
// path.join(WEB_DIST, ...) and only check that the result existed. Something like
// /assets/..%2f..%2f..%2fdata%2foj.db survived URL normalization, decoded to
// ../../../data/oj.db and served the production database. These tests pin down
// that every candidate is now confined to the static roots.

let tmp;
let roots;

test.before(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hywoj-static-'));
  const web = path.join(tmp, 'web');
  const stat = path.join(tmp, 'static');
  const files = [
    'web/assets/app.js',
    'web/index.html',
    'web/static/local.css',
    'static/app.css',
    'static/katex/katex.min.css',
    'data/oj.db',
    'server/package.json',
  ];
  for (const rel of files) {
    const p = path.join(tmp, rel);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, 'fixture');
  }
  roots = [web, stat];
});

test.after(() => {
  fs.rmSync(tmp, { recursive: true, force: true });
});

test('serves files from the SPA bundle', () => {
  assert.equal(resolveStaticPath('/assets/app.js', roots), path.join(roots[0], 'assets', 'app.js'));
});

test('falls back to the static directory', () => {
  assert.equal(resolveStaticPath('/static/app.css', roots), path.join(roots[1], 'app.css'));
  assert.equal(resolveStaticPath('/katex/katex.min.css', roots), path.join(roots[1], 'katex', 'katex.min.css'));
});

test('prefers the built bundle over the static directory', () => {
  assert.equal(resolveStaticPath('/static/local.css', roots), path.join(roots[0], 'static', 'local.css'));
});

test('returns null for a missing file', () => {
  assert.equal(resolveStaticPath('/assets/missing.js', roots), null);
});

test('blocks traversal into data/ and the repository', () => {
  assert.equal(resolveStaticPath('/assets/../../../data/oj.db', roots), null);
  assert.equal(resolveStaticPath('/assets/../../../server/package.json', roots), null);
  assert.equal(resolveStaticPath('/static/../data/oj.db', roots), null);
  assert.equal(resolveStaticPath('/katex/../../data/oj.db', roots), null);
});

test('blocks traversal that decodes to an absolute path', () => {
  assert.equal(resolveStaticPath('/assets/..\\..\\..\\data\\oj.db', roots), null);
});

test('accepts only paths inside a root, not a sibling with the same prefix', () => {
  assert.equal(withinStaticRoots(path.join(roots[0], 'assets', 'app.js'), roots), true);
  assert.equal(withinStaticRoots(roots[0], roots), true);
  assert.equal(withinStaticRoots(roots[0] + '2/assets/app.js', roots), false);
  assert.equal(withinStaticRoots(path.join(tmp, 'data', 'oj.db'), roots), false);
});
