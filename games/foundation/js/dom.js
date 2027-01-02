export const $ = id => document.getElementById(id);
// el('div.a.b', {attrs}, ...children)
export function el(spec, attrs, ...kids) {
  if (attrs === null || typeof attrs !== 'object' || attrs instanceof Node || Array.isArray(attrs)) { kids.unshift(attrs); attrs = {}; }
  const [tag, ...cls] = spec.split('.');
  const e = document.createElement(tag || 'div');
  if (cls.length) e.className = cls.join(' ');
  for (const k in attrs) {
    const v = attrs[k]; if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'style') e.style.cssText = v;
    else if (k === 'html') e.innerHTML = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c !== null && c !== undefined && c !== false) e.append(c);
  return e;
}
export const text = (e, t) => { if (typeof e === 'string') e = $(e); t = String(t); if (e.textContent !== t) e.textContent = t; return e; };
export const show = (e, on) => { if (typeof e === 'string') e = $(e); if (e.hidden === !!on) e.hidden = !on; };
export const bar = (e, v) => { const s = Math.max(0, Math.min(1, v || 0)).toFixed(3); if (e._v !== s) { e._v = s; e.style.setProperty('--v', s); } };
export const fmt = n => Math.round(n).toLocaleString('en-US');
export const pct = v => Math.round(v * 100) + '%';
export function stat(label, color) {
  const i = el('i'), b = el('b');
  const row = el('div.stat', { style: `--c:${color}` }, el('span', label), el('div.bar', i), b);
  return { row, set(v, t) { bar(i, v); text(b, t ?? Math.round(v * 100)); } };
}
export function retrigger(e, cls) { e.classList.remove(cls); void e.offsetWidth; e.classList.add(cls); }
export const data = (e, k, v) => { v = String(v); if (e.dataset[k] !== v) e.dataset[k] = v; };
