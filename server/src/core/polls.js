import { db } from '../db.js';
import { nowStr, intOr, ValueError } from '../util.js';
import { hasAnyPerm, isSuperUser } from '../auth.js';
import { assertNoSensitive } from './sensitive.js';

const MAX_OPTIONS = 20;
const TITLE_MAX = 120;
const OPTION_MAX = 120;

function pollRow(id) {
  return db.prepare('SELECT * FROM polls WHERE id=?').get(intOr(id));
}

function isManager(user) {
  if (!user) return false;
  const u = db.prepare('SELECT uid,is_admin,perm_mask FROM users WHERE uid=?').get(intOr(user.uid)) || user;
  return isSuperUser(u) || hasAnyPerm(u);
}

// 「进行中」= status=open 且未过截止时间（ends_at 为空表示不限期）。
function isOpen(p) {
  if (!p || p.status !== 'open') return false;
  if (!p.ends_at) return true;
  return String(p.ends_at).replace('T', ' ') > nowStr();
}

export function listPolls({ page = 1, size = 20, viewer = 0 } = {}) {
  const p = Math.max(1, intOr(page, 1));
  const s = Math.min(50, Math.max(1, intOr(size, 20)));
  const total = db.prepare('SELECT COUNT(*) n FROM polls').get().n;
  const rows = db.prepare(`SELECT p.*,
      (SELECT COUNT(DISTINCT uid) FROM poll_votes v WHERE v.poll_id=p.id) AS voters,
      (SELECT COUNT(*) FROM poll_options o WHERE o.poll_id=p.id) AS option_count
    FROM polls p ORDER BY p.status='open' DESC, p.id DESC LIMIT ? OFFSET ?`).all(s, (p - 1) * s);
  let voted = new Set();
  if (viewer) {
    voted = new Set(db.prepare('SELECT DISTINCT poll_id FROM poll_votes WHERE uid=?').all(intOr(viewer)).map(r => r.poll_id));
  }
  return {
    total, page: p, size: s,
    polls: rows.map(r => ({ ...r, open: isOpen(r), voted: voted.has(r.id) })),
  };
}

export function getPoll(id, viewer = 0) {
  const p = pollRow(id);
  if (!p) return null;
  const opts = db.prepare('SELECT id,text,sort_order FROM poll_options WHERE poll_id=? ORDER BY sort_order,id').all(p.id);
  const counts = new Map(db.prepare('SELECT opt_id, COUNT(*) n FROM poll_votes WHERE poll_id=? GROUP BY opt_id').all(p.id).map(r => [r.opt_id, r.n]));
  const mine = new Set(viewer
    ? db.prepare('SELECT opt_id FROM poll_votes WHERE poll_id=? AND uid=?').all(p.id, intOr(viewer)).map(r => r.opt_id)
    : []);
  const totalVotes = [...counts.values()].reduce((a, b) => a + b, 0);
  return {
    ...p,
    open: isOpen(p),
    total_votes: totalVotes,
    voters: db.prepare('SELECT COUNT(DISTINCT uid) n FROM poll_votes WHERE poll_id=?').get(p.id).n,
    voted: mine.size > 0,
    options: opts.map(o => {
      const n = counts.get(o.id) || 0;
      return {
        ...o, votes: n, mine: mine.has(o.id),
        pct: totalVotes ? Math.round((n * 1000) / totalVotes) / 10 : 0,
      };
    }),
  };
}

export function createPoll(user, data = {}) {
  const title = String(data.title || '').trim().slice(0, TITLE_MAX);
  if (!title) throw new ValueError('请填写投票主题');
  assertNoSensitive(user, title, data.content || '', Array.isArray(data.options) ? data.options : []);
  // 去空、去重（完全相同的文本算同一项），最多 20 项。
  const seen = new Set();
  const options = [];
  for (const raw of Array.isArray(data.options) ? data.options : []) {
    const t = String(raw == null ? '' : raw).trim().slice(0, OPTION_MAX);
    if (!t || seen.has(t)) continue;
    seen.add(t);
    options.push(t);
    if (options.length >= MAX_OPTIONS) break;
  }
  if (options.length < 2) throw new ValueError('至少需要两个不同的投票项');
  const endsAt = String(data.ends_at || '').trim().replace('T', ' ').slice(0, 19);
  const info = db.prepare(`INSERT INTO polls(uid,username,title,content,multi,ends_at,created_at)
    VALUES(?,?,?,?,?,?,?)`).run(
    user.uid, user.username, title, String(data.content || '').slice(0, 5000),
    data.multi ? 1 : 0, endsAt, nowStr());
  const pid = Number(info.lastInsertRowid);
  const ins = db.prepare('INSERT INTO poll_options(poll_id,text,sort_order) VALUES(?,?,?)');
  options.forEach((t, i) => ins.run(pid, t, i));
  return pid;
}

export function votePoll(user, id, optIds) {
  const p = pollRow(id);
  if (!p) throw new ValueError('投票不存在');
  if (!isOpen(p)) throw new ValueError('投票已结束');
  const ids = (Array.isArray(optIds) ? optIds : [optIds]).map(x => intOr(x, 0)).filter(Boolean);
  if (!ids.length) throw new ValueError('请选择一个投票项');
  if (!p.multi && ids.length > 1) throw new ValueError('这个投票只能单选');
  const valid = new Set(db.prepare('SELECT id FROM poll_options WHERE poll_id=?').all(p.id).map(r => r.id));
  if (ids.some(x => !valid.has(x))) throw new ValueError('投票项不存在');
  const ins = db.prepare('INSERT OR IGNORE INTO poll_votes(poll_id,uid,opt_id,created_at) VALUES(?,?,?,?)');
  const tx = db.transaction(() => { for (const o of ids) ins.run(p.id, user.uid, o, nowStr()); });
  tx();
  return true;
}

export function closePoll(user, id, reopen = false) {
  const p = pollRow(id);
  if (!p) throw new ValueError('投票不存在');
  if (Number(p.uid) !== Number(user.uid) && !isManager(user)) throw new ValueError('只有发起人或管理员可以结束投票');
  db.prepare('UPDATE polls SET status=? WHERE id=?').run(reopen ? 'open' : 'closed', p.id);
  return true;
}

export function deletePoll(user, id) {
  const p = pollRow(id);
  if (!p) throw new ValueError('投票不存在');
  if (Number(p.uid) !== Number(user.uid) && !isManager(user)) throw new ValueError('只有发起人或管理员可以删除投票');
  const tx = db.transaction(() => {
    db.prepare('DELETE FROM poll_votes WHERE poll_id=?').run(p.id);
    db.prepare('DELETE FROM poll_options WHERE poll_id=?').run(p.id);
    db.prepare('DELETE FROM polls WHERE id=?').run(p.id);
  });
  tx();
  return true;
}
