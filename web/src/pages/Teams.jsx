import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { get } from '../api.js';
import { useApp } from '../context.jsx';
import { Card, Empty, Loading, UserLink, Pager } from '../components/Common.jsx';
import { Markdown } from '../components/Markdown.jsx';

export default function Teams() {
  const { me, toast } = useApp();
  const [teams, setTeams] = useState(null);
  const [myTeam, setMyTeam] = useState(null);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);

  const load = () => { setTeams(null); return get(`/teams?page=${page}`).then(d => { setTeams(d.teams || []); setTotal(d.total || 0); setMyTeam(d.my_team || null); }).catch(e => { setTeams([]); toast(e.message, 'error'); }); };
  useEffect(() => { load(); }, [page]);

  return <Card title="团队" extra={
    <div className="row wrap" style={{ gap: 8 }}>
      {me && myTeam && <Link className="btn sm" to={`/team/${myTeam.id}`}><i className="fa-solid fa-users" aria-hidden="true" /> 我的团队</Link>}
      {me && !myTeam && <a className="btn primary sm" href="/teams/new" target="_blank" rel="noreferrer"><i className="fa-solid fa-plus" aria-hidden="true" /> 创建团队</a>}
    </div>
  }>
    <p className="meta">团队是自发组织：公开可浏览，登录用户可以加入开放团队；每个用户最多创建一个团队。</p>
    {teams === null ? <Loading /> : teams.length ? <div className="team-grid">
      {teams.map(t => <div className="team-card" key={t.id}>
        <h3><Link to={`/team/${t.id}`}>{t.name}</Link></h3>
        <p className="meta">团长 <UserLink uid={t.owner_uid} name={t.owner_name} /> · 成员 {t.members} · 题目 {t.problems} · 题单 {t.lists} · 比赛 {t.contests}</p>
        <div className="team-desc"><Markdown text={String(t.description || '').slice(0, 200)} /></div>
      </div>)}
    </div> : <Empty text="还没有团队，来创建第一个吧" />}
    {teams !== null && <Pager page={page} size={20} total={total} onChange={setPage} />}

  </Card>;
}
