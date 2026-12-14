// Merge a decoded RGBA board snapshot into the RGB24 working buffer.
//
// The snapshot PNG is generated on the server at request time, but decoding it
// in the browser is asynchronous. A stroke echoed over the websocket while the
// decode is in flight is newer than the PNG (the PNG predates it). Each such
// stroke stamps its pixel with a generation > the snapshot's cutoff, so those
// pixels are skipped here to avoid rolling them back to their previous color.
//
// `dst`     RGB24 board buffer, length = width * height * 3.
// `rgba`    decoded snapshot, length = width * height * 4.
// `stamps`  per-pixel generation of the last echoed stroke (0 = never).
// `cutoff`  generation captured at the moment the snapshot was requested.
export function mergeSnapshot(dst, rgba, stamps, cutoff) {
  for (let i = 0, j = 0, p = 0; i < dst.length; i += 3, j += 4, p++) {
    if (stamps[p] > cutoff) continue;
    dst[i] = rgba[j];
    dst[i + 1] = rgba[j + 1];
    dst[i + 2] = rgba[j + 2];
  }
}
