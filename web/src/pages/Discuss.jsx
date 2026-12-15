import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { get, post } from '../api.js';
import { useApp } from '../context.jsx';
import { Card, Modal, MdEditor, Pager, Empty, Loading, UserLink } from '../components/Common.jsx';

const BOARDS = [['', '全部'], ['academic', '学术'], ['problem', '题目'], ['notice', '站务']];
// Server fixes this page size; the client never sends it as a query param.
const PAGE_SIZE = 20;

const EMPTY_FORM = {
  board: 'academic', kind: 'text', title: '', content: '', problem_id: '',
  options: ['', ''], multi: false, ends_at: '',
};

export default function Discuss() {
  const { me, toast } = useApp();
  const [board, setBoard] = useState('');
  const [q, setQ] = useState({ page: 1 });
  const [data, setData] = useState(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);

  useEffect(() => { setData(null); get(`/discussions?board=${board}&page=${q.page}`).then(setData).catch(() => setData({ posts: [], total: 0 })); }, [board, q.page]);

  const setOpt = (i, v) => setForm(f => ({ ...f, options: f.options.map((x, j) => (j === i ? v : x)) }));
  const addOpt = () => setForm(f => (f.options.length >= 20 ? f : { ...f, options: [...f.options, ''] }));
  const removeOpt = i => setForm(f => (f.options.length <= 2 ? f : { ...f, options: f.options.filter((_, j) => j !== i) }));

  function openForm() {
    setForm({ ...EMPTY_FORM, board: 'academic', options: ['', ''] });
    setOpen(true);
  }

  async function create() {
    const payload = {
      board: form.board,
      problem_id: Number(form.problem_id) || 0,
      title: form.title,
      content: form.content,
      kind: form.kind,
    };
    if (form.kind === 'poll') {
      payload.poll = { options: form.options, multi: form.multi, ends_at: form.ends_at };
    }
    try {
      const r = await post('/discussions', payload);
      setOpen(false); toast('发布成功', 'success'); window.location.href = `/discussion/${r.id}`;
    } catch (e) { toast(e.message, 'error'); }
  }

  return <Card title="讨论区" extra={me && <button className="btn primary sm" onClick={openForm}>发帖</button>}>
    <div className="row wrap" style={{ marginBottom: 14 }}>
      {BOARDS.map(([k, label]) => <button key={k} className={`btn sm ${board === k ? 'primary' : ''}`} onClick={() => { setBoard(k); setQ(o => ({ ...o, page: 1 })); }}>{label}</button>)}
    </div>
    {data === null ? <Loading /> : data.posts?.length ? <>
      <div className="table-wrap"><table className="tbl">
        <thead><tr><th>标题</th><th>板块</th><th>作者</th><th>回复</th><th>时间</th></tr></thead>
        <tbody>{data.posts.map(p => <tr key={p.id}>
          <td>
            {p.pinned ? <span className="tag orange">置顶</span> : null}
            {p.kind === 'poll' ? <span className="tag blue" style={{ marginRight: 5 }}>投票</span> : null}
            <Link to={`/discussion/${p.id}`}>{p.title}</Link>
          </td>
          <td className="meta">{{ academic: '学术', problem: '题目', notice: '站务' }[p.board] || p.board}</td>
          <td className="meta"><UserLink uid={p.uid} name={p.username} /></td><td className="num meta">{p.replies}</td><td className="meta">{p.created_at}</td>
        </tr>)}</tbody>
      </table></div>
      <Pager page={q.page} size={PAGE_SIZE} total={data.total} onChange={page => setQ(o => ({ ...o, page }))} />
    </> : <Empty text="还没有帖子" />}

    {open && <Modal title="发布帖子" onClose={() => setOpen(false)} width={620}>
      <label className="field"><span>板块</span><select className="select" value={form.board} onChange={e => setForm(f => ({ ...f, board: e.target.value }))}>{BOARDS.filter(x => x[0]).filter(([k]) => k !== 'notice' || ['admin', 'senior', 'super'].includes(me?.level)).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
      <label className="field"><span>帖子类型</span>
        <select className="select" value={form.kind} onChange={e => setForm(f => ({ ...f, kind: e.target.value }))}>
          <option value="text">文本帖</option>
          <option value="poll">投票帖</option>
        </select>
      </label>
      {form.board === 'problem' && <label className="field"><span>题目编号</span><input className="input" type="number" value={form.problem_id} onChange={e => setForm(f => ({ ...f, problem_id: e.target.value }))} /></label>}
      <label className="field"><span>标题</span><input className="input" value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} /></label>
      {form.kind === 'poll' && <div className="field">
        <span>投票项（至少 2 个，最多 20 个）</span>
        {form.options.map((o, i) => <div className="row" key={i} style={{ marginBottom: 6 }}>
          <input className="input" style={{ flex: 1 }} maxLength={120} value={o}
            onChange={e => setOpt(i, e.target.value)} placeholder={`选项 ${i + 1}`} />
          {form.options.length > 2 && <button type="button" className="btn sm" onClick={() => removeOpt(i)}>删除</button>}
        </div>)}
        <div className="row wrap" style={{ alignItems: 'center', gap: 14 }}>
          <button type="button" className="btn sm" onClick={addOpt} disabled={form.options.length >= 20}>+ 添加选项</button>
          <label className="row" style={{ gap: 6 }}>
            <input type="checkbox" checked={form.multi} onChange={e => setForm(f => ({ ...f, multi: e.target.checked }))} />
            <span>允许多选（每人每个选项各一票）</span>
          </label>
          <label className="row" style={{ gap: 6 }}>
            <span className="meta">截止时间</span>
            <input className="input" type="datetime-local" value={form.ends_at} onChange={e => setForm(f => ({ ...f, ends_at: e.target.value }))} />
          </label>
        </div>
      </div>}
      <label className="field"><span>{form.kind === 'poll' ? '说明（可选，支持 Markdown）' : '内容（@用户名 可通知）'}</span>
        <MdEditor value={form.content} onChange={v => setForm(f => ({ ...f, content: v }))} minHeight={form.kind === 'poll' ? 120 : 200} /></label>
      <div className="text-right"><button className="btn primary" onClick={create}>发布</button></div>
    </Modal>}
  </Card>;
}
