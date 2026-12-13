import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { marked } from 'marked';
import katex from 'katex';
import DOMPurify from 'dompurify';
import 'katex/dist/katex.min.css';

marked.setOptions({ gfm: true, breaks: true });

function renderMath(html) {
  return html.replace(/\$\$([\s\S]+?)\$\$/g, (_, tex) => {
    try { return `<span class="katex-block">${katex.renderToString(tex, { displayMode: true, throwOnError: false })}</span>`; }
    catch { return tex; }
  }).replace(/\$([^$\n]+?)\$/g, (_, tex) => {
    try { return katex.renderToString(tex, { throwOnError: false }); } catch { return tex; }
  });
}

// @mention: cache of username -> display info, shared across all Markdown blocks.
const mentionCache = new Map();
const MENTION_RE = /@([A-Za-z0-9_\-\u4e00-\u9fa5]{2,24})/g;

// Inline site links ?[type](id), resolved via /api/quicklink.
const QUICK_RE = /\?\[([A-Za-z]+)\]\((\d+)\)/g;
const QUICK_TYPES = new Set(['problem', 'user', 'ticket', 'record', 'discuss', 'article', 'list', 'contest']);
const quickCache = new Map();

function levelClass(u) {
  if (u.level === 'super') return 'mention-super';
  if (u.level === 'senior') return 'mention-senior';
  if (u.level === 'admin') return 'mention-admin';
  const r = Number(u.rating) || 1500;
  if (r >= 2000) return 'mention-red';
  if (r >= 1600) return 'mention-orange';
  if (r >= 1200) return 'mention-blue';
  return 'mention-plain';
}

function quickKey(type, id) { return `${type}:${id}`; }

// Build a map of quick-link key -> resolved info from cache for a given text.
function collectQuickLinks(text, enabled) {
  if (!enabled) return new Map();
  const m = new Map();
  for (const match of String(text || '').matchAll(QUICK_RE)) {
    const type = match[1].toLowerCase();
    if (!QUICK_TYPES.has(type)) continue;
    const key = quickKey(type, match[2]);
    if (quickCache.has(key)) m.set(key, quickCache.get(key));
  }
  return m;
}

export function Markdown({ text = '', className = '', mentions = false, quickLinks = false }) {
  const [users, setUsers] = useState(() => {
    if (!mentions) return null;
    const m = new Map();
    for (const name of new Set(String(text || '').match(MENTION_RE) || [])) {
      const key = name.slice(1);
      if (mentionCache.has(key)) m.set(key, mentionCache.get(key));
    }
    return m;
  });
  const [links, setLinks] = useState(() => collectQuickLinks(text, quickLinks));

  useEffect(() => {
    if (!mentions) return;
    const names = [...new Set(Array.from(String(text || '').matchAll(MENTION_RE), x => x[1]))];
    const missing = names.filter(n => !mentionCache.has(n));
    if (!missing.length) {
      const m = new Map();
      for (const n of names) if (mentionCache.has(n)) m.set(n, mentionCache.get(n));
      setUsers(m); return;
    }
    let alive = true;
    fetch(`/api/users/lookup?names=${encodeURIComponent(missing.join(','))}`, { credentials: 'same-origin' })
      .then(r => r.ok ? r.json() : { users: [] })
      .then(d => {
        for (const u of d.users || []) mentionCache.set(u.username, u);
        // Remember misses too, to avoid re-querying nonexistent names.
        for (const n of missing) if (!d.users?.some(u => u.username === n)) mentionCache.set(n, null);
        if (!alive) return;
        const m = new Map();
        for (const n of names) { const v = mentionCache.get(n); if (v) m.set(n, v); }
        setUsers(m);
      }).catch(() => {});
    return () => { alive = false; };
  }, [text, mentions]);

  useEffect(() => {
    if (!quickLinks) return;
    const keys = [];
    for (const match of String(text || '').matchAll(QUICK_RE)) {
      const type = match[1].toLowerCase();
      if (!QUICK_TYPES.has(type)) continue;
      const key = quickKey(type, match[2]);
      if (!quickCache.has(key) && !keys.some(k => k.key === key)) keys.push({ key, type, id: match[2] });
    }
    if (!keys.length) { setLinks(collectQuickLinks(text, true)); return; }
    let alive = true;
    Promise.all(keys.map(k => fetch(`/api/quicklink?type=${encodeURIComponent(k.type)}&id=${encodeURIComponent(k.id)}`, { credentials: 'same-origin' })
      .then(r => r.ok ? r.json() : { missing: true })
      .then(d => { quickCache.set(k.key, d.missing ? null : d); return d; })
      .catch(() => { quickCache.set(k.key, null); }))).then(() => {
      if (alive) setLinks(collectQuickLinks(text, true));
    });
    return () => { alive = false; };
  }, [text, quickLinks]);

  let src = String(text || '');
  if (mentions && users && users.size) {
    // Replace @name with a Markdown link before parsing; user text is escaped by marked.
    src = src.replace(MENTION_RE, (full, name) => {
      const u = users.get(name);
      return u ? `@[${u.nickname || name}](/user/${u.uid})` : full;
    });
  }
  if (quickLinks) {
    // Replace ?[type](id) with a markdown link (or remove unresolved ones) before parsing.
    src = src.replace(QUICK_RE, (full, rawType, id) => {
      const type = rawType.toLowerCase();
      if (!QUICK_TYPES.has(type)) return full;
      const info = links.get(quickKey(type, id));
      if (!info || info.missing) return '';
      return `[${info.text}](${info.url})`;
    });
  }
  let html = DOMPurify.sanitize(renderMath(marked.parse(src)));
  if (mentions && users && users.size) {
    // marked 15 renders "@[name](/user/12)" as '@<a href="/user/12">name</a>' (the @ sits outside the anchor).
    // Match that shape and colour the whole @name as one clickable link.
    html = html.replace(/@?<a href="\/user\/(\d+)">([^<]*)<\/a>/g, (full, uid, label) => {
      const hit = [...users.values()].find(u => String(u.uid) === uid);
      const cls = hit ? levelClass(hit) : 'mention-plain';
      return `<a class="mention ${cls}" href="/user/${uid}">@${label}</a>`;
    });
  }
  return <div className={`md ${className}`} dangerouslySetInnerHTML={{ __html: html }} />;
}

// Article list preview: long text fades out at the cut and offers a "read more" link.
export function ArticleExcerpt({ id, text = '', preview = false }) {
  const raw = String(text || '');
  const body = preview ? raw : raw.slice(0, 320);
  const truncated = raw.length > 320;
  return <div className={`desc article-excerpt${truncated ? '' : ''}`}>
    <Markdown text={body} />
    {truncated && <Link className="article-more" to={`/article/${id}`}>↓ 查看完整文章</Link>}
  </div>;
}
