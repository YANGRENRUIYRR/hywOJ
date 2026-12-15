import { db } from '../db.js';
import { ValueError } from '../util.js';
import { userLevel, isSuperUser } from '../auth.js';

// 敏感词归一化：全角转半角、大小写折叠、去掉零宽/方向控制字符，避免简单绕过。
export function normalizeSensitive(text) {
  return String(text ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\u200b-\u200f\u202a-\u202e\u2060\ufeff\u00ad]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// 管理员（超管 / 高级管理 / 持有任一管理权限）不受敏感词过滤限制。
export function sensitiveExempt(user) {
  if (!user) return false;
  return isSuperUser(user) || userLevel(user) !== 'user';
}

export function listSensitiveWords() {
  return db.prepare('SELECT word, created_at FROM sensitive_words ORDER BY word').all();
}

export function findSensitiveWord(text) {
  const raw = String(text ?? '');
  if (!raw) return '';
  const normalized = normalizeSensitive(raw);
  if (!normalized) return '';
  const rows = db.prepare('SELECT word FROM sensitive_words').all();
  for (const r of rows) {
    const w = normalizeSensitive(r.word);
    if (w && normalized.includes(w)) return r.word;
  }
  return '';
}

// 校验一段或多段公开文本；命中敏感词时抛 ValueError（接口返回 400）。
export function assertNoSensitive(user, ...texts) {
  if (sensitiveExempt(user)) return;
  const flat = texts.flat(Infinity).filter(x => x !== null && x !== undefined && x !== '');
  if (!flat.length) return;
  const hit = findSensitiveWord(flat.map(x => String(x)).join('\n'));
  if (hit) throw new ValueError(`内容包含敏感词「${hit}」，请修改后再试`);
}

// 批量添加敏感词：支持数组或换行/逗号/分号分隔的文本。
export function addSensitiveWords(input) {
  const raw = Array.isArray(input) ? input : String(input ?? '').split(/[\r\n,，;；]+/);
  const insert = db.prepare('INSERT OR IGNORE INTO sensitive_words(word) VALUES(?)');
  let added = 0;
  db.transaction(() => {
    for (const item of raw) {
      const word = normalizeSensitive(item).slice(0, 50);
      if (!word || word.length > 50) continue;
      const info = insert.run(word);
      if (info.changes) added++;
    }
  })();
  return added;
}

export function removeSensitiveWord(word) {
  const w = normalizeSensitive(word);
  if (!w) return false;
  const info = db.prepare('DELETE FROM sensitive_words WHERE word=?').run(w);
  return info.changes > 0;
}
