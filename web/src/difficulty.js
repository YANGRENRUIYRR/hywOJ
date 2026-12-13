// 难度阶梯（0 = 暂无评定，1 起为入门…IOI+）。
// 服务端 server/src/difficulty.js 保持同一份顺序与名称。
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

// 历史版本的难度写法（Python 时代与旧编辑表单）归一到当前阶梯。
const ALIASES = {
  '暂无评定': '暂无评定', '未知': '暂无评定', '未评定': '暂无评定',
  '入门': '入门', '简单': '入门',
  '普及-': '普及-', '普及−': '普及-',
  '普及': '普及/提高-', '中等': '普及/提高-', '普及/提高-': '普及/提高-',
  '普及+': '普及+/提高', '普及+/提高': '普及+/提高', '普及+/提高-': '普及+/提高',
  '提高': '提高+/省选-', '提高+/省选-': '提高+/省选-', '困难': '提高+/省选-',
  '提高+': '省选/NOI-', '省选-': '省选/NOI-', '省选/NOI-': '省选/NOI-', '特别困难': '省选/NOI-',
  'NOI-': 'NOI/NOI+', 'NOI': 'NOI/NOI+', 'NOI+': 'NOI/NOI+', 'NOI/NOI+': 'NOI/NOI+',
  'CTSC': 'CTSC', 'IOI': 'IOI', 'IOI+': 'IOI+',
};

export function normalizeDifficulty(raw) {
  const s = String(raw ?? '').trim();
  if (!s) return '暂无评定';
  return ALIASES[s] || '暂无评定';
}

export function difficultyOf(raw) {
  const name = normalizeDifficulty(raw);
  return DIFFICULTY_LEVELS.find(d => d.name === name) || DIFFICULTY_LEVELS[0];
}

export function difficultyByLevel(level) {
  const n = Number(level);
  return Number.isInteger(n) && n >= 0 && n < DIFFICULTY_LEVELS.length ? DIFFICULTY_LEVELS[n] : null;
}

export default DIFFICULTY_LEVELS;
