// 工单类型与状态的中文呈现（兼容 Python 版本留下的 kind/status 取值）。
export const TICKET_KINDS = [
  ['other', '其他'],
  ['feedback', '问题反馈'],
  ['permission', '权限变更'],
  ['perm', '权限申请'],
  ['problem', '题目完善'],
  ['publish', '申请进入主题库'],
  ['contest', '比赛相关'],
  ['article', '专栏/题解审核'],
  ['solution', '题解'],
  ['consult', '咨询'],
  ['mute', '自请禁言'],
];

const KIND_MAP = new Map(TICKET_KINDS);

export function ticketKindLabel(kind) {
  const k = String(kind || '').trim();
  return KIND_MAP.get(k) || k || '其他';
}

// 状态配色：待处理黄、处理中蓝、已完成绿、已驳回红、已关闭灰（v2 语义）
export const TICKET_STATUS = {
  open: { label: '待处理', cls: 'orange', closed: false },
  processing: { label: '处理中', cls: 'blue', closed: false },
  done: { label: '已完成', cls: 'green', closed: true },
  rejected: { label: '已驳回', cls: 'red', closed: true },
  closed: { label: '已关闭', cls: 'grey', closed: true },
};

export function ticketStatusInfo(status) {
  return TICKET_STATUS[String(status || '').trim()] || { label: status || '未知状态', cls: 'grey', closed: true };
}

export function isTicketClosed(status) {
  return ticketStatusInfo(status).closed;
}
