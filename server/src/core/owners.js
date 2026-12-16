import { db } from '../db.js';
import { intOr, ValueError } from '../util.js';
import { publicUser } from './users.js';

// Every editable owner field is declared here as a whitelist. Table and column
// names come from this static config only, never from user input, so a crafted
// request cannot inject SQL. `uid` is the owner column; `name` is an optional
// denormalized username column that must be kept in sync.
const OWNER_TYPES = [
  { key: 'problem', table: 'problems', uid: 'owner_uid', name: '', label: '题目', title: 'title' },
  { key: 'contest', table: 'contests', uid: 'owner_uid', name: '', label: '比赛', title: 'title' },
  { key: 'submission', table: 'submissions', uid: 'uid', name: 'username', label: '提交记录', title: 'id' },
  { key: 'discussion', table: 'discussions', uid: 'uid', name: 'username', label: '讨论', title: 'title' },
  { key: 'reply', table: 'discussion_replies', uid: 'uid', name: 'username', label: '评论', title: 'content' },
  { key: 'article', table: 'articles', uid: 'uid', name: 'username', label: '题解', title: 'title' },
  { key: 'ticket', table: 'tickets', uid: 'uid', name: 'username', label: '工单', title: 'title' },
  { key: 'ticket_reply', table: 'ticket_replies', uid: 'uid', name: 'username', label: '工单回复', title: 'content' },
  { key: 'poll', table: 'polls', uid: 'uid', name: 'username', label: '投票', title: 'title' },
  { key: 'list', table: 'problem_lists', uid: 'owner_uid', name: 'owner_name', label: '题单', title: 'title' },
  { key: 'quote', table: 'quotes', uid: 'created_by', name: '', label: '语录', title: 'text' },
  { key: 'hack', table: 'hacks', uid: 'hacker_uid', name: 'hacker_name', label: 'Hack', title: 'id' },
  { key: 'team', table: 'teams', uid: 'owner_uid', name: '', label: '队伍', title: 'name' },
];

function findType(key) {
  const t = OWNER_TYPES.find(x => x.key === key);
  if (!t) throw new ValueError('不支持的内容类型');
  return t;
}

export function listOwnerTypes() {
  return OWNER_TYPES.map(({ key, label }) => ({ key, label }));
}

// List rows of one content type with their current owner, newest first.
// Search matches the row id, title and the stored owner name where present.
export function listOwnerItems(type, { q = '', page = 1, size = 20 } = {}) {
  const t = findType(type);
  const p = Math.max(1, intOr(page, 1));
  const s = Math.min(100, Math.max(1, intOr(size, 20)));
  const like = `%${String(q || '').trim()}%`;
  const cols = `id, ${t.uid} AS uid, ${t.title} AS title`;
  const whereCols = t.name ? [t.title, t.name] : [t.title];
  const where = ['CAST(id AS TEXT) LIKE ?', ...whereCols.map(c => `CAST(${c} AS TEXT) LIKE ?`)].join(' OR ');
  const params = whereCols.map(() => like);
  params.unshift(like);
  const total = db.prepare(`SELECT COUNT(*) n FROM ${t.table} WHERE ${where}`).get(...params).n;
  const rows = db.prepare(`SELECT ${cols} FROM ${t.table} WHERE ${where} ORDER BY id DESC LIMIT ? OFFSET ?`)
    .all(...params, s, (p - 1) * s);
  // Resolve the current owner name from users so the list stays correct even
  // if a denormalized name column is missing or stale.
  const uids = [...new Set(rows.map(r => Number(r.uid)).filter(Boolean))];
  let names = new Map();
  if (uids.length) {
    const ph = uids.map(() => '?').join(',');
    names = new Map(db.prepare(`SELECT uid, username FROM users WHERE uid IN (${ph})`).all(...uids).map(u => [u.uid, u.username]));
  }
  return {
    total, page: p, size: s,
    items: rows.map(r => ({ id: r.id, uid: Number(r.uid) || 0, username: names.get(Number(r.uid)) || '', title: r.title ?? '' })),
  };
}

// Resolve a target owner from a numeric uid or an exact username/nickname.
export function resolveOwner(query) {
  const q = String(query ?? '').trim();
  if (!q) throw new ValueError('请输入新所有者的 UID 或用户名');
  let row = null;
  if (/^\d+$/.test(q)) row = db.prepare('SELECT * FROM users WHERE uid=?').get(Number(q));
  if (!row) row = db.prepare('SELECT * FROM users WHERE username=? OR nickname=?').get(q, q);
  if (!row) throw new ValueError('用户不存在');
  return publicUser(row);
}

// Reassign one row to a new owner. Column identifiers are all from the static
// whitelist; only values are bound as parameters.
export function changeOwner(type, id, target) {
  const t = findType(type);
  const rowId = intOr(id, 0);
  if (!rowId) throw new ValueError('记录编号不正确');
  const owner = resolveOwner(target);
  const exists = db.prepare(`SELECT ${t.uid} AS uid FROM ${t.table} WHERE id=?`).get(rowId);
  if (!exists) throw new ValueError('内容不存在', 404);

  // Teams keep one owner per team: check before the UPDATE so a collision
  // raises a friendly error instead of a raw UNIQUE constraint failure.
  if (t.key === 'team') {
    const dup = db.prepare('SELECT id FROM teams WHERE owner_uid=? AND id<>?').get(owner.uid, rowId);
    if (dup) throw new ValueError('该用户已经是其他队伍的所有者');
  }

  const run = db.transaction(() => {
    if (t.name) {
      db.prepare(`UPDATE ${t.table} SET ${t.uid}=?, ${t.name}=? WHERE id=?`).run(owner.uid, owner.username, rowId);
    } else {
      db.prepare(`UPDATE ${t.table} SET ${t.uid}=? WHERE id=?`).run(owner.uid, rowId);
    }
  });
  run();
  return { type, id: rowId, uid: owner.uid, username: owner.username };
}
