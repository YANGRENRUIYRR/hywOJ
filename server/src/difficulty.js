// 难度阶梯（与 web/src/difficulty.js 保持一致）：
// 0 = 暂无评定，1 起为 入门、普及- … IOI+。
export const DIFFICULTY_LEVELS = [
  { level: 0, name: '暂无评定', color: '#111827' },
  { level: 1, name: '入门', color: '#fe4c61' },
  { level: 2, name: '普及-', color: '#f39c11' },
  { level: 3, name: '普及/提高-', color: '#ffc116' },
  { level: 4, name: '普及+/提高', color: '#52c41a' },
  { level: 5, name: '提高+/省选-', color: '#13c2c2' },
  { level: 6, name: '省选/NOI-', color: '#3498db' },
  { level: 7, name: 'NOI/NOI+', color: '#9d3dcf' },
  { level: 8, name: 'CTSC', color: '#1e293b' },
  { level: 9, name: 'IOI', color: '#6d28d9' },
  { level: 10, name: 'IOI+', color: '#db2777' },
];

export const DIFFICULTY_NAMES = DIFFICULTY_LEVELS.map(d => d.name);

const ALIASES = {
  暂无评定: '暂无评定', 未知: '暂无评定', 未评定: '暂无评定',
  入门: '入门', 简单: '入门',
  '普及-': '普及-', '普及−': '普及-',
  普及: '普及/提高-', 中等: '普及/提高-', '普及/提高-': '普及/提高-',
  '普及+': '普及+/提高', '普及+/提高': '普及+/提高', '普及+/提高-': '普及+/提高',
  提高: '提高+/省选-', '提高+/省选-': '提高+/省选-', 困难: '提高+/省选-',
  '提高+': '省选/NOI-', '省选-': '省选/NOI-', '省选/NOI-': '省选/NOI-', 特别困难: '省选/NOI-',
  'NOI-': 'NOI/NOI+', NOI: 'NOI/NOI+', 'NOI+': 'NOI/NOI+', 'NOI/NOI+': 'NOI/NOI+',
  CTSC: 'CTSC', IOI: 'IOI', 'IOI+': 'IOI+',
};

export function normalizeDifficulty(raw) {
  const s = String(raw ?? '').trim();
  if (!s) return '暂无评定';
  // 也接受直接传等级号（0~10）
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

// SQL 里按难度排序用的 CASE 片段（同时兼容历史写法）。
export const DIFFICULTY_SQL_CASE = "CASE difficulty " +
  DIFFICULTY_NAMES.map((n, i) => `WHEN '${n}' THEN ${i}`).join(' ') +
  " WHEN '简单' THEN 1 WHEN '中等' THEN 3 WHEN '困难' THEN 5 WHEN '特别困难' THEN 6 WHEN '普及' THEN 3 " +
  "WHEN '普及+' THEN 4 WHEN '普及+/提高-' THEN 4 WHEN '提高' THEN 5 WHEN '提高+' THEN 6 WHEN '省选-' THEN 6 WHEN 'NOI-' THEN 7 ELSE 0 END";
