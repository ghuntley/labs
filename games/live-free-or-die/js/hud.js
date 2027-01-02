// Everything drawn over the scene. Words stay at the edges; marks in the world are icons only.
import { T } from './tuning.js';
import { face, nameOf } from './faces.js';
import { assetUrl } from './gfx/assets.js';
import { keyName } from './input.js';
import { clamp } from './util.js';

const $ = id => document.getElementById(id);
export const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const TONE = { '': '#dfe7f2', gold: '#ffc861', good: '#5fd68a', bad: '#ff6a5a', cool: '#62b4ff', dim: 'rgba(200,210,225,.55)' };
const SWATCH = ['#ff5933', '#ffcc33', '#4de680', '#4d99ff', '#cc66ff'];

// Icons on a 24 grid.
const ICONS = {
  dot: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z', ring: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16z', diamond: 'M12 3l9 9-9 9-9-9z', target: 'M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM12 1v6M12 17v6M1 12h6M17 12h6',
  enemy: 'M12 4l8 14-8-4-8 4z', capital: 'M12 2l10 10-10 10L2 12zM12 8l4 4-4 4-4-4z', missile: 'M12 3l5 10h-10zM12 13v8', swarm: 'M6 5l3 6H3zM18 5l3 6h-6zM12 12l3 6H9z',
  home: 'M3 12l9-8 9 8M6 10v10h12V10', flag: 'M6 21V3M6 4h12l-3 4 3 4H6', check: 'M4 12l5 5L20 6', x: 'M6 6l12 12M18 6L6 18', cross: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z',
  ingot: 'M3 17l4-9h10l4 9z', gem: 'M6 4h12l4 6-10 11L2 10zM2 10h20', drop: 'M12 3c5 7 7 10 7 13a7 7 0 0 1-14 0c0-3 2-6 7-13z', hex: 'M12 2l9 5v10l-9 5-9-5V7z',
  tree: 'M12 2l7 10h-4l5 6H4l5-6H5zM12 18v4', mill: 'M3 21V10l6 4v-4l6 4V4h5v17z', crown: 'M3 18L2 7l6 5 4-8 4 8 6-5-1 11z', crate: 'M4 6l8-4 8 4v12l-8 4-8-4zM4 6l8 4 8-4M12 10v12',
  unit: 'M12 4l7 16-7-4-7 4z', hide: 'M3 12c5-7 13-7 18 0-5 7-13 7-18 0zM4 20L20 4', person: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 21c0-9 16-9 16 0', cup: 'M5 7h11v8a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 9h2a3 3 0 0 1 0 6h-2',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2', fire: 'M12 2c1 5 7 8 7 14a7 7 0 0 1-14 0c0-3 2-5 3-7 1 2 2 3 3 3 0-4-1-6 1-10z',
  build: 'M4 20L14 10M12 4l8 8M15 3l6 6-3 3-6-6z', unknown: 'M8 8a4 4 0 1 1 6 3.5c-1.5 1-2 1.5-2 3.5M12 19v1', gear: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v4M12 18v4M2 12h4M18 12h4M5 5l3 3M16 16l3 3M19 5l-3 3M8 16l-3 3',
};
const paths = {};

export function setFace(e, who) {
  if (e.dataset.who === (who || '')) return;
  e.dataset.who = who || ''; const f = who ? face(who) : null;
  e.hidden = !f; e.classList.toggle('ai', !!f?.ai); e.classList.remove('open');
  e.style.backgroundImage = f?.img ? `url(${assetUrl(`f/${f.img}.webp`)})` : '';
  if (f?.ai) e.style.setProperty('--ai', f.ai);
}
export function mouth(e, v) { if (e.classList.contains('ai')) e.style.setProperty('--m', v.toFixed(2)); else e.classList.toggle('open', v > 0.35); }

// What to tell the player about the controls of a mission.
export function controlsFor(m, dev, keys) {
  const c = m.controls, k = a => keyName(keys[a][0]), t = dev === 'touch', p = dev === 'pad';
  const A = p ? 'A' : k('a'), B = p ? 'B' : k('b'), mv = p ? 'Left stick' : t ? 'Left thumb' : `${k('up')}${k('left')}${k('down')}${k('right')}`;
  if (!c) return t ? 'Tap things in the world or use the panel.' : p ? 'D-pad to choose, A to confirm, LB for the next tab.' : `Click things in the world or use the panel. Number keys pick actions, ${k('tab')} switches tabs.`;
  if (c.fly) return t ? `Steer with your left thumb. ${c.a === 'Fire' ? 'Guns fire on their own when locked, or hold Fire.' : 'Hold Boost for speed.'} Dodge slips aside.` : `${mv} to steer. ${A}${c.a === 'Fire' ? ' or click' : p ? '' : ' or Shift'} to ${c.a.toLowerCase()}. ${B} to dodge.${c.a === 'Fire' ? ` ${p ? 'LT' : 'Shift'} to boost.` : ''}`;
  if (c.paint) return t ? 'Tap or drag across cells to lay conduit.' : `Click or drag across cells, or use ${mv}. ${B} picks the next conduit.`;
  if (c.click) return t ? `Drag to aim. Tap a spot or press ${c.a}.` : p ? `Aim with the stick, ${A} to ${c.a.toLowerCase()}.` : `Point and click, or aim with ${mv} and press ${A}.`;
  if (c.aim) return (t ? 'Touch and hold where you want to aim.' : p ? `Aim with the stick, hold ${A}.` : `Aim with the mouse and hold the button, or use ${mv} and ${A}.`) + (c.b ? (t ? ` ${c.b} is on the right.` : ` ${B}: ${c.b}.`) : '');
  if (c.hold2) return t ? `Hold ${c.a} and ${c.b} to keep both gauges in their bands.` : `Hold ${A} to ${c.a.toLowerCase()}, hold ${B} to ${c.b.toLowerCase()}.`;
  if (c.drag === 'x' && !c.b) return t ? 'Drag left or right to aim, or use the arrows. Then launch.' : `${p ? 'Stick' : k('left') + ' ' + k('right') + ' or drag'} to aim, ${A} to launch.`;
  if (c.drag === 'x') return t ? 'Drag left or right to turn the ring. Tap another ring to choose it.' : `${p ? 'Stick' : k('left') + ' ' + k('right') + ' or drag'} to turn. ${A} to seat, ${B} for the next ring.`;
  if (c.drag) return t ? `Drag to push against the drift. Hold ${c.a}.` : `${mv}${p ? '' : ' or drag'} to counter the drift. Hold ${A} to ${c.a.toLowerCase()}.`;
  if (c.stick === 'x') return t ? 'Use the fine buttons, then launch.' : `${p ? 'Stick' : k('left') + ' ' + k('right')} to aim, ${A} to launch.`;
  return t ? 'Tap anywhere at the right moment.' : p ? `Press ${A} at the right moment.` : `Click or press ${A} at the right moment.`;
}
export const TIPS = {
  deal: 'Green actions suit their stance right now. Read them early to learn their limit.', auction: 'Open with a small lot to warm the room, then sell bigger ones.', hype: 'Give samples first. Demand spreads to neighbouring districts.',
  land: 'Spread purchases around. Family farms make the most noise.', industry: 'Assign beams to a rock until it melts, then send tugs. Build mirrors and collectors in pairs.',
  heat: 'Keep the beam moving. Blue specks mark cold sectors.', trace: 'Hold the beam inside the moving ring.', spin: 'Keep both gauges inside their green bands.', pull: 'Red arrows warn of the next push. Let go now and then to ease the load.',
  billiards: 'The struck body leaves along the line between the two centres. Launch when the line turns green.', align: 'Lock each segment as its light crosses the green mark.', chop: 'Swing when the marker is in the green.',
  fly: 'Follow the gold marker. An arrow at the edge points the way when it is off screen.', command: 'Select a target to focus every beam on it. Split beams against missiles.',
  ops: 'Select a point on the map to send the chosen crew.', rings: 'Turn the chosen ring until its notch meets the green mark.',
};

export class Hud {
  constructor(view, prefs) {
    this.v = view; this.prefs = prefs; this.cv = $('marks'); this.g = this.cv.getContext('2d'); this.cache = {}; this.list = []; this.t = 0; this.bannerT = 0; this.hintT = 0; this.capT = 0; this.acts = []; this.tabs = []; this.meters = { goals: [], meters: [] };
  }
  resize(w, h) { this.band = 0; const d = Math.min(2, devicePixelRatio || 1); this.w = w; this.h = h; this.d = d; this.cv.width = w * d; this.cv.height = h * d; }
  text(id, s) { s = String(s ?? ''); if (this.cache[id] !== s) { this.cache[id] = s; $(id).textContent = s; } }
  vis(id, on) { const e = $(id); if (e.hidden === !!on) e.hidden = !on; }
  cls(id, c, on) { $(id).classList.toggle(c, !!on); }
  data(k, v) { v = String(v); if ($('hud').dataset[k] !== v) $('hud').dataset[k] = v; }
  bar(id, v) { $(id).style.setProperty('--v', clamp(v, 0, 1).toFixed(3)); }

  clear() {
    for (const id of ['notes', 'feed', 'actions', 'tabs', 'goals', 'meters', 'stats', 'choices']) $(id).textContent = '';
    this.meters = { goals: [], meters: [] }; this.acts = []; this.tabs = []; this.list = []; this.akey = this.tkey = this.skey = '';
    for (const id of ['talk', 'side', 'brief', 'result']) this.vis(id, false);
    $('hud').className = ''; $('bark').classList.remove('on'); $('banner').classList.remove('on'); this.text('hint', ''); this.text('caption', '');
    this.g.setTransform(1, 0, 0, 1, 0, 0); this.g.clearRect(0, 0, this.cv.width, this.cv.height);
  }
  resetMission() { this.band = 0; this.meters = { goals: [], meters: [] }; for (const id of ['actions', 'tabs', 'goals', 'meters', 'stats', 'notes']) $(id).textContent = ''; this.acts = []; this.tabs = []; this.akey = this.tkey = this.skey = ''; this.t = 0; this.cls('bark', 'on', false); }

  banner(k, t, s, dur = T.bannerS) { this.text('bkicker', k); this.text('btitle', t); this.text('bsub', s); this.cls('banner', 'on', true); this.cls('hud', 'bannered', true); this.bannerT = dur; }
  unbanner() { this.bannerT = 0; this.cls('banner', 'on', false); this.cls('hud', 'bannered', false); }
  hint(s, dur = 7) { if (!this.prefs.hints) return; this.text('hint', s); this.hintT = dur; }
  caption(s) { if (!this.prefs.captions || !s) return; this.text('caption', `[${s}]`); this.capT = 2.5; }
  toast(box, s, tone = '', max = 3) {
    const b = $(box), last = b.lastElementChild; if (last && last.textContent === s && !last.classList.contains('out')) return;
    const e = el('div', tone ? 't-' + tone : '', s); b.append(e); while (b.children.length > max) b.firstElementChild.remove();
    const life = (T.toastS + s.length / 30) * 1000; setTimeout(() => e.classList.add('out'), life); setTimeout(() => e.remove(), life + 450);
  }
  note(s, tone) { this.toast('notes', s, tone); }
  feed(s) { this.toast('feed', s, 'cool'); }

  // ------------------------------------------------------------ dialogue
  line(l, voiced) {
    this.vis('talk', true); $('choices').textContent = '';
    this.text('talkwho', nameOf(l.w)); this.text('talktext', l.t); setFace($('talkface'), l.w);
    this.cls('talk', 'narr', l.w === 'n'); this.cls('talk', 'think', l.w === 'think'); this.cls('talk', 'nosub', voiced && !this.prefs.subs);
    this.vis('next', true); this.vis('skiptalk', true);
  }
  ask(q) {
    this.vis('talk', true); this.text('talkwho', ''); this.text('talktext', q.ask); setFace($('talkface'), ''); this.cls('talk', 'nosub', false); this.cls('talk', 'narr', false);
    $('choices').replaceChildren(...q.opts.map((o, i) => { const b = el('button', '', `${i + 1}. ${o.label}`); b.onclick = e => { e.stopPropagation(); this.onChoose?.(i); }; return b; }));
    this.vis('next', false); this.vis('skiptalk', false);
  }
  bark(l, voiced) {
    this.cls('bark', 'on', !!l); if (!l) return;
    this.text('barkwho', nameOf(l.w)); this.text('barktext', l.t); setFace($('barkface'), l.w); this.cls('bark', 'nosub', voiced && !this.prefs.subs);
  }

  // ------------------------------------------------------------ mission panel
  drawMeters(id, list = []) {
    const M = this.meters[id], box = $(id);
    while (M.length > list.length) M.pop().e.remove();
    list.forEach((m, i) => {
      let o = M[i];
      if (!o) { o = M[i] = { e: el('div', 'meter'), l: el('span'), v: el('b'), bar: el('div', 'bar'), band: el('u'), hold: el('em'), fill: el('i'), mark: el('s') }; const r = el('div'); r.append(o.l, o.v); o.bar.append(o.band, o.hold, o.fill, o.mark); o.e.append(r, o.bar); box.append(o.e); }
      if (o.L !== m.label) o.l.textContent = o.L = m.label;
      if (o.V !== m.text) o.v.textContent = o.V = m.text;
      if (o.T !== m.tone) { o.T = m.tone; o.e.className = 'meter' + (m.tone ? ' t-' + m.tone : ''); }
      o.fill.style.setProperty('--v', m.v.toFixed(3)); o.hold.style.setProperty('--h', m.v.toFixed(3));
      o.mark.hidden = m.mark === undefined || !!m.band; if (!o.mark.hidden) o.mark.style.left = (m.mark * 100).toFixed(1) + '%';
      o.band.hidden = !m.band; if (m.band) { o.band.style.left = (clamp(m.band[0], 0, 1) * 100).toFixed(1) + '%'; o.band.style.width = ((clamp(m.band[1], 0, 1) - clamp(m.band[0], 0, 1)) * 100).toFixed(1) + '%'; }
    });
  }
  panel(m, dev) {
    const h = m.hud();
    this.text('goal', h.goal);
    // Missions steered by hand keep their gauges on the left, clear of the thumbs.
    const bare = !!m.controls && (m.controls.fly || m.controls.hold2 || m.controls.drag === true || (m.controls.aim && !m.controls.click && dev === 'touch'));
    this.bare = bare;
    this.drawMeters('goals', bare ? h.meters : h.goals); this.drawMeters('meters', bare ? [] : h.meters);
    const sk = JSON.stringify(h.stats);
    if (sk !== this.skey) { this.skey = sk; const s = $('stats'); if (s.children.length === h.stats.length * 2) h.stats.forEach(([k, v], i) => { s.children[i * 2].textContent = k; s.children[i * 2 + 1].textContent = v; }); else s.replaceChildren(...h.stats.flatMap(([k, v]) => [el('dt', '', k), el('dd', '', String(v))])); }
    this.vis('info', !!h.info); this.text('infotitle', h.info?.title); this.text('infotext', h.info?.text); this.text('infolog', h.info?.log); setFace($('infoface'), h.info?.who && m.parties?.length > 1 ? h.info.who : '');
    // tabs
    const tabs = h.tabs || [], tk = tabs.map(t => `${t.id}|${t.label}|${t.sub || ''}|${t.on ? 1 : 0}|${t.off ? 1 : 0}`).join();
    this.tabs = tabs;
    if (tk !== this.tkey) {
      this.tkey = tk; const box = $('tabs');
      if (box.children.length !== tabs.length) box.replaceChildren(...tabs.map((t, i) => { const b = el('button'); b.setAttribute('role', 'tab'); b.append(el('span'), el('small')); b.onclick = e => { if (e.detail) b.blur(); this.tab(i); }; return b; }));
      tabs.forEach((t, i) => { const b = box.children[i]; b.firstChild.textContent = t.label; if (t.swatch !== undefined) { const s = el('i'); s.style.background = SWATCH[t.swatch % 5]; b.firstChild.prepend(s); } b.lastChild.textContent = t.sub || ''; b.setAttribute('aria-selected', String(!!t.on)); b.disabled = !!t.off; });
    }
    // actions
    const acts = (h.actions || []).filter(a => !(bare && dev === 'touch' && a.key));
    this.acts = acts;
    const ak = acts.map(a => a.id + ':' + JSON.stringify(a.arg ?? '') + ':' + (a.group || '')).join();
    if (ak !== this.akey) {
      this.akey = ak;
      $('actions').replaceChildren(...acts.map((a, i) => {
        const b = el('button'); b.append(el('b'), el('small')); b.dataset.act = a.id;
        const key = a.key ? keyName(this.prefs.keys[a.key][0]) : i < 9 ? String(i + 1) : ''; if (key) b.append(el('kbd', '', key));
        b.onclick = e => { if (e.detail) b.blur(); this.act(i); }; return b;
      }));
    }
    acts.forEach((a, i) => {
      const b = $('actions').children[i], sig = `${a.label}|${a.sub}|${a.off}|${a.on}|${a.tone}|${a.tip}`; if (b.sig === sig) return; b.sig = sig;
      b.children[0].textContent = a.label; b.children[1].textContent = a.sub || ''; b.disabled = !!a.off;
      b.className = [a.group ? 'half' : '', a.on ? 'on' : '', a.tone || '', a.tip ? 'tip' : ''].join(' ').trim(); if (a.tip) b.dataset.tip = a.tip;
    });
    this.vis('side', !!(h.info || acts.length || tabs.length || (!bare && h.meters?.length)));
  }
  act(i) { const a = this.acts[i]; if (a && !a.off) { this.onAct?.(a.id, a.arg); this.t = 0; } }
  tab(i) { const t = this.tabs[i]; if (t && !t.off) { if (t.act) this.onAct?.(t.act, t.id); else this.onSel?.(t.id); this.t = 0; } }
  nextTab() { const n = this.tabs.length; if (!n) { const k = this.acts.findIndex(a => a.id === 'next'); if (k >= 0) this.act(k); return; } const i = this.tabs.findIndex(t => t.on); for (let k = 1; k < n; k++) { const j = (i + k) % n; if (!this.tabs[j].off) return this.tab(j); } }

  // ------------------------------------------------------------ marks
  drawMarks(m, sc) {
    const g = this.g, S = this.v.S; g.setTransform(this.d, 0, 0, this.d, 0, 0); g.clearRect(0, 0, this.w, this.h); this.list = [];
    if (!m || !sc || sc.m !== m) return;
    const f = this.v.free, p = {};
    for (const k of sc.marks ? sc.marks() : m.marks()) {
      const w = sc.place(k); S.project(w.x, w.y, w.z, p);
      let x = p.x, y = p.y; const off = p.behind || x < 8 || y < 8 || x > this.w - 8 || y > this.h - 8, col = TONE[k.tone || ''] || TONE[''];
      if (off) {
        if (!k.edge) continue;
        const cx = f.x + f.w / 2, cy = f.y + f.h / 2; let dx = x - cx, dy = y - cy; if (p.behind && Math.abs(dy) < 1) dy = 1;
        const s = Math.min((f.w / 2 - 28) / (Math.abs(dx) || 1e-3), (f.h / 2 - 28) / (Math.abs(dy) || 1e-3)); x = cx + dx * s; y = cy + dy * s;
        g.save(); g.translate(x, y); g.rotate(Math.atan2(dy, dx)); g.fillStyle = col; g.strokeStyle = 'rgba(0,0,0,.7)'; g.lineWidth = 3; g.beginPath(); g.moveTo(14, 0); g.lineTo(-8, -11); g.lineTo(-3, 0); g.lineTo(-8, 11); g.closePath(); g.stroke(); g.fill(); g.restore();
        continue;
      }
      const size = k.small ? 14 : k.icon === 'ring' ? 34 : 20, r = k.r ? clamp(k.r * S.scaleAt(w.x, w.y, w.z), 0, 80) : 0;
      if (k.id !== undefined && !k.nopick) this.list.push({ id: k.id, x, y, r, small: k.small });
      const path = paths[k.icon] ||= new Path2D(ICONS[k.icon] || ICONS.dot);
      if (k.on && k.icon !== 'ring') { g.strokeStyle = col; g.lineWidth = 2; g.beginPath(); g.arc(x, y, size * 0.85, 0, 6.283); g.stroke(); }
      g.save(); g.translate(x - size / 2, y - size / 2); g.scale(size / 24, size / 24); g.lineJoin = g.lineCap = 'round';
      g.strokeStyle = 'rgba(0,0,0,.65)'; g.lineWidth = 5; g.stroke(path); g.strokeStyle = col; g.lineWidth = 2.2; g.stroke(path);
      if (k.icon === 'dot' || k.icon === 'diamond') { g.fillStyle = col; g.fill(path); }
      g.restore();
      if (k.bar !== undefined) { const bw = k.small ? 24 : 36, by = y + size * 0.5 + 6; g.fillStyle = 'rgba(0,0,0,.7)'; g.fillRect(x - bw / 2 - 1, by - 1, bw + 2, 6); g.fillStyle = col; g.fillRect(x - bw / 2, by, bw * clamp(k.bar, 0, 1), 4); }
      for (let i = 0; i < Math.min(6, k.pips || 0); i++) { g.fillStyle = '#62b4ff'; g.fillRect(x - 10 + i * 4, y + size * 0.5 + 13, 3, 3); }
    }
    if (m.kind === 'fly' && m.def.gun) { // gun sight
      const d = m.fwd; S.project(m.p.x + d[0] * 600, m.p.y + d[1] * 600, m.p.z + d[2] * 600, p);
      g.strokeStyle = m.lock ? TONE.gold : 'rgba(255,255,255,.7)'; g.lineWidth = 2; g.beginPath(); g.arc(p.x, p.y, m.lock ? 16 : 11, 0, 6.283); g.stroke();
    }
  }
  pick(x, y, touch) {
    let best = null, bd = 1e9; const R = touch ? T.pickRadiusTouchPx : T.pickRadiusPx;
    for (const k of this.list) { const d = Math.hypot(k.x - x, k.y - y), lim = Math.max(R, k.r); const s = d + (k.small ? 12 : 0); if (d < lim && s < bd) { bd = s; best = k; } }
    return best ? best.id : null;
  }

  tick(dt) {
    if (this.bannerT > 0 && (this.bannerT -= dt) <= 0) this.unbanner();
    if (this.hintT > 0 && (this.hintT -= dt) <= 0) this.text('hint', '');
    if (this.capT > 0 && (this.capT -= dt) <= 0) this.text('caption', '');
  }
  // Insets the panels take from the view.
  insets(mode) {
    const tall = this.h > this.w, side = $('side'), tl = $('tl').getBoundingClientRect(), css = document.documentElement.style;
    const notes = $('notes'), dock = $('dock'), put = (e, home, before = null) => { if (e.parentNode !== home) home.insertBefore(e, before); };
    // On tall screens subtitles ride on top of the control sheet, and in flight the readout sits between gauges and notes.
    const sheet = mode === 'play' && tall && !this.flying && !side.hidden;
    put(notes, mode === 'play' && tall && this.flying && !side.hidden ? side : $('tl'));
    if (sheet) put(dock, side, side.firstChild); else put(dock, $('hud'), $('talk'));
    if (mode === 'talk') return [0, 0, 0, Math.min(this.h * 0.3, $('talkbox').offsetHeight)];
    if (mode === 'card') return tall ? [0, 0, 0, this.h * 0.4] : [0, 0, Math.min(400, this.w * 0.4), 0];
    const sh = side.hidden ? 0 : $('sidebody').offsetHeight + $('tabs').offsetHeight;
    const pads = $('touch').hidden || this.flying ? 0 : $('pads').offsetHeight + 12;
    const below = $('tl').offsetTop + $('kicker').offsetHeight + $('scenename').offsetHeight + $('goals').offsetHeight + $('stats').offsetHeight + 20;
    this.cls('hud', 'padded', pads > 0);
    if (tall) {
      const low = this.flying ? 0 : sh + 10 + (sheet ? dock.offsetHeight : 0);
      css.setProperty('--sidetop', below + 'px'); css.setProperty('--padb', (low + 12) + 'px'); css.setProperty('--dockb', (this.flying ? 10 : low + 6 + pads) + 'px');
      if (this.flying) return [0, 0, 0, 0];
      // Keep room for subtitles so the world holds still while they come and go.
      this.band = Math.max(this.band || 0, Math.min(T.subtitleBandPx, this.h * 0.1), dock.offsetHeight);
      return [0, below, 0, sh + 10 + this.band + pads];
    }
    css.setProperty('--padb', '16px'); css.setProperty('--padh', pads + 'px');
    css.setProperty('--sidetop', ($('tr').offsetTop + $('tr').offsetHeight - $('feed').offsetHeight + 6) + 'px'); css.setProperty('--dockb', 'max(10px, env(safe-area-inset-bottom))');
    // Keep notes and subtitles in the left column from running into each other.
    const room = this.h - tl.bottom - 24; this.cls('hud', 'cramped', room < 150 && !this.flying);
    return this.flying ? [0, 0, 0, 0] : [Math.min(tl.right, this.w * 0.2) * 0.6, 0, side.hidden ? 0 : side.offsetWidth + 16, 0];
  }
}
