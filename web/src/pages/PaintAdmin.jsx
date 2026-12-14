import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Card } from '../components/Common.jsx';
import { get, post } from '../api.js';
import { useApp } from '../context.jsx';

const BOARD_W = 2500;
const BOARD_H = 500;
const OP_EVENT = 0xfa;
const OP_PING = 0xfc;
const OP_PONG = 0xfb;

const PALETTE = [
  '#ffffff', '#000000', '#ff0000', '#ff7f00', '#ffff00', '#00ff00', '#00ffff', '#0000ff',
  '#7f00ff', '#ff00ff', '#ffb6c1', '#a0522d', '#8b4513', '#808080', '#c0c0c0', '#1e90ff',
  '#32cd32', '#ffd700', '#ff69b4', '#00ced1', '#9932cc', '#ff4500', '#2f6fe8', '#7cfc00',
];

function hexToRgb(hex) {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

export default function PaintAdmin() {
  const { me, toast } = useApp();
  const canvasRef = useRef(null);
  const wrapRef = useRef(null);
  const wsRef = useRef(null);
  const boardRef = useRef(new Uint8Array(BOARD_W * BOARD_H * 3));
  const imageDataRef = useRef(null);
  const reconnectRef = useRef(null);
  const stoppedRef = useRef(false);
  const hadConnRef = useRef(false);

  const [status, setStatus] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [color, setColor] = useState('#ff0000');
  const [hover, setHover] = useState(null);
  const [pan, setPan] = useState(null);
  const [panMode, setPanMode] = useState(false);
  const [conn, setConn] = useState('未连接');
  const [uidText, setUidText] = useState('');
  const [batch, setBatch] = useState([]);
  const [busy, setBusy] = useState(false);

  const colorRgb = useMemo(() => hexToRgb(color), [color]);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!imageDataRef.current || imageDataRef.current.data.length !== BOARD_W * BOARD_H * 4) {
      imageDataRef.current = ctx.createImageData(BOARD_W, BOARD_H);
    }
    const dst = imageDataRef.current.data;
    const src = boardRef.current;
    for (let i = 0, j = 0; i < src.length; i += 3, j += 4) {
      dst[j] = src[i]; dst[j + 1] = src[i + 1]; dst[j + 2] = src[i + 2]; dst[j + 3] = 255;
    }
    ctx.putImageData(imageDataRef.current, 0, 0);
  }, []);

  const loadBoard = useCallback(async () => {
    try {
      const res = await fetch('/paint-api/api/paintboard/getboard', { cache: 'no-store' });
      if (!res.ok) throw new Error(await res.text());
      const bmp = await createImageBitmap(await res.blob());
      const scratch = document.createElement('canvas');
      scratch.width = BOARD_W; scratch.height = BOARD_H;
      const sctx = scratch.getContext('2d', { willReadFrequently: true });
      sctx.drawImage(bmp, 0, 0, BOARD_W, BOARD_H);
      bmp.close?.();
      const rgba = sctx.getImageData(0, 0, BOARD_W, BOARD_H).data;
      const dst = boardRef.current;
      for (let i = 0, j = 0; i < dst.length; i += 3, j += 4) {
        dst[i] = rgba[j]; dst[i + 1] = rgba[j + 1]; dst[i + 2] = rgba[j + 2];
      }
      draw();
    } catch (e) {
      toast('读取画板失败：' + e.message, 'error');
    }
  }, [draw, toast]);

  const handleMessage = useCallback(ev => {
    if (typeof ev.data === 'string') return;
    const b = new Uint8Array(ev.data);
    let i = 0;
    while (i < b.length) {
      const op = b[i];
      if (op === OP_EVENT && i + 7 <= b.length) {
        const packed = b[i + 1] | (b[i + 2] << 8) | (b[i + 3] << 16);
        const x = packed & 0x0fff, y = (packed >>> 12) & 0x01ff;
        if (x < BOARD_W && y < BOARD_H) {
          const idx = (y * BOARD_W + x) * 3;
          boardRef.current[idx] = b[i + 4];
          boardRef.current[idx + 1] = b[i + 5];
          boardRef.current[idx + 2] = b[i + 6];
          draw();
        }
        i += 7;
      } else if (op === OP_PING) {
        if (wsRef.current?.readyState === WebSocket.OPEN) wsRef.current.send(new Uint8Array([OP_PONG]));
        i += 1;
      } else break;
    }
  }, [draw]);

  const connect = useCallback(() => {
    if (stoppedRef.current) return;
    if (wsRef.current && (wsRef.current.readyState === WebSocket.OPEN || wsRef.current.readyState === WebSocket.CONNECTING)) return;
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    let ws;
    try { ws = new WebSocket(`${proto}//${location.host}/paint-api/api/paintboard/ws`); }
    catch { return; }
    ws.binaryType = 'arraybuffer';
    wsRef.current = ws;
    setConn('连接中…');
    ws.onopen = () => {
      setConn('已连接（实时同步）');
      if (hadConnRef.current) loadBoard();
      hadConnRef.current = true;
    };
    ws.onclose = () => {
      if (wsRef.current !== ws) return;
      wsRef.current = null;
      if (stoppedRef.current) { setConn('已断开'); return; }
      setConn('连接已断开，正在重连…');
      clearTimeout(reconnectRef.current);
      reconnectRef.current = setTimeout(connect, 2000);
    };
    ws.onerror = () => {};
    ws.onmessage = handleMessage;
  }, [handleMessage, loadBoard]);

  const fitZoom = useCallback(() => {
    const wrap = wrapRef.current;
    if (!wrap) return 1;
    return Math.min(12, Math.max(0.08, Math.round(((wrap.clientWidth - 48) / BOARD_W) * 1000) / 1000));
  }, []);

  const refreshStatus = useCallback(async () => {
    try { setStatus(await get('/admin/paint/status')); }
    catch (e) { toast(e.message, 'error'); }
  }, [toast]);

  useEffect(() => {
    if (me?.level !== 'super') return;
    refreshStatus();
    stoppedRef.current = false;
    loadBoard();
    connect();
    return () => {
      stoppedRef.current = true;
      clearTimeout(reconnectRef.current);
      const ws = wsRef.current;
      wsRef.current = null;
      try { ws?.close(); } catch { /* ignore */ }
    };
  }, [me?.level, refreshStatus, loadBoard, connect]);

  useEffect(() => { setZoom(fitZoom()); }, [fitZoom]);

  const run = async (fn, msg) => {
    setBusy(true);
    try {
      const r = await fn();
      if (msg) toast(msg);
      await refreshStatus();
      return r;
    } catch (e) {
      toast(e.message, 'error');
      return null;
    } finally {
      setBusy(false);
    }
  };

  function toBoardCoords(ev) {
    const rect = canvasRef.current.getBoundingClientRect();
    const scaleX = BOARD_W / rect.width, scaleY = BOARD_H / rect.height;
    return { x: Math.floor((ev.clientX - rect.left) * scaleX), y: Math.floor((ev.clientY - rect.top) * scaleY) };
  }

  // Send pixels straight to the admin HTTP endpoint (no token, no cooldown).
  // The server broadcasts 0xFA back to this socket, which updates the canvas.
  async function paintPixels(pixels) {
    if (!status?.enabled) { toast('请先启用画板', 'error'); return; }
    try {
      await post('/admin/paint/pixels', { pixels });
    } catch (e) {
      toast(e.message, 'error');
    }
  }

  function onCanvasDown(ev) {
    if (panMode) return;
    if (ev.pointerType === 'mouse' && ev.button !== 0) return;
    ev.preventDefault();
    const p = toBoardCoords(ev);
    if (p.x < 0 || p.y < 0 || p.x >= BOARD_W || p.y >= BOARD_H) return;
    canvasRef.current.setPointerCapture?.(ev.pointerId);
    setPan({ x: p.x, y: p.y });
    paintPixels([[p.x, p.y, ...colorRgb]]);
  }

  function onCanvasMove(ev) {
    const p = toBoardCoords(ev);
    setHover(p.x >= 0 && p.y >= 0 && p.x < BOARD_W && p.y < BOARD_H ? p : null);
    if (!pan || panMode) return;
    // Only paint when crossing into a new pixel, to limit request volume.
    if (p.x === pan.x && p.y === pan.y) return;
    if (p.x < 0 || p.y < 0 || p.x >= BOARD_W || p.y >= BOARD_H) return;
    setPan({ x: p.x, y: p.y });
    paintPixels([[p.x, p.y, ...colorRgb]]);
  }

  function onCanvasUp() { setPan(null); }

  function onViewportDown(ev) {
    if (panMode && ev.target === wrapRef.current) {
      ev.preventDefault();
      setPan({ px: ev.clientX, py: ev.clientY, ox: offset.x, oy: offset.y, viewport: true });
    }
  }
  function onViewportMove(ev) {
    if (!pan?.viewport) return;
    setOffset({ x: pan.ox + (ev.clientX - pan.px), y: pan.oy + (ev.clientY - pan.py) });
  }

  async function doBatch() {
    const uids = uidText.split(/[\s,，、]+/).map(s => s.trim()).filter(Boolean);
    if (!uids.length) { toast('请输入 UID', 'error'); return; }
    const r = await run(() => post('/admin/paint/keys/batch', { uids: uids.slice(0, 200) }));
    if (r) setBatch(r.items || []);
  }

  async function copyAll() {
    const lines = batch.filter(x => x.access_key).map(x => `${x.uid} ${x.access_key}`);
    if (!lines.length) { toast('没有可复制的 Access Key', 'error'); return; }
    try { await navigator.clipboard.writeText(lines.join('\n')); toast(`已复制 ${lines.length} 条`); }
    catch { toast('复制失败', 'error'); }
  }

  if (me?.level !== 'super') {
    return <Card title="冬日绘版 · 管理"><p className="errbox">只有超级管理员可以使用绘版管理。</p></Card>;
  }

  const canvasStyle = {
    width: BOARD_W * zoom, height: BOARD_H * zoom,
    transform: `translate(${offset.x}px, ${offset.y}px)`,
    imageRendering: 'pixelated', cursor: panMode ? 'crosshair' : 'crosshair',
    touchAction: 'none', display: 'block',
  };

  return (
    <div className="paint-page">
      <Card title="❄ 冬日绘版 · 管理台" extra={
        <div className="row" style={{ gap: 8 }}>
          <button className="btn sm" onClick={refreshStatus}>刷新状态</button>
          <a className="btn sm" href="/paintboard">前往画板</a>
        </div>
      }>
        <div className="row wrap" style={{ gap: 12 }}>
          <span className={'tag ' + (status?.enabled ? 'green' : 'grey')}>{status ? (status.enabled ? '已启用' : '已关闭') : '加载中…'}</span>
          {status && <>
            <span className="meta">{status.data_files || 0} 个数据文件 · {((status.data_bytes || 0) / 1048576).toFixed(2)} MiB</span>
            <span className="meta">WS：{conn}</span>
          </>}
        </div>
        <div className="row wrap" style={{ gap: 8, marginTop: 12 }}>
          {status && !status.enabled
            ? <button className="btn primary" disabled={busy} onClick={() => run(() => post('/admin/paint/enable', {}), '画板已启用')}>启用画板</button>
            : <button className="btn" disabled={busy} onClick={() => run(() => post('/admin/paint/disable', {}), '画板已关闭（数据已保留）')}>关闭画板</button>}
          <button className="btn danger" disabled={busy} onClick={() => {
            if (!confirm('确定清零画板？这会删除全部绘画与 Token 并重新初始化默认图案，不可撤销！')) return;
            run(async () => { const r = await post('/admin/paint/reset', {}); toast(`已清零${r.restarted ? '并重启画板' : ''}`); });
          }}>清零画板</button>
          <button className="btn sm" disabled={busy} onClick={() => run(() => post('/admin/paint/enable', {}), '画板已重启')}>重启画板</button>
        </div>
      </Card>

      <Card title="无冷却绘制" extra={<span className="meta">超管专用 · 不受 1 秒冷却限制</span>}>
        <div className="paint-toolbar">
          <div className="row wrap" style={{ gap: 6 }}>
            {PALETTE.map(c => <button key={c} title={c} onClick={() => setColor(c)}
              aria-label={'颜色 ' + c}
              style={{ width: 22, height: 22, padding: 0, border: color === c ? '2px solid var(--primary)' : '1px solid var(--border)', borderRadius: 4, background: c }} />)}
          </div>
          <div className="row" style={{ gap: 8, marginLeft: 'auto' }}>
            <span className="meta">缩放</span>
            <button className="btn sm" onClick={() => setZoom(z => Math.max(0.08, +(z / 1.25).toFixed(3)))}>−</button>
            <span className="meta" style={{ minWidth: 42, textAlign: 'center' }}>{Math.round(zoom * 100)}%</span>
            <button className="btn sm" onClick={() => setZoom(z => Math.min(12, +(z * 1.25).toFixed(3)))}>+</button>
            <button className="btn sm" onClick={() => { setZoom(fitZoom()); setOffset({ x: 0, y: 0 }); }}>适应长度</button>
            <button type="button" className={`btn sm${panMode ? ' primary' : ''}`} onClick={() => setPanMode(v => !v)}>
              <i className={`fa-solid ${panMode ? 'fa-hand-pointer' : 'fa-hand'}`} aria-hidden="true" /> {panMode ? '平移中' : '平移模式'}
            </button>
          </div>
        </div>
        <div className="paint-hint meta">
          点击或拖动画布绘画（超管免冷却、免 Token）· 平移模式下拖拽移动画布
          {hover && <span> · 坐标 ({hover.x}, {hover.y})</span>}
        </div>
      </Card>

      <div className="paint-viewport" ref={wrapRef}
        onWheel={e => { e.preventDefault(); setZoom(z => Math.min(12, Math.max(0.08, z * (e.deltaY > 0 ? 0.9 : 1.1)))); }}
        onPointerDown={onViewportDown} onPointerMove={onViewportMove} onPointerUp={() => setPan(null)} onPointerLeave={() => setPan(null)}>
        <canvas ref={canvasRef} width={BOARD_W} height={BOARD_H} style={canvasStyle}
          onPointerDown={onCanvasDown} onPointerMove={onCanvasMove}
          onPointerUp={onCanvasUp} onPointerLeave={onCanvasUp} />
      </div>

      <Card title="批量获取 Access Key" extra={<button className="btn sm" onClick={copyAll}>复制全部</button>}>
        <div className="meta" style={{ marginBottom: 10 }}>
          输入 UID（空格、逗号或换行分隔，最多 200 个）。已有有效 Key 会直接复用，不会重复签发；新签发的均为 UUID 格式。
        </div>
        <textarea className="input" rows={3} style={{ width: '100%', marginBottom: 10 }}
          placeholder="例如：1 2 3, 100, 200" value={uidText} onChange={e => setUidText(e.target.value)} />
        <button className="btn primary" disabled={busy} onClick={doBatch}>批量获取</button>
        {batch.length > 0 && <div className="table-wrap" style={{ marginTop: 14 }}>
          <table className="tbl">
            <thead><tr><th>UID</th><th>Access Key</th><th>结果</th><th>操作</th></tr></thead>
            <tbody>{batch.map((x, i) => <tr key={i}>
              <td className="num">{x.uid}</td>
              <td><code>{x.access_key || '—'}</code></td>
              <td className="meta">{x.error ? x.error : (x.created ? '新签发' : '复用已有')}</td>
              <td>{x.access_key && <button className="btn sm" onClick={async () => {
                try { await navigator.clipboard.writeText(x.access_key); toast('已复制'); } catch { toast('复制失败', 'error'); }
              }}>复制</button>}</td>
            </tr>)}</tbody>
          </table>
        </div>}
      </Card>
    </div>
  );
}
