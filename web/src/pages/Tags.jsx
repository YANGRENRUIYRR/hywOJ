import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { get, post, put, del } from '../api.js';
import { useApp } from '../context.jsx';
import { Card, Empty } from '../components/Common.jsx';
import { appConfirm } from '../alert.js';

// 预设标签库（v2 的 /tags）：按颜色分组展示、可增删改，创建/编辑题目时从同一份库里勾选。
const PALETTE = ['#e53935', '#fb8c00', '#fdd835', '#43a047', '#00acc1',
  '#1e88e5', '#8e24aa', '#546e7a', '#3949ab', '#6a1b9a'];

export default function Tags() {
  const { me, toast } = useApp();
  const [tags, setTags] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ name: '', color: PALETTE[0] });
  const [editing, setEditing] = useState(null);   // { id, name, color }

  const canManage = !!(me && me.level !== 'user');

  const load = () => {
    setLoading(true);
    get('/tags?counts=1').then(r => setTags(r.tags || []))
      .catch(e => toast(e.message, 'error'))
      .finally(() => setLoading(false));
  };
  useEffect(() => { load(); }, []);

  const groups = useMemo(() => {
    const map = new Map();
    for (const t of tags) {
      const c = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(t.color || '') ? t.color : '#64748b';
      if (!map.has(c)) map.set(c, []);
      map.get(c).push(t);
    }
    return [...map.entries()].map(([color, items]) => ({
      color, items, used: items.reduce((n, t) => n + (t.used || 0), 0),
    })).sort((a, b) => b.used - a.used || b.items.length - a.items.length);
  }, [tags]);

  async function addTag() {
    if (!form.name.trim()) return toast('标签名不能为空', 'error');
    try {
      await post('/tags', { name: form.name.trim(), color: form.color });
      toast('已添加标签', 'success');
      setForm({ name: '', color: form.color });
      load();
    } catch (e) { toast(e.message, 'error'); }
  }

  async function saveEdit() {
    if (!editing) return;
    try {
      await put(`/tags/${editing.id}`, { name: editing.name, color: editing.color });
      toast('已保存', 'success');
      setEditing(null);
      load();
    } catch (e) { toast(e.message, 'error'); }
  }

  async function remove(t) {
    if (!(await appConfirm(`删除标签「${t.name}」？已有题目上的文字标记会保留。`, { title: '删除标签', danger: true, confirmText: '删除' }))) return;
    try { await del(`/tags/${t.id}`); toast('已删除', 'success'); load(); }
    catch (e) { toast(e.message, 'error'); }
  }

  return <div className="wide-page">
    <div className="tabs" style={{ marginBottom: 14 }}>
      <Link className="tab" to="/problems">题目列表</Link>
      <Link className="tab sel" to="/tags">标签管理</Link>
    </div>

    <Card title="预设标签库" extra={<span className="meta">共 {tags.length} 个标签</span>}>
      <p className="meta" style={{ marginTop: 0 }}>
        按颜色分组展示。创建/编辑题目时从这里勾选标签，避免分隔符不统一；删除标签不会改动已有题目的文字标记。
      </p>
      {loading ? <div className="empty">加载中…</div>
        : groups.length ? <div className="color-groups">
          {groups.map(g => <div className="color-group" key={g.color}>
            <div className="color-group-head">
              <span className="color-dot" style={{ background: g.color }} />
              <span className="meta">{g.color.toUpperCase()} · {g.items.length} 个标签 · {g.used} 道题使用</span>
            </div>
            <div className="color-group-body">
              {g.items.map(t => editing && editing.id === t.id
                ? <div className="tag-item editing" key={t.id}>
                  <input className="input" style={{ width: 120 }} value={editing.name}
                    onChange={e => setEditing(v => ({ ...v, name: e.target.value }))} />
                  <input type="color" value={editing.color} style={{ width: 34, height: 28, padding: 0, border: 'none', background: 'none' }}
                    onChange={e => setEditing(v => ({ ...v, color: e.target.value }))} />
                  <button className="btn sm primary" onClick={saveEdit}>保存</button>
                  <button className="btn sm ghost" onClick={() => setEditing(null)}>取消</button>
                </div>
                : <div className="tag-item" key={t.id}>
                  <span className="tag-chip" style={{ background: t.color }}>{t.name}</span>
                  <span className="meta">{t.used || 0} 道题</span>
                  {canManage && <>
                    <button className="btn sm ghost" onClick={() => setEditing({ id: t.id, name: t.name, color: t.color })}>修改</button>
                    <button className="btn sm danger" onClick={() => remove(t)}>删除</button>
                  </>}
                </div>)}
            </div>
          </div>)}
        </div> : <Empty text="暂无标签" />}
    </Card>

    {canManage && <Card title="新增标签">
      <div className="form-row" style={{ alignItems: 'flex-end' }}>
        <label className="field" style={{ flex: 3, margin: 0 }}><span>标签名</span>
          <input className="input" maxLength={20} placeholder="如：动态规划" value={form.name}
            onChange={e => setForm(f => ({ ...f, name: e.target.value }))} /></label>
        <div className="field" style={{ flex: 2, margin: 0 }}><span>颜色</span>
          <div className="swatches">
            {PALETTE.map(c => <button key={c} type="button" title={c}
              className={`swatch ${form.color === c ? 'sel' : ''}`} style={{ background: c }}
              onClick={() => setForm(f => ({ ...f, color: c }))} />)}
          </div></div>
        <div className="field" style={{ flex: 1, margin: 0 }}><span>预览</span>
          <div><span className="tag-chip" style={{ background: form.color }}>{form.name.trim() || '标签预览'}</span></div></div>
        <div style={{ flex: '0 0 auto' }}><button className="btn primary" onClick={addTag}>添加</button></div>
      </div>
    </Card>}
  </div>;
}
