// Pre-compress built SPA assets so the server can ship Brotli/gzip bytes
// without doing CPU-heavy compression on the first request.
import { readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompress, gzip, constants } from 'node:zlib';
import { promisify } from 'node:util';

const brotli = promisify(brotliCompress);
const gzipAsync = promisify(gzip);
const DIST = fileURLToPath(new URL('../dist/', import.meta.url));
const EXTS = new Set(['.js', '.mjs', '.css', '.html', '.json', '.svg', '.txt', '.map', '.xml']);

async function walk(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...await walk(path));
    else out.push(path);
  }
  return out;
}

let saved = 0;
const files = await walk(DIST);
for (const file of files) {
  if (!EXTS.has(extname(file).toLowerCase())) continue;
  const info = await stat(file);
  if (info.size < 1024) continue;
  const source = await readFile(file);
  const [br, gz] = await Promise.all([
    brotli(source, {
      params: {
        [constants.BROTLI_PARAM_QUALITY]: 9,
        [constants.BROTLI_PARAM_MODE]: constants.BROTLI_MODE_TEXT,
      },
    }),
    gzipAsync(source, { level: 9 }),
  ]);
  if (br.length < source.length) {
    await writeFile(`${file}.br`, br);
    saved += source.length - br.length;
  }
  if (gz.length < source.length) await writeFile(`${file}.gz`, gz);
}

console.log(`[precompress] dist ready, Brotli saved ${(saved / 1024).toFixed(1)} KiB`);
