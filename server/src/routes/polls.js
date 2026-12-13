import { ok, fail, needLogin } from './router.js';
import { intOr } from '../util.js';
import { listPolls, getPoll, createPoll, votePoll, closePoll, deletePoll } from '../core/polls.js';

export function registerPollRoutes(r) {
  r.get('/api/polls', ctx => ok(listPolls({
    page: ctx.query.page, size: ctx.query.size, viewer: ctx.user ? ctx.user.uid : 0,
  })));

  r.get('/api/polls/:id', ctx => {
    const p = getPoll(intOr(ctx.params.id, 0), ctx.user ? ctx.user.uid : 0);
    if (!p) fail('投票不存在', 404);
    return ok(p);
  });

  r.post('/api/polls', ctx => {
    const u = needLogin(ctx);
    const id = createPoll(u, ctx.body || {});
    return ok({ id }, { status: 201 });
  });

  r.post('/api/polls/:id/vote', ctx => {
    const u = needLogin(ctx);
    votePoll(u, intOr(ctx.params.id, 0), ctx.body ? ctx.body.opt_ids : null);
    return ok(getPoll(intOr(ctx.params.id, 0), u.uid));
  });

  r.post('/api/polls/:id/close', ctx => {
    const u = needLogin(ctx);
    closePoll(u, intOr(ctx.params.id, 0), !!(ctx.body && ctx.body.reopen));
    return ok({ ok: true });
  });

  r.del('/api/polls/:id', ctx => {
    const u = needLogin(ctx);
    deletePoll(u, intOr(ctx.params.id, 0));
    return ok({ ok: true });
  });
}
