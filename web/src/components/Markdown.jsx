import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { marked } from 'marked';
import katex from 'katex';
import DOMPurify from 'dompurify';
import 'katex/dist/katex.min.css';
import { DIFFICULTY_LEVELS, difficultyByLevel } from '../difficulty.js';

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

// 站内速写：
//   ?[problem](1) ?[user](3) ?[ticket](12) …   由后端解析标题
//   ?[difficult](0~10)                          难度徽章（0 暂无评定）
//   ?[tag](贪心)                                 预设标签徽章（文本需与标签库完全一致）
const QUICK_RE = /\?\[([A-Za-z]+)\]\(([^)\n]*)\)/g;
const QUICK_TYPES = new Set(['problem', 'user', 'ticket', 'record', 'discuss', 'article', 'list', 'contest']);
const LOCAL_TYPES = new Set(['difficult', 'tag']);
const quickCache = new Map();

// 预设标签只取一次，全站共用。
let tagsPromise = null;
let tagMap = new Map();
const tagListeners = new Set();
export function preloadTags() {
  if (!tagsPromise) {
    tagsPromise = fetch('/api/tags', { credentials: 'same-origin' })
      .then(r => r.ok ? r.json() : { tags: [] })
      .then(d => {
        tagMap = new Map((d.tags || []).map(t => [String(t.name), t]));
      })
      .catch(() => { tagsPromise = null; })
      .finally(() => { for (const fn of tagListeners) fn(); });
  }
  return tagsPromise;
}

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

// 只在不处于代码块/行内代码里的片段上做替换，避免把示例代码改坏。
function mapOutsideCode(text, fn) {
  const src = String(text || '');
  const parts = src.split(/(```[\s\S]*?```|`[^`\n]*`)/);
  return parts.map(part => (/^(```|`)/.test(part) ? part : fn(part))).join('');
}

function hexToRgba(hex, alpha) {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(hex || ''));
  if (!m) return null;
  let h = m[1];
  if (h.length === 3) h = h.split('').map(c => c + c).join('');
  const n = parseInt(h, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

function difficultBadge(raw) {
  const n = Number(String(raw).trim());
  const d = difficultyByLevel(n);
  if (!d) return '';
  return `<span class="diff diff-${d.level}">${d.name}</span>`;
}

function tagBadge(raw) {
  // 严格匹配（包括空格），预设库里没有就不渲染。
  const t = tagMap.get(String(raw));
  if (!t) return '';
  const color = t.color || '#64748b';
  const bg = hexToRgba(color, 0.15) || 'rgba(100,116,139,.15)';
  const bd = hexToRgba(color, 0.34) || 'rgba(100,116,139,.34)';
  return `<span class="tag md-tag" style="color:${color};background-color:${bg};border-color:${bd}">${t.name}</span>`;
}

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

export function Markdown({ text = '', className = '', mentions = false, quickLinks = true }) {
  const [, bumpTags] = useState(0);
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
    if (!quickLinks) return undefined;
    const needTags = /(\?\[(tag|difficult)\])/i.test(String(text || ''));
    if (!needTags || tagMap.size) return undefined;
    const fn = () => bumpTags(v => v + 1);
    tagListeners.add(fn);
    preloadTags();
    return () => { tagListeners.delete(fn); };
  }, [text, quickLinks]);

  useEffect(() => {
    if (!mentions) return undefined;
    const names = [...new Set(Array.from(String(text || '').matchAll(MENTION_RE), x => x[1]))];
    const missing = names.filter(n => !mentionCache.has(n));
    if (!missing.length) {
      const m = new Map();
      for (const n of names) if (mentionCache.has(n)) m.set(n, mentionCache.get(n));
      setUsers(m); return undefined;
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
    if (!quickLinks) return undefined;
    const keys = [];
    for (const match of String(text || '').matchAll(QUICK_RE)) {
      const type = match[1].toLowerCase();
      if (!QUICK_TYPES.has(type)) continue;
      const key = quickKey(type, match[2]);
      if (!quickCache.has(key) && !keys.some(k => k.key === key)) keys.push({ key, type, id: match[2].trim() });
    }
    if (!keys.length) { setLinks(collectQuickLinks(text, true)); return undefined; }
    let alive = true;
    Promise.all(keys.map(k => fetch(`/api/quicklink?type=${encodeURIComponent(k.type)}&id=${encodeURIComponent(k.id)}`, { credentials: 'same-origin' })
      .then(r => r.ok ? r.json() : { missing: true })
      .then(d => { quickCache.set(k.key, d.missing ? null : d); return d; })
      .catch(() => { quickCache.set(k.key, null); }))).then(() => {
      if (alive) setLinks(collectQuickLinks(text, true));
    });
    return () => { alive = false; };
  }, [text, quickLinks]);

  const html = useMemo(() => {
    let src = String(text || '');
    if (mentions && users && users.size) {
      // Replace @name with a Markdown link before parsing; user text is escaped by marked.
      src = mapOutsideCode(src, seg => seg.replace(MENTION_RE, (full, name) => {
        const u = users.get(name);
        return u ? `@[${u.username}](/user/${u.uid})` : full;
      }));
    }
    if (quickLinks) {
      src = mapOutsideCode(src, seg => seg.replace(QUICK_RE, (full, rawType, rawArg) => {
        const type = rawType.toLowerCase();
        const arg = String(rawArg ?? '').trim();
        if (type === 'difficult') return difficultBadge(arg);
        if (type === 'tag') return tagBadge(rawArg);
        if (!QUICK_TYPES.has(type)) return full;
        const info = links.get(quickKey(type, arg));
        if (!info || info.missing) return '';
        return `[${info.text}](${info.url})`;
      }));
    }
    let out = DOMPurify.sanitize(renderMath(marked.parse(src)));
    if (mentions && users && users.size) {
      // marked renders "@[name](/user/12)" as '@<a href="/user/12">name</a>'.
      out = out.replace(/@?<a href="\/user\/(\d+)">([^<]*)<\/a>/g, (full, uid, label) => {
        const hit = [...users.values()].find(u => String(u.uid) === uid);
        const cls = hit ? levelClass(hit) : 'mention-plain';
        return `<a class="mention ${cls}" href="/user/${uid}">@${label}</a>`;
      });
    }
    return out;
  }, [text, mentions, quickLinks, users, links]);

  return <div className={`md ${className}`} dangerouslySetInnerHTML={{ __html: html }} />;
}

// Article list preview: long text fades out at the cut and offers a "read more" link.
export function ArticleExcerpt({ id, text = '', preview = false }) {
  const raw = String(text || '');
  const body = preview ? raw : raw.slice(0, 320);
  const truncated = raw.length > 320;
  return <div className="desc article-excerpt">
    <Markdown text={body} />
    {truncated && <Link className="article-more" to={`/article/${id}`}>↓ 查看完整文章</Link>}
  </div>;
}

export { DIFFICULTY_LEVELS };
