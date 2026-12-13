import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Card, Empty, Loading, Modal, Pager, UserLink } from '../components/Common.jsx';
import { Markdown } from '../components/Markdown.jsx';
import { useApp } from '../context.jsx';
import { get, post, del } from '../api.js';

const PAGE_SIZE = 20;

function PollForm({ onClose, onDone }) {
  const { toast } = useApp();
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [options, setOptions] = useState(['', '']);
  const [multi, setMulti] = useState(false);
  const [endsAt, setEndsAt] = useState('');
  const [busy, setBusy] = useState(false);

  const setOpt = (i, v) => setOptions(list => list.map((x, j) => (j === i ? v : x)));
  const addOpt = () => setOptions(list => (list.length >= 20 ? list : [...list, '']));
  const removeOpt = i => setOptions(list => (list.length <= 2 ? list : list.filter((_, j) => j !== i)));

  async function submit() {
    setBusy(true);
    try {
      const r = await post('/polls', { title, content, options, multi, ends_at: endsAt });
      toast('投票已创建', 'success');
      onDone?.(r.id);
    } catch (e) { toast(e.message, 'error'); } finally { setBusy(false); }
  }

  return <Modal title="发起投票" onClose={onClose} width={620}>
    <label className="field"><span>投票主题</span>
      <input className="input" maxLength={120} value={title} onChange={e => setTitle(e.target.value)} placeholder="一句话说明这次投票要决定什么" />
    </label>
    <label className="field"><span>说明（可选，支持 Markdown）</span>
      <textarea className="input" rows={3} value={content} onChange={e => setContent(e.target.value)} />
    </label>
    <div className="field"><span>投票项（至少 2 个，最多 20 个）</span>
      {options.map((o, i) => <div className="row" key={i} style={{ marginBottom: 6 }}>
        <input className="input" style={{ flex: 1 }} maxLength={120} value={o}
          onChange={e => setOpt(i, e.target.value)} placeholder={`选项 ${i + 1}`} />
        {options.length > 2 && <button className="btn sm" onClick={() => removeOpt(i)}>删除</button>}
      </div>)}
      <button className="btn sm" onClick={addOpt} disabled={options.length >= 20}>+ 添加选项</button>
    </div>
    <div className="row wrap" style={{ alignItems: 'center', gap: 16 }}>
      <label className="row" style={{ gap: 6 }}>
        <input type="checkbox" checked={multi} onChange={e => setMulti(e.target.checked)} />
        <span>允许多选（每人每个选项各一票）</span>
      </label>
      <label className="row" style={{ gap: 6 }}>
        <span className="meta">截止时间</span>
        <input className="input" type="datetime-local" value={endsAt} onChange={e => setEndsAt(e.target.value)} />
      </label>
    </div>
    <div className="divider" />
    <div className="row" style={{ justifyContent: 'flex-end' }}>
      <button className="btn" onClick={onClose}>取消</button>
      <button className="btn primary" disabled={busy} onClick={submit}>{busy ? '创建中…' : '创建投票'}</button>
    </div>
  </Modal>;
}

export function PollsPage() {
  const { me, toast } = useApp();
  const nav = useNavigate();
  const [data, setData] = useState(null);
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);

  async function load(p = page) {
    try { setData(await get(`/polls?page=${p}&size=${PAGE_SIZE}`)); } catch (e) { toast(e.message, 'error'); }
  }
  useEffect(() => { load(page); }, [page]);

  return <>
    <Card title="投票" extra={me
      ? <button className="btn sm primary" onClick={() => setCreating(true)}>发起投票</button>
      : <Link className="btn sm" to="/login">登录后发起</Link>}>
      {!data ? <Loading /> : data.polls.length ? <div className="poll-list">
        {data.polls.map(p => <Link className="poll-row" key={p.id} to={`/poll/${p.id}`}>
          <div className="poll-row-main">
            <div className="poll-row-title">{p.title}</div>
            <div className="meta">
              <UserLink uid={p.uid} name={p.username} plain size={16} /> · {p.created_at}
              {p.ends_at ? ` · 截止 ${p.ends_at}` : ''}
            </div>
          </div>
          <div className="poll-row-side">
            <span className={`tag ${p.open ? 'green' : 'grey'}`}>{p.open ? '进行中' : '已结束'}</span>
            <span className="meta">{p.option_count} 项 · {p.voters} 人参与</span>
            {p.voted && <span className="tag blue">已投</span>}
          </div>
        </Link>)}
      </div> : <Empty text="还没有投票，来发起第一个" />}
      <Pager page={page} size={PAGE_SIZE} total={data?.total || 0} onChange={setPage} />
    </Card>
    {creating && <PollForm onClose={() => setCreating(false)}
      onDone={id => { setCreating(false); nav(`/poll/${id}`); }} />}
  </>;
}

export function PollPage() {
  const { id } = useParams();
  const { me, toast } = useApp();
  const [poll, setPoll] = useState(null);
  const [picked, setPicked] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function load() {
    try {
      const p = await get(`/polls/${id}`);
      setPoll(p);
      setPicked(p.options.filter(o => o.mine).map(o => o.id));
    } catch (e) { setError(e.message); }
  }
  useEffect(() => { setPoll(null); setError(''); setPicked([]); load(); }, [id]);

  if (error) return <Card title="投票"><Empty text={error} /></Card>;
  if (!poll) return <Card title="投票"><Loading /></Card>;

  const canVote = poll.open && !poll.voted && me;
  const toggle = oid => setPicked(list => {
    if (poll.multi) return list.includes(oid) ? list.filter(x => x !== oid) : [...list, oid];
    return [oid];
  });

  async function vote() {
    if (!picked.length) { toast('请先选择投票项', 'error'); return; }
    setBusy(true);
    try {
      setPoll(await post(`/polls/${poll.id}/vote`, { opt_ids: picked }));
      toast('投票成功', 'success');
    } catch (e) { toast(e.message, 'error'); } finally { setBusy(false); }
  }

  const showResult = poll.voted || !poll.open;

  return <Card title={poll.title} extra={<Link className="btn sm" to="/polls">返回列表</Link>}>
    <div className="meta" style={{ marginBottom: 10 }}>
      <UserLink uid={poll.uid} name={poll.username} /> · {poll.created_at}
      {poll.ends_at ? ` · 截止 ${poll.ends_at}` : ''} · {poll.voters} 人参与 · {poll.total_votes} 票
      {' '}<span className={`tag ${poll.open ? 'green' : 'grey'}`}>{poll.open ? '进行中' : '已结束'}</span>
      {poll.multi ? <span className="tag blue" style={{ marginLeft: 6 }}>多选</span> : null}
    </div>
    {poll.content ? <div style={{ marginBottom: 14 }}><Markdown text={poll.content} /></div> : null}

    <div className="poll-options">
      {poll.options.map(o => {
        const checked = picked.includes(o.id);
        return <label key={o.id} className={`poll-opt${checked ? ' checked' : ''}${showResult ? ' done' : ''}`}>
          {!showResult && <input type={poll.multi ? 'checkbox' : 'radio'} name="poll"
            checked={checked} onChange={() => toggle(o.id)} />}
          <span className="poll-opt-text">{o.text}</span>
          {showResult && <>
            <span className="poll-bar"><i style={{ width: `${o.pct}%` }} /></span>
            <span className="poll-pct num">{o.votes} 票 · {o.pct}%</span>
            {o.mine && <span className="tag blue">我的选择</span>}
          </>}
        </label>;
      })}
    </div>

    <div className="row" style={{ marginTop: 14, gap: 8 }}>
      {canVote && <button className="btn primary" disabled={busy || !picked.length} onClick={vote}>{busy ? '提交中…' : '投票'}</button>}
      {!me && poll.open && <Link className="btn" to="/login">登录后投票</Link>}
      {poll.voted && <span className="meta">你已经投过票了。</span>}
      {!poll.open && <span className="meta">投票已结束。</span>}
      {me && (Number(me.uid) === Number(poll.uid) || ['admin', 'senior', 'super'].includes(me.level)) && <>
        <button className="btn sm" onClick={async () => {
          try { await post(`/polls/${poll.id}/close`, { reopen: !!poll.open }); load(); toast('已更新状态', 'success'); }
          catch (e) { toast(e.message, 'error'); }
        }}>{poll.open ? '结束投票' : '重新开启'}</button>
        <button className="btn sm danger" onClick={async () => {
          if (!window.confirm('确定删除这个投票？票数会一并删除。')) return;
          try { await del(`/polls/${poll.id}`); toast('已删除', 'success'); window.history.back(); }
          catch (e) { toast(e.message, 'error'); }
        }}>删除</button>
      </>}
    </div>
  </Card>;
}
