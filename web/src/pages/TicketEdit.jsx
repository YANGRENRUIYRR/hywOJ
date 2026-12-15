import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { get, post, put } from '../api.js';
import { useApp } from '../context.jsx';
import { Card, MdEditor, LoadError } from '../components/Common.jsx';
import { TICKET_KINDS as KINDS } from '../tickets.js';

// 独立页面：/tickets/new 新建工单，/ticket/:id/edit 修改工单（新标签页打开）。
export default function TicketEdit() {
  const { id } = useParams();
  const isNew = !id;
  const nav = useNavigate();
  const { me, toast } = useApp();
  const [form, setForm] = useState(isNew
    ? { kind: 'other', title: '', content: '', perm_items: '', problem_id: '', article_id: '' }
    : null);
  const [loadError, setLoadError] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = () => {
    if (isNew) return;
    setLoadError(null);
    get(`/tickets/${id}`).then(r => {
      if (!r.can_author_edit) {
        setForm(null);
        setLoadError(new Error(Number(me?.uid) === Number(r.ticket?.uid) ? '本工单今天已修改过，明天可再次修改' : '只有发布者可以修改本工单'));
        return;
      }
      setForm({ title: r.ticket.title || '', content: r.ticket.content || '' });
    }).catch(e => { setForm(null); setLoadError(e); });
  };
  useEffect(() => { load(); }, [id]);

  if (!isNew && loadError) return <Card><LoadError error={loadError} onRetry={load} /></Card>;
  if (!form) return <Card>{me ? '加载中…' : '请先登录后再提交工单'}</Card>;

  const setF = (k, v) => setForm(f => ({ ...f, [k]: v }));

  async function save() {
    if (!form.title.trim()) return toast('请填写工单标题', 'error');
    if (!isNew && !form.content.trim()) return toast('请填写工单内容', 'error');
    setBusy(true);
    try {
      if (isNew) {
        if (!form.content.trim()) return toast('请填写工单内容', 'error');
        let perm_items;
        try { perm_items = form.perm_items ? JSON.parse(form.perm_items) : undefined; } catch { throw new Error('权限项 JSON 格式错误'); }
        const r = await post('/tickets', { ...form, perm_items });
        toast('工单已提交', 'success');
        nav(`/ticket/${r.id}`);
      } else {
        await put(`/tickets/${id}`, { title: form.title, content: form.content });
        toast('工单已修改', 'success');
        nav(`/ticket/${id}`);
      }
    } catch (e) { toast(e.message, 'error'); }
    finally { setBusy(false); }
  }

  return <div className="wide-page">
    <div className="page-head">
      <div>
        <h1>{isNew ? '新建工单' : `修改工单 #${id}`}</h1>
        <p className="meta">{isNew ? '说明问题与期望处理方式，管理员会尽快回复。' : <>每张工单每天只能修改一次；这里只修改标题和正文，类型与关联项保持不变。<Link to={`/ticket/${id}`}>返回工单</Link></>}</p>
      </div>
      <div className="row">
        <button className="btn" onClick={() => nav(isNew ? '/tickets' : `/ticket/${id}`)}>取消</button>
        <button className="btn primary" onClick={save} disabled={busy}>{busy ? '提交中…' : isNew ? '提交工单' : '保存修改'}</button>
      </div>
    </div>

    <Card title={isNew ? '工单内容' : '修改内容'}>
      {isNew && <label className="field"><span>类型</span>
        <select className="select" value={form.kind} onChange={e => setF('kind', e.target.value)}>
          {KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select></label>}
      <label className="field"><span>标题</span>
        <input className="input" maxLength={200} value={form.title} onChange={e => setF('title', e.target.value)} /></label>
      <label className="field"><span>内容</span>
        <MdEditor value={form.content} onChange={v => setF('content', v)} minHeight={260} /></label>
      {isNew && form.kind === 'permission' && <label className="field">
        <span>{'申请权限（JSON，如 [{"target":"problem","action":"grant"}]）'}</span>
        <textarea className="textarea" style={{ minHeight: 80 }} value={form.perm_items} onChange={e => setF('perm_items', e.target.value)} /></label>}
      {isNew && ['problem', 'problem_improve', 'publish', 'contest'].includes(form.kind) && <label className="field">
        <span>{form.kind === 'contest' ? '比赛 ID' : '题目 ID'}</span>
        <input className="input" value={form.problem_id} onChange={e => setF('problem_id', e.target.value)} /></label>}
      {isNew && form.kind === 'article' && <label className="field"><span>文章 ID</span>
        <input className="input" value={form.article_id} onChange={e => setF('article_id', e.target.value)} /></label>}
    </Card>
  </div>;
}
