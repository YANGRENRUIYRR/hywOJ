import http from 'node:http';
import { ensurePaintRunning } from './core/paint-process.js';

export const PAINT_PORT = parseInt(process.env.HYWOJ_PAINT_PORT || '8775', 10);

function upstream(pathname, search) {
  return { host: '127.0.0.1', port: PAINT_PORT, path: pathname + (search || '') };
}

async function ensureReady() {
  // ensurePaintRunning never rejects, but guard the proxy path so a future
  // change can never leave a request hanging or an unhandled rejection.
  try { await ensurePaintRunning(); } catch { /* continue and let proxy fail normally */ }
}

export async function proxyPaintRequest(req, res, url) {
  // Self-heal: if the feature is enabled but the child died, bring it back
  // before forwarding, otherwise every board request fails until manual action.
  await ensureReady();
  const target = upstream(url.pathname.replace(/^\/paint-api/, ''), url.search);
  const headers = { ...req.headers };
  delete headers.host;
  headers['x-forwarded-host'] = req.headers.host || '';
  const options = { hostname: target.host, port: target.port, path: target.path, method: req.method, headers };
  const proxyReq = http.request(options, proxyRes => {
    res.writeHead(proxyRes.statusCode || 502, proxyRes.headers);
    proxyRes.pipe(res);
  });
  proxyReq.on('error', () => {
    if (!res.headersSent) res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: '冬日绘版服务未启动' }));
  });
  req.pipe(proxyReq);
}

export async function proxyPaintUpgrade(req, socket, head, pathname, search) {
  // Same self-heal for WebSocket upgrades (the live drawing channel).
  await ensureReady();
  const target = upstream(pathname.replace(/^\/paint-api/, ''), search);
  const headers = { ...req.headers };
  delete headers.host;
  const proxyReq = http.request({
    hostname: target.host, port: target.port, path: target.path, method: 'GET', headers,
  });
  proxyReq.on('upgrade', (proxyRes, proxySocket, proxyHead) => {
    socket.write('HTTP/1.1 101 Switching Protocols\r\n');
    for (const [k, v] of Object.entries(proxyRes.headers)) {
      if (Array.isArray(v)) socket.write(`${k}: ${v.join(', ')}\r\n`);
      else if (v !== undefined) socket.write(`${k}: ${v}\r\n`);
    }
    socket.write('\r\n');
    if (proxyHead.length) socket.write(proxyHead);
    proxySocket.pipe(socket);
    socket.pipe(proxySocket);
    if (head.length) proxySocket.write(head);
  });
  proxyReq.on('error', () => {
    socket.write('HTTP/1.1 502 Bad Gateway\r\n\r\n');
    socket.destroy();
  });
  proxyReq.end();
}
