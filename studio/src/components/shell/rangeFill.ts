/** Keeps --range-pct on every range input current, so the CSS track can show the filled part (globals.css). */

function update(el: HTMLInputElement) {
  const min = Number(el.min || 0), max = Number(el.max || 100), v = Number(el.value);
  const pct = max > min ? ((v - min) / (max - min)) * 100 : 0;
  const next = `${Math.max(0, Math.min(100, pct)).toFixed(2)}%`;
  if (el.style.getPropertyValue('--range-pct') !== next) el.style.setProperty('--range-pct', next);
}

export function installRangeFill(): () => void {
  const all = () => document.querySelectorAll<HTMLInputElement>('input[type="range"]').forEach(update);
  const onInput = (e: Event) => {
    const t = e.target;
    if (t instanceof HTMLInputElement && t.type === 'range') update(t);
  };
  let raf = 0;
  const schedule = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; all(); }); };
  document.addEventListener('input', onInput, true);
  // React keeps the value attribute in sync for controlled inputs, so store-driven changes show up here too.
  const mo = new MutationObserver(schedule);
  mo.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['value', 'min', 'max'] });
  // Editors that set .value directly (e.g. a zoom slider driven by the wheel) end in a pointer or wheel event.
  window.addEventListener('pointerup', schedule, true);
  window.addEventListener('wheel', schedule, { capture: true, passive: true });
  all();
  return () => {
    document.removeEventListener('input', onInput, true);
    window.removeEventListener('pointerup', schedule, true);
    window.removeEventListener('wheel', schedule, true);
    mo.disconnect();
    if (raf) cancelAnimationFrame(raf);
  };
}
