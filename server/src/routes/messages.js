import { ok, fail, needLogin, parseId, HttpError } from './router.js';
import {
  sendMessage, conversations, messagesWith, unreadCount, markConversationRead,
  listBlocks, blockUser, unblockUser, openConversationByQuery, searchUsersForConversation,
} from '../core/messages.js';
import { publicUser } from '../core/users.js';
import { db } from '../db.js';

export function registerMessageRoutes(r) {
  r.get('/api/messages', ctx => { const u = needLogin(ctx); return ok({ conversations: conversations(u.uid), unread: unreadCount(u.uid) }); });
  // Candidate picker for new conversations: up to 10 best matches by
  // uid/username/nickname, sharing at least one character with the query.
  r.post('/api/messages/search-users', ctx => {
    const u = needLogin(ctx);
    const q = String(ctx.body?.q ?? '').trim();
    if (!q) return ok({ users: [] });
    return ok({ users: searchUsersForConversation(u.uid, q) });
  });
  // Open or create a conversation by uid, exact username or exact nickname.
  // The picker above first shows candidates so a query cannot resolve to a wrong peer.
  r.post('/api/messages/open', ctx => {
    const u = needLogin(ctx);
    let res;
    try { res = openConversationByQuery(u.uid, ctx.body?.q); }
    catch (e) { throw new HttpError(400, e.message); }
    const peer = db.prepare('SELECT * FROM users WHERE uid=?').get(res.uid);
    return ok({ uid: res.uid, peer: publicUser(peer) });
  });
  r.get('/api/messages/:uid', ctx => {
    const u = needLogin(ctx);
    const peer = db.prepare('SELECT * FROM users WHERE uid=?').get(parseId(ctx, 'uid'));
    if (!peer) fail('用户不存在', 404);
    // Page size is fixed by the server; client-supplied size is ignored.
    return ok({ peer: publicUser(peer), ...messagesWith(u.uid, peer.uid, { page: ctx.query.page, size: 50 }) });
  });
  r.post('/api/messages/send', ctx => {
    const u = needLogin(ctx);
    return ok({ id: sendMessage(u.uid, ctx.body.to_uid, ctx.body.content, u.username) }, { status: 201 });
  });
  r.post('/api/messages/read/:uid', ctx => { const u = needLogin(ctx); markConversationRead(u.uid, parseId(ctx, 'uid')); return ok({ ok: true }); });

  r.get('/api/blocks', ctx => { const u = needLogin(ctx); return ok({ blocks: listBlocks(u.uid) }); });
  r.post('/api/blocks/:uid', ctx => { const u = needLogin(ctx); blockUser(u.uid, parseId(ctx, 'uid')); return ok({ ok: true }); });
  r.del('/api/blocks/:uid', ctx => { const u = needLogin(ctx); unblockUser(u.uid, parseId(ctx, 'uid')); return ok({ ok: true }); });
}
