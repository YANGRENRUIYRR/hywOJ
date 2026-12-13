import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { get, post, del } from '../api.js';
import { useApp } from '../context.jsx';
import { Card, Empty, UserLink, LoadError } from '../components/Common.jsx';
import { Markdown } from '../components/Markdown.jsx';

export default function Contest() {
  const { cid } = useParams();
  const { me, toast } = useApp();
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [board, setBoard] = useState(null);
  const [tab, setTab] = useState('board');
  const [vpMode, setVpMode] = useState(false);
  const [mgrData, setMgrData] = useState(null);
  const [inviteCode, setInviteCode] = useState('');
  const [managerKey, setManagerKey] = useState('');
  const [cheatUser, setCheatUser] = useState('');
  const [rejudgePid, setRejudgePid] = useState('');

  const reloadMgr = () => {
    if (data?.signup?.is_manager) get(`/contests/${cid}/managers`).then(r => { setMgrData(r); setInviteCode(r.invite_code || ''); }).catch(() => {});
  };
  useEffect(() => { reloadMgr(); }, [data?.signup?.is_manager, cid]);

  const load = useCallback(() => {
    get(`/contests/${cid}`).then(r => { setData(r); setLoadError(null); })
      .catch(e => { setData(null); setLoadError(e); });
    get(`/contests/${cid}/standings${vpMode ? '?vp=1' : ''}`).then(setBoard).catch(() => {});
  }, [cid, vpMode]);
  useEffect(() => {
    load();
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, [load]);

  async function signupAction(action, body = {}) {
    try { const r = await post(`/contests/${cid}/${action}`, body); toast(r.message || '操作成功', 'success'); }
    catch (e) { toast(e.message, 'error'); }
    const d = await get(`/contests/${cid}`); setData(d);
  }

  async function vp(action) {
    try { await post(`/contests/${cid}/vp/${action}`, {}); toast(action === 'start' ? 'VP 已开始' : 'VP 已结束', 'success'); window.location.reload(); }
    catch (e) { toast(e.message, 'error'); }
  }

  if (loadError) return <Card><LoadError error={loadError} onRetry={load} /></Card>;
  if (!data) return <Card>加载中…</Card>;
  const ct = data.contest;
  const phase = data.phase;

  return <div>
    <Card title={ct.title} extra={<div className="row">
      <span className={`tag ${phase === 'running' ? 'green' : phase === 'before' ? 'orange' : 'grey'}`}>{phase === 'running' ? '进行中' : phase === 'before' ? '未开始' : '已结束'}</span>
      <span className="tag">{data.settings.rule}</span>
      {data.vp && <button className="btn sm" onClick={() => post(`/contests/${cid}/vp/stop`, {}).then(() => window.location.reload())}>结束 VP</button>}
      {!data.vp && phase !== 'before' && me && <button className="btn sm primary" onClick={() => post(`/contests/${cid}/vp/start`, {}).then(() => window.location.reload())}>开始 VP</button>}
    </div>}>
      <div className="meta" style={{ marginBottom: 10 }}>
        {ct.start_time} — {ct.end_time} · 出题人 UID {ct.owner_uid}
      </div>
      {ct.description && <Markdown text={ct.description} />}
    </Card>

    <Card title="题目">
      {(data.settings.pids || []).map((pid, i) => <div key={pid} style={{ padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
        <b style={{ color: 'var(--primary)' }}>{String.fromCharCode(65 + i)}.</b> <Link to={`/problem/${pid}`}>题目 #{pid}</Link>
        <span className="meta" style={{ marginLeft: 12 }}>满分 {data.settings.scores[pid] || 100}</span>
      </div>)}
      {!data.settings.pids?.length && <Empty text="本场比赛暂无题目" />}
    </Card>

    <Card title="排行榜" extra={<div className="row">
      <button className="btn sm" onClick={() => loadBoard()}>刷新</button>
    </div>}>
      {board?.note && <div className="meta" style={{ marginBottom: 10 }}>{board.note}</div>}
      {board?.rows?.length ? <div className="table-wrap"><table className="tbl board-table">
        <thead><tr><th>排名</th><th>用户</th>{(board.pids || []).map(p => <th key={p}>{board.letters[p]}</th>)}<th>总分</th></tr></thead>
        <tbody>{board.rows.map(r => <tr key={r.uid}>
          <td className={`num rank-${r.rank}`}>{r.rank}</td>
          <td><UserLink uid={r.uid} name={r.username} />{r.cheat && <span className="tag red" style={{ marginLeft: 6 }}>作弊</span>}</td>
          {(board.pids || []).map(p => { const c = r.cells[p]; return <td key={p}><span className={c.cls} style={{ display: 'inline-block', minWidth: 34, padding: '2px 5px' }}>{c.score || (c.solved ? '✓' : c.text)}</span></td>; })}
          <td className="num"><b style={r.cheat ? { color: 'var(--ui-error-color, #c0392b)' } : undefined}>{r.total}</b></td>
        </tr>)}</tbody>
      </table></div> : <Empty text={board?.hidden ? '本赛制在比赛期间不公开榜单' : '暂无排行数据'} />}
    </Card>

    <Card title={<>参赛报名 {data.signup?.invite_only && <span className="tag" style={{ marginLeft: 8 }}>邀请赛</span>}</>}>
      <div className="meta" style={{ marginBottom: 10 }}>已报名 <b>{data.signup?.count ?? 0}</b> 人</div>
      {!me ? <div className="meta">登录后可以报名参赛。</div>
        : data.signup?.is_manager
          ? <div className="okbox">你是本场管理成员（可查看提交与榜单、按题重测、处理作弊），<b>不能报名参赛</b>。</div>
          : data.signup?.signed
            ? <div className="row">
                <span className="okbox">你已报名本场比赛。</span>
                {phase === 'before' && <button className="btn sm" onClick={() => signupAction('unsignup')}>取消报名</button>}
              </div>
            : <div>
                {data.signup?.invite_only && <label className="field"><span>邀请码</span>
                  <input className="input" value={inviteCode} onChange={e => setInviteCode(e.target.value)} placeholder="4 位小写字母" maxLength={8} style={{ maxWidth: 180 }} /></label>}
                <div className="meta" style={{ margin: '6px 0' }}>
                  {data.signup?.invite_only ? '本场为邀请赛，请输入举办者给你的 4 位邀请码。' : data.signup?.required ? '本场需要报名才能提交代码。' : '报名后会记录在本场报名名单里。'}
                </div>
                <button className="btn primary" onClick={() => signupAction('signup', { code: inviteCode })}>报名参赛</button>
              </div>}
    </Card>

    {data.signup?.is_manager && <Card title="比赛管理组">
      <div className="meta" style={{ marginBottom: 10 }}>管理组成员<b>不能报名参赛</b>，但可查看选手提交与完整排行榜、按赛题重测，并把作弊选手本场总分改为 <b>-1</b>（自动棕名、排到最底）。</div>
      <table className="tbl"><thead><tr><th>成员</th><th>加入时间</th><th>操作</th></tr></thead><tbody>
        {(mgrData?.managers || []).map(m => <tr key={m.uid}>
          <td><UserLink uid={m.uid} name={m.username || `UID ${m.uid}`} /></td>
          <td className="meta">{m.created_at}</td>
          <td>{data.signup?.can_manage && <button className="btn sm danger" onClick={async () => { try { await del(`/contests/${cid}/managers/${m.uid}`); toast('已移除', 'success'); reloadMgr(); } catch (e) { toast(e.message, 'error'); } }}>移除</button>}</td>
        </tr>)}
        {!mgrData?.managers?.length && <tr><td colSpan={3} className="meta">还没有成员（举办者本身有全部权限）</td></tr>}
      </tbody></table>
      {data.signup?.can_manage && <div className="row" style={{ marginTop: 12 }}>
        <input className="input" value={managerKey} onChange={e => setManagerKey(e.target.value)} placeholder="用户名或 UID" style={{ maxWidth: 220 }} />
        <button className="btn primary sm" onClick={async () => { try { const r = await post(`/contests/${cid}/managers`, { user: managerKey }); toast(r.message, 'success'); setManagerKey(''); reloadMgr(); } catch (e) { toast(e.message, 'error'); } }}>加入管理组</button>
      </div>}
      {data.signup?.invite_only && data.signup?.can_manage && <div className="rulebox" style={{ marginTop: 12 }}>
        本场邀请码：<b style={{ fontSize: 18, letterSpacing: 2 }}>{inviteCode}</b>
        <button className="btn sm" style={{ marginLeft: 10 }} onClick={async () => { try { const r = await post(`/contests/${cid}/invite-code`, {}); toast(r.message, 'success'); setInviteCode(r.code); } catch (e) { toast(e.message, 'error'); } }}>重新生成</button>
        <div className="meta">把邀请码发给受邀选手，他们在报名页输入后才能报名。</div>
      </div>}
      <div className="divider" />
      <h3>按赛题重测</h3>
      <div className="row">
        <select className="select" value={rejudgePid} onChange={e => setRejudgePid(e.target.value)}>
          <option value="">选择赛题</option>{(data.settings.pids || []).map(p => <option key={p} value={p}>#{p}</option>)}
        </select>
        <button className="btn" onClick={async () => { if (!rejudgePid) return toast('请选择赛题', 'error'); try { await post(`/contests/${cid}/rejudge-problem`, { problem_id: rejudgePid }); toast('已提交重测任务', 'success'); } catch (e) { toast(e.message, 'error'); } }}>重测这道题</button>
      </div>
      <h3 style={{ marginTop: 14 }}>记作弊（总分改为 -1）</h3>
      <div className="row">
        <input className="input" value={cheatUser} onChange={e => setCheatUser(e.target.value)} placeholder="用户名或 UID" style={{ maxWidth: 220 }} />
        <button className="btn danger" onClick={async () => { if (!cheatUser) return toast('请填写选手', 'error'); try { const r = await post(`/contests/${cid}/cheat`, { user: cheatUser }); toast(r.message, 'success'); setCheatUser(''); } catch (e) { toast(e.message, 'error'); } }}>改为 -1 并棕名</button>
      </div>
    </Card>}

    {data?.vp && <Card title="Virtual Participation">
      <div className="meta">VP 已开始于 {data.vp.start_at}，结束于 {data.vp.end_at}</div>
      <div style={{ marginTop: 10 }}><button className="btn" onClick={async () => { await post(`/contests/${cid}/vp/stop`, {}); toast('VP 已结束', 'success'); location.reload(); }}>结束 VP</button></div>
    </Card>}

    {me && data?.phase === 'running' && !data?.vp && <Card title="开始 VP" tight>
      <div className="row"><span className="meta">以当前时刻为起点独立计时，提交计入 VP 榜单。</span>
        <button className="btn primary" onClick={async () => { await post(`/contests/${cid}/vp/start`, {}); toast('VP 已开始', 'success'); location.reload(); }}>开始 VP</button></div>
    </Card>}
  </div>;

  function loadBoard() { get(`/contests/${cid}/standings${vpMode ? '?vp=1' : ''}`).then(setBoard).catch(() => {}); }
}
