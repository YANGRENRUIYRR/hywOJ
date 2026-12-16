import { ok, fail, needLogin } from './router.js';
import { isSuperUser } from '../permissions.js';
import { listOwnerTypes, listOwnerItems, resolveOwner, changeOwner } from '../core/owners.js';

// Content-owner reassignment is a superadmin-only operation. A permission-bit
// admin must not be able to move other users' content onto themselves.
export function registerOwnerRoutes(r) {
  function onlySuper(ctx) {
    needLogin(ctx);
    if (!isSuperUser(ctx.user)) fail('只有超级管理员可以更改内容所有者', 403);
    return ctx.user;
  }

  r.get('/api/admin/owners/types', ctx => {
    onlySuper(ctx);
    return ok({ types: listOwnerTypes() });
  });

  // Find a candidate owner by uid or exact username/nickname (for the picker).
  r.get('/api/admin/owners/lookup', ctx => {
    onlySuper(ctx);
    if (!String(ctx.query.q || '').trim()) return ok({ user: null });
    try { return ok({ user: resolveOwner(ctx.query.q) }); }
    catch { return ok({ user: null }); }
  });

  r.get('/api/admin/owners/items', ctx => {
    onlySuper(ctx);
    return ok(listOwnerItems(ctx.query.type, {
      q: ctx.query.q, page: ctx.query.page, size: ctx.query.size,
    }));
  });

  r.post('/api/admin/owners/change', ctx => {
    onlySuper(ctx);
    const { type, id, owner } = ctx.body || {};
    if (!String(owner ?? '').trim()) fail('请输入新所有者的 UID 或用户名');
    return ok(changeOwner(type, id, owner));
  });
}
