// 全站统一的 SweetAlert 提示封装：
//   toast(text, type)                —— 右上角小型弹窗（原 toast 通知的替代）
//   appConfirm(msg, opts) / useConfirm —— 确认对话框（原浏览器 confirm 的替代）
//   appAlert(title, opts)            —— 普通提示对话框（原浏览器 alert 的替代）
// 所有弹窗共用同一套主题覆盖（见 main.css 的 swal2 区块），随全站主题变量变化。
import Swal from 'sweetalert2';
import 'sweetalert2/dist/sweetalert2.min.css';

const ICONS = { success: 'success', error: 'error', warning: 'warning', info: 'info', question: 'question', '': 'info' };

// 小型弹出通知：右上角，自动关闭，悬停暂停倒计时。
const Toast = Swal.mixin({
  toast: true,
  position: 'top-end',
  showConfirmButton: false,
  timer: 3200,
  timerProgressBar: true,
  customClass: { popup: 'site-toast' },
  didOpen: el => {
    el.addEventListener('mouseenter', Swal.stopTimer);
    el.addEventListener('mouseleave', Swal.resumeTimer);
  },
});

export function toast(text, type = '') {
  return Toast.fire({ icon: ICONS[type] || 'info', title: String(text ?? '') });
}

export function appAlert(title, { text = '', icon = 'info', confirmText = '知道了' } = {}) {
  return Swal.fire({ title: String(title ?? ''), text: String(text ?? ''), icon: ICONS[icon] || 'info', confirmButtonText: confirmText, customClass: { popup: 'site-dialog' } });
}

// 输入对话框（原浏览器 prompt 的替代）：确认返回输入值，取消返回 null。
export async function appPrompt(title, {
  text = '',
  value = '',
  placeholder = '',
  confirmText = '确定',
  cancelText = '取消',
} = {}) {
  const r = await Swal.fire({
    title: String(title ?? ''),
    text: String(text ?? ''),
    input: 'text',
    inputValue: value,
    inputPlaceholder: placeholder,
    showCancelButton: true,
    confirmButtonText: confirmText,
    cancelButtonText: cancelText,
    reverseButtons: true,
    customClass: { popup: 'site-dialog', confirmButton: 'site-btn-primary', cancelButton: 'site-btn-plain' },
  });
  return r.isConfirmed ? r.value : null;
}

export function appConfirm(message, {
  title = '请确认',
  icon = 'question',
  confirmText = '确定',
  cancelText = '取消',
  danger = false,
} = {}) {
  return Swal.fire({
    title: String(title ?? ''),
    text: String(message ?? ''),
    icon: danger ? 'warning' : (ICONS[icon] || 'question'),
    showCancelButton: true,
    confirmButtonText: confirmText,
    cancelButtonText: cancelText,
    reverseButtons: true,
    focusCancel: danger,
    customClass: { popup: 'site-dialog', confirmButton: danger ? 'site-btn-danger' : 'site-btn-primary', cancelButton: 'site-btn-plain' },
  }).then(r => r.isConfirmed);
}
