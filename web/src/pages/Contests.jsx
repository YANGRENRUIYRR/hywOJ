import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { get, post } from '../api.js';
import { useApp } from '../context.jsx';
import { Card, Modal, Pager, Empty, Loading } from '../components/Common.jsx';

export default function Contests() {
  const { me, toast } = useApp();
  const [data, setData] = useState(null);
  const [page, setPage] = useState(1);
  const [rules, setRules] = useState([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ title: '', description: '', start_time: '', end_time: '', problem_ids: '', rule: 'ioi', rated: false, hack_enabled: false, require_signup: false, invite_only: false });

  useEffect(() => { get('/contests/rules').then(r => setRules(r.rules || [])); }, []);
  useEffect(() => { setData(null); get(`/contests?page=${page}`).then(setData).catch(() => setData({ contests: [], total: 0 })); }, [page]);

  async function create() {
    try {
      const r = await post('/contests', { ...form, start_time: form.start_time.replace('T', ' '), end_time: form.end_time.replace('T', ' ') });
      setOpen(false); toast('比赛已创建', 'success');
      window.location.href = `/contest/${r.id}`;
    } catch (e) { toast(e.message, 'error'); }
  }

  const phaseTag = p => <span className={`tag ${p === 'running' ? 'green' : p === 'before' ? 'orange' : 'grey'}`}>{p === 'running' ? '进行中' : p === 'before' ? '未开始' : '已结束'}</span>;
  const canEdit = c => !!(me && (Number(me.uid) === Number(c.owner_uid) || me.level === 'super' || me.perms?.contest));

  return <Card title="比赛" extra={me && <button className="btn primary sm" onClick={() => setOpen(true)}>创建比赛</button>}>
    {data === null ? <Loading /> : data.contests?.length ? <>
      <div className="table-wrap"><table className="tbl">
        <thead><tr><th>编号</th><th>比赛</th><th>赛制</th><th>状态</th><th>开始时间</th><th>结束时间</th><th style={{ width: 90 }}>操作</th></tr></thead>
        <tbody>{data.contests.map(c => <tr key={c.id}>
          <td className="num meta">#{c.id}</td>
          <td><Link to={`/contest/${c.id}`} style={{ fontWeight: 600 }}>{c.title}</Link></td>
          <td className="meta">{c.rule}</td><td>{phaseTag(c.phase)}</td>
          <td className="meta">{c.start_time}</td><td className="meta">{c.end_time}</td>
          <td>{canEdit(c) ? <Link className="btn sm" to={`/contest/${c.id}/edit`}>编辑</Link> : <span className="meta">—</span>}</td>
        </tr>)}</tbody>
      </table></div>
      <Pager page={page} size={20} total={data.total} onChange={setPage} />
    </> : <Empty text="暂无比赛" />}

    {open && <Modal title="创建比赛" onClose={() => setOpen(false)} width={640}>
      <label className="field"><span>比赛标题</span><input className="input" value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} /></label>
      <label className="field"><span>简介</span><textarea className="textarea" value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} /></label>
      <div className="form-row">
        <label className="field"><span>开始时间</span><input className="input" type="datetime-local" value={form.start_time} onChange={e => setForm(f => ({ ...f, start_time: e.target.value }))} /></label>
        <label className="field"><span>结束时间</span><input className="input" type="datetime-local" value={form.end_time} onChange={e => setForm(f => ({ ...f, end_time: e.target.value }))} /></label>
        <label className="field"><span>赛制</span><select className="select" value={form.rule} onChange={e => setForm(f => ({ ...f, rule: e.target.value }))}>{rules.map(r => <option key={r.key} value={r.key}>{r.label}</option>)}</select></label>
        <label className="field"><span>题目编号（逗号分隔）</span><input className="input" value={form.problem_ids} onChange={e => setForm(f => ({ ...f, problem_ids: e.target.value }))} /></label>
      </div>
      <div className="row" style={{ marginBottom: 14 }}>
        <label><input type="checkbox" checked={form.rated} onChange={e => setForm(f => ({ ...f, rated: e.target.checked }))} /> 计入 Rating</label>
        <label><input type="checkbox" checked={form.hack_enabled} onChange={e => setForm(f => ({ ...f, hack_enabled: e.target.checked }))} /> 启用 Hack</label>
        <label><input type="checkbox" checked={form.require_signup || form.invite_only} onChange={e => setForm(f => ({ ...f, require_signup: e.target.checked, invite_only: e.target.checked ? f.invite_only : false }))} /> 需要报名</label>
        <label><input type="checkbox" checked={form.invite_only} onChange={e => setForm(f => ({ ...f, invite_only: e.target.checked, require_signup: e.target.checked ? true : f.require_signup }))} /> 邀请赛（4 位邀请码）</label>
      </div>
      <div className="text-right"><button className="btn primary" onClick={create}>创建</button></div>
    </Modal>}
  </Card>;
}
