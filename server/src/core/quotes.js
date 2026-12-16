import { db } from '../db.js';
import { nowStr } from '../util.js';

// Quotes are grouped into three categories. 'none' is the default for newly
// created quotes; 'meme' and 'golden' are the two curated buckets visitors can
// filter by from the theme panel.
export const QUOTE_CATEGORIES = Object.freeze({ none: '暂无分类', meme: '梗', golden: '金句' });
export const QUOTE_FILTERS = Object.freeze(['all', 'meme', 'golden']);

export function normalizeQuoteCategory(value) {
  return Object.prototype.hasOwnProperty.call(QUOTE_CATEGORIES, value) ? value : 'none';
}

export function normalizeQuoteFilter(value) {
  return QUOTE_FILTERS.includes(value) ? value : 'all';
}

export function listQuotes() {
  return db.prepare('SELECT id,text,author,category,created_at FROM quotes ORDER BY id').all()
    .map(q => ({ ...q, category: normalizeQuoteCategory(q.category) }));
}

// Pure helper so the filtering rule can be unit tested without a database.
// 'all' keeps every quote (including uncategorized ones).
export function pickRandomQuote(rows, filter = 'all', rand = Math.random) {
  const f = normalizeQuoteFilter(filter);
  const pool = f === 'all' ? rows : rows.filter(q => normalizeQuoteCategory(q.category) === f);
  if (!pool.length) return null;
  const idx = Math.min(pool.length - 1, Math.max(0, Math.floor(rand() * pool.length)));
  return pool[idx];
}

export function randomQuote(filter = 'all') {
  return pickRandomQuote(listQuotes(), filter);
}

export function createQuote({ text, author, category }, uid) {
  const body = String(text || '').slice(0, 1000);
  if (!body.trim()) throw new Error('一言内容不能为空');
  const info = db.prepare('INSERT INTO quotes(text,author,category,created_by,created_at) VALUES(?,?,?,?,?)')
    .run(body, String(author || '').slice(0, 100), normalizeQuoteCategory(category), uid || 0, nowStr());
  return Number(info.lastInsertRowid);
}

export function updateQuote(id, patch = {}) {
  const current = db.prepare('SELECT id FROM quotes WHERE id=?').get(id);
  if (!current) throw new Error('一言不存在');
  const sets = [];
  const vals = [];
  if (patch.text !== undefined) {
    const text = String(patch.text || '').slice(0, 1000);
    if (!text.trim()) throw new Error('一言内容不能为空');
    sets.push('text=?'); vals.push(text);
  }
  if (patch.author !== undefined) { sets.push('author=?'); vals.push(String(patch.author || '').slice(0, 100)); }
  if (patch.category !== undefined) { sets.push('category=?'); vals.push(normalizeQuoteCategory(patch.category)); }
  if (!sets.length) return;
  vals.push(id);
  db.prepare(`UPDATE quotes SET ${sets.join(',')} WHERE id=?`).run(...vals);
}

export function deleteQuote(id) {
  db.prepare('DELETE FROM quotes WHERE id=?').run(id);
}
