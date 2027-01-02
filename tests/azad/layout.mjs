// Measures where text sits over the board. Runs inside the page, so it must be self-contained.
// Returns every visible run of text in the HUD and dialogue with its box as fractions of the viewport.
export function hudText() {
  const W = innerWidth, H = innerHeight, out = [], range = document.createRange();
  for (const root of document.querySelectorAll('#hud, #talk, #toast')) {
    if (root.hidden) continue;
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      if (!n.data.trim()) continue;
      const e = n.parentElement; if (!e.getClientRects().length) continue;
      let shown = true, x0 = -1e9, y0 = -1e9, x1 = 1e9, y1 = 1e9;
      for (let a = e; a && a !== root.parentElement; a = a.parentElement) {
        const s = getComputedStyle(a);
        if (s.visibility === 'hidden' || +s.opacity < 0.05) { shown = false; break; }
        if (s.overflowY !== 'visible' || s.overflowX !== 'visible') { const c = a.getBoundingClientRect(); x0 = Math.max(x0, c.left); y0 = Math.max(y0, c.top); x1 = Math.min(x1, c.right); y1 = Math.min(y1, c.bottom); }
      }
      if (!shown) continue;
      range.selectNodeContents(n);
      const r = range.getBoundingClientRect();
      x0 = Math.max(x0, r.left); y0 = Math.max(y0, r.top); x1 = Math.min(x1, r.right); y1 = Math.min(y1, r.bottom);
      if (x1 <= x0 || y1 <= y0) continue;
      out.push({ id: e.closest('[id]')?.id || '', text: n.data.trim().slice(0, 40), x0: x0 / W, y0: y0 / H, x1: x1 / W, y1: y1 / H });
    }
  }
  return out;
}

// The middle of the screen, which gameplay text stays out of.
export const MIDDLE = { x0: 0.3, x1: 0.7, y0: 0.4, y1: 0.6 };
export const inMiddle = (b, m = MIDDLE) => b.x0 < m.x1 && b.x1 > m.x0 && b.y0 < m.y1 && b.y1 > m.y0;
