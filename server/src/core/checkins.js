import { db } from '../db.js';
import { nowStr } from '../util.js';

function dateToDay(dateStr) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || '').trim());
  if (!m) return null;
  return Math.floor(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86400000);
}

// 昨天签到则 +1；中间漏签 N 天则衰减为 max(1, 上次连签 - 3^N)。
export function nextStreak(prevStreak, lastDate, today) {
  const prev = Math.max(0, Number(prevStreak) || 0);
  const last = dateToDay(lastDate);
  const cur = dateToDay(today);
  if (last === null || cur === null) return 1;
  const diff = cur - last;
  if (diff <= 0) return Math.max(1, prev);
  if (diff === 1) return prev + 1;
  const missedDays = diff - 1;
  return Math.max(1, prev - Math.pow(3, missedDays));
}

function rowState(row, today) {
  return {
    checked_in: !!row && row.last_date === today,
    streak: row?.streak || 0,
    max_streak: row?.max_streak || 0,
    total: row?.total || 0,
    last_date: row?.last_date || '',
    today,
  };
}

export function getCheckin(uid) {
  const today = nowStr().slice(0, 10);
  const row = db.prepare('SELECT streak,max_streak,total,last_date FROM checkins WHERE uid=?').get(uid);
  return rowState(row, today);
}

export function doCheckin(uid) {
  const now = nowStr();
  const today = now.slice(0, 10);
  return db.transaction(() => {
    const row = db.prepare('SELECT streak,max_streak,total,last_date FROM checkins WHERE uid=?').get(uid);
    if (row && row.last_date === today) return { ...rowState(row, today), already: true };
    const streak = nextStreak(row?.streak || 0, row?.last_date || '', today);
    const maxStreak = Math.max(row?.max_streak || 0, streak);
    const total = (row?.total || 0) + 1;
    if (row) {
      db.prepare('UPDATE checkins SET streak=?,max_streak=?,total=?,last_date=?,updated_at=? WHERE uid=?')
        .run(streak, maxStreak, total, today, now, uid);
    } else {
      db.prepare('INSERT INTO checkins(uid,streak,max_streak,total,last_date,updated_at) VALUES(?,?,?,?,?,?)')
        .run(uid, streak, maxStreak, total, today, now);
    }
    return { checked_in: true, streak, max_streak: maxStreak, total, last_date: today, today, already: false };
  })();
}
