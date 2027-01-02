// Keeps the HUD in the margins of any screen. Four stacks (left, right, top, bottom) get boxes that
// never meet each other, the touch controls or the middle of the picture. When a stack is too full,
// its less urgent parts move to another stack or wait out of sight.
const $ = id => document.getElementById(id);
const GAP = 8;

// Where each movable part prefers to live, then where else it may go.
const WIDE = { meterbox: ['top'], hist: ['top', 'left'], word: ['top', 'left', 'tr'], hint: ['left', 'top', 'dock'], caption: ['left', 'top', 'dock'], feed: ['tr', 'top', 'left'], bark: ['dock', 'top', 'left'], clues: ['tr'], lanes: ['dock'] };
const TALL = { top: ['left'], meterbox: ['top'], hist: ['dock', 'top'], word: ['dock', 'top'], hint: ['dock', 'left'], caption: ['dock', 'left'], feed: ['tr', 'dock', 'left'], bark: ['dock', 'left'], clues: ['dock'], lanes: ['dock'] };
const ORDER = {
  left: ['tl', 'banner', 'top', 'hist', 'note', 'hint', 'caption', 'word', 'feed', 'bark'],
  tr: ['trrow', 'score', 'party', 'clues', 'word', 'feed'],
  top: ['meterbox', 'hist', 'word', 'hint', 'caption', 'feed', 'bark'],
  dock: ['feed', 'caption', 'hint', 'word', 'hist', 'bark', 'lanes', 'clues', 'prompts'],
};
// Given up in this order when a stack overflows.
const SHED = ['feed', 'caption', 'chapter', 'roster', 'scenename', 'notetext', 'score', 'partylabel'];
const LAST = ['hint', 'word', 'party', 'note', 'hist'];
const WATCH = ['hud', 'left', 'tr', 'top', 'dock', 'touch', 'pads', 'stickzone', 'tl', 'banner', 'hint', 'caption', 'note', 'score', 'party', 'give', 'feed', 'word', 'bark', 'meterbox', 'meterlabel', 'lanes', 'hist', 'clues', 'needle', 'p-act', 'p-alt', 'p-dash', 'goal', 'roster', 'talk', 'talktext', 'choices', 'nerve', 't-act', 't-alt', 't-dash', 't-left', 't-right', 'net', 'journalbtn', 'result'];

const seen = e => e.getClientRects().length > 0;
const box = (e, x, y, w, h) => { const s = e.style; s.left = `${Math.round(x)}px`; s.top = `${Math.round(y)}px`; s.width = `${Math.round(w)}px`; if (h !== undefined) s.height = `${Math.round(h)}px`; };

export class Frame {
  constructor() {
    this.e = Object.fromEntries([...new Set([...WATCH, ...SHED, ...LAST, 'trrow', 'prompts', 'talkbox', 'stick'])].map(id => [id, $(id)]));
    this.sig = ''; this.shed = new Set();
    const probe = this.probe = document.createElement('div'); probe.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;padding:var(--st) var(--sr) var(--sb) var(--sl)';
    document.getElementById('game').append(probe);
    document.fonts?.ready.then(() => { this.sig = ''; });
  }
  resize(w, h) {
    this.w = w; this.h = h; this.sig = '';
    const c = getComputedStyle(this.probe); this.m = [c.paddingTop, c.paddingRight, c.paddingBottom, c.paddingLeft].map(parseFloat);
    this.em = parseFloat(getComputedStyle(this.e.hud).fontSize) || 16;
  }
  signature() {
    let s = document.body.className + document.documentElement.style.cssText;
    for (const id of WATCH) { const e = this.e[id]; s += (e.hidden ? '0' : '1') + e.className; }
    for (const id of ['hint', 'caption', 'word', 'goal', 'meterlabel', 'bark', 'talktext', 'p-act', 'p-alt', 'p-dash', 'net', 'banner']) s += '|' + this.e[id].textContent;
    for (const id of ['feed', 'roster', 'clues', 'choices', 'nerve', 'hist']) s += '|' + this.e[id].childElementCount;
    return s;
  }
  update(force) {
    if (!this.w || this.e.hud.hidden) return;
    const s = this.signature(); if (s === this.sig && !force) return;
    this.fit(); this.sig = this.signature();
  }
  put(id, home) {
    const e = this.e[id], p = this.e[home], o = ORDER[home], i = o.indexOf(id);
    const next = o.slice(i + 1).map(k => this.e[k]).find(n => n.parentNode === p) || null;
    if (e.parentNode !== p || e.nextElementSibling !== next) p.insertBefore(e, next);
  }
  drop(id) { this.e[id].classList.add('shed'); this.shed.add(id); }
  keep(id) { this.e[id].classList.remove('shed'); this.shed.delete(id); }

  fit() {
    const E = this.e, W = this.w, H = this.h, [st, sr, sb, sl] = this.m, em = this.em = parseFloat(getComputedStyle(E.hud).fontSize) || 16;
    const tall = H > W, homes = tall ? TALL : WIDE, stacks = ['left', 'tr', 'top', 'dock'];
    for (const id of [...this.shed]) this.keep(id);
    for (const k of stacks) E[k].classList.remove('tight', 'tighter');
    E.clues.style.gridTemplateColumns = '';
    const at = {};
    if (!tall && E.top.parentNode !== E.hud) E.tr.after(E.top);
    for (const [id, [home]] of Object.entries(homes)) { at[id] = home; this.put(id, home); }
    if (E.hud.classList.contains('over')) { this.place(E.tr, W - sr - 20 * em, st, 20 * em); return; }

    // footprints of the touch controls
    const touch = !E.touch.hidden, pads = touch ? [...E.pads.children].filter(b => !b.hidden).map(b => b.getBoundingClientRect()) : [];
    const stick = touch && !E.stickzone.hidden ? { right: E.stick.offsetLeft + E.stick.offsetWidth, top: E.stickzone.offsetTop + E.stick.offsetTop } : null;
    const padBox = pads.length ? { left: Math.min(...pads.map(r => r.left)), top: Math.min(...pads.map(r => r.top)) } : null;
    const talking = !E.talk.hidden, floor = talking ? E.talkbox.getBoundingClientRect().top - GAP : H - sb;
    const coreT = H * 0.355, coreB = H * 0.645, coreL = W * 0.355, coreR = W * 0.645;

    let L, R, C, D;
    if (tall) {
      const rw = Math.min(Math.max(124, W * 0.34), 15 * em), lw = Math.min(W - sl - sr - rw - GAP, 30 * em);
      L = { x: sl, w: lw, max: coreT - st }; R = { x: W - sr - rw, w: rw, max: coreT - st };
      const dw = Math.min(W - sl - sr, 40 * em), bottom = Math.min(floor, stick ? stick.top - GAP : H, padBox ? padBox.top - GAP : H);
      D = { x: (W - dw) / 2, w: dw, bottom, max: bottom - coreB };
    } else {
      const cw = Math.min(W * 0.3, 24 * em), side = (W - cw) / 2 - GAP * 2;
      const lw = Math.min(coreL - sl, side - sl, 28 * em), rw = Math.min(W - sr - coreR, E.clues.hidden ? Math.min(side - sr, 18 * em) : 24 * em);
      L = { x: sl, w: lw, max: (stick ? stick.top - GAP : floor) - st }; R = { x: W - sr - rw, w: rw, max: (padBox ? padBox.top - GAP : floor) - st };
      C = { x: (W - cw) / 2, w: cw, max: coreT - st };
      const a = stick ? stick.right + GAP * 2 : sl; let b = padBox ? padBox.left - GAP * 2 : W - sr;
      const want = Math.min(44 * em, Math.max(W * 0.6, 300));
      let dw = Math.min(want, b - a), mid = W / 2;
      const sym = 2 * Math.min(mid - a, b - mid);
      if (sym >= Math.min(dw, 340)) dw = Math.min(dw, sym); else mid = (a + b) / 2;
      D = { x: mid - dw / 2, w: dw, bottom: floor, max: floor - coreB };
      // a long list of clues takes the whole right margin
      if (!E.clues.hidden) { b = Math.min(b, R.x - GAP * 2); dw = Math.min(want, b - a); D.w = dw; D.x = Math.max(a, Math.min(W / 2 - dw / 2, b - dw)); D.max = floor - coreB; }
    }
    const S = { left: L, tr: R, top: C, dock: D };
    for (const k of stacks) if (S[k]) this.place(E[k], S[k].x, k === 'dock' ? 0 : st, S[k].w);
    if (tall) E.top.removeAttribute('style');
    const size = k => (seen(E[k]) ? E[k].offsetHeight : 0);
    const owner = id => { let e = E[id]; while (e && e.parentNode !== E.hud) e = e.parentNode; return e?.id; };

    const room = k => {
      const s = S[k]; let max = s.max;
      if (!tall && (k === 'left' || k === 'tr') && dH && s.x < D.x + D.w && D.x < s.x + s.w) max = Math.min(max, floor - dH - GAP - st);
      return max;
    };
    let dH = 0;
    const over = k => S[k] && size(k) > room(k) + 0.5;
    const settle = k => {
      if (!over(k)) return;
      const mine = id => owner(id) === k && !this.shed.has(id) && seen(E[id]);
      const move = id => {
        if (!mine(id) || !homes[id]) return;
        for (const alt of homes[id]) {
          if (alt === at[id] || !S[alt] || (alt === 'dock' && talking)) continue;
          this.put(id, alt); if (alt === 'dock' || k === 'dock') dH = size('dock');
          if (!over(alt)) { at[id] = alt; return; }
          this.put(id, at[id]); dH = size('dock');
        }
      };
      const tries = [
        () => mine('feed') && this.drop('feed'),
        () => { if (k === 'tr' && mine('clues')) E.clues.style.gridTemplateColumns = '1fr 1fr'; if (k === 'dock' && mine('clues')) E.clues.style.gridTemplateColumns = '1fr 1fr 1fr'; },
        ...SHED.slice(1, 6).map(id => () => mine(id) && this.drop(id)),
        ...['caption', 'hint', 'word', 'hist'].map(id => () => move(id)),
        ...SHED.slice(6).map(id => () => mine(id) && this.drop(id)),
        () => E[k].classList.add('tight'),
        () => mine('hint') && this.drop('hint'),
        () => move('bark'),
        () => E[k].classList.add('tighter'),
        ...LAST.map(id => () => mine(id) && this.drop(id)),
      ];
      for (const t of tries) { t(); dH = size('dock'); if (!over(k)) return; }
    };
    dH = size('dock');
    settle('dock');
    if (C) settle('top');
    settle('left'); settle('tr');
    if (C) settle('top');
    settle('left'); settle('dock');
    dH = size('dock');
    E.dock.style.top = `${Math.round(D.bottom - dH)}px`;

    if (!E.needle.hidden) {
      const nw = 26, x = W - sr - (tall ? 10 : Math.max(12, W * 0.04)) - nw;
      const y0 = st + size('tr') + 16, y1 = (tall ? (dH ? D.bottom - dH : floor) : floor) - 16;
      const nh = Math.max(80, Math.min(y1 - y0, 380, H * 0.5));
      box(E.needle, x, Math.max(y0, Math.min(H / 2 - nh / 2, y1 - nh)), nw, nh);
    }
  }
  place(e, x, y, w) { box(e, x, y, w); }
}
