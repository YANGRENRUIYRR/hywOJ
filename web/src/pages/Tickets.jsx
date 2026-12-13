import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { get, post } from '../api.js';
import { useApp } from '../context.jsx';
import { Card, Modal, MdEditor, Pager, Empty, Loading, UserLink } from '../components/Common.jsx';
import { TICKET_KINDS as KINDS, ticketKindLabel, ticketStatusInfo } from '../tickets.js';

export default function Tickets() {
  const { me, toast } = useApp();
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ kind: 'other', title: '', content: '', perm_items: '', problem_id: '', article_id: '' });

  useEffect(() => { setData(null); get(`/tickets?page=${page}`).then(setData).catch(() => setData({ tickets: [], total: 0 })); }, [page]);

  async function create() {
    try {
      let perm_items;
      try { perm_items = form.perm_items ? JSON.parse(form.perm_items) : undefined; } catch { throw new Error('权限项 JSON 格式错误'); }
      const r = await post('/tickets', { ...form, perm_items });
      setOpen(false); toast('工单已提交', 'success'); location.href = `/ticket/${r.id}`;
    } catch (e) { toast(e.message, 'error'); }
  }

  return <Card title="工单" extra={me && <button className="btn primary sm" onClick={() => setOpen(true)}>新建工单</button>}>
    {data === null ? <Loading /> : data.tickets?.length ? <>
      <div className="table-wrap"><table className="tbl">
        <thead><tr><th>编号</th><th>标题</th><th>类型</th><th>状态</th><th>提交人</th><th>时间</th></tr></thead>
        <tbody>{data.tickets.map(t => <tr key={t.id}>
          <td className="num">#{t.id}</td>
          <td><Link to={`/ticket/${t.id}`}>{t.title}</Link></td>
          <td className="meta">{ticketKindLabel(t.kind)}</td>
          <td><span className={`tag ${ticketStatusInfo(t.status).cls}`}>{ticketStatusInfo(t.status).label}</span></td>
          <td className="meta"><UserLink uid={t.uid} name={t.username} /></td><td className="meta">{t.created_at}</td>
        </tr>)}</tbody>
      </table></div>
      <Pager page={page} size={20} total={data.total} onChange={setPage} />
    </> : <Empty text="暂无工单" />}

    {open && <Modal title="新建工单" onClose={() => setOpen(false)}>
      <label className="field"><span>类型</span><select className="select" value={form.kind} onChange={e => setForm(f => ({ ...f, kind: e.target.value }))}>{KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
      <label className="field"><span>标题</span><input className="input" value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} /></label>
      <label className="field"><span>内容</span>
        <MdEditor value={form.content} onChange={v => setForm(f => ({ ...f, content: v }))} minHeight={180} /></label>
      {form.kind === 'permission' && <label className="field"><span>{'申请权限（JSON，如 [{"target":"problem","action":"grant"}]）'}</span><textarea className="textarea" style={{ minHeight: 80 }} value={form.perm_items} onChange={e => setForm(f => ({ ...f, perm_items: e.target.value }))} /></label>}
      {['problem', 'problem_improve', 'publish', 'contest'].includes(form.kind) && <label className="field"><span>{form.kind === 'contest' ? '比赛 ID' : '题目 ID'}</span><input className="input" value={form.problem_id} onChange={e => setForm(f => ({ ...f, problem_id: e.target.value }))} /></label>}
      {form.kind === 'article' && <label className="field"><span>文章 ID</span><input className="input" value={form.article_id} onChange={e => setForm(f => ({ ...f, article_id: e.target.value }))} /></label>}
      <div className="text-right"><button className="btn primary" onClick={create}>提交</button></div>
    </Modal>}
  </Card>;
}
