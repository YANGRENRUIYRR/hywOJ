import { db } from '../db.js';
import { nowStr, intOr } from '../util.js';
import { hasPerm, isSuperUser } from '../auth.js';

// 比赛期间（含 VP）的防泄题判定。
// 管理成员（超管 / 比赛管理员 / 题目管理员 / 举办者 / 比赛管理组）可以看到完整信息；
// 其他用户（含未登录访客）在比赛进行中看不到题目难度、标签、题解等。

function contestPidList(ct) {
  return String(ct?.problem_ids || '').split(',').map(s => s.trim()).filter(Boolean).map(Number);
}

function isManager(user, ct) {
  if (!user || !ct) return false;
  if (isSuperUser(user) || hasPerm(user, 'contest') || hasPerm(user, 'problem')) return true;
  if (Number(user.uid) === Number(ct.owner_uid)) return true;
  return !!db.prepare('SELECT 1 FROM contest_managers WHERE contest_id=? AND uid=?').get(intOr(ct.id), intOr(user.uid));
}

function isRunning(ct, now = nowStr()) {
  if (!ct) return false;
  return String(ct.start_time || '') <= now && now <= String(ct.end_time || '');
}

// 某场比赛当前是否对 user 隐藏题目标签 / 难度等元信息。
export function contestMetaHidden(ct, user) {
  return isRunning(ct) && !isManager(user, ct);
}

// 当前对所有进行中的比赛（以及该用户进行中的 VP）返回应隐藏元信息的题目 id 集合。
export function contestHiddenProblemIds(user) {
  const now = nowStr();
  const out = new Set();
  const add = ct => {
    if (!ct || isManager(user, ct)) return;
    for (const pid of contestPidList(ct)) if (pid) out.add(pid);
  };
  for (const ct of db.prepare('SELECT id,owner_uid,problem_ids,start_time,end_time FROM contests').all()) {
    if (isRunning(ct, now)) add(ct);
  }
  if (user) {
    const vps = db.prepare("SELECT contest_id FROM vp_sessions WHERE status='running' AND uid=? AND end_at>=?").all(intOr(user.uid), now);
    for (const vp of vps) add(db.prepare('SELECT id,owner_uid,problem_ids,start_time,end_time FROM contests WHERE id=?').get(intOr(vp.contest_id)));
  }
  return out;
}

export function activeHiddenContest(pid, user) {
  const now = nowStr();
  const id = Number(pid) || 0;
  if (!id) return null;
  for (const ct of db.prepare('SELECT id,title,owner_uid,problem_ids,start_time,end_time FROM contests').all()) {
    if (!isRunning(ct, now) || isManager(user, ct)) continue;
    if (contestPidList(ct).includes(id)) return ct;
  }
  if (user) {
    const vps = db.prepare("SELECT contest_id FROM vp_sessions WHERE status='running' AND uid=? AND end_at>=?").all(intOr(user.uid), now);
    for (const vp of vps) {
      const ct = db.prepare('SELECT id,title,owner_uid,problem_ids,start_time,end_time FROM contests WHERE id=?').get(intOr(vp.contest_id));
      if (ct && !isManager(user, ct) && contestPidList(ct).includes(id)) return { ...ct, _vp: true };
    }
  }
  return null;
}

// 题解文章是否因赛时限制对 user 隐藏。
export function articleHiddenInContest(a, user, hiddenSet = null) {
  if (!a || a.category !== 'solution' || !Number(a.problem_id)) return false;
  if (user && hasPerm(user, 'problem')) return false;
  if (hiddenSet) return hiddenSet.has(Number(a.problem_id));
  return !!activeHiddenContest(a.problem_id, user);
}

// 单个题解是否禁止查看，返回 [blocked, reason]。
export function contestSolutionBlock(pid, user, contestId = 0) {
  if (user && (isSuperUser(user) || hasPerm(user, 'problem'))) return [false, ''];
  const now = nowStr();
  const used = ct => contestPidList(ct).includes(Number(pid));
  if (contestId) {
    const ct = db.prepare('SELECT id,title,owner_uid,problem_ids,start_time,end_time FROM contests WHERE id=?').get(intOr(contestId));
    if (ct && now <= String(ct.end_time) && used(ct) && !isManager(user, ct)) {
      return [true, `比赛《${ct.title}》尚未结束，比赛期间不能查看题解`];
    }
  }
  const ct = activeHiddenContest(pid, user);
  if (ct) {
    return [true, ct._vp
      ? 'VP 进行中，不能查看题解'
      : `题目 #${pid} 正在比赛《${ct.title}》中使用，赛后才能查看题解`];
  }
  return [false, ''];
}
