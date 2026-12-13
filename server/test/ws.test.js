import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import WebSocket from 'ws';
import { createWebSocketHub } from '../src/ws.js';

function startHubServer(hub) {
  const server = http.createServer();
  server.on('upgrade', (req, socket, head) => hub.handleUpgrade(req, socket, head));
  return new Promise(resolve => {
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

function nextMessage(ws) {
  return new Promise(resolve => ws.once('message', data => resolve(JSON.parse(data.toString()))));
}

function nextEvent(ws, event) {
  return new Promise((resolve, reject) => {
    ws.once(event, resolve);
    ws.once('error', reject);
  });
}

test('upgrade is rejected without a valid session', async t => {
  const hub = createWebSocketHub(() => null);
  const { server, port } = await startHubServer(hub);
  t.after(() => new Promise(resolve => server.close(resolve)));
  const ws = new WebSocket(`ws://127.0.0.1:${port}/api/ws`);
  const error = await nextEvent(ws, 'error');
  assert.match(String(error.message), /401/);
  ws.terminate();
});

test('upgrade rejects a cross-site Origin', async t => {
  const hub = createWebSocketHub(() => ({ uid: 1 }));
  const { server, port } = await startHubServer(hub);
  t.after(() => new Promise(resolve => server.close(resolve)));
  const ws = new WebSocket(`ws://127.0.0.1:${port}/api/ws`, { headers: { Origin: 'https://evil.example' } });
  const error = await nextEvent(ws, 'error');
  assert.match(String(error.message), /403/);
  ws.terminate();
});

test('pushToUser delivers only to the target uid', async t => {
  const tokens = { a: 1, b: 2 };
  const hub = createWebSocketHub(req => {
    const token = String(req.headers.cookie || '').match(/oj_token=([^;]+)/)?.[1];
    return tokens[token] ? { uid: tokens[token] } : null;
  });
  const { server, port } = await startHubServer(hub);
  t.after(async () => { hub.close(); await new Promise(resolve => server.close(resolve)); });

  const opts = token => ({ headers: { Cookie: `oj_token=${token}`, Origin: `http://127.0.0.1:${port}` } });
  const a = new WebSocket(`ws://127.0.0.1:${port}/api/ws`, opts('a'));
  const b = new WebSocket(`ws://127.0.0.1:${port}/api/ws`, opts('b'));
  const readyA = nextMessage(a);
  const readyB = nextMessage(b);
  await Promise.all([nextEvent(a, 'open'), nextEvent(b, 'open')]);
  assert.equal((await readyA).type, 'ready');
  assert.equal((await readyB).type, 'ready');

  const gotA = nextMessage(a);
  let leaked = null;
  b.once('message', data => { leaked = data; });
  assert.equal(hub.pushToUser(1, 'message', { id: 42, content: 'hi' }), 1);
  const payload = await gotA;
  assert.equal(payload.type, 'message');
  assert.deepEqual(payload.data, { id: 42, content: 'hi' });
  await new Promise(resolve => setTimeout(resolve, 50));
  assert.equal(leaked, null);
  a.close();
  b.close();
});

test('client ping is answered without broadcasting', async t => {
  const hub = createWebSocketHub(() => ({ uid: 3 }));
  const { server, port } = await startHubServer(hub);
  t.after(async () => { hub.close(); await new Promise(resolve => server.close(resolve)); });
  const ws = new WebSocket(`ws://127.0.0.1:${port}/api/ws`);
  const ready = nextMessage(ws);
  await nextEvent(ws, 'open');
  assert.equal((await ready).type, 'ready');
  const pong = nextMessage(ws);
  ws.send(JSON.stringify({ type: 'ping', t: 7 }));
  assert.deepEqual(await pong, { type: 'pong', t: 7 });
  ws.close();
});
