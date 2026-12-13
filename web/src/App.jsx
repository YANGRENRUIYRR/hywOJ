import React, { useEffect, useMemo, useState, lazy, Suspense } from 'react';
import { Routes, Route, Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { get, post } from './api.js';
import { startWebSocket, stopWebSocket, onSocketMessage, onSocketReady } from './ws.js';
import { AppContext, useApp } from './context.jsx';
import { Avatar } from './components/Common.jsx';
import { ThemeProvider } from './theme/ThemeContext.jsx';
import ThemeSwitcher from './theme/ThemeSwitcher.jsx';

import Home from './pages/Home.jsx';
import NotFound from './pages/NotFound.jsx';

// Route-level code splitting: the first paint only needs the shell and Home.
// Heavy pages (Problem -> CodeMirror, Paintboard, Admin, Markdown/KaTeX pages)
// are downloaded on demand when the user actually opens them.
const ROUTE_LOADERS = {
  '/login': () => import('./pages/Auth.jsx'),
  '/problems': () => import('./pages/Problems.jsx'),
  '/lists': () => import('./pages/Lists.jsx'),
  '/list': () => import('./pages/List.jsx'),
  '/problem': () => import('./pages/Problem.jsx'),
  '/problem-edit': () => import('./pages/ProblemEdit.jsx'),
  '/problem-cases': () => import('./pages/ProblemCases.jsx'),
  '/create_problem': () => import('./pages/ProblemEdit.jsx'),
  '/tags': () => import('./pages/Tags.jsx'),
  '/submissions': () => import('./pages/Submissions.jsx'),
  '/submission': () => import('./pages/Submission.jsx'),
  '/contests': () => import('./pages/Contests.jsx'),
  '/contest': () => import('./pages/Contest.jsx'),
  '/ranking': () => import('./pages/Ranking.jsx'),
  '/discuss': () => import('./pages/Discuss.jsx'),
  '/discussion': () => import('./pages/Discussion.jsx'),
  '/articles': () => import('./pages/Articles.jsx'),
  '/article': () => import('./pages/Article.jsx'),
  '/tickets': () => import('./pages/Tickets.jsx'),
  '/ticket': () => import('./pages/Ticket.jsx'),
  '/messages': () => import('./pages/Messages.jsx'),
  '/notifications': () => import('./pages/Notifications.jsx'),
  '/user': () => import('./pages/User.jsx'),
  '/admin': () => import('./pages/Admin.jsx'),
  '/paintboard': () => import('./pages/Paintboard.jsx'),
  '/teams': () => import('./pages/Teams.jsx'),
  '/team': () => import('./pages/Team.jsx'),
  '/search': () => import('./pages/Search.jsx'),
};

const Auth = lazy(ROUTE_LOADERS['/login']);
const Problems = lazy(ROUTE_LOADERS['/problems']);
const Lists = lazy(ROUTE_LOADERS['/lists']);
const ListPage = lazy(ROUTE_LOADERS['/list']);
const Problem = lazy(ROUTE_LOADERS['/problem']);
const ProblemEdit = lazy(ROUTE_LOADERS['/problem-edit']);
const ProblemCases = lazy(ROUTE_LOADERS['/problem-cases']);
const ProblemCreate = lazy(ROUTE_LOADERS['/create_problem']);
const TagsPage = lazy(ROUTE_LOADERS['/tags']);
const Submissions = lazy(ROUTE_LOADERS['/submissions']);
const Submission = lazy(ROUTE_LOADERS['/submission']);
const Contests = lazy(ROUTE_LOADERS['/contests']);
const Contest = lazy(ROUTE_LOADERS['/contest']);
const Ranking = lazy(ROUTE_LOADERS['/ranking']);
const Discuss = lazy(ROUTE_LOADERS['/discuss']);
const Discussion = lazy(ROUTE_LOADERS['/discussion']);
const Articles = lazy(ROUTE_LOADERS['/articles']);
const Article = lazy(ROUTE_LOADERS['/article']);
const Tickets = lazy(ROUTE_LOADERS['/tickets']);
const Ticket = lazy(ROUTE_LOADERS['/ticket']);
const Messages = lazy(ROUTE_LOADERS['/messages']);
const Notifications = lazy(ROUTE_LOADERS['/notifications']);
const UserPage = lazy(ROUTE_LOADERS['/user']);
const Admin = lazy(ROUTE_LOADERS['/admin']);
const Paintboard = lazy(ROUTE_LOADERS['/paintboard']);
const Teams = lazy(ROUTE_LOADERS['/teams']);
const Team = lazy(ROUTE_LOADERS['/team']);
const Search = lazy(ROUTE_LOADERS['/search']);
// 底栏静态页（帮助中心 / 协议 / 管理名单 / 陶片 / 关于）共用一个按需 chunk。
const DocsLazy = lazy(() => import('./pages/Docs.jsx'));
const PollsPageLazy = lazy(() => import('./pages/Polls.jsx').then(m => ({ default: m.PollsPage })));
const PollPageLazy = lazy(() => import('./pages/Polls.jsx').then(m => ({ default: m.PollPage })));

// Warm a chunk only while the pointer rests on a link, keeping route-level
// lazy loading intact. Store the promise so navigation can await it.
const prefetched = new Map();
function prefetchRoute(path) {
  const loader = ROUTE_LOADERS[path];
  if (!loader) return Promise.resolve();
  if (prefetched.has(path)) return prefetched.get(path);
  const promise = loader().catch(() => { prefetched.delete(path); });
  prefetched.set(path, promise);
  return promise;
}

// Detail and alias paths share a lazy loader with their list page.
function loaderKeyForPath(pathname) {
  if (pathname.startsWith('/register')) return '/login';
  if (pathname === '/submit' || pathname.startsWith('/submit/')) return '/problem';
  if (pathname.startsWith('/settings')) return '/user';
  return Object.keys(ROUTE_LOADERS)
    .filter(k => pathname === k || pathname.startsWith(k + '/'))
    .sort((a, b) => b.length - a.length)[0] || null;
}

const NAV = [
  ['/', '首页', 'fa-solid fa-house'],
  ['/problems', '题库', 'fa-solid fa-book-open'],
  ['/lists', '题单', 'fa-solid fa-list-ol'],
  ['/contests', '比赛', 'fa-solid fa-trophy'],
  ['/teams', '团队', 'fa-solid fa-users'],
  ['/search', '搜索', 'fa-solid fa-magnifying-glass'],
  ['/submissions', '提交记录', 'fa-solid fa-paper-plane'],
  ['/ranking', '排名', 'fa-solid fa-ranking-star'],
  ['/discuss', '讨论区', 'fa-solid fa-comments'],
  ['/articles', '专栏', 'fa-solid fa-newspaper'],
  ['/tickets', '工单', 'fa-solid fa-headset'],
  ['/paintboard', '冬日绘版', 'fa-solid fa-snowflake'],
];

const ADMIN_NAV = ['/admin', '管理面板', 'fa-solid fa-shield-halved'];

// Detail pages use singular paths (/problem/1), while the sidebar links are
// plural (/problems). Keep the matching sidebar entry highlighted.
const NAV_ALIASES = {
  '/problems': ['/problem', '/create_problem', '/tags'],
  '/lists': ['/list'],
  '/submissions': ['/submission'],
  '/contests': ['/contest'],
  '/articles': ['/article'],
  '/tickets': ['/ticket'],
  '/teams': ['/team'],
};

function navIsActive(to, pathname) {
  if (to === '/') return pathname === '/';
  return pathname.startsWith(to) || (NAV_ALIASES[to] || []).some(prefix => pathname.startsWith(prefix));
}

const navOf = to => NAV.find(([p]) => p === to);
const DETAIL_SECTIONS = [
  ['/problem', navOf('/problems')],
  ['/submission', navOf('/submissions')],
  ['/contest', navOf('/contests')],
  ['/article', navOf('/articles')],
  ['/ticket', navOf('/tickets')],
  ['/team', navOf('/teams')],
  ['/list', navOf('/lists')],
];

function sectionOf(pathname) {
  if (pathname === '/') return NAV[0];
  const nav = NAV.find(([to]) => to !== '/' && pathname.startsWith(to));
  if (nav) return nav;
  const detail = DETAIL_SECTIONS.find(([prefix]) => pathname.startsWith(prefix));
  if (detail) return detail[1];
  if (pathname.startsWith('/admin')) return ADMIN_NAV;
  if (pathname.startsWith('/settings')) return ['/settings', '个人设置', 'fa-solid fa-gear'];
  if (pathname.startsWith('/messages')) return ['/messages', '私信', 'fa-solid fa-envelope'];
  if (pathname.startsWith('/notifications')) return ['/notifications', '通知中心', 'fa-solid fa-bell'];
  if (pathname.startsWith('/login')) return ['/login', '登录', 'fa-solid fa-right-to-bracket'];
  if (pathname.startsWith('/register')) return ['/register', '注册', 'fa-solid fa-user-plus'];
  if (pathname.startsWith('/user')) return ['/user', '个人中心', 'fa-solid fa-user'];
  return ['/', 'hywOJ', 'fa-solid fa-house'];
}

function Sidebar() {
  const { me, site } = useApp();
  const loc = useLocation();
  const canSeeAdmin = me && ['admin', 'senior', 'super'].includes(me.level);

  return (
    <aside className="sidebar">
      <Link to="/" className="brand">
        <span className="brand-mark">OJ</span>
        <span className="brand-name">hywOJ</span>
      </Link>
      <nav className="nav" aria-label="主导航">
        {NAV.filter(([to]) => to !== '/paintboard' || site?.paint_enabled).map(([to, label, icon]) => {
          const active = navIsActive(to, loc.pathname);
          return (
            <NavLink key={to} to={to} title={label} aria-label={label}
              className={() => `nav-link${active ? ' active' : ''}`}
              onMouseEnter={() => prefetchRoute(to)}
              onFocus={() => prefetchRoute(to)}>
              <i className={icon} aria-hidden="true" />
              <span className="nav-text">{label}</span>
            </NavLink>
          );
        })}
        {canSeeAdmin && (
          <NavLink to="/admin" title="管理面板" aria-label="管理面板"
            className={() => `nav-link${loc.pathname.startsWith('/admin') ? ' active' : ''}`}
            onMouseEnter={() => prefetchRoute('/admin')}
            onFocus={() => prefetchRoute('/admin')}>
            <i className={ADMIN_NAV[2]} aria-hidden="true" />
            <span className="nav-text">管理面板</span>
          </NavLink>
        )}
      </nav>
      <div className="sidebar-foot">hywOJ v3</div>
    </aside>
  );
}

function Topbar() {
  const { me, site, refresh } = useApp();
  const loc = useLocation();
  const [, label, icon] = sectionOf(loc.pathname);
  // Both counts come from /site, which refresh() re-fetches whenever the
  // shared socket reports a new message or notification. No polling needed.
  const unreadNotif = site?.unread_notifications || 0;
  const unreadMsg = site?.unread_messages || 0;

  async function logout() {
    await post('/auth/logout', {});
    await refresh();
    window.location.href = '/';
  }

  return (
    <header className="topbar">
      <div className="topbar-inner">
        <div className="topbar-title">
          <i className={icon} aria-hidden="true" />
          <span>{label}</span>
        </div>
        <div className="topbar-actions">
          <ThemeSwitcher />
          {me ? (
            <>
              <Link to="/notifications" className="tb-btn" title="通知中心">
                <i className="fa-solid fa-bell" aria-hidden="true" />
                <span className="tb-label">通知</span>
                {unreadNotif > 0 && <span className="badge-dot">{unreadNotif}</span>}
              </Link>
              <Link to="/messages" className="tb-btn" title="私信">
                <i className="fa-solid fa-envelope" aria-hidden="true" />
                <span className="tb-label">私信</span>
                {unreadMsg > 0 && <span className="badge-dot">{unreadMsg}</span>}
              </Link>
              <Link to={`/user/${me.uid}`} className="tb-btn user-chip" title="个人中心">
                <Avatar src={me.avatar} name={me.nickname || me.username} size={22} />
                <span className="tb-label">个人中心</span>
              </Link>
              <button className="tb-btn" onClick={logout} title="退出登录">
                <i className="fa-solid fa-right-from-bracket" aria-hidden="true" />
                <span className="tb-label">退出</span>
              </button>
            </>
          ) : (
            <>
              <Link to="/login" className="tb-btn"><i className="fa-solid fa-right-to-bracket" aria-hidden="true" /><span className="tb-label">登录</span></Link>
              {site?.registration_open !== false && (
                <Link to="/register" className="tb-btn primary"><i className="fa-solid fa-user-plus" aria-hidden="true" /><span className="tb-label">注册</span></Link>
              )}
            </>
          )}
        </div>
      </div>
    </header>
  );
}

function Toasts({ toasts, remove }) {
  return (
    <div className="toast-wrap">
      <AnimatePresence>
        {toasts.map(t => (
          <motion.div key={t.id} className={`toast ${t.type || ''}`}
            initial={{ opacity: 0, x: 60, scale: .95 }} animate={{ opacity: 1, x: 0, scale: 1 }} exit={{ opacity: 0, x: 40, scale: .95 }}
            transition={{ type: 'spring', stiffness: 380, damping: 30 }}
            onClick={() => remove(t.id)}>{t.text}</motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

function PageFallback() {
  return <div className="empty"><div className="icon">◌</div>正在加载…</div>;
}

// Top loading bar shown while the next route's chunk is being prepared.
function NavProgress({ value }) {
  return (
    <div className={`nav-progress${value > 0 ? ' show' : ''}`}
      role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value)}>
      <div className="nav-progress-bar" style={{ width: `${value}%` }} />
    </div>
  );
}

export default function App() {
  const [me, setMe] = useState(null);
  const [site, setSite] = useState(null);
  const [ready, setReady] = useState(false);
  const [toasts, setToasts] = useState([]);
  const loc = useLocation();
  const navigate = useNavigate();
  // The rendered page lags behind the URL until its chunk is ready, so the
  // previous page stays visible under the progress bar during navigation.
  const [displayLoc, setDisplayLoc] = useState(loc);
  const [progress, setProgress] = useState(0);

  const toast = (text, type = '') => {
    const id = Math.random().toString(36).slice(2);
    setToasts(ts => [...ts, { id, text, type }]);
    setTimeout(() => setToasts(ts => ts.filter(x => x.id !== id)), 3600);
  };

  const refresh = async () => {
    try {
      const [s, m] = await Promise.all([get('/site'), get('/me')]);
      setSite(s); setMe(m.me);
    } catch (e) { toast(e.message, 'error'); }
    finally { setReady(true); }
  };

  useEffect(() => { refresh(); }, []);
  // A single socket drives the topbar badges directly: each event carries the
  // recipient's fresh unread count, so we patch /site in place with no extra
  // request. refresh() still runs to keep non-count fields (e.g. /me) current.
  // The Messages and Notifications pages share this same socket.
  useEffect(() => {
    if (!me?.uid) { stopWebSocket(); return undefined; }
    startWebSocket();
    // Every (re)connect refreshes the full site state, so anything that
    // changed while offline is picked up immediately.
    const offReady = onSocketReady(() => refresh());
    const offMessage = onSocketMessage(msg => {
      // The server pushes a data snapshot as soon as the socket opens,
      // including right after an auto-reconnect.
      if (msg.type === 'sync') {
        const d = msg.data || {};
        setSite(prev => {
          if (!prev) return prev;
          const messages = typeof d.unread_messages === 'number' ? d.unread_messages : prev.unread_messages;
          const notifications = typeof d.unread_notifications === 'number' ? d.unread_notifications : prev.unread_notifications;
          if (prev.unread_messages === messages && prev.unread_notifications === notifications) return prev;
          return { ...prev, unread_messages: messages, unread_notifications: notifications };
        });
        return;
      }
      if (msg.type !== 'message' && msg.type !== 'notification') return;
      // 未读数是包在 data 里的（{ type, data:{ ..., unread } }）；
      // 直接读 msg.unread 永远是 undefined，角标就只能等 refresh() 回来。
      const unread = msg.data?.unread;
      setSite(prev => {
        if (!prev || typeof unread !== 'number') return prev;
        const key = msg.type === 'message' ? 'unread_messages' : 'unread_notifications';
        if (prev[key] === unread) return prev;
        return { ...prev, [key]: unread };
      });
      refresh();
    });
    return () => { offReady(); offMessage(); };
  }, [me?.uid]);
  useEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' }); }, [displayLoc.pathname]);

  // Keep the outgoing page mounted, animate a top progress bar, then reveal
  // the new page once its lazy chunk has loaded (with a minimum visible time).
  useEffect(() => {
    if (loc.key === displayLoc.key) return undefined;
    let cancelled = false;
    let filled = false;
    const started = Date.now();
    const MIN_VISIBLE_MS = 420;

    setProgress(10);
    const creep = setInterval(() => {
      setProgress(p => (p < 82 ? p + 6 : p));
    }, 45);

    const reveal = () => {
      if (cancelled || filled) return;
      filled = true;
      const remaining = Math.max(0, MIN_VISIBLE_MS - (Date.now() - started));
      setTimeout(() => {
        if (cancelled) return;
        clearInterval(creep);
        setProgress(100);
        setTimeout(() => {
          if (cancelled) return;
          setDisplayLoc(loc);
          setProgress(0);
        }, 110);
      }, remaining);
    };

    const key = loaderKeyForPath(loc.pathname);
    const ready = key ? prefetchRoute(key) : Promise.resolve();
    ready.then(reveal, reveal);
    return () => { cancelled = true; clearInterval(creep); };
  }, [loc, displayLoc.key]);

  const ctx = useMemo(() => ({ me, setMe, site, setSite, refresh, toast, navigate }), [me, site, refresh, toast, navigate]);

  if (!ready) return <ThemeProvider><div className="app-shell"><div className="empty"><div className="icon">◌</div>正在加载…</div></div></ThemeProvider>;

  return (
    <ThemeProvider>
    <AppContext.Provider value={ctx}>
      <div className="app-shell">
        <NavProgress value={progress} />
        <Sidebar />
        <div className="content-shell">
          <Topbar />
          <main className="main-area">
            {/* Page changes are a hard cut: an animation starting from opacity:0
                can leave the whole page invisible without rAF or during the
                first-frame race. The outgoing page stays put under the bar. */}
            <div key={displayLoc.pathname}>
                <Suspense fallback={<PageFallback />}>
                  <Routes location={displayLoc}>
                    <Route path="/" element={<Home />} />
                    <Route path="/login" element={<Auth mode="login" />} />
                    <Route path="/register" element={<Auth mode="register" />} />
                    <Route path="/problems" element={<Problems />} />
                    <Route path="/lists" element={<Lists />} />
                    <Route path="/list/:id" element={<ListPage />} />
                    <Route path="/problem/:pid" element={<Problem />} />
                    <Route path="/problem/:pid/edit" element={<ProblemEdit />} />
                    <Route path="/problem/:pid/cases" element={<ProblemCases />} />
                    <Route path="/create_problem" element={<ProblemCreate />} />
                    <Route path="/tags" element={<TagsPage />} />
                    <Route path="/submit/:pid" element={<Problem ide />} />
                    <Route path="/submissions" element={<Submissions />} />
                    <Route path="/submission/:sid" element={<Submission />} />
                    <Route path="/contests" element={<Contests />} />
                    <Route path="/contest/:cid" element={<Contest />} />
                    <Route path="/ranking" element={<Ranking />} />
                    <Route path="/discuss" element={<Discuss />} />
                    <Route path="/discussion/:id" element={<Discussion />} />
                    <Route path="/articles" element={<Articles />} />
                    <Route path="/article/:id" element={<Article />} />
                    <Route path="/tickets" element={<Tickets />} />
                    <Route path="/ticket/:id" element={<Ticket />} />
                    <Route path="/search" element={<Search />} />
                    <Route path="/teams" element={<Teams />} />
                    <Route path="/teams/new" element={<Teams />} />
                    <Route path="/team/:id" element={<Team />} />
                    <Route path="/team/:id/:tab" element={<Team />} />
                    <Route path="/messages" element={<Messages />} />
                    <Route path="/notifications" element={<Notifications />} />
                    <Route path="/messages/:uid" element={<Messages />} />
                    <Route path="/user/:uid" element={<UserPage />} />
                    <Route path="/settings" element={<UserPage settings />} />
                    <Route path="/admin" element={<Admin />} />
                    <Route path="/paintboard" element={site?.paint_enabled ? <Paintboard /> : <NotFound />} />
                    <Route path="/help" element={<DocsLazy />} />
                    <Route path="/terms" element={<DocsLazy />} />
                    <Route path="/privacy" element={<DocsLazy />} />
                    <Route path="/staff" element={<DocsLazy />} />
                    <Route path="/taopian" element={<DocsLazy />} />
                    <Route path="/about" element={<DocsLazy />} />
                    <Route path="/polls" element={<PollsPageLazy />} />
                    <Route path="/poll/:id" element={<PollPageLazy />} />
                    <Route path="*" element={<NotFound />} />
                  </Routes>
                </Suspense>
            </div>
          </main>
          <footer className="footer">
            <div className="footer-cols">
              <div className="footer-col">
                <h4>关于</h4>
                <Link to="/about">关于本站</Link>
                <a href="https://github.com/traveler-end-future/hywOJ" target="_blank" rel="noreferrer">开源仓库</a>
              </div>
              <div className="footer-col">
                <h4>社区</h4>
                <Link to="/discuss">讨论区</Link>
                <Link to="/polls">投票</Link>
                <Link to="/ranking">排行榜</Link>
                <Link to="/taopian">陶片</Link>
              </div>
              <div className="footer-col">
                <h4>帮助</h4>
                <Link to="/help">帮助中心</Link>
                <Link to="/staff">管理名单</Link>
              </div>
              <div className="footer-col">
                <h4>协议</h4>
                <Link to="/terms">用户协议</Link>
                <Link to="/privacy">隐私政策</Link>
              </div>
            </div>
            <div className="footer-bottom">hywOJ v3 · Node.js + React SPA · MIT License</div>
          </footer>
        </div>
        <Toasts toasts={toasts} remove={id => setToasts(ts => ts.filter(x => x.id !== id))} />
      </div>
    </AppContext.Provider>
    </ThemeProvider>
  );
}
