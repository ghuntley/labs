export const $ = (id) => document.getElementById(id);

// el('div.a.b', {onclick, id}, 'text', child)
export function el(spec, props, ...kids) {
  if (props === null || typeof props !== 'object' || props instanceof Node || Array.isArray(props)) { kids.unshift(props); props = {}; }
  const [tag, ...cls] = spec.split('.');
  const e = document.createElement(tag || 'div');
  if (cls.length) e.className = cls.join(' ');
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'style') e.style.cssText = v;
    else if (k === 'value') e.value = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat(3)) if (k !== null && k !== undefined && k !== false) e.append(k instanceof Node ? k : String(k));
  return e;
}
export const text = (e, s) => { s = String(s); if (e._t !== s) { e._t = s; e.textContent = s; } };
export const show = (e, on) => { on = !!on; if (e.hidden === on) e.hidden = !on; };
export const cls = (e, c, on) => { on = !!on; const m = (e._c ||= {}); if (m[c] !== on) { m[c] = on; e.classList.toggle(c, on); } };
export const cssv = (e, k, v) => { const s = (Math.round(v * 500) / 500).toString(); const m = (e._v ||= {}); if (m[k] !== s) { m[k] = s; e.style.setProperty(k, s); } };
export const data = (e, k, v) => { v = String(v); if (e.dataset[k] !== v) e.dataset[k] = v; };
export const kbd = (k) => el('kbd', k);
export const kg = (n) => `${n.toFixed(1)} kg`;
export function replay(e, c) { e.classList.remove(c); void e.offsetWidth; e.classList.add(c); }
