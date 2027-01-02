// Keeps every panel, prompt and caption at the edges of the screen and frames
// the scene in the space they leave free.
//   wide   desktop and landscape tablets: columns at the sides
//   short  phones held sideways: narrower columns
//   tall   portrait phones and tablets: sheets at the top and bottom
import { $, data } from './dom.js';

export const layoutFor = (w, h) => w < 560 || h > w * 1.05 ? 'tall' : h <= 540 ? 'short' : w < 860 ? 'tall' : 'wide';

const TOP = ['top', 'stop'], LEFT = ['realm', 'task', 'page', 'cardin', 'done', 'readout'], RIGHT = ['seats', 'sector', 'crisis', 'ending', 'radpanel'];
const ABOVE = ['top', 'stop', 'realm', 'seats', 'task', 'series', 'readout', 'orbitbar'], BELOW = ['realm', 'sector', 'crisis', 'ending', 'radpanel', 'page', 'cardin', 'done', 'task', 'modes', 'orbitbar', 'series', 'radlegend'];
const WATCH = ['top', 'stop', 'realm', 'seats', 'sector', 'crisis', 'ending', 'radpanel', 'series', 'readout', 'task', 'page', 'card', 'done', 'tools', 'orbitbar', 'radlegend', 'notes'];

function box(id) {
  const e = $(id);
  if (!e || e.hidden || (id === 'page' && e.classList.contains('wait')) || (id === 'cardin' && e.parentNode.classList.contains('out'))) return null;
  const r = e.getBoundingClientRect();
  return r.width > 0 && r.height > 0 ? r : null;
}

export class Layout {
  constructor(app) {
    this.app = app; this.free = { l: 0, r: 0, t: 0, b: 0 }; this.stamp = ''; this.due = true; this.t = 0;
    const ask = () => { this.due = true; };
    if (typeof ResizeObserver !== 'undefined') { const o = new ResizeObserver(ask); for (const id of WATCH) o.observe($(id)); }
    const m = new MutationObserver(ask);
    m.observe($('realmhead'), { attributes: true, attributeFilter: ['aria-expanded'] });
    for (const id of [...WATCH, 'banner', 'toast', 'hint', 'subs', 'undo', 'crshow']) m.observe($(id), { attributes: true, attributeFilter: ['hidden', 'class'] });
    this.mode();
  }
  mode() {
    const w = innerWidth, h = innerHeight, lay = layoutFor(w, h);
    data(document.body, 'lay', lay);
    document.body.classList.toggle('compact', lay !== 'wide');
    document.body.classList.toggle('tab', lay === 'tall' && w >= 720);
    document.body.classList.toggle('snug', lay === 'wide' && w < 1180);
    this.lay = lay; this.due = true;
    return lay;
  }
  get compact() { return this.lay !== 'wide'; }
  update(dt) { this.t -= dt; if (this.due || this.t <= 0) this.measure(); }

  measure() {
    this.due = false; this.t = 0.5;
    const app = this.app, w = innerWidth, h = innerHeight, root = document.documentElement.style, body = document.body.classList;
    const set = (k, v) => { v = Math.round(v) + 'px'; if (root.getPropertyValue(k) !== v) root.setProperty(k, v); };
    let top = 0;
    for (const id of TOP) { const r = box(id); if (r) top = Math.max(top, r.bottom); }
    set('--top', top || 60);
    body.toggle('muster', this.compact && app.screen === 'galaxy' && app.view === 'map' && $('realmhead').getAttribute('aria-expanded') === 'true');
    const f = { l: 0, r: 0, t: top, b: 0 };
    const playing = !!document.body.dataset.piece;
    const N = $('notes'), gap = this.lay === 'wide' ? 12 : 8;
    let nl, nr, nb, nt = null, crowded = false;
    if (this.lay === 'tall') {
      for (const id of ABOVE) { const r = box(id); if (r && r.top < h * 0.4 && !(id === 'task' && playing)) f.t = Math.max(f.t, r.bottom); }
      for (const id of BELOW) { const r = box(id); if (r && (r.top >= h * 0.4 || (id === 'realm' && body.contains('muster')) || (id === 'task' && playing))) f.b = Math.max(f.b, h - r.top); }
      nl = nr = 8; nb = f.b + gap;
      // Beside the camera buttons rather than over them.
      const cam = box('camctl'); if (cam) { if (cam.height > cam.width) nr = w - cam.left + gap; else nb = h - cam.top + gap; }
      // Hug whichever edge is nearer the outside of the screen.
      if (nb > f.t + gap || playing) { nb = null; nt = f.t + gap; nr = 8; }
      if (app.screen === 'title') { nb = null; nt = 12; }
    } else {
      for (const id of LEFT) { const r = box(id); if (r && r.left < w * 0.3) f.l = Math.max(f.l, r.right); }
      for (const id of RIGHT) { const r = box(id); if (r) f.r = Math.max(f.r, w - r.left); }
      for (const id of ['tools', 'orbitbar', 'radlegend']) { const r = box(id); if (r) f.b = Math.max(f.b, h - r.top); }
      const s = box('series'); if (s && s.top < h / 2) f.t = Math.max(f.t, s.bottom); else if (s) f.b = Math.max(f.b, h - s.top);
      nl = f.l + gap; nr = f.r + gap; nb = f.b + gap;
      // The feed fills what the panel above it leaves, and gives way to captions.
      const realm = box('realm'); set('--feedmax', Math.max(60, Math.min(300, h - (realm ? realm.bottom : top) - 2 * gap - 12)));
      const feed = box('feed');
      if (feed) { if (w - f.r - feed.right > 380) nl = Math.max(nl, feed.right + gap); else crowded = true; }
      if (w - nl - nr < 220) {
        // Too narrow between the columns: sit above whatever holds the lower left.
        const low = box('readout'); nl = gap; nr = Math.max(gap, Math.min(nr, w - 320));
        if (low && low.top > h / 2) nb = Math.max(nb, h - low.top + gap);
      }
      if (app.screen === 'title') { nl = w * 0.45; nr = gap; nb = gap; }
      if (app.view === 'scene' && app.chron) { nl = Math.max(nl, w * 0.42); nb = gap * 2; }
    }
    set('--nl', nl); set('--nr', nr); set('--nb', nb ?? 0); set('--nt', nt ?? 0);
    data(N, 'at', nt === null ? 'b' : 't');
    // One passing notice at a time, and none that would climb toward the middle.
    // Whatever gives way keeps its time and is shown afterwards.
    const edge = nt ?? nb, room = h * 0.42 - edge, limit = h * 0.45 - edge;
    const kids = ['toast', 'banner', 'hint'].map($), subs = !$('subs').hidden;
    let lead = null;
    for (const k of kids) {
      const on = k.classList.contains('on');
      if (on && !lead) lead = k;
      const d = on && lead !== k ? 'none' : '';
      if (k.style.display !== d) k.style.display = d;
    }
    N.classList.remove('tight');
    if (lead && ((subs && (N.offsetHeight > room || (lead.id === 'hint' && this.compact))) || (lead.id === 'hint' && N.offsetHeight > ($('quick').offsetHeight ? room : limit)))) lead.style.display = 'none';
    if (subs && N.offsetHeight > limit) N.classList.add('tight');
    const tall = N.offsetHeight;
    body.toggle('noting', tall > 0); body.toggle('crowded', crowded && tall > 0);
    this.free = f; this.stamp = [w, h, f.l, f.r, f.t, f.b].map(Math.round).join();
    this.frame(w, h, f);
  }

  frame(w, h, f) {
    if (this.off) return;
    const app = this.app, { gal, rad, space, plate, site } = app.stage, tall = this.lay === 'tall';
    const cx = (f.l - f.r) / 2, cy = (f.t - f.b) / 2; // offset of the free centre from the screen centre
    if (app.screen === 'title') { gal.tx = tall ? 0 : -w * 0.17; gal.ty = tall ? h * 0.22 : 0; }
    else if (tall) { gal.tx = 0; gal.ty = -cy; }
    else if (document.body.dataset.piece) { gal.tx = -cx; gal.ty = -cy; }
    else { gal.tx = app.sel >= 0 || !$('crisis').hidden || !$('ending').hidden || app.chron ? -cx : 0; gal.ty = 0; }
    rad.offsetX = -cx; rad.offsetY = -cy; rad.room = tall ? Math.max(0.4, (h - f.t - f.b) / h) : 1;
    const scene = app.view === 'scene' && app.chron;
    if (scene) {
      // A steady framing, so the scene does not jump from page to page.
      const col = tall ? 0 : Math.min(w * 0.42, 560);
      space.offsetX = -col / 2; space.offsetY = tall ? h * 0.17 : 0;
      space.pull = tall ? 1 : 1.25;
      site.offsetX = -col * 0.42; site.offsetY = tall ? h * 0.16 : 0; site.pull = tall ? 1 : 1.15;
      plate.shift = tall ? 0 : Math.min(0.11, col / w * 0.28); plate.lift = tall ? Math.max(0.12, Math.min(0.36, f.b / h - 0.08)) : 0;
    } else {
      space.offsetX = site.offsetX = -cx; space.offsetY = site.offsetY = -cy; space.pull = site.pull = 1; plate.shift = 0; plate.lift = 0;
    }
  }
}
