export const $ = id => document.getElementById(id);
export function h(tag, props, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else if (k === 'style') e.style.cssText = v;
    else if (k === 'html') e.innerHTML = v;
    else if (k in e && k !== 'list' && !k.includes('-')) e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(9)) if (c !== null && c !== undefined && c !== false) e.append(c);
  return e;
}
export const fill = (el, ...kids) => { el.replaceChildren(...kids.flat(9).filter(k => k !== null && k !== undefined && k !== false)); return el; };
export const money = n => '$' + Math.round(n).toLocaleString('en-US');
export const show = (id, on = true) => { $(id).hidden = !on; };
export const mode = m => { document.body.dataset.mode = m; };
// An activity has ended; the next one names itself.
export const leave = m => { if (document.body.dataset.mode === m) mode('scene'); };

// wide: desktop and landscape tablets. short: phones on their side. tall: portrait.
export function layoutFor(w, h) { return w / h < 1 || (w <= 760 && h > 520) ? 'tall' : h <= 520 ? 'short' : 'wide'; }
export const layout = () => document.body.dataset.layout || layoutFor(innerWidth, innerHeight);
