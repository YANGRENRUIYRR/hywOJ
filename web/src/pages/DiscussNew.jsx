import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { post } from '../api.js';
import { useApp } from '../context.jsx';
import { Card, MdEditor } from '../components/Common.jsx';

const BOARDS = [['academic', '学术'], ['problem', '题目'], ['notice', '站务']];
const EMPTY_FORM = {
  board: 'academic', kind: 'text', title: '', content: '', problem_id: '',
  options: ['', ''], multi: false, ends_at: '',
};

// 独立页面：/discuss/new 发布帖子（新标签页打开）。
export default function DiscussNew() {
  const nav = useNavigate();
  const { me, toast } = useApp();
  const [form, setForm] = useState(EMPTY_FORM);
  const [busy, setBusy] = useState(false);

  if (!me) return <Card title="发布帖子">请先登录后再发帖。</Card>;

  const setF = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const setOpt = (i, v) => setForm(f => ({ ...f, options: f.options.map((x, j) => (j === i ? v : x)) }));
  const addOpt = () => setForm(f => (f.options.length >= 20 ? f : { ...f, options: [...f.options, ''] }));
  const removeOpt = i => setForm(f => (f.options.length <= 2 ? f : { ...f, options: f.options.filter((_, j) => j !== i) }));

  async function create() {
    if (!form.title.trim()) return toast('请填写标题', 'error');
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
    setBusy(true);
    try {
      const r = await post('/discussions', payload);
      toast('发布成功', 'success');
      nav(`/discussion/${r.id}`);
    } catch (e) { toast(e.message, 'error'); }
    finally { setBusy(false); }
  }

  return <div className="wide-page">
    <div className="page-head">
      <div>
        <h1>发布帖子</h1>
        <p className="meta">选择板块与帖子类型，发布后回到讨论区。</p>
      </div>
      <div className="row">
        <button className="btn" onClick={() => nav('/discuss')}>取消</button>
        <button className="btn primary" onClick={create} disabled={busy}>{busy ? '发布中…' : '发布'}</button>
      </div>
    </div>

    <Card title="帖子内容">
      <div className="form-row">
        <label className="field"><span>板块</span>
          <select className="select" value={form.board} onChange={e => setF('board', e.target.value)}>
            {BOARDS.filter(([k]) => k !== 'notice' || ['admin', 'senior', 'super'].includes(me?.level))
              .map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select></label>
        <label className="field"><span>帖子类型</span>
          <select className="select" value={form.kind} onChange={e => setF('kind', e.target.value)}>
            <option value="text">文本帖</option>
            <option value="poll">投票帖</option>
          </select></label>
        {form.board === 'problem' && <label className="field"><span>题目编号</span>
          <input className="input" type="number" value={form.problem_id} onChange={e => setF('problem_id', e.target.value)} /></label>}
      </div>
      <label className="field"><span>标题</span>
        <input className="input" maxLength={200} value={form.title} onChange={e => setF('title', e.target.value)} /></label>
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
            <input type="checkbox" checked={form.multi} onChange={e => setF('multi', e.target.checked)} />
            <span>允许多选（每人每个选项各一票）</span>
          </label>
          <label className="row" style={{ gap: 6 }}>
            <span className="meta">截止时间</span>
            <input className="input" type="datetime-local" value={form.ends_at} onChange={e => setF('ends_at', e.target.value)} />
          </label>
        </div>
      </div>}
      <label className="field"><span>{form.kind === 'poll' ? '说明（可选，支持 Markdown）' : '内容（@用户名 可通知）'}</span>
        <MdEditor value={form.content} onChange={v => setF('content', v)} minHeight={form.kind === 'poll' ? 140 : 300} /></label>
    </Card>
  </div>;
}
