import { db } from '../db.js';
import { nowStr, intOr, ValueError } from '../util.js';
import { hasAnyPerm, isSuperUser, userNameClass } from '../auth.js';
import { wsHub } from '../ws.js';

export const ERR_PM_OFF = '对方已关闭私信接收（设置为「不接收私信」），消息未写入、未送达';

function normPair(a, b) { return Number(a) < Number(b) ? [Number(a), Number(b)] : [Number(b), Number(a)]; }

// Admins (superuser or any permission holder) can still deliver to a user who
// turned private messages off; ordinary users cannot.
function canBypassPmOff(senderUid) {
  const u = db.prepare('SELECT uid,perm_mask,is_admin FROM users WHERE uid=?').get(intOr(senderUid));
  if (!u) return false;
  return isSuperUser(u) || hasAnyPerm(u) || !!Number(u.is_admin);
}

export function setPmOff(uid, off) {
  uid = intOr(uid);
  if (!uid) throw new ValueError('用户不存在');
  db.prepare('UPDATE users SET pm_off=? WHERE uid=?').run(off ? 1 : 0, uid);
  return off
    ? '已关闭私信：除管理员外，其他人无法再给你发送私信。'
    : '已重新接收私信。';
}

export function pmOffOf(uid) {
  return !!Number(db.prepare('SELECT pm_off FROM users WHERE uid=?').get(intOr(uid))?.pm_off || 0);
}

export function isBlocked(uid, otherUid) {
  return !!db.prepare('SELECT 1 FROM user_blocks WHERE uid=? AND blocked_uid=?').get(uid, otherUid);
}

export function blockUser(uid, otherUid) {
  const a = intOr(uid); const b = intOr(otherUid);
  if (!a || !b || a === b) throw new ValueError('无效用户');
  if (!db.prepare('SELECT 1 FROM users WHERE uid=?').get(b)) throw new ValueError('用户不存在');
  db.prepare('INSERT OR IGNORE INTO user_blocks(uid,blocked_uid,created_at) VALUES(?,?,?)').run(a, b, nowStr());
  return true;
}

export function unblockUser(uid, otherUid) {
  db.prepare('DELETE FROM user_blocks WHERE uid=? AND blocked_uid=?').run(intOr(uid), intOr(otherUid));
  return true;
}

export function listBlocks(uid) {
  return db.prepare('SELECT b.blocked_uid,u.username,u.nickname FROM user_blocks b LEFT JOIN users u ON u.uid=b.blocked_uid WHERE b.uid=? ORDER BY b.id DESC').all(uid);
}

function ensureConversation(a, b) {
  const [x, y] = normPair(a, b);
  let c = db.prepare('SELECT * FROM private_conversations WHERE user_a=? AND user_b=?').get(x, y);
  if (!c) {
    const info = db.prepare('INSERT INTO private_conversations(user_a,user_b,created_at,updated_at) VALUES(?,?,?,?)').run(x, y, nowStr(), nowStr());
    c = db.prepare('SELECT * FROM private_conversations WHERE id=?').get(info.lastInsertRowid);
  }
  return c;
}

// Search users for the new-conversation picker. A candidate qualifies when it
// shares at least one character with the query across uid/username/nickname.
// Results are ranked by match strength and capped at `limit` (default 10).
export function searchUsersForConversation(selfUid, query, limit = 10) {
  const me = intOr(selfUid);
  const q = String(query ?? '').trim().toLowerCase();
  if (!q) return [];
  const chars = [...new Set(Array.from(q).filter(c => c && !/\s/.test(c)))];
  if (!chars.length) return [];
  const uidQuery = /^\d+$/.test(q) ? q : '';
  // Only lightweight columns are read; cap the scan so a huge user table
  // cannot make the picker slow. OJ instances are normally far below this.
  const rows = db.prepare('SELECT uid, username, nickname, avatar, guzhi, is_cheater, is_admin, is_senior, perm_mask FROM users WHERE uid<>? LIMIT 50000').all(me);
  const scored = [];
  for (const u of rows) {
    const username = String(u.username || '').toLowerCase();
    const nickname = String(u.nickname || '').toLowerCase();
    const uidStr = String(u.uid);
    const hay = `${username} ${nickname} ${uidStr}`;
    let shared = 0;
    for (const c of chars) if (hay.includes(c)) shared++;
    if (!shared) continue;
    let score = shared * 100;
    if (uidQuery && uidStr === uidQuery) score += 1000000;
    if (username === q) score += 900000;
    if (nickname && nickname === q) score += 850000;
    if (username.startsWith(q)) score += 700000;
    if (nickname && nickname.startsWith(q)) score += 650000;
    if (username.includes(q)) score += 500000;
    if (nickname && nickname.includes(q)) score += 450000;
    if (username.includes(q)) score += q.length * 10;
    if (nickname && nickname.includes(q)) score += q.length * 10;
    scored.push({ u, score });
  }
  scored.sort((a, b) => b.score - a.score || Number(a.u.uid) - Number(b.u.uid));
  const cap = Math.max(1, Math.min(Number(limit) || 10, 50));
  return scored.slice(0, cap).map(({ u }) => ({
    uid: Number(u.uid), username: u.username, nickname: u.nickname || '', avatar: u.avatar || '',
    guzhi: Number(u.guzhi) || 0, name_class: userNameClass(u),
  }));
}

// Resolve a peer from a numeric uid, exact username or exact nickname, then
// open a conversation. Existing conversations are reused instead of duplicated.
export function openConversationByQuery(selfUid, query) {
  const me = intOr(selfUid);
  const q = String(query ?? '').trim();
  if (!q) throw new ValueError('请输入 UID、用户名或昵称');
  let peer = null;
  if (/^\d+$/.test(q)) peer = db.prepare('SELECT * FROM users WHERE uid=?').get(Number(q));
  if (!peer) peer = db.prepare('SELECT * FROM users WHERE username=?').get(q);
  if (!peer && q) peer = db.prepare("SELECT * FROM users WHERE nickname=? AND nickname<>'' ORDER BY uid LIMIT 1").get(q);
  if (!peer) throw new ValueError('用户不存在');
  const target = Number(peer.uid);
  if (!target || target === me) throw new ValueError('不能和自己创建会话');
  const c = ensureConversation(me, target);
  return { uid: target, conversationId: c.id };
}

export function sendMessage(fromUid, toUid, content, fromName = '') {
  const a = intOr(fromUid); const b = intOr(toUid);
  const text = String(content || '').trim().slice(0, 10000);
  if (!a || !b || a === b) throw new ValueError('无效收件人');
  if (!db.prepare('SELECT 1 FROM users WHERE uid=?').get(b)) throw new ValueError('用户不存在');
  if (isBlocked(b, a)) throw new ValueError('对方已把你拉黑，消息未发送');
  if (pmOffOf(b) && !canBypassPmOff(a)) throw new ValueError(ERR_PM_OFF);
  const c = ensureConversation(a, b);
  const ts = nowStr();
  const info = db.prepare('INSERT INTO private_messages(conversation_id,sender_uid,receiver_uid,content,is_read,created_at) VALUES(?,?,?,?,0,?)')
    .run(c.id, a, b, text, ts);
  db.prepare('UPDATE private_conversations SET last_message=?,last_sender_uid=?,updated_at=? WHERE id=?')
    .run(text.slice(0, 200), a, ts, c.id);
  const id = Number(info.lastInsertRowid);
  // Carry the recipient's unread count so the topbar badge can update straight
  // from this event without an extra /site round-trip.
  const unread = unreadCount(b);
  wsHub.pushToUser(b, 'message', {
    id, conversation_id: c.id, sender_uid: a, receiver_uid: b,
    content: text, created_at: ts, unread,
  });
  // 私信只通过 message 事件与 /messages 未读计数提醒，不再写入通知中心。
  return id;
}

export function conversations(uid) {
  const rows = db.prepare(`SELECT c.*, CASE WHEN c.user_a=? THEN c.user_b ELSE c.user_a END peer_uid,
    u.username peer_name,u.nickname peer_nick,u.avatar peer_avatar,u.guzhi peer_guzhi,
    u.is_cheater,u.is_admin,u.is_senior,u.perm_mask
    FROM private_conversations c JOIN users u ON u.uid=CASE WHEN c.user_a=? THEN c.user_b ELSE c.user_a END
    WHERE c.user_a=? OR c.user_b=? ORDER BY c.updated_at DESC`).all(uid, uid, uid, uid);
  return rows.map(r => ({
    ...r,
    peer_name_class: userNameClass({ ...r, guzhi: r.peer_guzhi }),
    unread: db.prepare('SELECT COUNT(*) n FROM private_messages WHERE conversation_id=? AND receiver_uid=? AND is_read=0').get(r.id, uid).n,
  }));
}

export function messagesWith(uid, peerUid, { page = 1, size = 50 } = {}) {
  const [x, y] = normPair(uid, peerUid);
  const c = db.prepare('SELECT * FROM private_conversations WHERE user_a=? AND user_b=?').get(x, y);
  if (!c) return { total: 0, messages: [] };
  db.prepare('UPDATE private_messages SET is_read=1 WHERE conversation_id=? AND receiver_uid=?').run(c.id, uid);
  const p = Math.max(1, intOr(page, 1)); const s = Math.min(200, Math.max(1, intOr(size, 50)));
  const total = db.prepare('SELECT COUNT(*) n FROM private_messages WHERE conversation_id=?').get(c.id).n;
  const messages = db.prepare('SELECT * FROM private_messages WHERE conversation_id=? ORDER BY id DESC LIMIT ? OFFSET ?').all(c.id, s, (p - 1) * s).reverse();
  return { total, page: p, size: s, messages };
}

export function unreadCount(uid) {
  return db.prepare('SELECT COUNT(*) n FROM private_messages WHERE receiver_uid=? AND is_read=0').get(uid).n;
}

export function markConversationRead(uid, peerUid) {
  const [x, y] = normPair(uid, peerUid);
  const c = db.prepare('SELECT * FROM private_conversations WHERE user_a=? AND user_b=?').get(x, y);
  if (c) db.prepare('UPDATE private_messages SET is_read=1 WHERE conversation_id=? AND receiver_uid=?').run(c.id, uid);
  return true;
}
