import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { get, post, put } from '../api.js';
import { useApp } from '../context.jsx';
import { Card, UserLink, Modal, MdEditor, Pager, LoadError } from '../components/Common.jsx';
import { Markdown } from '../components/Markdown.jsx';
import { ticketKindLabel, ticketStatusInfo, isTicketClosed } from '../tickets.js';
import { appConfirm } from '../alert.js';

export default function Ticket() {
  const { id } = useParams();
  const { me, toast } = useApp();
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [content, setContent] = useState('');
  const [childId, setChildId] = useState('');
  const [page, setPage] = useState(1);
  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState({ title: '', content: '' });

  const load = () => {
    setLoadError(null);
    return get(`/tickets/${id}?page=${page}`).then(r => { setData(r); setLoadError(null); }).catch(e => { setData(null); setLoadError(e); });
  };
  useEffect(() => { load(); }, [id, page]);

  async function linkChild() {
    if (!childId.trim()) return;
    try { await post(`/tickets/${id}/link-child`, { child_id: childId.trim() }); setChildId(''); toast('已关联子工单', 'success'); load(); }
    catch (e) { toast(e.message, 'error'); }
  }
  async function unlinkChild(cid) {
    if (!(await appConfirm('解除该子工单关联？', { title: '解除关联', confirmText: '解除' }))) return;
    try { await post(`/tickets/${id}/unlink-child`, { child_id: cid }); toast('已解除关联', 'success'); load(); }
    catch (e) { toast(e.message, 'error'); }
  }

  async function reply() {
    try {
      await post(`/tickets/${id}/reply`, { content });
      setContent(''); toast('回复成功', 'success');
      const last = Math.max(1, Math.ceil(((data?.total || 0) + 1) / 50));
      setPage(last);
      if (last === page) load();
    } catch (e) { toast(e.message, 'error'); }
  }
  async function saveEdit() {
    try { await put(`/tickets/${id}`, editForm); setEditOpen(false); toast('工单已修改', 'success'); load(); }
    catch (e) { toast(e.message, 'error'); }
  }
  async function setStatus(status) {
    try { await post(`/tickets/${id}/status`, { status }); toast('已更新', 'success'); load(); }
    catch (e) { toast(e.message, 'error'); }
  }

  if (loadError) return <Card><LoadError error={loadError} onRetry={load} /></Card>;
  if (!data) return <Card>加载中…</Card>;
  const t = data.ticket;
  return <div>
    <Card title={`工单 #${t.id} · ${t.title}`} extra={<div className="row">
      <span className={`tag ${ticketStatusInfo(t.status).cls}`}>{ticketStatusInfo(t.status).label}</span>
      {data.can_author_edit && <button className="btn sm" onClick={() => { setEditForm({ title: t.title, content: t.content }); setEditOpen(true); }}>修改工单</button>}
      {['admin', 'senior', 'super'].includes(me?.level) && (isTicketClosed(t.status)
        ? <button className="btn sm" onClick={() => setStatus('open')}>重新打开</button>
        : <>
          <button className="btn sm" onClick={() => setStatus('done')}>标记完成</button>
          <button className="btn sm" onClick={() => setStatus('rejected')}>驳回</button>
          <button className="btn sm" onClick={() => setStatus('closed')}>关闭</button>
        </>)}
      {['permission', 'perm'].includes(t.kind) && me?.perms?.ticket && <button className="btn sm primary" onClick={async () => {
        try { const r = await post(`/tickets/${id}/approve-perm`, {}); toast(r.message, 'success'); load(); }
        catch (e) { toast(e.message, 'error'); }
      }}>执行权限变更</button>}
      {t.kind === 'publish' && me?.perms?.problem && <button className="btn sm primary" onClick={async () => {
        try { const r = await post(`/tickets/${id}/approve-publish`, {}); toast(r.message, 'success'); load(); }
        catch (e) { toast(e.message, 'error'); }
      }}>通过公开申请</button>}
      {t.kind === 'article' && me?.perms?.solution && <button className="btn sm primary" onClick={async () => {
        try { await post(`/tickets/${id}/approve-article`, {}); toast('已通过审核', 'success'); load(); }
        catch (e) { toast(e.message, 'error'); }
      }}>通过文章审核</button>}
    </div>}>
      <div className="meta" style={{ marginBottom: 12 }}><UserLink uid={t.uid} name={t.username} /> · {t.created_at} · 类型 {ticketKindLabel(t.kind)}
        {t.author_edited_at && <> · 发布者修改于 {t.author_edited_at}</>}
        {data.can_author_edit === false && Number(me?.uid) === Number(t.uid) && <> · 本工单今天已修改过，明天可再次修改</>}
      </div>
      <Markdown text={t.content} mentions quickLinks />
      {data.parent && <div className="rulebox" style={{ marginTop: 10 }}>
        母工单：<Link to={`/ticket/${data.parent.id}`}>#{data.parent.id} {data.parent.title}</Link>
        <span className={`tag ${ticketStatusInfo(data.parent.status).cls}`}>{ticketStatusInfo(data.parent.status).label}</span>
      </div>}
      {(data.children?.length > 0 || me) && <>
        <div className="divider" />
        <div className="ticket-children">
          <div className="ticket-children-head">
            <span className="section-label"><i className="fa-solid fa-sitemap" aria-hidden="true" /> 子工单</span>
            <span className="tag grey">{data.children?.length || 0}</span>
          </div>
          {data.children?.map(c => <div key={c.id} className="ticket-child-row">
            <span className="col"><Link to={`/ticket/${c.id}`}>#{c.id} {c.title}</Link> <span className={`tag ${ticketStatusInfo(c.status).cls}`}>{ticketStatusInfo(c.status).label}</span></span>
            <button className="btn sm ghost" onClick={() => unlinkChild(c.id)}><i className="fa-solid fa-link-slash" aria-hidden="true" /> 解除</button>
          </div>)}
          {me && <div className="row wrap ticket-child-form">
            <input className="input" style={{ flex: '1 1 200px', maxWidth: 260 }} placeholder="输入子工单号，如 42" value={childId} onChange={e => setChildId(e.target.value)} />
            <button className="btn sm" onClick={linkChild} disabled={!childId.trim()}><i className="fa-solid fa-link" aria-hidden="true" /> 关联子工单</button>
          </div>}
          <p className="meta" style={{ marginTop: 8 }}>关联后整棵工单树的状态与关单留言同步，双方作者都会收到提醒。</p>
        </div>
      </>}
    </Card>

    <Card title={`回复（${data.total || data.replies.length}）`}>
      {data.replies.map(r => <div key={r.id} style={{ padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
        <div className="meta"><UserLink uid={r.uid} name={r.username} /> {r.is_admin ? <span className="tag">管理员</span> : null} · {r.created_at}</div>
        <Markdown text={r.content} mentions quickLinks />
      </div>)}
      <Pager page={page} size={50} total={data.total || 0} onChange={setPage} />
      {me && <><div className="divider" />
        <MdEditor value={content} onChange={setContent} minHeight={130} placeholder="写下回复…" />
        <div className="text-right" style={{ marginTop: 10 }}><button className="btn primary" onClick={reply} disabled={!content.trim()}>回复</button></div>
      </>}
    </Card>

    {editOpen && <Modal title="修改工单" onClose={() => setEditOpen(false)} width={720}>
      <p className="meta">每张工单每天只能修改一次；这里只修改标题和正文，类型与关联项保持不变。</p>
      <label className="field"><span>标题</span>
        <input className="input" maxLength={200} value={editForm.title} onChange={e => setEditForm(f => ({ ...f, title: e.target.value }))} /></label>
      <label className="field"><span>正文</span>
        <MdEditor value={editForm.content} onChange={v => setEditForm(f => ({ ...f, content: v }))} minHeight={220} /></label>
      <div className="text-right"><button className="btn primary" onClick={saveEdit}>保存修改</button></div>
    </Modal>}
  </div>;
}
