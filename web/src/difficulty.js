// 难度阶梯（0 = 暂无评定，1 起为 入门 … IOI+）。
// 与 hywOJ v2（ojcore/common.py 的 DIFFICULTIES）完全一致的九档 + 暂无评定，
// 服务端 server/src/difficulty.js 必须是同一份顺序与配色。
export const DIFFICULTY_LEVELS = [
  { level: 0, name: '暂无评定', color: '#212121' },
  { level: 1, name: '入门', color: '#e53935' },        // 红
  { level: 2, name: '普及-', color: '#fb8c00' },       // 橙
  { level: 3, name: '普及', color: '#fdd835' },        // 黄
  { level: 4, name: '普及+/提高-', color: '#43a047' },  // 绿
  { level: 5, name: '提高', color: '#00acc1' },        // 青
  { level: 6, name: '提高+/省选-', color: '#1e88e5' },  // 蓝
  { level: 7, name: '省选/NOI-', color: '#8e24aa' },   // 紫
  { level: 8, name: 'NOI/IOI/CTS', color: '#212121' }, // 黑
  { level: 9, name: 'IOI+', color: '#212121' },        // 黑
];

export const DIFFICULTY_NAMES = DIFFICULTY_LEVELS.map(d => d.name);

// 历史版本（Python 时代旧值、编辑表单误写、用户手写）统一归一到 v2 的九档名称。
const ALIASES = {
  '暂无评定': '暂无评定', '未知': '暂无评定', '未评定': '暂无评定', '无': '暂无评定',
  '入门': '入门', '简单': '入门',
  '普及-': '普及-', '普及−': '普及-',
  '普及': '普及', '中等': '普及', '普及/提高-': '普及', '普及/提高': '普及',
  '普及+/提高': '普及+/提高-', '普及+/提高-': '普及+/提高-', '普及+': '普及+/提高-', '普及+/提高+': '普及+/提高-',
  '提高': '提高', '困难': '提高',
  '提高+/省选-': '提高+/省选-', '提高+': '提高+/省选-', '省选-': '提高+/省选-', '困难+': '提高+/省选-',
  '省选/NOI-': '省选/NOI-', '省选': '省选/NOI-', '特别困难': '省选/NOI-',
  'NOI/IOI/CTS': 'NOI/IOI/CTS', 'NOI/IOI/CTSC': 'NOI/IOI/CTS', 'NOI/NOI+': 'NOI/IOI/CTS',
  'NOI': 'NOI/IOI/CTS', 'NOI-': 'NOI/IOI/CTS', 'NOI+': 'NOI/IOI/CTS', 'CTSC': 'NOI/IOI/CTS', 'CTS': 'NOI/IOI/CTS',
  'IOI': 'NOI/IOI/CTS', 'IOI+': 'IOI+',
};

export function normalizeDifficulty(raw) {
  const s = String(raw ?? '').trim();
  if (!s) return '暂无评定';
  // 也接受直接传等级号（0~9）
  if (/^\d+$/.test(s)) {
    const n = Number(s);
    if (n >= 0 && n < DIFFICULTY_LEVELS.length) return DIFFICULTY_LEVELS[n].name;
  }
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
