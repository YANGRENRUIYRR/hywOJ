import fs from 'node:fs';
import path from 'node:path';
import { WEB_DIST, STATIC_DIR } from './config.js';

// Roots the static handler is allowed to read from. Both are required:
//   /assets/*      → the built SPA bundle (web/dist)
//   /static/*      → hand-maintained files, with a fallback to web/dist/static
//   /katex/*       → static/katex, same for /codemirror/*
// Resolved once so the containment check below compares absolute paths.
export const STATIC_ROOTS = [WEB_DIST, STATIC_DIR].map(p => path.resolve(p));

const STATIC_PREFIX = /^\/(assets|static|katex|codemirror)\//;

export function isStaticPath(pathname) {
  return STATIC_PREFIX.test(String(pathname || ''));
}

// A path name is "inside" a root only when it is the root itself or starts with
// root + separator. Comparing without the separator would let a sibling such as
// `web/dist2` pass for the root `web/dist`.
export function withinStaticRoots(filePath, roots = STATIC_ROOTS) {
  const resolved = path.resolve(filePath);
  return roots.some(root => resolved === root || resolved.startsWith(root + path.sep));
}

// Turn an already percent-decoded request path into a servable absolute path,
// or null when it resolves outside the roots or does not exist. Callers must use
// the returned path only after this check — never re-join it with user input.
export function resolveStaticPath(pathname, roots = STATIC_ROOTS) {
  const [webRoot, staticRoot] = roots;
  const rel = String(pathname).replace(STATIC_PREFIX, '');
  const candidates = [path.join(webRoot, pathname.slice(1))];
  if (pathname.startsWith('/katex/')) candidates.push(path.join(staticRoot, 'katex', rel));
  if (pathname.startsWith('/codemirror/')) candidates.push(path.join(staticRoot, 'codemirror', rel));
  if (pathname.startsWith('/static/')) candidates.push(path.join(staticRoot, rel));
  for (const candidate of candidates) {
    if (!withinStaticRoots(candidate, roots)) continue;
    try {
      if (fs.statSync(candidate).isFile()) return candidate;
    } catch { /* candidate missing, try the next one */ }
  }
  return null;
}
