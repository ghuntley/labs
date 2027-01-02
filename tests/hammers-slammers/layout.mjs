// Measures where HUD and dialogue text sits. Runs inside the page, so it must be self-contained.
// Returns every visible run of text in the HUD with its box as fractions of the viewport.
export function hudText() {
  const W = innerWidth, H = innerHeight, out = [];
  for (const hud of [document.getElementById('hud'), document.getElementById('story')]) {
    if (!hud || hud.hidden) continue;
    const walk = document.createTreeWalker(hud, NodeFilter.SHOW_TEXT), range = document.createRange();
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      if (!n.data.trim()) continue;
      const e = n.parentElement; if (!e.getClientRects().length) continue;
      let shown = true, clip = null;
      for (let a = e; a && a !== hud; a = a.parentElement) {
        const s = getComputedStyle(a);
        if (s.visibility === 'hidden' || +s.opacity < 0.05) { shown = false; break; }
        if (!clip && s.overflowY !== 'visible') clip = a.getBoundingClientRect();
      }
      if (!shown) continue;
      range.selectNodeContents(n);
      const r = range.getBoundingClientRect();
      let [x0, y0, x1, y1] = [r.left, r.top, r.right, r.bottom];
      if (clip) { x0 = Math.max(x0, clip.left); y0 = Math.max(y0, clip.top); x1 = Math.min(x1, clip.right); y1 = Math.min(y1, clip.bottom); }
      if (x1 <= x0 || y1 <= y0) continue;
      out.push({ id: e.closest('[id]')?.id || '', text: n.data.trim().slice(0, 40), x0: x0 / W, y0: y0 / H, x1: x1 / W, y1: y1 / H });
    }
  }
  return out;
}

// The middle of the screen, which gameplay text stays out of.
export const MIDDLE = { x0: 0.3, x1: 0.7, y0: 0.4, y1: 0.6 };
export const inMiddle = (b, m = MIDDLE) => b.x0 < m.x1 && b.x1 > m.x0 && b.y0 < m.y1 && b.y1 > m.y0;
