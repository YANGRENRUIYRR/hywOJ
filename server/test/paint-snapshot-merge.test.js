import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeSnapshot } from '../../web/src/paintSnapshot.js';

// Tiny 2x2 board helper: build RGB24 dest, RGBA snapshot, and a stamp array.
function board() {
  return {
    dst: new Uint8Array(12),
    // Snapshot paints every pixel (10, 20, 30).
    rgba: new Uint8Array([
      10, 20, 30, 255, 10, 20, 30, 255,
      10, 20, 30, 255, 10, 20, 30, 255,
    ]),
    stamps: new Uint32Array(4),
  };
}

test('snapshot with no newer strokes overwrites every pixel', () => {
  const b = board();
  mergeSnapshot(b.dst, b.rgba, b.stamps, 0);
  for (let i = 0; i < b.dst.length; i += 3) {
    assert.deepEqual([...b.dst.slice(i, i + 3)], [10, 20, 30]);
  }
});

test('stroke echoed after the snapshot was requested is not rolled back', () => {
  const b = board();
  // Simulate a local stroke on pixel 2 applied before decode finished: it is
  // green (1, 2, 3) and stamped with generation 1, while the snapshot (taken
  // before that stroke) still shows the old color for that pixel.
  b.dst.set([1, 2, 3], 6);
  b.stamps[2] = 1;
  const cutoff = 0; // snapshot requested before the stroke
  mergeSnapshot(b.dst, b.rgba, b.stamps, cutoff);
  assert.deepEqual([...b.dst.slice(6, 9)], [1, 2, 3], 'newer stroke must survive');
  assert.deepEqual([...b.dst.slice(0, 3)], [10, 20, 30], 'other pixels updated');
});

test('stroke predating the snapshot is overwritten by authoritative server color', () => {
  const b = board();
  b.dst.set([1, 2, 3], 6);
  b.stamps[2] = 4;
  const cutoff = 4; // snapshot requested after the stroke, so PNG already has it
  mergeSnapshot(b.dst, b.rgba, b.stamps, cutoff);
  assert.deepEqual([...b.dst.slice(6, 9)], [10, 20, 30]);
});

test('equal stamp to cutoff is overwritten (snapshot is at least as new)', () => {
  const b = board();
  b.dst.set([1, 2, 3], 3);
  b.stamps[1] = 7;
  mergeSnapshot(b.dst, b.rgba, b.stamps, 7);
  assert.deepEqual([...b.dst.slice(3, 6)], [10, 20, 30]);
});
