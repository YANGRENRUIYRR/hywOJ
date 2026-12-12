// Global double-click guard: a control may fire at most once per second, and a
// form cannot be submitted twice within a second. Controls with data-nothrottle
// are exempt. A cooling-down control gets the .is-cooling class for feedback.

const COOLDOWN_MS = 1000;
const lastFired = new WeakMap();

function throttled(el) {
  if (el.hasAttribute('data-nothrottle')) return false;
  const now = Date.now();
  const last = lastFired.get(el) || 0;
  if (now - last < COOLDOWN_MS) {
    el.classList.add('is-cooling');
    setTimeout(() => el.classList.remove('is-cooling'), COOLDOWN_MS - (now - last));
    return true;
  }
  lastFired.set(el, now);
  el.classList.add('is-cooling');
  setTimeout(() => el.classList.remove('is-cooling'), COOLDOWN_MS);
  return false;
}

export function installClickThrottle() {
  // Capture phase so the guard runs before React's synthetic handlers.
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented) return;
    let el = e.target;
    while (el && el !== document.body) {
      if (el.nodeType !== 1) { el = el.parentElement; continue; }
      const tag = el.tagName.toLowerCase();
      const isButton = tag === 'button' || (tag === 'input' && ['submit', 'button', 'reset'].includes((el.type || '').toLowerCase()));
      const isLinkBtn = tag === 'a' && el.classList.contains('btn');
      if (isButton || isLinkBtn) {
        if (el.disabled) { e.preventDefault(); e.stopPropagation(); return; }
        if (throttled(el)) { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); }
        return;
      }
      el = el.parentElement;
    }
  }, true);

  // Guard repeated form submits independently of which button was used.
  document.addEventListener('submit', (e) => {
    const form = e.target;
    if (form?.hasAttribute?.('data-nothrottle')) return;
    if (throttled(form)) { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); }
  }, true);
}
