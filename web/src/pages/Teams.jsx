import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { get, post } from '../api.js';
import { useApp } from '../context.jsx';
import { Card, Modal, Empty, Loading, UserLink, Pager } from '../components/Common.jsx';
import { Markdown } from '../components/Markdown.jsx';

export default function Teams() {
  const { me, toast, navigate } = useApp();
  const [teams, setTeams] = useState(null);
  const [myTeam, setMyTeam] = useState(null);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: '', description: '', join_mode: 'open' });

  const load = () => { setTeams(null); return get(`/teams?page=${page}`).then(d => { setTeams(d.teams || []); setTotal(d.total || 0); setMyTeam(d.my_team || null); }).catch(e => { setTeams([]); toast(e.message, 'error'); }); };
  useEffect(() => { load(); }, [page]);

  async function create() {
    try {
      const r = await post('/teams', form);
      setOpen(false); toast('团队已创建', 'success');
      navigate(`/team/${r.id}`);
    } catch (e) { toast(e.message, 'error'); }
  }

  return <Card title="团队" extra={
    <div className="row wrap" style={{ gap: 8 }}>
      {me && myTeam && <Link className="btn sm" to={`/team/${myTeam.id}`}><i className="fa-solid fa-users" aria-hidden="true" /> 我的团队</Link>}
      {me && !myTeam && <button className="btn primary sm" onClick={() => setOpen(true)}><i className="fa-solid fa-plus" aria-hidden="true" /> 创建团队</button>}
    </div>
  }>
    <p className="meta">团队是自发组织：公开可浏览，登录用户可以加入开放团队；每个用户最多创建一个团队。</p>
    {teams === null ? <Loading /> : teams.length ? <div className="team-grid">
      {teams.map(t => <div className="team-card" key={t.id}>
        <h3><Link to={`/team/${t.id}`}>{t.name}</Link></h3>
        <p className="meta">团长 <UserLink uid={t.owner_uid} name={t.owner_name} nickname={t.owner_nickname} /> · 成员 {t.members} · 题目 {t.problems} · 题单 {t.lists} · 比赛 {t.contests}</p>
        <div className="team-desc"><Markdown text={String(t.description || '').slice(0, 200)} /></div>
      </div>)}
    </div> : <Empty text="还没有团队，来创建第一个吧" />}
    {teams !== null && <Pager page={page} size={20} total={total} onChange={setPage} />}

    {open && <Modal title="创建团队" onClose={() => setOpen(false)} width={640}>
      <label className="field"><span>团队名称（2~30 个字符）</span>
        <input className="input" maxLength={30} value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="例如：算法集训队" /></label>
      <label className="field"><span>团队简介（支持 Markdown）</span>
        <textarea className="textarea" rows={6} value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} /></label>
      <label className="field"><span>加入方式</span>
        <select className="select" value={form.join_mode} onChange={e => setForm(f => ({ ...f, join_mode: e.target.value }))}>
          <option value="open">开放加入（登录用户可直接加入）</option>
          <option value="closed">仅限邀请 / 管理员添加</option>
        </select></label>
      <div className="text-right"><button className="btn primary" onClick={create}><i className="fa-solid fa-plus" aria-hidden="true" /> 创建团队</button></div>
    </Modal>}
  </Card>;
}
