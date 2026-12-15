import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { get, post, put, del } from '../api.js';
import { useApp } from '../context.jsx';
import { Card, Modal, Empty, LoadError, DifficultyTag, TagPill, UserLink } from '../components/Common.jsx';
import { Markdown } from '../components/Markdown.jsx';
import { appConfirm } from '../alert.js';

// List detail (/list/<id>): the owner can add/remove problems, reorder them,
// and edit the title, description, and visibility.
export default function List() {
  const { id } = useParams();
  const nav = useNavigate();
  const { me, toast } = useApp();
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [tagColors, setTagColors] = useState({});
  const [newPid, setNewPid] = useState('');
  const [busy, setBusy] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [form, setForm] = useState({ title: '', description: '', domain: 'public' });

  const load = () => {
    setLoadError(null);
    return get(`/problem-lists/${id}`).then(r => {
      setData(r); setLoadError(null);
      setForm({ title: r.list.title || '', description: r.list.description || '', domain: r.list.domain || 'public' });
    }).catch(e => { setData(null); setLoadError(e); });
  };

  useEffect(() => { load(); }, [id]);
  useEffect(() => {
    get('/tags').then(r => setTagColors(Object.fromEntries((r.tags || []).map(t => [t.name, t.color])))).catch(() => {});
  }, []);

  const canManage = useMemo(() => {
    if (!data || !me) return false;
    return Number(data.list.owner_uid) === Number(me.uid) || me.level !== 'user';
  }, [data, me]);

  if (loadError) return <Card><LoadError error={loadError} onRetry={load} /></Card>;
  if (!data) return <Card><div className="empty">加载中…</div></Card>;
  const { list, items } = data;

  async function addItem() {
    const pid = Number(String(newPid).replace(/^[Pp]/, ''));
    if (!Number.isInteger(pid) || pid <= 0) return toast('请输入题目编号，如 1001', 'error');
    setBusy(true);
    try { await post(`/problem-lists/${list.id}/items`, { problem_id: pid }); setNewPid(''); toast('已加入题单', 'success'); load(); }
    catch (e) { toast(e.message, 'error'); }
    finally { setBusy(false); }
  }

  async function removeItem(pid, title) {
    if (!(await appConfirm(`从题单移除「${title || '#' + pid}」？题目本身不会被删除。`, { title: '移除题目', danger: true, confirmText: '移除' }))) return;
    try { await del(`/problem-lists/${list.id}/items/${pid}`); toast('已移除', 'success'); load(); }
    catch (e) { toast(e.message, 'error'); }
  }

  async function move(index, delta) {
    const next = items.map(i => i.problem_id);
    const j = index + delta;
    if (j < 0 || j >= next.length) return;
    [next[index], next[j]] = [next[j], next[index]];
    try { await post(`/problem-lists/${list.id}/order`, { ids: next }); load(); }
    catch (e) { toast(e.message, 'error'); }
  }

  async function saveEdit() {
    try {
      await put(`/problem-lists/${list.id}`, form);
      toast('已保存', 'success'); setEditOpen(false); load();
    } catch (e) { toast(e.message, 'error'); }
  }

  async function removeList() {
    if (!(await appConfirm(`删除题单「${list.title}」？题单内的题目不会被删除。`, { title: '删除题单', danger: true, confirmText: '删除' }))) return;
    try { await del(`/problem-lists/${list.id}`); toast('题单已删除', 'success'); nav('/lists'); }
    catch (e) { toast(e.message, 'error'); }
  }

  return <div>
    <Card title={`L${list.id} ${list.title || '无标题题单'}`} extra={<div className="row wrap">
      <span className={`tag ${list.domain === 'public' ? 'green' : 'grey'}`}>{list.domain === 'public' ? '公开' : '私有'}</span>
      {canManage && <>
        <button className="btn sm" onClick={() => setEditOpen(true)}>编辑题单</button>
        <button className="btn sm danger" onClick={removeList}>删除</button>
      </>}
    </div>}>
      <div className="meta" style={{ marginBottom: 10 }}>
        题单主人 <UserLink uid={list.owner_uid} name={list.owner_name} /> · {items.length} 道题 · 更新于 {list.updated_at || list.created_at}
      </div>
      {list.description ? <div className="md"><Markdown text={list.description} /></div>
        : <p className="meta">这份题单还没有简介。</p>}

      {canManage && <div className="row wrap" style={{ marginTop: 14 }}>
        <input className="input" style={{ maxWidth: 200 }} placeholder="题目编号，如 1001" value={newPid}
          onChange={e => setNewPid(e.target.value)} onKeyDown={e => e.key === 'Enter' && addItem()} />
        <button className="btn primary sm" onClick={addItem} disabled={busy || !newPid.trim()}>加入题目</button>
        <span className="meta">按编号加入；用「上移 / 下移」调整顺序。</span>
      </div>}
    </Card>

    <Card title={`题目（${items.length}）`}>
      {items.length ? <div className="table-wrap"><table className="tbl">
        <thead><tr><th style={{ width: 56 }}>序</th><th style={{ width: 74 }}>编号</th><th>题目</th>
          <th style={{ width: 130 }}>难度</th><th>标签</th><th style={{ width: 90 }}>出题人</th>
          {canManage && <th style={{ width: 190 }}>操作</th>}</tr></thead>
        <tbody>{items.map((it, i) => <tr key={it.problem_id}>
          <td className="num meta">{i + 1}</td>
          <td className="num meta">P{it.problem_id}</td>
          <td><Link to={`/problem/${it.problem_id}`} style={{ fontWeight: 600 }}>{it.title || '（题目已不存在）'}</Link>
            {it.note && <div className="meta" style={{ marginTop: 2 }}>{it.note}</div>}</td>
          <td><DifficultyTag value={it.difficulty} /></td>
          <td>{(it.tags || '').split(/[,，]/).map(s => s.trim()).filter(Boolean).slice(0, 3).map(t => (
            <TagPill key={t} name={t} color={tagColors[t]} />
          ))}</td>
          <td className="meta">{it.owner_name || (it.owner_uid ? `UID ${it.owner_uid}` : '—')}</td>
          {canManage && <td><div className="row wrap">
            <button className="btn sm" disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
            <button className="btn sm" disabled={i === items.length - 1} onClick={() => move(i, 1)}>↓</button>
            <button className="btn sm danger" onClick={() => removeItem(it.problem_id, it.title)}>移除</button>
          </div></td>}
        </tr>)}</tbody>
      </table></div> : <Empty text="题单里还没有题目" />}
    </Card>

    {editOpen && <Modal title="编辑题单" onClose={() => setEditOpen(false)} width={620}>
      <label className="field"><span>标题</span>
        <input className="input" maxLength={200} value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} /></label>
      <label className="field"><span>简介</span>
        <textarea className="textarea" rows={4} maxLength={5000} value={form.description}
          onChange={e => setForm(f => ({ ...f, description: e.target.value }))} /></label>
      <label className="field"><span>可见性</span>
        <select className="select" value={form.domain} onChange={e => setForm(f => ({ ...f, domain: e.target.value }))}>
          <option value="public">公开</option><option value="private">私有</option>
        </select></label>
      <div className="row" style={{ justifyContent: 'flex-end', marginTop: 12 }}>
        <button className="btn ghost" onClick={() => setEditOpen(false)}>取消</button>
        <button className="btn primary" onClick={saveEdit}>保存</button>
      </div>
    </Modal>}
  </div>;
}
