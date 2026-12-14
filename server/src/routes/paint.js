import { isSuperUser } from '../auth.js';
import {
  paintEnabled, setPaintEnabled, initPaintboard, shutdownPaintboard,
  getPaintStatus, resetPaintboard, adminPaintPixels,
} from '../core/paintboard.js';
import { ok, fail, needLogin, parseId } from './router.js';
import { myAccessKey, listAccessKeys, createAdminKey, revokeKey, batchAccessKeys } from '../core/paint.js';

// The board is served directly by the main process under /paint-api/*, so the
// HTTP handler in index.js answers getboard/gettoken before the JSON router
// ever sees them. This router keeps the account/admin endpoints.

export function registerPaintRoutes(r) {
  r.get('/api/paint/my-key', ctx => {
    const u = needLogin(ctx);
    return ok({ access_key: myAccessKey(u.uid), uid: u.uid });
  });

  r.get('/api/admin/paint/keys', ctx => {
    if (!ctx.user || !isSuperUser(ctx.user)) fail('只有超级管理员可以查看 Access key', 403);
    return ok({ keys: listAccessKeys(parseInt(ctx.query.uid || '0', 10) || 0) });
  });

  r.post('/api/admin/paint/keys', ctx => {
    if (!ctx.user || !isSuperUser(ctx.user)) fail('只有超级管理员可以签发 Access key', 403);
    const uid = parseInt(ctx.body.uid, 10);
    if (!Number.isFinite(uid) || uid <= 0) fail('无效的 UID', 400);
    return ok({ item: createAdminKey(uid) });
  });

  r.post('/api/admin/paint/keys/:id/revoke', ctx => {
    if (!ctx.user || !isSuperUser(ctx.user)) fail('只有超级管理员可以撤销 Access key', 403);
    if (!revokeKey(parseId(ctx, 'id'))) fail('记录不存在', 404);
    return ok({ ok: true });
  });

  // Batch lookup/issue: accepts { uids: [1, 2, ...] } (max 200) and reuses an
  // existing user key for each uid instead of creating duplicates.
  r.post('/api/admin/paint/keys/batch', ctx => {
    if (!ctx.user || !isSuperUser(ctx.user)) fail('只有超级管理员可以批量获取 Access key', 403);
    const uids = ctx.body?.uids;
    if (!Array.isArray(uids) || !uids.length) fail('请提供 UID 列表', 400);
    if (uids.length > 200) fail('一次最多查询 200 个 UID', 400);
    return ok({ items: batchAccessKeys(uids) });
  });

  // Admin paint bypasses token and cooldown. Accepts { pixels: [[x,y,r,g,b], ...] }.
  r.post('/api/admin/paint/pixels', ctx => {
    if (!ctx.user || !isSuperUser(ctx.user)) fail('只有超级管理员可以管理绘制', 403);
    if (!paintEnabled()) fail('画板未启用', 409);
    const pixels = ctx.body?.pixels;
    if (!Array.isArray(pixels) || !pixels.length) fail('请提供像素数据', 400);
    if (pixels.length > 10000) fail('一次最多绘制 10000 个像素', 400);
    return ok({ painted: adminPaintPixels(pixels) });
  });

  function paintAdmin(ctx) {
    if (!ctx.user || !isSuperUser(ctx.user)) fail('只有超级管理员可以管理冬日绘版', 403);
  }

  r.get('/api/admin/paint/status', ctx => {
    paintAdmin(ctx);
    return ok({ enabled: !!paintEnabled(), running: !!paintEnabled(), ...getPaintStatus() });
  });

  r.post('/api/admin/paint/enable', async ctx => {
    paintAdmin(ctx);
    setPaintEnabled(true);
    await initPaintboard();
    return ok({ enabled: true, running: true, ...getPaintStatus() });
  });

  r.post('/api/admin/paint/disable', ctx => {
    paintAdmin(ctx);
    setPaintEnabled(false);
    shutdownPaintboard();
    return ok({ enabled: false, running: false });
  });

  r.post('/api/admin/paint/reset', async ctx => {
    paintAdmin(ctx);
    const wasEnabled = paintEnabled();
    resetPaintboard();
    if (wasEnabled) await initPaintboard();
    return ok({ cleared: true, restarted: !!paintEnabled(), running: !!paintEnabled(), ...getPaintStatus() });
  });
}
