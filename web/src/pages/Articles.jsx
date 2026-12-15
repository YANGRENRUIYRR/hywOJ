import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { get } from '../api.js';
import { useApp } from '../context.jsx';
import { Card, Pager, Empty, Loading, UserLink } from '../components/Common.jsx';
import { ArticleExcerpt } from '../components/Markdown.jsx';

const CATS = [['', '全部'], ['solution', '题解'], ['travel', '游记'], ['other', '其他']];

export default function Articles() {
  const { me, toast } = useApp();
  const [cat, setCat] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);

  useEffect(() => { setData(null); get(`/articles?category=${cat}&page=${page}`).then(setData).catch(() => setData({ articles: [], total: 0 })); }, [cat, page]);

  return <Card title="专栏" extra={me && <a className="btn primary sm" href="/article/new" target="_blank" rel="noreferrer">写文章</a>}>
    <div className="row wrap" style={{ marginBottom: 14 }}>
      {CATS.map(([k, l]) => <button key={k} className={`btn sm ${cat === k ? 'primary' : ''}`} onClick={() => { setCat(k); setPage(1); }}>{l}</button>)}
    </div>
    {data === null ? <Loading /> : data.articles?.length ? <>
      <div className="grid">
        {data.articles.map(a => <div key={a.id} className="card tight" style={{ margin: 0 }}>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <Link to={`/article/${a.id}`} style={{ fontSize: 16, fontWeight: 700 }}>{a.title}</Link>
            <span className="tag grey">{CATS.find(c => c[0] === a.category)?.[1] || a.category}</span>
          </div>
          <div className="meta" style={{ margin: '6px 0' }}><UserLink uid={a.uid} name={a.username} /> · {a.created_at} · {a.views} 次阅读</div>
          <ArticleExcerpt id={a.id} text={a.preview || ''} preview />
        </div>)}
      </div>
      <Pager page={page} size={20} total={data.total} onChange={setPage} />
    </> : <Empty text="还没有文章" />}

  </Card>;
}
