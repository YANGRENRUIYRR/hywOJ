import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import CodeMirror from '@uiw/react-codemirror';
import { material } from '@uiw/codemirror-theme-material';
import { cpp } from '@codemirror/lang-cpp';
import { python } from '@codemirror/lang-python';
import { get, post, del, put } from '../api.js';
import { useApp } from '../context.jsx';
import { Card, Empty, useConfirm, DifficultyTag, TagPill } from '../components/Common.jsx';
import { Markdown } from '../components/Markdown.jsx';

const TEMPLATES = {
  cpp14: '#include <bits/stdc++.h>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n    \n    return 0;\n}',
  python3: 'import sys\n\ndef main():\n    data = sys.stdin.read().split()\n    \n\nif __name__ == "__main__":\n    main()',
  plusc: 'int main() {\n    \n    return 0;\n}',
};

export default function Problem({ ide = false }) {
  const { pid } = useParams();
  const { me, toast } = useApp();
  const nav = useNavigate();
  const confirm = useConfirm();
  const [p, setP] = useState(null);
  const [tagColors, setTagColors] = useState({});
  const [lang, setLang] = useState('cpp14');
  const [code, setCode] = useState(TEMPLATES.cpp14);
  const [console, setConsole] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () => get(`/problems/${pid}`).then(setP).catch(e => toast(e.message, 'error'));
  useEffect(() => { load(); }, [pid]);
  useEffect(() => { get('/tags').then(r => setTagColors(Object.fromEntries((r.tags || []).map(t => [t.name, t.color])))).catch(() => {}); }, []);

  const extensions = useMemo(() => lang === 'python3' ? [python()] : [cpp()], [lang]);

  const changeLang = v => { setLang(v); setCode(TEMPLATES[v] || ''); };

  async function submit() {
    if (!me) return toast('请先登录', 'error');
    setBusy(true);
    try {
      const r = await post('/submit', { problem_id: Number(pid), language: lang, code });
      toast('已提交，评测队列中', 'success');
      nav(`/submission/${r.id}`);
    } catch (e) { toast(e.message, 'error'); }
    finally { setBusy(false); }
  }

  async function runTest() {
    setBusy(true); setConsole('运行中…');
    try {
      const sample = p?.samples?.[0]?.input || '';
      const r = await post('/run', { language: lang, code, input: sample });
      setConsole(`状态：${r.status}   用时：${r.runtime || 0}ms\n${'─'.repeat(40)}\n${r.output}`);
    } catch (e) { setConsole(`错误：${e.message}`); }
    finally { setBusy(false); }
  }

  if (!p) return <Card><div className="empty">加载中…</div></Card>;

  const st = p.statement || {};
  const statement = (
    <>
      {st.background && <><h2>题目背景</h2><Markdown text={st.background} /></>}
      <h2>题目描述</h2><Markdown text={st.description} />
      {st.input_desc && <><h2>输入格式</h2><Markdown text={st.input_desc} /></>}
      {st.output_desc && <><h2>输出格式</h2><Markdown text={st.output_desc} /></>}
      {st.data_range && <><h2>数据范围</h2><Markdown text={st.data_range} /></>}
      {st.hint && <><h2>提示</h2><Markdown text={st.hint} /></>}
      {p.samples?.length > 0 && <><h2>样例</h2>
        {p.samples.map((s, i) => <div key={i} className="sample">
          <div className="sample-head">样例 #{i + 1}</div>
          <div className="grid cols-2">
            <div><div className="meta">输入</div><pre>{s.input}</pre></div>
            <div><div className="meta">输出</div><pre>{s.output}</pre></div>
          </div>
        </div>)}
      </>}
      {p.files?.length > 0 && <><h2>附件</h2>
        {p.files.map(f => <div key={f.id}><a href={`/api/problems/${pid}/files/${f.id}/download`}>{f.filename}</a> <span className="meta">{Math.round(f.size / 1024)} KB</span></div>)}
      </>}
    </>
  );

  if (!ide) return <div>
    <Card title={`#${p.id} ${p.title}`} extra={<div className="row">
      <span className={`tag ${p.domain === 'public' ? 'green' : 'orange'}`}>{p.domain === 'public' ? '公开' : p.domain === 'link' ? '仅链接' : '隐藏'}</span>
      <DifficultyTag value={p.difficulty} />
      {me && <Link className="btn sm primary" to={`/submit/${pid}`} target="_blank" rel="noreferrer">半屏 IDE 提交</Link>}
      {p.editable && <><a className="btn sm" href={`/problem/${pid}/edit`} target="_blank" rel="noreferrer">编辑题目</a>
        <a className="btn sm" href={`/problem/${pid}/cases`} target="_blank" rel="noreferrer">测试数据</a>
        <button className="btn sm" onClick={() => confirm('确定删除这道题？', async () => { await del(`/problems/${pid}`); toast('已删除', 'success'); nav('/problems'); })}>删除</button></>}
    </div>}>
      <div className="row wrap" style={{ marginBottom: 14, gap: 10 }}>
        <span className="meta">出题人 <Link to={`/user/${p.owner_uid}`}>UID {p.owner_uid}</Link> · 时间限制 {p.time_limit}ms · 空间限制 {Math.round(p.memory_limit / 1048576)}MB · {p.case_count} 个测试点</span>
        <span>{(p.tags || '').split(/[,，]/).map(t => t.trim()).filter(Boolean).map(t => <TagPill key={t} name={t} color={tagColors[t]} />)}</span>
      </div>
      <div className="md">{statement}</div>
    </Card>

  </div>;

  return <div className="split-view">
    <Card title={`#${p.id} ${p.title}`} extra={<Link to={`/problem/${pid}`} className="btn sm">完整题面</Link>}>
      <div className="row" style={{ marginBottom: 12, gap: 8 }}><DifficultyTag value={p.difficulty} /><span className="meta">{p.time_limit}ms · {Math.round(p.memory_limit / 1048576)}MB</span></div>
      <div className="md">{statement}</div>
    </Card>
    <Card title="代码编辑器" className="ide-panel" extra={<div className="row">
      <select className="select" style={{ width: 140 }} value={lang} onChange={e => changeLang(e.target.value)}>
        <option value="cpp14">C++14</option><option value="python3">Python 3</option><option value="plusc">++C (cqq)</option>
      </select>
    </div>}>
      <div className="ide-toolbar">
        <button className="btn primary" onClick={submit} disabled={busy}>提交评测</button>
        <button className="btn" onClick={runTest} disabled={busy}>用样例 1 自测</button>
        <span className="meta">括号自动配对 · 支持语法高亮</span>
      </div>
      <CodeMirror value={code} height="440px" extensions={extensions} theme={material} onChange={setCode} basicSetup={{ foldGutter: true, autocompletion: true, bracketMatching: true, closeBrackets: true, highlightActiveLine: true, lineNumbers: true }} />
      {console && <div className="console">{console}</div>}
    </Card>
  </div>;
}
