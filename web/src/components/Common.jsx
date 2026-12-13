import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Link } from 'react-router-dom';
import { useApp } from '../context.jsx';

export function Card({ title, extra, children, className = '', tight = false }) {
  return (
    <motion.section className={`card ${tight ? 'tight' : ''} ${className}`}
      initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .3 }}>
      {(title || extra) && <div className="card-head">
        {title ? <h2 className="card-title">{title}</h2> : <span />}
        {extra}
      </div>}
      {children}
    </motion.section>
  );
}

export function Empty({ text = '暂无数据', icon = 'fa-solid fa-xmark' }) {
  // Match Font Awesome class names: fa-solid / fa-regular / fa-brands and legacy fas / far / fab.
  const isFontAwesome = /^fa[-sbr]/.test(icon);
  return <div className="empty">
    <div className="icon">{isFontAwesome ? <i className={icon} aria-hidden="true" /> : icon}</div>
    <div>{text}</div>
  </div>;
}

export function Loading({ text = '正在加载…' }) {
  return <div className="empty">
    <div className="icon"><i className="fa-solid fa-spinner fa-spin" aria-hidden="true" /></div>
    <div>{text}</div>
  </div>;
}

export function Pager({ page, size, total, onChange }) {
  const pages = Math.ceil((total || 0) / (size || 20));
  if (pages <= 1) return null;
  const cur = Number(page) || 1;
  const list = [];
  for (let i = 1; i <= pages; i++) {
    if (i <= 2 || i >= pages - 1 || Math.abs(i - cur) <= 2) list.push(i);
    else if (list[list.length - 1] !== '…') list.push('…');
  }
  return <div className="pager">
    <button disabled={cur <= 1} onClick={() => onChange(cur - 1)}>‹</button>
    {list.map((p, i) => p === '…' ? <span key={`e${i}`} style={{ padding: '6px' }}>…</span> :
      <button key={p} className={p === cur ? 'active' : ''} onClick={() => onChange(p)}>{p}</button>)}
    <button disabled={cur >= pages} onClick={() => onChange(cur + 1)}>›</button>
  </div>;
}

const STATUS_LABELS = { AC: '通过', WA: '答案错误', TLE: '时间超限', MLE: '内存超限', OLE: '输出超限', CE: '编译错误', RE: '运行错误', PENDING: '等待评测', JUDGING: '评测中', CANCELLED: '已中止' };
export function StatusTag({ value }) {
  const v = STATUS_LABELS[value] ? value : 'PENDING';
  return <span className={`st st-${v}`}>{STATUS_LABELS[v]}</span>;
}

// Tickets use three states; keep every view on the same open/processing/closed mapping.
const TICKET_STATUS = {
  open: { label: '待处理', tone: 'green' },
  processing: { label: '处理中', tone: 'orange' },
  closed: { label: '已关闭', tone: 'grey' },
};
export function TicketStatusTag({ value }) {
  const s = TICKET_STATUS[value] || TICKET_STATUS.open;
  return <span className={`tag ${s.tone}`}>{s.label}</span>;
}

export function UserLink({ uid, name, nickname }) {
  return <Link to={`/user/${uid}`} title={nickname && nickname !== name ? nickname : ''}>{nickname || name}</Link>;
}

// Preset tag picker with keyword search. Tags are stored as a comma-separated string.
export function TagPicker({ value = '', onChange }) {
  const [all, setAll] = useState([]);
  const [filter, setFilter] = useState('');
  useEffect(() => { fetch('/api/tags', { credentials: 'same-origin' }).then(r => r.ok ? r.json() : { tags: [] }).then(d => setAll(d.tags || [])).catch(() => {}); }, []);
  const chosen = String(value || '').split(/[,，]/).map(s => s.trim()).filter(Boolean);
  const toggle = name => {
    const set = new Set(chosen);
    if (set.has(name)) set.delete(name); else set.add(name);
    onChange([...set].join(', '));
  };
  const shown = all.filter(t => (t.name || '').toLowerCase().includes(filter.trim().toLowerCase()));
  return <div className="tag-picker">
    <div className="row" style={{ gap: 6, alignItems: 'center', marginBottom: 6 }}>
      <input className="input tag-filter" placeholder="搜索标签，例如「二分」「DP」" value={filter} onChange={e => setFilter(e.target.value)} />
      <span className="meta">已选 {chosen.length} 个</span>
    </div>
    <div className="row wrap" style={{ gap: 5 }}>
      {shown.map(t => {
        const on = chosen.includes(t.name);
        return <button type="button" key={t.id} className={`tag ${on ? '' : 'grey'}`} style={{ cursor: 'pointer', opacity: on ? 1 : .72 }} onClick={() => toggle(t.name)}>{on ? '✓ ' : ''}{t.name}</button>;
      })}
      {!shown.length && <span className="meta">没有匹配的标签</span>}
    </div>
    <input className="input" style={{ marginTop: 8 }} placeholder="标签（逗号分隔，可直接编辑）" value={value || ''} onChange={e => onChange(e.target.value)} />
  </div>;
}

export function Modal({ title, children, onClose, width = 560 }) {
  // Render into document.body so animated ancestors with transform/filter cannot
  // capture the fixed positioning; the dialog stays centred in the viewport.
  return createPortal(
    <AnimatePresence>
      <motion.div className="modal-mask" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
        <motion.div className="modal" style={{ '--modal-width': `${width}px` }} initial={{ opacity: 0, y: 24, scale: .96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 14, scale: .97 }} transition={{ type: 'spring', stiffness: 350, damping: 30 }}>
          <div className="card-head"><h3 style={{ margin: 0 }}>{title}</h3><button className="btn sm" onClick={onClose}>关闭</button></div>
          {children}
        </motion.div>
      </motion.div>
    </AnimatePresence>,
    document.body
  );
}

export function useConfirm() {
  const { toast } = useApp();
  return (msg, fn) => {
    if (window.confirm(msg)) {
      try { const r = fn(); if (r && typeof r.then === 'function') r.catch(e => toast(e.message, 'error')); }
      catch (e) { toast(e.message, 'error'); }
    }
  };
}
