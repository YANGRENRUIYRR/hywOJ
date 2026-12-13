import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { get } from '../api.js';
import { Card, Pager, Empty, Loading, DifficultyTag, TagPill } from '../components/Common.jsx';
import { DIFFICULTY_LEVELS } from '../difficulty.js';

// Server fixes this page size; the client never sends it as a query param.
const PAGE_SIZE = 20;

export default function Problems() {
  const [q, setQ] = useState({ q: '', tag: '', difficulty: '', page: 1 });
  const [data, setData] = useState(null);
  const [tags, setTags] = useState([]);

  useEffect(() => { get('/tags').then(r => setTags(r.tags || [])).catch(() => {}); }, []);
  useEffect(() => {
    const p = new URLSearchParams(Object.entries(q).filter(([, v]) => v !== '' && v !== 0));
    setData(null);
    get(`/problems?${p}`).then(setData).catch(() => setData({ problems: [], total: 0 }));
  }, [q]);

  const tagColor = useMemo(() => new Map(tags.map(t => [t.name, t.color])), [tags]);
  const set = k => e => setQ(o => ({ ...o, [k]: e.target.value, page: 1 }));

  return <Card title="题库" extra={<span className="meta">共 {data?.total || 0} 道题</span>}>
    <div className="form-row" style={{ marginBottom: 16 }}>
      <input className="input" placeholder="搜索题号或标题" value={q.q} onChange={set('q')} />
      <select className="select" value={q.tag} onChange={set('tag')}>
        <option value="">全部标签</option>
        {tags.map(t => <option key={t.id} value={t.name}>{t.name}</option>)}
      </select>
      <select className="select" value={q.difficulty} onChange={set('difficulty')}>
        <option value="">全部难度</option>
        {DIFFICULTY_LEVELS.map(d => <option key={d.level} value={d.name}>{d.level === 0 ? d.name : `${d.level} · ${d.name}`}</option>)}
      </select>
      <select className="select" value={q.sort} onChange={set('sort')}>
        <option value="id">按编号</option>
        <option value="difficulty">按难度</option>
        <option value="title">按标题</option>
      </select>
    </div>
    {data === null ? <Loading /> : data.problems?.length ? <>
      <div className="table-wrap"><table className="tbl">
        <thead><tr><th style={{ width: 70 }}>编号</th><th>标题</th><th>难度</th><th>标签</th><th>时限</th><th>空间</th></tr></thead>
        <tbody>{data.problems.map(p => <tr key={p.id}>
          <td className="num meta">#{p.id}</td>
          <td><Link to={`/problem/${p.id}`} style={{ fontWeight: 600 }}>{p.title}</Link></td>
          <td><DifficultyTag value={p.difficulty} /></td>
          <td>{(p.tags || '').split(/[,，]/).map(s => s.trim()).filter(Boolean).slice(0, 3).map(t => (
            <TagPill key={t} name={t} color={tagColor.get(t)} />
          ))}</td>
          <td className="num meta">{(p.time_limit / 1000).toFixed(1)}s</td>
          <td className="num meta">{Math.round(p.memory_limit / 1048576)}MB</td>
        </tr>)}</tbody>
      </table></div>
      <Pager page={q.page} size={PAGE_SIZE} total={data.total} onChange={page => setQ(o => ({ ...o, page }))} />
    </> : <Empty text="没有符合条件的题目" />}
  </Card>;
}
