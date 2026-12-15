import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { post } from '../api.js';
import { useApp } from '../context.jsx';
import { Card, MdEditor } from '../components/Common.jsx';

const CATS = [['solution', '题解'], ['travel', '游记'], ['other', '其他']];

// 独立页面：/article/new 写文章（新标签页打开）。
export default function ArticleEdit() {
  const nav = useNavigate();
  const { me, toast } = useApp();
  const [form, setForm] = useState({ title: '', content: '', category: 'solution', problem_id: '' });
  const [busy, setBusy] = useState(false);

  if (!me) return <Card title="写文章">请先登录后再发布文章。</Card>;

  const setF = (k, v) => setForm(f => ({ ...f, [k]: v }));

  async function publish() {
    if (!form.title.trim()) return toast('请填写文章标题', 'error');
    if (!form.content.trim()) return toast('请填写文章正文', 'error');
    setBusy(true);
    try {
      const r = await post('/articles', { ...form, problem_id: Number(form.problem_id) || 0 });
      toast('文章已提交', 'success');
      nav(`/article/${r.id}`);
    } catch (e) { toast(e.message, 'error'); }
    finally { setBusy(false); }
  }

  return <div className="wide-page">
    <div className="page-head">
      <div>
        <h1>写文章</h1>
        <p className="meta">题解需要管理员审核后才会对其他用户可见。</p>
      </div>
      <div className="row">
        <button className="btn" onClick={() => nav('/articles')}>取消</button>
        <button className="btn primary" onClick={publish} disabled={busy}>{busy ? '提交中…' : '发布文章'}</button>
      </div>
    </div>

    <Card title="文章内容">
      <div className="form-row">
        <label className="field"><span>标题</span>
          <input className="input" maxLength={200} value={form.title} onChange={e => setF('title', e.target.value)} /></label>
        <label className="field"><span>分类</span>
          <select className="select" value={form.category} onChange={e => setF('category', e.target.value)}>
            {CATS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select></label>
        <label className="field"><span>关联题目（题解必填）</span>
          <input className="input" type="number" value={form.problem_id} onChange={e => setF('problem_id', e.target.value)} /></label>
      </div>
      <label className="field"><span>正文</span>
        <MdEditor value={form.content} onChange={v => setF('content', v)} minHeight={360} /></label>
    </Card>
  </div>;
}
