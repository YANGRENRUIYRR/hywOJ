import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { get, post } from '../api.js';
import { useApp } from '../context.jsx';
import { Card, Modal, Empty, UserLink } from '../components/Common.jsx';

// List plaza (/lists): public lists plus your own, searchable by name,
// description, or problem id.
export default function Lists() {
  const { me, toast } = useApp();
  const nav = useNavigate();
  const [lists, setLists] = useState([]);
  const [loading, setLoading] = useState(true);
  const [kw, setKw] = useState('');
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ title: '', description: '', domain: 'public' });

  const load = () => {
    setLoading(true);
    get('/problem-lists').then(r => setLists(r.lists || []))
      .catch(e => toast(e.message, 'error'))
      .finally(() => setLoading(false));
  };
  useEffect(load, []);

  const shown = lists.filter(l => {
    const k = kw.trim().toLowerCase();
    if (!k) return true;
    return String(l.title || '').toLowerCase().includes(k)
      || String(l.description || '').toLowerCase().includes(k)
      || String(l.owner_name || '').toLowerCase().includes(k)
      || String(l.id) === k;
  });

  async function create() {
    if (!form.title.trim()) return toast('请填写题单标题', 'error');
    try {
      const r = await post('/problem-lists', form);
      toast('题单已创建', 'success');
      setOpen(false);
      nav(`/list/${r.id}`);
    } catch (e) { toast(e.message, 'error'); }
  }

  return <Card title="题单" extra={<div className="row wrap">
    <input className="input" style={{ width: 220 }} placeholder="搜索题单 / 主人" value={kw} onChange={e => setKw(e.target.value)} />
    {me && <button className="btn primary sm" onClick={() => { setForm({ title: '', description: '', domain: 'public' }); setOpen(true); }}>+ 新建题单</button>}
  </div>}>
    {loading ? <div className="empty">加载中…</div>
      : shown.length ? <div className="table-wrap"><table className="tbl">
        <thead><tr><th style={{ width: 64 }}>编号</th><th>题单</th><th style={{ width: 140 }}>题单主人</th>
          <th style={{ width: 80 }}>题目</th><th style={{ width: 90 }}>可见性</th><th style={{ width: 170 }}>更新时间</th></tr></thead>
        <tbody>{shown.map(l => <tr key={l.id}>
          <td className="num meta">L{l.id}</td>
          <td><Link to={`/list/${l.id}`} style={{ fontWeight: 600 }}>{l.title || '无标题题单'}</Link>
            {l.description && <div className="meta" style={{ marginTop: 2, maxWidth: 520, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{l.description}</div>}</td>
          <td><UserLink uid={l.owner_uid} name={l.owner_name} /></td>
          <td className="num">{l.count || 0}</td>
          <td><span className={`tag ${l.domain === 'public' ? 'green' : 'grey'}`}>{l.domain === 'public' ? '公开' : '私有'}</span></td>
          <td className="meta">{l.updated_at || l.created_at}</td>
        </tr>)}</tbody>
      </table></div> : <Empty text="还没有题单" />}

    {open && <Modal title="新建题单" onClose={() => setOpen(false)} width={620}>
      <label className="field"><span>标题</span>
        <input className="input" maxLength={200} value={form.title} placeholder="例如：普及组必做 50 题"
          onChange={e => setForm(f => ({ ...f, title: e.target.value }))} /></label>
      <label className="field"><span>简介</span>
        <textarea className="textarea" rows={4} maxLength={5000} value={form.description}
          placeholder="这份题单适合谁、按什么顺序刷" onChange={e => setForm(f => ({ ...f, description: e.target.value }))} /></label>
      <label className="field"><span>可见性</span>
        <select className="select" value={form.domain} onChange={e => setForm(f => ({ ...f, domain: e.target.value }))}>
          <option value="public">公开（出现在题单广场）</option>
          <option value="private">私有（只有自己能看到）</option>
        </select></label>
      <div className="row" style={{ justifyContent: 'flex-end', marginTop: 12 }}>
        <button className="btn ghost" onClick={() => setOpen(false)}>取消</button>
        <button className="btn primary" onClick={create}>创建</button>
      </div>
    </Modal>}
  </Card>;
}
