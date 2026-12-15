import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { get, put } from '../api.js';
import { useApp } from '../context.jsx';
import { Card, MdEditor, LoadError } from '../components/Common.jsx';

// 独立页面：/discussion/:id/edit 编辑站务帖（新标签页打开）。
export default function DiscussionEdit() {
  const { id } = useParams();
  const nav = useNavigate();
  const { me, toast } = useApp();
  const [form, setForm] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = () => {
    setLoadError(null);
    get(`/discussions/${id}`).then(r => {
      const p = r.post || {};
      if (p.board !== 'notice' || !me || !['senior', 'super'].includes(me.level)) {
        setForm(null);
        setLoadError(new Error('只有高级管理员可以编辑站务帖'));
        return;
      }
      setForm({ title: p.title || '', content: p.content || '' });
    }).catch(e => { setForm(null); setLoadError(e); });
  };
  useEffect(() => { load(); }, [id, me?.level]);

  if (loadError) return <Card><LoadError error={loadError} onRetry={load} /></Card>;
  if (!form) return <Card>{me ? '加载中…' : '请先登录'}</Card>;

  const setF = (k, v) => setForm(f => ({ ...f, [k]: v }));

  async function save() {
    if (!form.title.trim()) return toast('请填写标题', 'error');
    setBusy(true);
    try {
      await put(`/discussions/${id}`, form);
      toast('已保存', 'success');
      nav(`/discussion/${id}`);
    } catch (e) { toast(e.message, 'error'); }
    finally { setBusy(false); }
  }

  return <div className="wide-page">
    <div className="page-head">
      <div>
        <h1>编辑站务帖 #{id}</h1>
        <p className="meta">修改标题与正文。<Link to={`/discussion/${id}`}>返回帖子</Link></p>
      </div>
      <div className="row">
        <button className="btn" onClick={() => nav(`/discussion/${id}`)}>取消</button>
        <button className="btn primary" onClick={save} disabled={busy}>{busy ? '保存中…' : '保存修改'}</button>
      </div>
    </div>

    <Card title="帖子内容">
      <label className="field"><span>标题</span>
        <input className="input" maxLength={200} value={form.title} onChange={e => setF('title', e.target.value)} /></label>
      <label className="field"><span>内容</span>
        <MdEditor value={form.content} onChange={v => setF('content', v)} minHeight={300} /></label>
    </Card>
  </div>;
}
