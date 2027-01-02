// Inspects the HUD in the page. Returns a list of problems: text in the middle of
// the view, pieces that overlap or leave the screen, and controls out of reach.
// Runs inside the browser, so it must not refer to anything outside itself.
export function inspect() {
  const W = innerWidth, H = innerHeight, out = [];
  const $ = (s) => document.querySelector(s);
  const vis = (e) => e && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && e.getBoundingClientRect().width > 0 && e.getBoundingClientRect().height > 0;
  const box = (e) => { const r = (e.id === 'sub' ? e.firstElementChild || e : e).getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; };
  const name = (e) => e.id || e.className;
  const card = !$('#card').hidden;
  const sels = card ? ['.cardin', '#tr'] : ['#tl', '#compass', '#tr', '#near', '#feed', '#gauges', '.tele', '#warn', '#caption', '#hint', '#sub', '#prompt', '.inst', '.talk', '.pane', '#stick', '#pads'];
  const parts = sels.map($).filter(vis).filter((e) => e.id !== 'pads' || [...e.children].some((c) => c.textContent)).map((e) => {
    let r = box(e);
    if (e.id === 'pads') { const k = [...e.children].filter((c) => c.textContent).map(box); r = { l: Math.min(...k.map((q) => q.l)), t: Math.min(...k.map((q) => q.t)), r: Math.max(...k.map((q) => q.r)), b: Math.max(...k.map((q) => q.b)) }; }
    return { e, n: name(e), ...r };
  });
  const hit = (a, b, m = 2) => a.l < b.r - m && b.l < a.r - m && a.t < b.b - m && b.t < a.b - m;
  // the middle fifth of the view stays free of HUD text
  const mid = { l: W * 0.4, r: W * 0.6, t: H * 0.4, b: H * 0.6 };
  for (const p of parts) {
    if (p.l < -1 || p.t < -1 || p.r > W + 1 || p.b > H + 1) out.push(`${p.n} off screen`);
    const docked = /pane|cardin/.test(p.n);
    if (!docked && !['stick', 'pads'].includes(p.n) && hit(p, mid, 0)) out.push(`${p.n} in the middle (${Math.round(p.t)}-${Math.round(p.b)})`);
    if (docked) {
      const side = Math.min(p.l, W - p.r) < W * 0.08 && p.r - p.l < W * 0.72, low = H - p.b < H * 0.08 && p.b - p.t < H * 0.82;
      if (!side && !low) out.push(`${p.n} not docked to an edge`);
    }
  }
  for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) if (hit(parts[i], parts[j])) out.push(`${parts[i].n} overlaps ${parts[j].n}`);
  if ([...document.querySelectorAll('.mark, .pin')].some((m) => m.textContent.trim())) out.push('text on a marker');
  for (const c of document.querySelectorAll('#go-card, .pane footer button, .keypad button, .ctlrow button, .talk button, .reply > button, .scanwrap, #pause')) {
    if (!vis(c) || (card && c.id === 'pause')) continue;
    const r = c.getBoundingClientRect(), at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (!at || !c.contains(at)) { out.push(`${c.id || c.textContent.trim().slice(0, 20) || c.className} unreachable`); break; }
  }
  const sc = $('.pane > .scroll');
  if (sc && sc.clientHeight < 70) out.push(`pane body only ${sc.clientHeight}px`);
  return out;
}
