// Runs in the page. Reports text that strays into the middle of the gameplay
// screen, HUD pieces that overlap, and controls that are cut off or covered.
export function auditEdges() {
  const W = innerWidth, H = innerHeight, out = [];
  const vis = e => { if (!e || e.closest('[hidden]')) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
  const $ = id => document.getElementById(id);
  const name = e => '#' + (e.id || e.className || e.parentElement.id);
  const hit = (a, b, m = 1) => a.left < b.right - m && b.left < a.right - m && a.top < b.bottom - m && b.top < a.bottom - m;
  // the middle of the picture
  const mid = { left: W * 0.32, right: W * 0.68, top: H * 0.36, bottom: H * 0.64 };
  const box = r => [r.left, r.top, r.right, r.bottom].map(Math.round).join(',');
  const textBox = e => { const g = document.createRange(); g.selectNodeContents(e); return g.getBoundingClientRect(); };
  const st = document.body.dataset.state, scr = document.body.dataset.screen;
  if (scr === 'play') {
    const pieces = ['banner', 'tl', 'transit', 'clocks', 'boss', 'warn', 'tr', 'feed', 'tgauge', 'bl', 'br', 'prompt', 'radio', 'hint'].map($).filter(vis);
    for (const e of pieces) {
      const r = ['warn', 'hint', 'radio', 'boss', 'feed'].includes(e.id) ? textBox(e) : e.getBoundingClientRect();
      if (hit(r, mid)) out.push(`${name(e)} in the middle ${box(r)}`);
      if (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1) out.push(`${name(e)} off screen ${box(r)}`);
    }
    const pads = [...document.querySelectorAll('#pads button, #stick')].filter(vis);
    const cmd = vis($('cmd')) ? [$('cmdhead'), $('cmdside')] : [];
    const all = [...pieces, ...cmd];
    for (let i = 0; i < all.length; i++) {
      const a = all[i].getBoundingClientRect();
      for (let j = i + 1; j < all.length; j++) if (hit(a, all[j].getBoundingClientRect())) out.push(`${name(all[i])} overlaps ${name(all[j])}`);
      for (const p of pads) if (hit(a, p.getBoundingClientRect())) out.push(`${name(all[i])} overlaps ${name(p)}`);
    }
    for (const e of cmd) if (hit(e.getBoundingClientRect(), mid)) out.push(`${name(e)} in the middle ${box(e.getBoundingClientRect())}`);
    // dialogue and title cards hug the bottom edge; tasks hug a side or the bottom
    if (vis($('talk'))) {
      const r = $('talk').getBoundingClientRect();
      if (H - r.bottom > 40) out.push(`#talk floats ${box(r)}`);
      if (r.top < H * ($('talk').classList.contains('asking') ? 0.42 : 0.55)) out.push(`#talk too tall ${box(r)}`);
    }
    if (vis($('card'))) { const r = $('card').firstElementChild.getBoundingClientRect(); if (H - r.bottom > H * 0.1) out.push(`#card floats ${box(r)}`); }
    if (vis($('task'))) {
      const r = $('task').firstElementChild.getBoundingClientRect();
      if (r.left > 40 && H - r.bottom > 40) out.push(`#task floats ${box(r)}`);
      if (hit(r, $('tr').getBoundingClientRect())) out.push('#task overlaps #tr');
    }
  }
  const root = document.querySelector('dialog[open]') || (scr === 'play' ? document : document.querySelector('.screen:not([hidden])'));
  if (root) for (const b of root.querySelectorAll('button')) {
    if (!vis(b) || b.closest('.scroll')) continue;
    const sc = b.closest('.panel, #talk, #card .inner, #title');
    if (sc && sc.scrollHeight > sc.clientHeight + 2) continue;
    const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    if (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1) { out.push(`${name(b)} ${b.textContent.trim().slice(0, 20)} off screen ${box(r)}`); continue; }
    const at = document.elementFromPoint(x, y);
    if (!b.contains(at)) out.push(`${name(b)} ${b.textContent.trim().slice(0, 20)} covered by ${at ? name(at) : 'nothing'}`);
  }
  return out.map(s => `${W}x${H} ${scr}/${st}: ${s}`);
}
