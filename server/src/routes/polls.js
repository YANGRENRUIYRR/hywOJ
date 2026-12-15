import { ok, needLogin } from './router.js';
import { intOr } from '../util.js';
import { getPoll, votePoll, closePoll } from '../core/polls.js';

// 投票已并入讨论区：不再提供独立的投票列表/创建接口，
// 只保留投票器需要的投票与结束（开/关）两个接口。
export function registerPollRoutes(r) {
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
}
