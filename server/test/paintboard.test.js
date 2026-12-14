import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { encodePng, decodePngToRgb24 } from '../src/core/png.js';
import {
  BOARD_W, BOARD_H, OP_PAINT, OP_EVENT, OP_RESULT,
  ACK_OK, ACK_INVALID, ACK_BADREQ,
  initPaintboard, shutdownPaintboard, getBoardPng, processPaintBytes,
  issueToken, hasToken, boardPixel, resetPaintboard,
} from '../src/core/paintboard.js';

function tmpDir() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'hywoj-paint-test-'));
  return d;
}

// On Windows a just-closed SQLite/snapshot file handle can linger briefly;
// retry the recursive delete so the test stays deterministic.
function removeDir(d) {
  for (let i = 0; i < 20; i++) {
    try { fs.rmSync(d, { recursive: true, force: true }); return; }
    catch { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25); }
  }
}

test('PNG round-trips RGB24 exactly', () => {
  const w = 31, h = 17;
  const rgb = Buffer.alloc(w * h * 3);
  for (let i = 0; i < w * h; i++) {
    rgb[i * 3] = (i * 7) & 0xff;
    rgb[i * 3 + 1] = (i * 13) & 0xff;
    rgb[i * 3 + 2] = (i * 29) & 0xff;
  }
  const png = encodePng(rgb, w, h);
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  const decoded = decodePngToRgb24(png);
  assert.equal(decoded.width, w);
  assert.equal(decoded.height, h);
  assert.deepEqual(decoded.rgb, rgb);
});

test('PNG compresses a flat board far below raw RGB24 size', () => {
  const raw = Buffer.alloc(BOARD_W * BOARD_H * 3, 0xff); // 3.75 MB white
  const png = encodePng(raw, BOARD_W, BOARD_H);
  assert.equal(raw.length, 3_750_000);
  assert.ok(png.length < 100_000, `expected tiny PNG, got ${png.length} bytes`);
});

test('paint frame validates token, updates pixel and emits 8-byte events', () => {
  const dir = tmpDir();
  try {
    initPaintboard({ dataDir: dir, tokenDbPath: path.join(dir, 'tokens.db'), skipTokenDb: true, logoPath: path.join(dir, 'missing.png') });
    const uid = 42;
    const token = issueToken(uid, '127.0.0.1');
    const tokenBytes = Buffer.from(token, 'hex');
    assert.equal(hasToken(token, uid), true);
    assert.equal(hasToken(token, uid + 1), false);

    function paintFrame(x, y, r, g, b, reqId, tokenBuf = tokenBytes, uidNum = uid) {
      const f = Buffer.alloc(31);
      f[0] = OP_PAINT;
      f.writeUInt16LE(x, 1); f.writeUInt16LE(y, 3);
      f[5] = r; f[6] = g; f[7] = b;
      f[8] = uidNum & 0xff; f[9] = (uidNum >> 8) & 0xff; f[10] = (uidNum >> 16) & 0xff;
      tokenBuf.copy(f, 11);
      f.writeUInt32LE(reqId, 27);
      return f;
    }

    // Valid paint.
    const good = processPaintBytes(paintFrame(100, 50, 255, 0, 128, 7));
    assert.equal(good.acks.length, 1);
    assert.equal(good.acks[0][0], OP_RESULT);
    assert.equal(good.acks[0][5], ACK_OK);
    assert.equal(good.acks[0].readUInt32LE(1), 7);
    assert.equal(good.events.length, 1);
    assert.equal(good.events[0].length, 8);
    assert.equal(good.events[0][0], OP_EVENT);
    assert.equal(good.events[0].readUInt16LE(1), 100);
    assert.equal(good.events[0].readUInt16LE(3), 50);
    assert.deepEqual(boardPixel(100, 50), [255, 0, 128]);

    // Invalid token -> ACK_INVALID, no event, no board change.
    const badToken = Buffer.alloc(16, 0xaa);
    const bad = processPaintBytes(paintFrame(101, 50, 1, 2, 3, 8, badToken));
    assert.equal(bad.acks[0][5], ACK_INVALID);
    assert.equal(bad.events.length, 0);
    assert.deepEqual(boardPixel(101, 50), [255, 255, 255]);

    // Out-of-range coords -> ACK_BADREQ.
    const oob = processPaintBytes(paintFrame(BOARD_W + 5, 0, 1, 2, 3, 9));
    assert.equal(oob.acks[0][5], ACK_BADREQ);
    assert.equal(oob.events.length, 0);

    // Multiple packets in one frame parse back-to-back.
    const multi = processPaintBytes(Buffer.concat([
      paintFrame(10, 10, 1, 1, 1, 11),
      paintFrame(11, 11, 2, 2, 2, 12),
    ]));
    assert.equal(multi.acks.length, 2);
    assert.equal(multi.events.length, 2);
  } finally {
    shutdownPaintboard();
    removeDir(dir);
  }
});

test('getBoardPng returns PNG bytes and honours ETag/304', () => {
  const dir = tmpDir();
  try {
    initPaintboard({ dataDir: dir, tokenDbPath: path.join(dir, 'tokens.db'), skipTokenDb: true, logoPath: path.join(dir, 'missing.png') });
    const first = getBoardPng();
    assert.equal(first.status, 200);
    assert.match(first.etag, /^"rev-\d+"$/);
    assert.equal(first.png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    assert.ok(first.png.length < 100_000);
    const decoded = decodePngToRgb24(first.png);
    assert.equal(decoded.width, BOARD_W);
    assert.equal(decoded.height, BOARD_H);
    const cached = getBoardPng(first.etag);
    assert.equal(cached.status, 304);
    assert.equal(cached.png, undefined);
    const wildcard = getBoardPng('*');
    assert.equal(wildcard.status, 304);
    const stale = getBoardPng('"rev-999999"');
    assert.equal(stale.status, 200);
  } finally {
    shutdownPaintboard();
    removeDir(dir);
  }
});

test('snapshot survives a restart and preserves painted pixels', () => {
  const dir = tmpDir();
  try {
    const tokenPath = path.join(dir, 'tokens.db');
    initPaintboard({ dataDir: dir, tokenDbPath: tokenPath, skipTokenDb: true, logoPath: path.join(dir, 'missing.png') });
    const token = issueToken(7, '127.0.0.1');
    const tb = Buffer.from(token, 'hex');
    const f = Buffer.alloc(31);
    f[0] = OP_PAINT; f.writeUInt16LE(222, 1); f.writeUInt16LE(333, 3);
    f[5] = 12; f[6] = 34; f[7] = 56;
    f[8] = 7; f[9] = 0; f[10] = 0;
    tb.copy(f, 11); f.writeUInt32LE(1, 27);
    processPaintBytes(f);
    assert.deepEqual(boardPixel(222, 333), [12, 34, 56]);
    shutdownPaintboard(); // writes final snapshot

    initPaintboard({ dataDir: dir, tokenDbPath: tokenPath, skipTokenDb: true, logoPath: path.join(dir, 'missing.png') });
    assert.deepEqual(boardPixel(222, 333), [12, 34, 56], 'painted pixel restored from snapshot');
    shutdownPaintboard();
  } finally {
    removeDir(dir);
  }
});
