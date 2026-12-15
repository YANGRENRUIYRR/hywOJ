import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { get, post, put, del } from '../api.js';
import { useApp } from '../context.jsx';
import { Card, UserLink, Modal, MdEditor, Pager, LoadError } from '../components/Common.jsx';
import { Markdown } from '../components/Markdown.jsx';
import PollWidget from '../components/Poll.jsx';
import { appConfirm } from '../alert.js';

export default function Discussion() {
  const { id } = useParams();
  const { me, toast } = useApp();
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [content, setContent] = useState('');
  const [page, setPage] = useState(1);
  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState({ title: '', content: '' });

  const load = () => {
    setLoadError(null);
    return get(`/discussions/${id}?page=${page}`).then(r => { setData(r); setLoadError(null); }).catch(e => { setData(null); setLoadError(e); });
  };
  useEffect(() => { load(); }, [id, page]);

  async function saveEdit() {
    try { await put(`/discussions/${id}`, editForm); setEditOpen(false); toast('已保存', 'success'); load(); }
    catch (e) { toast(e.message, 'error'); }
  }
  async function reply() {
    try {
      await post(`/discussions/${id}/reply`, { content });
      setContent(''); toast('回复成功', 'success');
      const last = Math.max(1, Math.ceil(((data?.total || 0) + 1) / 50));
      setPage(last);
      if (last === page) load();
    } catch (e) { toast(e.message, 'error'); }
  }

  if (loadError) return <Card><LoadError error={loadError} onRetry={load} /></Card>;
  if (!data) return <Card>加载中…</Card>;
  const p = data.post;
  const boardLabels = { academic: '学术版', problem: '题目版', notice: '站务版' };
  const canDel = me && (Number(me.uid) === p.uid || ['admin', 'senior', 'super'].includes(me.level));
  const canEditNotice = p.board === 'notice' && ['senior', 'super'].includes(me?.level);

  return <div>
    <Card title={p.title} extra={<div className="row">
      <span className="tag">{p.board === 'problem' ? `题目 #${p.problem_id}` : (boardLabels[p.board] || '学术版')}</span>
      {p.kind === 'poll' ? <span className="tag blue">投票</span> : null}
      {p.pinned ? <span className="tag green">置顶</span> : null}
      <span className="meta"><UserLink uid={p.uid} name={p.username} /> · {p.created_at}</span>
      {canEditNotice && <button className="btn sm" onClick={() => { setEditForm({ title: p.title, content: p.content }); setEditOpen(true); }}>编辑</button>}
      {canDel && <button className="btn sm danger" onClick={async () => { if (await appConfirm('确定删除？', { title: '删除讨论', danger: true, confirmText: '删除' })) { await del(`/discussions/${id}`); location.href = '/discuss'; } }}>删除</button>}
    </div>}>
      <Markdown text={p.content} mentions quickLinks />
      {data.poll ? <PollWidget poll={data.poll} onReload={load} /> : null}
    </Card>
    <Card title={`回复（${data.total || data.replies.length}）`}>
      {data.replies.map(r => <div key={r.id} style={{ padding: '12px 0', borderBottom: '1px solid var(--border)' }}>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <span><UserLink uid={r.uid} name={r.username} /> <span className="meta">{r.created_at}</span></span>
          {me && (Number(me.uid) === r.uid || ['admin', 'senior', 'super'].includes(me.level)) &&
            <button className="btn sm ghost" onClick={async () => { if (await appConfirm('删除该回复？', { title: '删除回复', danger: true, confirmText: '删除' })) { await del(`/replies/${r.id}`); load(); } }}>删除</button>}
        </div>
        <Markdown text={r.content} mentions quickLinks />
      </div>)}
      <Pager page={page} size={50} total={data.total || 0} onChange={setPage} />
      {me ? <>
        <div className="divider" />
        <MdEditor value={content} onChange={setContent} minHeight={120} placeholder="写下你的回复…" />
        <div className="text-right" style={{ marginTop: 10 }}><button className="btn primary" onClick={reply} disabled={!content.trim()}>发表回复</button></div>
      </> : <div className="meta" style={{ marginTop: 12 }}>登录后可以回复</div>}
    </Card>
    {editOpen && <Modal title="编辑站务帖" onClose={() => setEditOpen(false)} width={720}>
      <label className="field"><span>标题</span>
        <input className="input" maxLength={200} value={editForm.title} onChange={e => setEditForm(f => ({ ...f, title: e.target.value }))} /></label>
      <label className="field"><span>内容</span>
        <MdEditor value={editForm.content} onChange={v => setEditForm(f => ({ ...f, content: v }))} minHeight={240} /></label>
      <div className="text-right"><button className="btn primary" onClick={saveEdit}>保存修改</button></div>
    </Modal>}
  </div>;
}
