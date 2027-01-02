export const $ = id => document.getElementById(id);
// h('div.cls#id', {attrs}, ...children)
export function h(sel, a, ...kids) {
  if (a == null || typeof a !== 'object' || a instanceof Node || Array.isArray(a)) { if (a != null) kids.unshift(a); a = {}; }
  const [, tag, rest] = sel.match(/^([a-z0-9]+)(.*)$/i), e = document.createElement(tag);
  for (const [, k, v] of rest.matchAll(/([.#])([^.#]+)/g)) k === '.' ? e.classList.add(v) : e.id = v;
  for (const k in a) {
    const v = a[k]; if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className += ' ' + v; else if (k === 'style') e.style.cssText = v; else if (k === 'html') e.innerHTML = v;
    else if (k in e && typeof v !== 'string') e[k] = v; else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(9)) if (c != null && c !== false) e.append(c instanceof Node ? c : String(c));
  return e;
}
export const btn = (label, fn, cls = '', a = {}) => h('button' + (cls ? '.' + cls.split(' ').join('.') : ''), { type: 'button', onclick: fn, ...a }, label);
export const text = (e, s) => { s = String(s); if (e.textContent !== s) e.textContent = s; };
export const show = (e, on) => { if (e.hidden === !!on) e.hidden = !on; };
export const fmt = n => Math.round(n).toLocaleString('en-US');
