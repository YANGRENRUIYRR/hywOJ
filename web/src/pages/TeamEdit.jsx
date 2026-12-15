import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { get, post, put } from '../api.js';
import { useApp } from '../context.jsx';
import { Card, MdEditor, LoadError } from '../components/Common.jsx';

// 独立页面：/teams/new 创建团队，/team/:id/edit 团队设置（新标签页打开）。
export default function TeamEdit() {
  const { id } = useParams();
  const isNew = !id;
  const nav = useNavigate();
  const { me, toast } = useApp();
  const [form, setForm] = useState(isNew ? { name: '', description: '', join_mode: 'open' } : null);
  const [loadError, setLoadError] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = () => {
    if (isNew) return;
    setLoadError(null);
    get(`/teams/${id}`).then(r => {
      if (!r.team?.can_manage) { setForm(null); setLoadError(new Error('只有团队管理员可以修改团队设置')); return; }
      const t = r.team;
      setForm({ name: t.name || '', description: t.description || '', join_mode: t.join_mode || 'open' });
    }).catch(e => { setForm(null); setLoadError(e); });
  };
  useEffect(load, [id]);

  if (!isNew && loadError) return <Card><LoadError error={loadError} onRetry={load} /></Card>;
  if (!form) return <Card>{me ? '加载中…' : '请先登录后再操作团队'}</Card>;

  const setF = (k, v) => setForm(f => ({ ...f, [k]: v }));

  async function save() {
    if (!form.name.trim()) return toast('请填写团队名称', 'error');
    setBusy(true);
    try {
      if (isNew) {
        const r = await post('/teams', form);
        toast('团队已创建', 'success');
        nav(`/team/${r.id}`);
      } else {
        await put(`/teams/${id}`, form);
        toast('团队资料已保存', 'success');
        nav(`/team/${id}`);
      }
    } catch (e) { toast(e.message, 'error'); }
    finally { setBusy(false); }
  }

  return <div className="wide-page">
    <div className="page-head">
      <div>
        <h1>{isNew ? '创建团队' : `团队设置 #${id}`}</h1>
        <p className="meta">{isNew ? '创建后你就是团长，可以继续添加成员与题目。' : <>修改团队资料与加入方式。<Link to={`/team/${id}`}>返回团队</Link></>}</p>
      </div>
      <div className="row">
        <button className="btn" onClick={() => nav(isNew ? '/teams' : `/team/${id}`)}>取消</button>
        <button className="btn primary" onClick={save} disabled={busy}>{busy ? '保存中…' : isNew ? '创建团队' : '保存修改'}</button>
      </div>
    </div>

    <Card title="团队资料">
      <label className="field"><span>团队名称（2~30 个字符）</span>
        <input className="input" maxLength={30} value={form.name} placeholder="例如：算法集训队"
          onChange={e => setF('name', e.target.value)} /></label>
      <label className="field"><span>团队简介（支持 Markdown）</span>
        <MdEditor value={form.description || ''} onChange={v => setF('description', v)} minHeight={200} /></label>
      <label className="field"><span>加入方式</span>
        <select className="select" value={form.join_mode} onChange={e => setF('join_mode', e.target.value)}>
          <option value="open">开放加入（登录用户可直接加入）</option>
          <option value="closed">仅限邀请 / 管理员添加</option>
        </select></label>
    </Card>
  </div>;
}
