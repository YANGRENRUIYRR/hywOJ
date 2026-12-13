// 难度阶梯（与 web/src/difficulty.js 逐项一致）：
// 0 = 暂无评定，1 起为 入门、普及- … IOI+（hywOJ v2 的九档）。
export const DIFFICULTY_LEVELS = [
  { level: 0, name: '暂无评定', color: '#212121' },
  { level: 1, name: '入门', color: '#e53935' },
  { level: 2, name: '普及-', color: '#fb8c00' },
  { level: 3, name: '普及', color: '#fdd835' },
  { level: 4, name: '普及+/提高-', color: '#43a047' },
  { level: 5, name: '提高', color: '#00acc1' },
  { level: 6, name: '提高+/省选-', color: '#1e88e5' },
  { level: 7, name: '省选/NOI-', color: '#8e24aa' },
  { level: 8, name: 'NOI/IOI/CTS', color: '#212121' },
  { level: 9, name: 'IOI+', color: '#212121' },
];

export const DIFFICULTY_NAMES = DIFFICULTY_LEVELS.map(d => d.name);

const ALIASES = {
  暂无评定: '暂无评定', 未知: '暂无评定', 未评定: '暂无评定', 无: '暂无评定',
  入门: '入门', 简单: '入门',
  '普及-': '普及-', '普及−': '普及-',
  普及: '普及', 中等: '普及', '普及/提高-': '普及', '普及/提高': '普及',
  '普及+/提高': '普及+/提高-', '普及+/提高-': '普及+/提高-', '普及+': '普及+/提高-',
  提高: '提高', 困难: '提高',
  '提高+/省选-': '提高+/省选-', '提高+': '提高+/省选-', '省选-': '提高+/省选-',
  '省选/NOI-': '省选/NOI-', 省选: '省选/NOI-', 特别困难: '省选/NOI-',
  'NOI/IOI/CTS': 'NOI/IOI/CTS', 'NOI/IOI/CTSC': 'NOI/IOI/CTS', 'NOI/NOI+': 'NOI/IOI/CTS',
  NOI: 'NOI/IOI/CTS', 'NOI-': 'NOI/IOI/CTS', 'NOI+': 'NOI/IOI/CTS', CTSC: 'NOI/IOI/CTS', CTS: 'NOI/IOI/CTS',
  IOI: 'NOI/IOI/CTS', 'IOI+': 'IOI+',
};

export function normalizeDifficulty(raw) {
  const s = String(raw ?? '').trim();
  if (!s) return '暂无评定';
  if (/^\d+$/.test(s)) {
    const n = Number(s);
    if (n >= 0 && n < DIFFICULTY_LEVELS.length) return DIFFICULTY_LEVELS[n].name;
  }
  return ALIASES[s] || '暂无评定';
}

export function difficultyLevelOf(raw) {
  const name = normalizeDifficulty(raw);
  return DIFFICULTY_LEVELS.find(d => d.name === name)?.level ?? 0;
}

// 按难度排序用的 SQL 片段：历史写法一并映射到同一档位。
export const DIFFICULTY_SQL_CASE = 'CASE difficulty ' +
  DIFFICULTY_NAMES.map((n, i) => `WHEN '${n}' THEN ${i}`).join(' ') +
  " WHEN '简单' THEN 1 WHEN '中等' THEN 3 WHEN '普及/提高-' THEN 3 WHEN '普及+/-' THEN 4" +
  " WHEN '普及+/提高' THEN 4 WHEN '普及+' THEN 4 WHEN '困难' THEN 5 WHEN '提高+' THEN 6" +
  " WHEN '省选-' THEN 6 WHEN '省选' THEN 7 WHEN 'NOI/NOI+' THEN 8 WHEN 'NOI-' THEN 8" +
  " WHEN 'NOI' THEN 8 WHEN 'NOI+' THEN 8 WHEN 'CTSC' THEN 8 WHEN 'CTS' THEN 8 WHEN 'IOI' THEN 8" +
  " WHEN '未知' THEN 0 WHEN '未评定' THEN 0 ELSE 0 END";
