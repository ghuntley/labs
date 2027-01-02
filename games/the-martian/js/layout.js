// Arranges the HUD along the edges of the screen for each shape of device,
// and tells the camera which part of the view is left clear.
import { shapeOf, framing } from '../core/frame.js';

const $ = (id) => document.getElementById(id);

export class Layout {
  constructor() {
    this.mode = ''; this.key = ''; this.widgets = []; this.free = { x: 0, y: 0, zoom: 1 }; this.dirty = true;
    this.ro = window.ResizeObserver ? new ResizeObserver(() => { this.dirty = true; }) : null;
    for (const id of ['zl', 'zr', 'zg', 'zt', 'zb', 'panel', 'pads']) this.ro?.observe($(id));
    this.ro?.observe($('card').firstElementChild);
  }
  // kind: field | drive | proc | fly | talk | dock
  set({ touch = this.touch, kind = this.kind, pads = this.pads } = {}) {
    const W = innerWidth, H = innerHeight, mode = shapeOf(W, H);
    Object.assign(this, { touch: !!touch, kind: kind || '', pads: !!pads, W, H, mode });
    const key = `${mode}|${this.touch}|${this.kind}|${this.pads}`;
    this.dirty = true;
    if (key === this.key) return;
    this.key = key;
    const d = document.body.dataset; d.lay = mode; d.play = this.kind; if (this.pads) d.pads = '1'; else delete d.pads;
    const put = (id, zone, first) => { const e = $(id), z = $(zone); if (e.parentElement !== z) first ? z.prepend(e) : z.append(e); };
    const side = mode === 'short' || (mode === 'wide' && this.touch);
    if (side) put('zg', 'zl'); else if ($('zg').parentElement.id !== 'frame') $('zt').before($('zg'));
    // hints sit with the warnings wherever the bottom edge is busy
    const up = this.touch || mode !== 'wide' || this.kind === 'proc';
    if (up) put('hint', 'zt'); else if ($('hint').parentElement.id !== 'zb') $('prompt').after($('hint'));
    // a phone has no room for speech above an instrument
    if (mode !== 'wide' && this.kind === 'proc') put('sub', 'zt'); else put('sub', 'zb', true);
    // on an upright phone passing notices take the place of the heading, so the stack never grows toward the middle
    if (mode === 'tall') put('feed', 'zl', true); else put('feed', 'zr');
    for (const w of this.widgets) this.mount(w);
  }
  mount(w) {
    const c = w.classList;
    const zone = c.contains('tele') ? 'zg' : c.contains('inst') ? 'zb' : c.contains('scope') ? 'marks' : 'panel';
    if (w.parentElement?.id !== zone) $(zone).append(w);
    if (!this.widgets.includes(w)) { this.widgets.push(w); this.ro?.observe(w); }
    this.dirty = true;
  }
  clear() { for (const w of this.widgets) { this.ro?.unobserve(w); w.remove(); } this.widgets = []; $('panel').replaceChildren(); this.dirty = true; }
  find(sel) { return [...document.querySelectorAll(`#frame ${sel}`)].filter((e) => e.closest('.wid')); }

  // Where the subject of the shot should sit, as offsets from the centre in screen fractions.
  measure() {
    this.dirty = false;
    const W = innerWidth, H = innerHeight, card = $('card'), pane = $('panel').firstElementChild;
    let l = 0, r = W, t = 0, b = H, k = 1;
    const box = (e) => (e && e.getClientRects().length ? e.getBoundingClientRect() : null);
    const head = Math.max(box($('tl'))?.bottom || 0, 0);
    if (!card.hidden) {
      const c = box(card.firstElementChild);
      if (c) { if (this.mode === 'tall') b = c.top; else l = c.right; }
    } else if (pane) {
      const c = box(pane);
      if (c && pane.classList.contains('talk')) {
        // hold a steady lift so that longer lines do not rock the camera
        const lift = Math.min(H - c.top, H * (this.mode === 'tall' ? 0.34 : 0.3));
        this.lift = Math.max(this.lift || 0, lift); b = H - this.lift; t = head * 0.6; k = 0.8;
      } else if (c) { if (this.mode === 'tall') { b = c.top; t = head * 0.7; } else r = c.left; }
    } else {
      const inst = box(this.widgets.find((w) => w.classList.contains('inst')));
      if (inst) { b = inst.top; t = head * 0.6; k = 0.7; }
      else if (this.mode === 'tall' && this.touch && this.kind !== 'dock') { t = (box($('zg'))?.bottom || head) * 0.8; b = H - 190; k = 0.7; }
    }
    if (!pane) this.lift = 0;
    if (this.mode === 'tall' && this.touch) { // keep speech just above the thumbs
      const st = $('stick'), tops = $('touch').hidden ? [] : [st.parentElement.offsetTop + st.offsetTop, ...[...$('pads').children].filter((e) => e.textContent).map((e) => box(e)?.top ?? H)];
      if (tops.length) $('hud').style.setProperty('--ctl', Math.round(H - Math.min(...tops) - 4) + 'px');
    }
    return (this.free = framing(W, H, [l, t, r, b], k));
  }
}
