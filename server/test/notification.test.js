import test from 'node:test';
import assert from 'node:assert/strict';
import { initDb, db } from '../src/db.js';
import { notify, setNotifySink } from '../src/auth.js';

test('notify publishes a notification event to the registered sink', t => {
  initDb();
  const uid = 987654321;
  const calls = [];
  setNotifySink((...args) => calls.push(args));
  t.after(() => {
    setNotifySink(null);
    db.prepare('DELETE FROM notifications WHERE uid=?').run(uid);
  });

  const id = notify(uid, 'system', 'hello', 'body', '/inbox', 0, '');
  assert.ok(id > 0);
  assert.equal(calls.length, 1);
  const [to, type, payload] = calls[0];
  assert.equal(to, uid);
  assert.equal(type, 'notification');
  assert.equal(payload.id, id);
  assert.equal(payload.kind, 'system');
  assert.equal(payload.title, 'hello');
  assert.equal(payload.body, 'body');
  assert.ok(payload.unread >= 1);

  // A notice the user caused themselves is neither stored nor broadcast.
  const before = calls.length;
  assert.equal(notify(uid, 'system', 'self', '', '', uid, 'me'), 0);
  assert.equal(calls.length, before);

  // Unregistering the sink keeps notify working (write only, no delivery).
  setNotifySink(null);
  const id2 = notify(uid, 'system', 'offline');
  assert.ok(id2 > 0);
  assert.equal(calls.length, before);
});
