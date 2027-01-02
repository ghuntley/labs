// Measures where the interface puts its words and buttons. Runs in the page.
// Returns { middle: text over the centre of the view, outside: things off screen,
// covered: buttons that cannot be pressed, clash: overlapping pieces }.
// While a panel is docked on a small screen, the clear centre is that of the
// part of the view left open.
export function inspectLayout() {
  const W = innerWidth, H = innerHeight, hud = document.getElementById('hud');
  const out = { middle: [], outside: [], covered: [], clash: [] };
  const seen = e => {
    if (!e || !e.getClientRects().length) return false;
    for (let n = e; n && n !== document.body; n = n.parentElement) { const s = getComputedStyle(n); if (s.visibility === 'hidden' || +s.opacity < 0.05) return false; }
    return true;
  };
  const name = e => (e.id ? '#' + e.id : (e.closest('[id]') ? '#' + e.closest('[id]').id + ' ' : '') + e.tagName.toLowerCase() + (e.className && typeof e.className === 'string' ? '.' + e.className.split(' ')[0] : ''));
  // the part of an element its scrolling ancestors leave visible
  const clip = (e, r) => {
    let a = { l: r.left, t: r.top, r: r.right, b: r.bottom };
    for (let n = e.parentElement; n && n !== hud; n = n.parentElement) {
      const s = getComputedStyle(n); if (s.overflowY === 'visible' && s.overflowX === 'visible') continue;
      const c = n.getBoundingClientRect(); a = { l: Math.max(a.l, c.left), t: Math.max(a.t, c.top), r: Math.min(a.r, c.right), b: Math.min(a.b, c.bottom) };
    }
    return a.r - a.l > 1 && a.b - a.t > 1 ? a : null;
  };
  const hit = (a, b, m = 2) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > m && Math.min(a.b, b.b) - Math.max(a.t, b.t) > m;
  const box = e => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; };
  const lay = document.body.dataset.lay; let cw = W, ch = H, c0 = 0;
  if (hud.classList.contains('docked') && lay !== 'wide') {
    const open = [...document.getElementById('dock').children].filter(c => c.offsetHeight).map(c => c.getBoundingClientRect());
    if (lay === 'tall') ch = Math.min(H, ...open.map(r => r.top)); else cw = Math.min(W, ...open.map(r => r.left));
    if (ch < H * 0.2 || cw < W * 0.33) out.middle.push('the dock leaves too little of the view');
    if (lay === 'tall') { c0 = document.getElementById('tr').getBoundingClientRect().bottom; ch -= c0; }
  }
  const centre = { l: cw * 0.4, r: cw * 0.6, t: c0 + ch * 0.4, b: c0 + ch * 0.6 };
  const walk = document.createTreeWalker(hud, NodeFilter.SHOW_TEXT), range = document.createRange();
  for (let n; (n = walk.nextNode());) {
    if (!n.data.trim() || !seen(n.parentElement)) continue;
    range.selectNodeContents(n);
    for (const r of range.getClientRects()) {
      const a = clip(n, r); if (!a) continue;
      if (hit(a, centre)) { out.middle.push(`${name(n.parentElement)} "${n.data.trim().slice(0, 30)}"`); break; }
    }
  }
  const pieces = ['tl', 'versus', 'tr', 'feed', 'banner', 'toast', 'alert', 'hint', 'prompt', 'subs', 'powers', 'vlor', 'card', 'reader', 'ask', 'prail', 'pfoot', 'pads', 'stick']
    .map(id => document.getElementById(id)).filter(e => seen(e) && e.offsetWidth && e.offsetHeight);
  const cv = document.querySelector('canvas.pc'); if (cv) pieces.push(cv);
  const rect = e => (e.id === 'subs' ? box(e.firstElementChild) : box(e));
  for (const e of pieces) {
    const r = rect(e);
    if (r.l < -1 || r.t < -1 || r.r > W + 1 || r.b > H + 1) out.outside.push(`${name(e)} ${[r.l, r.t, r.r, r.b].map(Math.round)}`);
  }
  for (let i = 0; i < pieces.length; i++) for (let j = i + 1; j < pieces.length; j++) {
    const a = pieces[i], b = pieces[j]; if (a.contains(b) || b.contains(a)) continue;
    if (hit(rect(a), rect(b), 3)) out.clash.push(`${name(a)} / ${name(b)}`);
  }
  for (const b of document.querySelectorAll('#hud button, #touch button, #hud input')) {
    if (!seen(b) || b.disabled) continue;
    const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    if (!clip(b, { left: x - 2, right: x + 2, top: y - 2, bottom: y + 2 })) continue; // scrolled away
    const at = document.elementFromPoint(x, y);
    if (!at || !b.contains(at)) out.covered.push(`${name(b)} under ${at ? name(at) : 'nothing'}`);
  }
  return out;
}
