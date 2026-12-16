import test from 'node:test';
import assert from 'node:assert/strict';
import { db } from '../src/db.js';
import { listOwnerTypes, listOwnerItems, resolveOwner, changeOwner } from '../src/core/owners.js';

function makeUser(name) {
  const info = db.prepare('INSERT INTO users(username,salt,password_hash) VALUES(?,?,?)').run(name, 'x', 'x');
  return Number(info.lastInsertRowid);
}
function dropUsers(...uids) {
  if (uids.length) db.prepare(`DELETE FROM users WHERE uid IN (${uids.map(() => '?').join(',')})`).run(...uids);
}

test('owner types are a fixed whitelist', () => {
  const keys = listOwnerTypes().map(t => t.key);
  for (const k of ['problem', 'contest', 'submission', 'discussion', 'reply', 'article', 'ticket', 'poll', 'list', 'team']) {
    assert.ok(keys.includes(k), `missing type ${k}`);
  }
  assert.equal(keys.length, new Set(keys).size);
});

test('resolving owners by uid, username and nickname', () => {
  const s = Date.now().toString(36);
  const uid = makeUser('own_' + s);
  try {
    assert.equal(resolveOwner(String(uid)).uid, uid);
    assert.equal(resolveOwner('own_' + s).uid, uid);
    assert.throws(() => resolveOwner('__nobody_' + s), /用户不存在/);
    assert.throws(() => resolveOwner('  '), /请输入新所有者/);
  } finally { dropUsers(uid); }
});

test('changeOwner reassigns uid and keeps the denormalized username in sync', () => {
  const s = Date.now().toString(36);
  const a = makeUser('oa_' + s), b = makeUser('ob_' + s);
  const id = Number(db.prepare('INSERT INTO discussions(uid,username,board,title,content) VALUES(?,?,?,?,?)')
    .run(a, 'oa_' + s, 'academic', 'ownertest_' + s, 'c').lastInsertRowid);
  try {
    const r = changeOwner('discussion', id, String(b));
    assert.equal(r.uid, b);
    const row = db.prepare('SELECT uid,username FROM discussions WHERE id=?').get(id);
    assert.equal(row.uid, b);
    assert.equal(row.username, 'ob_' + s);
    const listed = listOwnerItems('discussion', { q: 'ownertest_' + s }).items.find(x => x.id === id);
    assert.equal(listed.uid, b);
    assert.equal(listed.username, 'ob_' + s);
    assert.match(String(listed.title), /ownertest_/);
  } finally {
    db.prepare('DELETE FROM discussions WHERE id=?').run(id);
    dropUsers(a, b);
  }
});

test('a failed reassignment leaves the row untouched', () => {
  const s = Date.now().toString(36);
  const a = makeUser('oa2_' + s);
  const id = Number(db.prepare('INSERT INTO discussions(uid,username,board,title,content) VALUES(?,?,?,?,?)')
    .run(a, 'oa2_' + s, 'academic', 'ownertest2_' + s, 'c').lastInsertRowid);
  try {
    assert.throws(() => changeOwner('discussion', id, '__missing_' + s), /用户不存在/);
    assert.equal(db.prepare('SELECT uid FROM discussions WHERE id=?').get(id).uid, a);
  } finally {
    db.prepare('DELETE FROM discussions WHERE id=?').run(id);
    dropUsers(a);
  }
});

test('unknown content types and missing rows are rejected', () => {
  const s = Date.now().toString(36);
  const a = makeUser('oa3_' + s);
  try {
    assert.throws(() => changeOwner('not_a_type', 1, String(a)), /不支持的内容类型/);
    assert.throws(() => changeOwner('problem', 0, String(a)), /记录编号不正确/);
    assert.throws(() => changeOwner('problem', 999999999, String(a)), /内容不存在/);
  } finally { dropUsers(a); }
});

test('teams reject assigning an owner who already owns another team', () => {
  const s = Date.now().toString(36);
  const a = makeUser('ota_' + s), b = makeUser('otb_' + s), c = makeUser('otc_' + s);
  const id = Number(db.prepare('INSERT INTO teams(name,owner_uid) VALUES(?,?)').run('ota_' + s, a).lastInsertRowid);
  try {
    db.prepare('INSERT INTO teams(name,owner_uid) VALUES(?,?)').run('otb_' + s, b);
    assert.throws(() => changeOwner('team', id, String(b)), /其他队伍的所有者/);
    assert.equal(db.prepare('SELECT owner_uid FROM teams WHERE id=?').get(id).owner_uid, a);
    changeOwner('team', id, String(c));
    assert.equal(db.prepare('SELECT owner_uid FROM teams WHERE id=?').get(id).owner_uid, c);
  } finally {
    db.prepare('DELETE FROM teams WHERE name IN (?,?)').run('ota_' + s, 'otb_' + s);
    dropUsers(a, b, c);
  }
});
