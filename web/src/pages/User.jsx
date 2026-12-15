import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { get, put, post } from '../api.js';
import { useApp } from '../context.jsx';
import { Card, StatusTag, LoadError, Avatar, UserTag, updateUserMeta } from '../components/Common.jsx';

export default function UserPage({ settings = false }) {
  const { uid } = useParams();
  const { me, toast, refresh } = useApp();
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [form, setForm] = useState({ nickname: '', home_text: '', avatar: '', tag: '', old_password: '', new_password: '', new_username: '', username_password: '', confirm_name: '', pm_off: false });

  const loadUser = useCallback(() => {
    if (!uid) return;
    setLoadError(null);
    get(`/users/${uid}`).then(r => { setData(r); setLoadError(null); }).catch(e => { setData(null); setLoadError(e); });
  }, [uid]);
  useEffect(() => {
    if (settings && me) { setForm(f => ({ ...f, nickname: me.nickname || '', home_text: me.home_text || '', avatar: me.avatar || '', tag: me.tag || '', pm_off: !!me.pm_off })); return; }
    loadUser();
  }, [uid, settings, me, loadUser]);

  async function saveProfile() {
    try {
      const r = await put('/me', { nickname: form.nickname, home_text: form.home_text, avatar: form.avatar, tag: form.tag });
      if (r?.me) {
        updateUserMeta(r.me.uid, { avatar: r.me.avatar || '', name_class: r.me.name_class || 'gray', tag: r.me.tag || '' });
        setForm(f => ({ ...f, tag: r.me.tag || '' }));
      }
      toast('已保存', 'success'); refresh();
    }
    catch (e) { toast(e.message, 'error'); }
  }
  async function savePassword() {
    try { await post('/me/password', { old_password: form.old_password, new_password: form.new_password }); toast('密码已修改', 'success'); setForm(f => ({ ...f, old_password: '', new_password: '' })); }
    catch (e) { toast(e.message, 'error'); }
  }

  if (settings) return <div>
    <div className="page-head">
      <div>
        <h1>个人设置</h1>
        <p className="meta">管理个人资料、私信偏好与账号安全</p>
      </div>
      <Link className="btn sm" to={me ? `/user/${me.uid}` : '/'}>
        <i className="fa-solid fa-arrow-left" aria-hidden="true" /> 返回个人中心
      </Link>
    </div>
    <div className="grid cols-2">
    <Card title="个人资料">
      <div className="avatar-editor">
        <Avatar src={form.avatar} name={form.nickname || me?.username} size={72} />
        <label className="field" style={{ flex: 1, marginBottom: 0 }}>
          <span>头像链接（站外图床）</span>
          <input className="input" type="url" maxLength={1000} placeholder="https://example.com/avatar.png"
            value={form.avatar} onChange={e => setForm(f => ({ ...f, avatar: e.target.value }))} />
          <small className="meta">支持 http:// 或 https:// 图片链接；留空则使用昵称首字母头像。</small>
        </label>
      </div>
      <label className="field"><span>昵称</span><input className="input" value={form.nickname} onChange={e => setForm(f => ({ ...f, nickname: e.target.value }))} /></label>
      {me && me.level && me.level !== 'user' && (
        <label className="field">
          <span>专属标签</span>
          <input className="input" maxLength={6} placeholder="例如：吉祥物" value={form.tag}
            onChange={e => setForm(f => ({ ...f, tag: e.target.value }))} />
          <small className="meta">全站显示在用户名旁，仅支持中英文，最多 4 个汉字或 6 个英文字母；留空不显示。</small>
        </label>
      )}
      <label className="field"><span>个人简介</span><textarea className="textarea" value={form.home_text} onChange={e => setForm(f => ({ ...f, home_text: e.target.value }))} /></label>
      <button className="btn primary" onClick={saveProfile}>保存资料</button>
    </Card>
    <Card title="私信">
      <div className="meta" style={{ marginBottom: 8 }}>关闭后普通用户无法再给你发送私信；管理员仍可送达。</div>
      <label className="field"><span>不接收私信</span>
        <input type="checkbox" checked={form.pm_off} onChange={e => setForm(f => ({ ...f, pm_off: e.target.checked }))} />
      </label>
      <button className="btn primary" onClick={async () => {
        try { const r = await post('/me/pm', { pm_off: form.pm_off }); toast(r.message, 'success'); refresh(); }
        catch (e) { toast(e.message, 'error'); }
      }}>保存私信设置</button>
    </Card>
    <Card title="修改密码">
      <label className="field"><span>原密码</span><input className="input" type="password" value={form.old_password} onChange={e => setForm(f => ({ ...f, old_password: e.target.value }))} /></label>
      <label className="field"><span>新密码</span><input className="input" type="password" value={form.new_password} onChange={e => setForm(f => ({ ...f, new_password: e.target.value }))} /></label>
      <button className="btn primary" onClick={savePassword}>修改密码</button>
    </Card>
    <Card title="修改用户名">
      <div className="meta" style={{ marginBottom: 8 }}>30 天内只能修改一次，所有署名与登录目录会同步更新。</div>
      <label className="field"><span>新用户名</span><input className="input" value={form.new_username} onChange={e => setForm(f => ({ ...f, new_username: e.target.value }))} /></label>
      <label className="field"><span>当前密码</span><input className="input" type="password" value={form.username_password} onChange={e => setForm(f => ({ ...f, username_password: e.target.value }))} /></label>
      <button className="btn primary" onClick={async () => {
        try {
          const r = await post('/me/rename', { username: form.new_username, password: form.username_password });
          toast(r.message, 'success'); refresh();
        } catch (e) { toast(e.message, 'error'); }
      }}>确认改名</button>
    </Card>
    <Card title="申请注销账号">
      <div className="meta" style={{ marginBottom: 8 }}>提交注销工单，由管理员处理；不会直接删除数据。</div>
      <label className="field"><span>输入用户名确认</span><input className="input" value={form.confirm_name} onChange={e => setForm(f => ({ ...f, confirm_name: e.target.value }))} /></label>
      <button className="btn danger" onClick={async () => {
        try { await post('/me/deactivate', { confirm_name: form.confirm_name }); toast('注销申请已提交', 'success'); }
        catch (e) { toast(e.message, 'error'); }
      }}>提交申请</button>
    </Card>
    </div>
  </div>;

  if (loadError) return <Card><LoadError error={loadError} onRetry={loadUser} /></Card>;
  if (!data) return <Card>加载中…</Card>;
  const u = data.user;
  return <div className="grid cols-2">
    <Card title={<span className="profile-title"><Avatar src={u.avatar} name={u.username} size={44} /><span className={`uc-${u.name_class || 'gray'}`}>{u.username}<UserTag value={u.tag} /></span></span>} extra={<div className="row" style={{ gap: 8 }}>
      <span className="meta">UID {u.uid}</span>
      {Number(me?.uid) === Number(u.uid) && <Link className="btn sm" to="/settings"><i className="fa-solid fa-gear" aria-hidden="true" /> 个人设置</Link>}
    </div>}>
      <div className="grid cols-2">
        <div><div className="meta">用户名</div>@{u.username}</div>
        <div><div className="meta">身份</div>{{ super: '超级管理员', senior: '高级管理', admin: '管理员', user: '普通用户' }[u.level]}</div>
        <div><div className="meta">Rating</div><b style={{ color: 'var(--primary)' }}>{u.rating}</b> <span className="meta">最高 {u.rating_max}</span></div>
        <div><div className="meta">信用分</div>{u.credit}</div>
        <div><div className="meta">注册时间</div>{u.created_at}</div>
        <div><div className="meta">状态</div>{u.is_banned ? <span className="tag red">已封禁</span> : u.is_muted ? <span className="tag orange">禁言中</span> : <span className="tag green">正常</span>}</div>
      </div>
      {u.home_text && <><div className="divider" /><div className="meta">个人简介</div><div>{u.home_text}</div></>}
    </Card>
    <Card title="数据统计">
      <div className="grid cols-2">
        {[['提交数', data.stats.submissions], ['通过数', data.stats.accepted], ['出题数', data.stats.problems], ['文章数', data.stats.articles]].map(([k, v]) => (
          <div key={k} className="stat-box"><b>{v}</b><span>{k}</span></div>
        ))}
      </div>
    </Card>
    <div style={{ gridColumn: '1 / -1' }}>
      <Card title="最近提交">
        {data.recent?.length ? <div className="table-wrap"><table className="tbl">
          <thead><tr><th>编号</th><th>题目</th><th>状态</th><th>得分</th><th>时间</th></tr></thead>
          <tbody>{data.recent.map(s => <tr key={s.id}>
            <td><Link to={`/submission/${s.id}`}>#{s.id}</Link></td>
            <td><Link to={`/problem/${s.problem_id}`}>#{s.problem_id}</Link></td>
            <td><StatusTag value={s.status} /></td><td>{s.score}</td><td className="meta">{s.created_at}</td>
          </tr>)}</tbody>
        </table></div> : <div className="meta">暂无提交</div>}
      </Card>
    </div>
  </div>;
}
