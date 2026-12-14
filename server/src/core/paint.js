import crypto from 'node:crypto';
import { db } from '../db.js';

// Access keys are UUIDs. Existing base64url keys already stored in the DB stay
// valid because verification is a plain lookup, so no migration is needed.
function randomKey() {
  return crypto.randomUUID();
}

export function newAccessKey() {
  return randomKey();
}

export function myAccessKey(uid) {
  return accessKeyForUid(uid).access_key;
}

// Return the effective user key for a uid, creating one on first use. shared
// by the single-user and batch admin endpoints so both use the same rules.
function accessKeyForUid(uid) {
  const row = db.prepare('SELECT access_key FROM paint_access_keys WHERE uid=? AND kind=? AND revoked=0 ORDER BY id DESC LIMIT 1').get(uid, 'user');
  if (row) return { access_key: row.access_key, created: false };
  const key = randomKey();
  db.prepare('INSERT INTO paint_access_keys(access_key,uid,owner_uid,kind) VALUES(?,?,?,?)')
    .run(key, uid, uid, 'user');
  return { access_key: key, created: true };
}

// Batch variant for the admin console: one row per requested uid, reusing an
// existing key when present. `found` is false when the uid has no user account.
export function batchAccessKeys(uids) {
  const findUser = db.prepare('SELECT uid FROM users WHERE uid=?');
  return uids.map(raw => {
    const uid = parseInt(raw, 10);
    if (!Number.isFinite(uid) || uid <= 0) return { uid: raw, access_key: '', created: false, found: false, error: '无效 UID' };
    if (!findUser.get(uid)) return { uid, access_key: '', created: false, found: false, error: '用户不存在' };
    const { access_key, created } = accessKeyForUid(uid);
    return { uid, access_key, created, found: true };
  });
}

export function listAccessKeys(uid = 0) {
  const rows = uid
    ? db.prepare('SELECT * FROM paint_access_keys WHERE uid=? ORDER BY id DESC').all(uid)
    : db.prepare('SELECT * FROM paint_access_keys ORDER BY id DESC').all();
  return rows.map(({ id, access_key, uid: kuid, owner_uid, kind, revoked, created_at }) => ({
    id, access_key, uid: kuid, owner_uid, kind, revoked: !!revoked, created_at,
  }));
}

export function createAdminKey(uid) {
  const key = randomKey();
  db.prepare('INSERT INTO paint_access_keys(access_key,uid,owner_uid,kind) VALUES(?,?,?,?)')
    .run(key, uid, uid, 'admin');
  return { id: db.prepare('SELECT last_insert_rowid() id').get().id, access_key: key, uid };
}

export function revokeKey(id) {
  const row = db.prepare('SELECT id FROM paint_access_keys WHERE id=?').get(id);
  if (!row) return false;
  db.prepare('UPDATE paint_access_keys SET revoked=1 WHERE id=?').run(id);
  return true;
}
