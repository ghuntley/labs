// The overlay. Text stays at the edges; markers in the world are shapes only.
import { keyName } from './input.js';
import { pages, pageAt } from '../core/subs.js';
import { F } from '../core/feel.js';

export const $ = id => document.getElementById(id);
export const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
export const GIFT = { tune: 'Tune', inspect: 'Scrutinise', recall: 'Remember', mix: 'Compound', focus: 'Focus', watch: 'Watch' };
const PAD = { use: 'A', tune: 'X', jump: 'B', aid: '✚' };

export class Hud {
  constructor(prefs) { this.prefs = prefs; this.c = {}; this.cv = $('marks'); this.cx = this.cv.getContext('2d'); this.resize(); }
  resize() { const d = Math.min(2, devicePixelRatio || 1); this.W = innerWidth; this.H = innerHeight; this.cv.width = this.W * d; this.cv.height = this.H * d; this.cx.setTransform(d, 0, 0, d, 0, 0); }
  text(id, t) { t = t ?? ''; if (this.c[id] !== t) { this.c[id] = t; $(id).textContent = t; return true; } return false; }
  vis(id, v) { v = !!v; const k = 'v' + id; if (this.c[k] !== v) { this.c[k] = v; $(id).hidden = !v; } }
  cls(id, c, v) { v = !!v; const k = id + '.' + c; if (this.c[k] !== v) { this.c[k] = v; $(id).classList.toggle(c, v); } }
  bar(id, v) { v = Math.round(Math.max(0, Math.min(1, v || 0)) * 200) / 200; const k = 'b' + id; if (this.c[k] !== v) { this.c[k] = v; $(id).style.setProperty('--v', v); } }
  data(k, v) { v = String(v); if (document.body.dataset[k] !== v) document.body.dataset[k] = v; }
  clear() { this.cx.clearRect(0, 0, this.W, this.H); }
  reset() { for (const id of ['meter', 'vitals', 'clue', 'track', 'maze', 'prompt', 'subs', 'talkbar', 'choice', 'failed']) this.vis(id, false); for (const id of ['goal', 'caption', 'hint']) this.text(id, ''); this.choice = null; this.line = null; this.bannerT = this.clueT = this.hintT = 0; this.cls('banner', 'on', false); this.cls('tl', 'banner', false); $('feed').textContent = ''; }
  banner(k, t, s, dur = 3.5) { this.text('bkick', k); this.text('btitle', t); this.text('bsub', s); this.bannerT = dur; this.cls('banner', 'on', true); this.cls('tl', 'banner', true); }
  clue(t, x) { this.text('cluet', t); this.text('cluex', x); this.vis('clue', true); this.clueT = 6; }
  hint(t, dur = 7) { this.text('hint', t); this.hintT = t ? dur : 0; }
  feed(t) { const f = $('feed'), li = el('li', '', t); f.prepend(li); while (f.children.length > 4) f.lastChild.remove(); setTimeout(() => li.remove(), 5000); }
  heard(c) {
    const box = $('heard'); if (!c?.text || box.lastChild?.dataset.t === c.text) return;
    const li = el('li', '', `${c.pan < -0.35 ? '‹ ' : ''}[${c.text}]${c.pan > 0.35 ? ' ›' : ''}`); li.dataset.t = c.text; box.append(li);
    while (box.children.length > 3) box.firstChild.remove(); setTimeout(() => li.remove(), 3000);
  }
  key(a, dev) { return dev === 'touch' ? '' : dev === 'pad' ? PAD[a] || '' : keyName(this.prefs.keys[a]?.[0]); }

  update(g, dt, dev, stage, peers = []) {
    if (this.bannerT > 0 && (this.bannerT -= dt) <= 0) { this.cls('banner', 'on', false); this.cls('tl', 'banner', false); }
    if (this.clueT > 0 && (this.clueT -= dt) <= 0) this.vis('clue', false);
    if (this.hintT > 0 && (this.hintT -= dt) <= 0) this.text('hint', '');
    const t = g.task, live = t && !g.failed && !g.leaving;
    if (this.text('goal', live ? g.goal : '') && g.goal) { const e = $('goal'); e.classList.remove('new'); void e.offsetWidth; e.classList.add('new'); }
    this.text('caption', g.caption);

    // meter
    const m = live && !g.locked ? t.meter() : null;
    this.vis('meter', m);
    if (m) { this.text('mlabel', m.label); this.text('mtext', m.text || ''); this.bar('mbar', m.v); this.bar('mlag', m.v); this.cls('meter', 'warn', m.warn); this.cls('meter', 'health', m.health); }
    const k = t?.b.k, combat = live && (k === 'fight' || k === 'duel' || k === 'shift' || k === 'oppose');
    this.vis('vitals', combat);
    if (combat) { this.bar('willbar', g.tuner.will / F.willMax); this.vis('hpbar', m?.health2 !== undefined); $('hpbar').parentNode.hidden = m?.health2 === undefined; if (m?.health2 !== undefined) this.bar('hpbar', m.health2); }
    const track = m && (m.notes || m.needle !== undefined); this.vis('track', track);
    if (track) {
      const z = $('zone'), n = $('needle'), N = $('notes');
      if (m.notes) { z.style.left = '6%'; z.style.width = '8%'; n.style.left = '10%'; while (N.children.length < m.notes.length) N.append(el('i')); while (N.children.length > m.notes.length) N.lastChild.remove(); m.notes.forEach((u, i) => { N.children[i].style.left = 10 + u * 90 + '%'; }); }
      else { N.textContent = ''; z.style.left = 50 - m.zone * 50 + '%'; z.style.width = m.zone * 100 + '%'; n.style.left = 50 + m.needle * 48 + '%'; }
    }
    this.vis('maze', m?.maze); if (m?.maze) this.drawMaze(m.maze);

    // prompt
    const p = live && !g.choice && !(g.locked) ? t.prompt() : null; this.p = p;
    this.vis('prompt', p);
    if (p) {
      const key = p.key === 'move' ? '' : this.key(p.key, dev);
      this.text('pkey', key); this.text('ptext', (p.hold && dev !== 'touch' && !/hold|forward|back|Keep|Hold/i.test(p.text) ? 'Hold · ' : p.mash ? 'Tap · ' : '') + p.text);
      const alt = p.key === 'use' ? 'tune' : 'use';
      this.text('palt', p.alt ? (k === 'watch' ? (dev === 'touch' ? '' : `← → ${p.alt}`) : `${this.key(alt, dev)} ${p.alt}`.trim()) : '');
      this.cls('prompt', 'tune', p.key === 'tune'); this.cls('prompt', 'urgent', !!t.heaving);
    }

    // subtitles
    const ln = g.line, showSub = ln && ln.t < ln.dur + 0.3 && (this.prefs.subs || !ln.voiced);
    this.vis('subs', showSub);
    if (showSub) {
      if (this.line !== ln) { this.line = ln; this.pages = pages(ln.l.text, this.W < 600 ? 72 : this.H < 500 ? 90 : 120); }
      this.text('who', ln.name); this.text('line', this.pages[pageAt(this.pages, ln.t / ln.dur)]); this.cls('subs', 'inner', ln.inner);
    }
    const talking = live && !g.choice && (k === 'cut' || !!t.sub || (k === 'choose'));
    if (this.H >= this.W && (this.underT = (this.underT || 0) - dt) <= 0) { // keep the dock below the corners in portrait
      this.underT = 0.25; const b = $('banner'), y = Math.round(Math.max($('tl').getBoundingClientRect().bottom, $('tr').getBoundingClientRect().bottom, this.bannerT > 0 ? b.getBoundingClientRect().bottom : 0) + 8);
      if (y !== this.under) { this.under = y; $('hud').style.setProperty('--under', y + 'px'); }
    }
    this.vis('talkbar', talking && !this.quiet); this.cls('hud', 'talking', talking);

    // choices
    if (g.choice !== this.choice) {
      this.choice = g.choice; this.vis('choice', g.choice);
      if (g.choice) {
        this.text('ask', g.choice.q);
        $('opts-list').replaceChildren(...g.choice.opts.map((o, i) => { const b = el('button'); b.style.animationDelay = i * 60 + 'ms'; if (dev === 'keys') b.append(el('kbd', '', String(i + 1))); b.append(el('span', '', o)); b.onclick = () => this.onPick?.(i); return b; }));
      }
    }
    this.vis('failed', g.failed); if (g.failed) this.text('why', g.failed.why);
    this.drawMarks(g, live && !g.locked ? t : null, stage, peers);
  }

  drawMaze(m) {
    const c = $('maze').getContext('2d'), C = 110, step = 100 / (m.rings + 1);
    c.clearRect(0, 0, 220, 220); c.fillStyle = 'rgba(8,10,8,.7)'; c.beginPath(); c.arc(C, C, 108, 0, 7); c.fill();
    c.lineWidth = 4; c.strokeStyle = '#d9b56a'; c.beginPath(); c.arc(C, C, 100, 0, 7); c.stroke();
    m.gaps.forEach((g, i) => { const a = Math.PI / 2 - g.a; c.strokeStyle = i < m.ring ? 'rgba(217,181,106,.25)' : i === m.ring ? '#f0d898' : 'rgba(217,181,106,.5)'; c.beginPath(); c.arc(C, C, 100 - (i + 1) * step, a + g.w / 2, a - g.w / 2 + Math.PI * 2); c.stroke(); });
    const r = Math.max(0, 100 - (m.rad + 0.5) * step); c.fillStyle = m.open ? '#9fe0a0' : '#fff'; c.beginPath(); c.arc(C + Math.sin(m.a) * r, C + Math.cos(m.a) * r, 6, 0, 7); c.fill();
  }

  drawMarks(g, t, stage, peers) {
    const c = this.cx, W = this.W, H = this.H; c.clearRect(0, 0, W, H);
    if (!stage?.loaded || this.quiet) return;
    const time = g.time, list = t ? t.marks().slice() : [];
    if (t?.free) for (const s of g.secrets) if (!s.taken && s.seen && s.p) list.push({ p: s.p, kind: 'memory' });
    for (const p of peers) list.push({ p: [p.x, p.y + 2.15, p.z], kind: 'peer' });
    const cam = stage.R.camera;
    for (const m of list) {
      let s = stage.project(m.p); const edge = m.kind === 'go' || m.kind === 'danger' || m.kind === 'tune' || m.kind === 'find' || m.kind === 'warn';
      let x, y, off = false;
      if (!s || s[0] < 0.03 || s[0] > 0.97 || s[1] < 0.05 || s[1] > 0.95) {
        if (!edge) continue;
        const v = stage.v3.set(m.p[0], m.p[1], m.p[2]).applyMatrix4(cam.matrixWorldInverse);
        let dx = v.x, dy = -v.y; if (v.z > 0) dy = Math.max(dy, Math.abs(dx) * 0.3 + 0.1);
        const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L; const k = Math.min((W / 2 - 28) / (Math.abs(dx) || 1e-6), (H / 2 - 28) / (Math.abs(dy) || 1e-6));
        x = W / 2 + dx * k; y = H / 2 + dy * k; off = Math.atan2(dy, dx);
      } else { x = s[0] * W; y = s[1] * H; }
      const pulse = 1 + Math.sin(time * 4) * 0.12;
      c.save(); c.translate(x, y); c.lineWidth = 2; c.shadowColor = '#000'; c.shadowBlur = 4;
      const col = { go: '#e8c878', find: '#e8c878', opt: '#cfc8b0', tune: '#9cc8f0', danger: '#ff7a50', warn: '#ff4030', foe: '#d8d0c0', guard: '#d8d0c0', memory: '#ffe0a0', peer: '#9fd8a8' }[m.kind] || '#fff';
      c.strokeStyle = c.fillStyle = col;
      if (off !== false) { c.rotate(off); c.globalAlpha = 0.85; c.beginPath(); c.moveTo(10, 0); c.lineTo(-6, -8); c.lineTo(-2, 0); c.lineTo(-6, 8); c.closePath(); c.fill(); c.restore(); continue; }
      switch (m.kind) {
        case 'go': c.rotate(Math.PI / 4); c.scale(pulse, pulse); c.strokeRect(-7, -7, 14, 14); c.fillRect(-3, -3, 6, 6); break;
        case 'find': c.beginPath(); c.arc(0, 0, 9 * pulse, 0, 7); c.stroke(); c.beginPath(); c.arc(0, 0, 3, 0, 7); c.fill(); break;
        case 'opt': c.globalAlpha = 0.7; c.beginPath(); c.arc(0, 0, 6, 0, 7); c.stroke(); break;
        case 'memory': c.rotate(time); for (let i = 0; i < 4; i++) { c.rotate(Math.PI / 2); c.beginPath(); c.moveTo(0, 0); c.lineTo(0, 11 * pulse); c.stroke(); } c.beginPath(); c.arc(0, 0, 4, 0, 7); c.fill(); break;
        case 'tune': c.rotate(-time * 2); c.beginPath(); for (let i = 0; i <= 40; i++) { const a = i / 40 * 12.5, r = i / 40 * 13; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.stroke(); break;
        case 'danger': c.beginPath(); c.moveTo(0, -13); c.lineTo(12, 9); c.lineTo(-12, 9); c.closePath(); c.stroke(); c.fillRect(-1.5, -5, 3, 7); c.fillRect(-1.5, 4, 3, 3); c.lineWidth = 3; c.beginPath(); c.arc(0, 0, 19, -Math.PI / 2, -Math.PI / 2 + (m.v || 0) * 6.283); c.stroke(); break;
        case 'warn': c.scale(1.3 * pulse, 1.3 * pulse); c.beginPath(); c.moveTo(0, 8); c.lineTo(-9, -8); c.lineTo(9, -8); c.closePath(); c.fill(); break;
        case 'foe': case 'guard': c.globalAlpha = 0.8; if (m.v !== undefined) { c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(-16, -2, 32, 4); c.fillStyle = col; c.fillRect(-16, -2, 32 * Math.max(0, m.v), 4); } else { c.beginPath(); c.arc(0, 0, 5, 0, 7); c.stroke(); } break;
        case 'peer': c.beginPath(); c.arc(0, 0, 4, 0, 7); c.fill(); break;
      }
      c.restore();
    }
  }
}

export function hintFor(g, dev) {
  const t = g.task; if (!t) return '';
  const b = t.b, touch = dev === 'touch', K = a => (touch ? { use: 'Use', tune: GIFT[g.gift], jump: 'Jump' }[a] : dev === 'pad' ? PAD[a] : keyName(a === 'use' ? 'KeyE' : a === 'tune' ? 'KeyF' : 'Space'));
  const key = a => (g.o.keyName && dev === 'keys' ? g.o.keyName(a) : K(a));
  if (b.hint) return b.hint;
  switch (b.k) {
    case 'go': return touch ? 'Left thumb to walk, push far to run. Drag on the right to look.' : '';
    case 'find': return b.items.some(i => i.hidden) ? `Hold ${key('tune')} to ${GIFT[g.gift].toLowerCase()} and reveal what is hidden.` : '';
    case 'tune': return b.kind === 'mash' ? `Tap ${key('tune')} rapidly.` : b.kind === 'pulse' ? `Hold ${key('tune')}, and let go when the pressure surges.` : `Hold ${key('tune')}.`;
    case 'shape': return b.targets.every(x => x.guided) || g.o.assist ? `Face the spiral and hold ${key('tune')}.` : touch ? `Hold Tune, then slide your thumb up or down to reshape it.` : `Hold ${key('tune')} and push forward or back until it fits the outline.`;
    case 'oppose': return `Face a seized building and hold ${key('tune')} until their grip breaks.${g.o.assist ? '' : ` ${touch ? 'Counter' : key('use')} answers a surge.`}`;
    case 'fight': return b.noStrike ? `Hold ${key('tune')} on the surroundings to turn them against your attackers. ${key('jump')} dodges.` : `${key('use')} strikes. Hold ${key('tune')} to ${b.traps?.length ? 'spring traps or ' : ''}ward. ${key('jump')} dodges.`;
    case 'sneak': return 'Stay low and out of their sight.';
    case 'chase': return 'Run!';
    case 'follow': return b.tail ? 'Keep your distance. Step out of sight when they look back.' : '';
    case 'clash': return g.o.assist ? `Hold ${key('tune')} and tap ${key('use')} to push harder.` : `Hold ${key('tune')}. When their will surges, ${touch ? 'tap Counter' : `press ${key('use')}`} to turn it.`;
    case 'rhythm': return `Press ${key('use')} as each note reaches the mark.`;
    case 'balance': return 'Steer against the drift to stay in the band.';
    case 'maze': return `Steer around the ring. At a gap, press ${key('use')}.`;
    case 'duel': return `${key('use')} hurls debris. Hold ${key('tune')} to seize what he throws, break his guard or ward.${g.me?.fly ? (touch ? ' Jump rises.' : ' Space rises, C descends.') : ''}`;
    case 'watch': return b.any ? (touch ? 'Tap to watch.' : `${key('use')} to watch, arrow keys to look elsewhere.`) : '';
    case 'shift': return `Hold ${key('tune')} on seized buildings. ${key('use')} drives off Strangers.`;
    case 'travel': return b.kind === 'boat' ? `Forward to row. ${key('use')} for a stronger stroke.` : '';
  }
  return '';
}
