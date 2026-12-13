import test from 'node:test';
import assert from 'node:assert/strict';
import { initDb, db } from '../src/db.js';
import { wsHub } from '../src/ws.js';
import { sendMessage } from '../src/core/messages.js';

test('sendMessage pushes a message event carrying the recipient unread count', t => {
  initDb();
  const stamp = Date.now();
  const sender = 980000000 + (stamp % 1000);
  const receiver = sender + 1;
  const insert = db.prepare('INSERT INTO users(uid,username,salt,password_hash) VALUES(?,?,?,?)');
  insert.run(sender, `ws_sender_${stamp}`, 'x', 'x');
  insert.run(receiver, `ws_receiver_${stamp}`, 'x', 'x');

  const original = wsHub.pushToUser;
  const pushed = [];
  wsHub.pushToUser = (uid, type, data) => { pushed.push({ uid, type, data }); return 1; };
  t.after(() => {
    wsHub.pushToUser = original;
    const ids = db.prepare('SELECT id FROM private_conversations WHERE user_a IN (?,?) AND user_b IN (?,?)').all(sender, receiver, sender, receiver).map(r => r.id);
    for (const id of ids) db.prepare('DELETE FROM private_messages WHERE conversation_id=?').run(id);
    db.prepare('DELETE FROM private_conversations WHERE user_a IN (?,?) AND user_b IN (?,?)').run(sender, receiver, sender, receiver);
    db.prepare('DELETE FROM notifications WHERE uid=?').run(receiver);
    db.prepare('DELETE FROM users WHERE uid IN (?,?)').run(sender, receiver);
  });

  sendMessage(sender, receiver, 'hello over ws');

  const msgEvent = pushed.find(p => p.type === 'message');
  assert.ok(msgEvent, 'a message event must be pushed');
  assert.equal(msgEvent.uid, receiver);
  assert.equal(typeof msgEvent.data.unread, 'number');
  assert.ok(msgEvent.data.unread >= 1);

  // The notification mirror also goes out and carries its own unread count.
  const notifEvent = pushed.find(p => p.type === 'notification');
  assert.ok(notifEvent, 'a notification event must be pushed');
  assert.equal(typeof notifEvent.data.unread, 'number');
});
