// Runs in the page. Lists any text that strays into the middle of the view during play,
// and any control that cannot be reached. Self-contained so it can be passed to page.evaluate.
export function strays() {
  const W = innerWidth, H = innerHeight, out = [];
  const body = document.body;
  if (body.dataset.screen !== 'play') return out;
  // The middle: the central 40% across and the band between 30% and 70% down.
  const box = { l: W * 0.3, r: W * 0.7, t: H * 0.3, b: H * 0.7 };
  const asking = document.getElementById('talkbox').classList.contains('asking');
  const roots = ['#hud', '#tags', '#talk', '#card'];
  for (const root of roots) {
    const R = document.querySelector(root); if (!R || R.hidden) continue;
    if (root === '#talk' && asking) continue; // a list of choices may rise above the dialogue
    const walk = document.createTreeWalker(R, NodeFilter.SHOW_TEXT);
    for (let n; (n = walk.nextNode());) {
      if (!n.textContent.trim()) continue;
      const e = n.parentElement; if (!e.getClientRects().length) continue;
      let o = 1; for (let p = e; p && p !== body; p = p.parentElement) { const s = getComputedStyle(p); if (s.visibility === 'hidden') { o = 0; break; } o *= +s.opacity; }
      if (o < 0.05) continue;
      const range = document.createRange(); range.selectNodeContents(n);
      for (const r of range.getClientRects()) {
        const cx = (r.left + r.right) / 2, cy = (r.top + r.bottom) / 2;
        if (r.width && cx > box.l && cx < box.r && cy > box.t && cy < box.b) { out.push(`${e.id || e.parentElement.id || root}: ${n.textContent.trim().slice(0, 40)}`); break; }
      }
    }
  }
  return out;
}

export function unreachable() {
  const out = [];
  for (const b of document.querySelectorAll('#hud button, #talk button, #pads button, .screen button')) {
    if (!b.getClientRects().length || getComputedStyle(b).visibility === 'hidden') continue;
    const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    const scroller = b.closest('.screen, #choices');
    if (scroller && scroller.scrollHeight > scroller.clientHeight + 1) continue;
    if (x < 0 || y < 0 || x > innerWidth || y > innerHeight || !b.contains(document.elementFromPoint(x, y))) out.push(b.id || b.dataset.act || b.textContent);
  }
  return out;
}
