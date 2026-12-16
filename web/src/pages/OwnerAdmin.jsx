import React, { useEffect, useRef, useState } from 'react';
import { get, post } from '../api.js';
import { useApp } from '../context.jsx';
import { Card, Modal, Pager, Empty, Loading, UserLink } from '../components/Common.jsx';

const PAGE_SIZE = 20;

// Superadmin tool to reassign the owner of any content row. The backend keeps
// a whitelist of tables/columns; this page only sends the type key and values.
export default function OwnerAdmin() {
  const { toast } = useApp();
  const [types, setTypes] = useState([]);
  const [type, setType] = useState('problem');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ items: [], total: 0 });
  const [loading, setLoading] = useState(false);
  const [target, setTarget] = useState(null);
  const [edit, setEdit] = useState(null);
  const [ownerInput, setOwnerInput] = useState('');
  const [found, setFound] = useState(undefined);
  const [busy, setBusy] = useState(false);
  const lookupSeq = useRef(0);

  useEffect(() => {
    get('/admin/owners/types').then(d => setTypes(d.types || [])).catch(e => toast(e.message, 'error'));
  }, [toast]);

  const load = async () => {
    setLoading(true);
    try {
      const p = new URLSearchParams({ type, q, page: String(page), size: String(PAGE_SIZE) });
      setData(await get(`/admin/owners/items?${p}`));
    } catch (e) { toast(e.message, 'error'); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, [type, page]); // eslint-disable-line react-hooks/exhaustive-deps
  const search = () => { setPage(1); load(); };

  // Live lookup of the new owner; show the resolved user before committing.
  useEffect(() => {
    const value = ownerInput.trim();
    const seq = ++lookupSeq.current;
    if (!value) { setFound(undefined); return; }
    const timer = setTimeout(() => {
      get(`/admin/owners/lookup?q=${encodeURIComponent(value)}`)
        .then(d => { if (seq === lookupSeq.current) setFound(d.user); })
        .catch(() => { if (seq === lookupSeq.current) setFound(null); });
    }, 200);
    return () => clearTimeout(timer);
  }, [ownerInput]);

  function openEdit(item) {
    setEdit(item);
    setOwnerInput('');
    setFound(undefined);
  }

  async function submit() {
    const value = ownerInput.trim();
    if (!value || !edit || busy) return;
    setBusy(true);
    try {
      await post('/admin/owners/change', { type, id: edit.id, owner: value });
      toast('所有者已更改', 'success');
      setEdit(null);
      await load();
    } catch (e) { toast(e.message, 'error'); }
    finally { setBusy(false); }
  }

  return <>
    <Card title="内容所有者管理" extra={<div className="row wrap" style={{ gap: 8 }}>
      <select className="input" style={{ width: 130 }} value={type} onChange={e => { setType(e.target.value); setPage(1); }}>
        {types.map(t => <option key={t.key} value={t.key}>{t.label}</option>)}
      </select>
      <input className="input" style={{ width: 180 }} placeholder="ID / 标题 / 原所有者" value={q}
        onChange={e => setQ(e.target.value)} onKeyDown={e => e.key === 'Enter' && search()} />
      <button className="btn sm" onClick={search}>搜索</button>
      <button className="btn sm" onClick={load}>刷新</button>
    </div>}>
      <div className="meta" style={{ marginBottom: 10 }}>
        仅超级管理员可用。更改会同步内容里的作者名，涉及提交、排行等归属请以最终结果为准。
      </div>
      {loading ? <Loading /> : !data.items?.length ? <Empty text="没有匹配的内容" /> : <>
        <div className="table-wrap"><table>
          <thead><tr><th>ID</th><th>内容</th><th>当前所有者</th><th>操作</th></tr></thead>
          <tbody>{data.items.map(it => <tr key={it.id}>
            <td>#{it.id}</td>
            <td>{it.title != null ? String(it.title).slice(0, 60) : '—'}</td>
            <td>{it.uid ? <UserLink uid={it.uid} name={it.username || `UID ${it.uid}`} /> : '—'}</td>
            <td><button className="btn sm" onClick={() => openEdit(it)}>更改</button></td>
          </tr>)}</tbody>
        </table></div>
        <Pager page={page} size={PAGE_SIZE} total={data.total} onChange={setPage} />
      </>}
    </Card>

    {edit && <Modal title={`更改所有者 · #${edit.id}`} onClose={() => setEdit(null)} width={460}>
      <div style={{ padding: '4px 16px 16px' }}>
        <div className="meta" style={{ marginBottom: 8 }}>
          当前所有者：{edit.uid ? <UserLink uid={edit.uid} name={edit.username || `UID ${edit.uid}`} /> : '—'}
        </div>
        <input className="input" autoFocus placeholder="新所有者 UID 或用户名" value={ownerInput}
          onChange={e => setOwnerInput(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && submit()} />
        <div className="meta" style={{ marginTop: 8, minHeight: 20 }}>
          {found === undefined ? '输入后自动查找用户…'
            : found === null ? '未找到该用户'
              : <>将改为：<UserLink uid={found.uid} name={found.username} />{found.nickname && found.nickname !== found.username ? `（${found.nickname}）` : ''}</>}
        </div>
        <div className="row" style={{ justifyContent: 'flex-end', gap: 8, marginTop: 14 }}>
          <button className="btn" onClick={() => setEdit(null)} disabled={busy}>取消</button>
          <button className="btn primary" onClick={submit} disabled={busy || !found}>{busy ? '保存中…' : '确认更改'}</button>
        </div>
      </div>
    </Modal>}
  </>;
}
