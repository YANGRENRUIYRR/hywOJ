import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { get, del, put } from '../api.js';
import { useApp } from '../context.jsx';
import { Card, UserLink, LoadError } from '../components/Common.jsx';
import { Markdown } from '../components/Markdown.jsx';
import { appConfirm } from '../alert.js';

export default function Article() {
  const { id } = useParams();
  const { me } = useApp();
  const [a, setA] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const load = () => {
    setLoadError(null);
    return get(`/articles/${id}`).then(r => { setA(r.article); setLoadError(null); }).catch(e => { setA(null); setLoadError(e); });
  };
  useEffect(() => { load(); }, [id]);
  if (loadError) return <Card><LoadError error={loadError} onRetry={load} /></Card>;
  if (!a) return <Card>加载中…</Card>;

  const owner = me && Number(me.uid) === a.uid;
  return <Card title={a.title} extra={<div className="row">
    <span className="meta"><UserLink uid={a.uid} name={a.username} /> · {a.created_at} · {a.views} 阅读</span>
    {owner && <button className="btn sm danger" onClick={async () => { if (await appConfirm('删除文章？', { title: '删除文章', danger: true, confirmText: '删除' })) { await del(`/articles/${id}`); location.href = '/articles'; } }}>删除</button>}
  </div>}>
    {a.audit_status === 'pending' && <div className="tag orange" style={{ marginBottom: 12 }}>审核中，仅作者与审核员可见</div>}
    {a.audit_status === 'rejected' && <div className="tag red" style={{ marginBottom: 12 }}>已驳回：{a.audit_note}</div>}
    {a.problem_id > 0 && <div className="meta" style={{ marginBottom: 12 }}>关联题目：<Link to={`/problem/${a.problem_id}`}>#{a.problem_id}</Link></div>}
    <Markdown text={a.content} />
  </Card>;
}
