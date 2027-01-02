// Goto's mountain cut open, with the workings carved into it.
import { THREE, PK } from './world.js';
import { h, btn, text } from './dom.js';
import { CELL } from '../core/games/tunnel.js';
import { settled } from './gfx/materials.js';
import { grade } from './gfx/looks.js';
import { Cutaway, loadStrata } from './gfx/light/cutaway.js';
import { K, FRONT, HALF, worked } from './gfx/light/section.js';
import { lookFor, extraLook } from '../core/cast.js';
import { T } from '../core/tuning.js';
import { clamp } from '../core/util.js';

const LOOKS = {
  survey: ['day', {}], dig: ['golden', {}], dam: ['tropic', {}], traps: ['day', { sunCol: [1, 0.9, 0.78] }], secret: ['dusk', { sun: 2.6, sunCol: [1, 0.72, 0.55], key: -3.1 }],
  escape: ['storm', { sun: 1.6, light: 0.8, key: -3.4, wet: 0 }], melt: ['dawn', { fog: 0.004 }],
};

export class TunnelView {
  constructor(world, root, m) { this.w = world; this.root = root; this.m = m; this.rev = -1; this.cur = -1; this.crew = []; }
  async init() {
    const w = this.w, m = this.m; w.clearStage(); loadStrata();
    const [name, extra] = LOOKS[m.mode] || LOOKS.dig, era = m.mode === 'melt' ? 90 : 40;
    await w.R.setLook(grade(name, era, { sunDir: [-0.5, 0.62, 0.6], sunEl: null, fog: 0.0045, fogH: 0.02, fogBase: -5, scatter: 0.25, shadowR: 30, rays: 0.1, vol: 0.002, lampVol: 0.004, exposure: 1, ...extra }));
    const C = this.C = new Cutaway(m); C.works(); C.sync(true); this.G = w.add(C.root);
    const L = w.R.look; C.uni.uAmb.value.setRGB(...L.sunCol.map(v => 0.35 + v * L.sun * 0.25));
    this.lamps = Array.from({ length: 3 }, () => ({ x: 0, y: 0, z: 1.6, color: 0xffb060, power: 0, range: 6, quiet: true, flicker: 0.05 }));
    w.R.setLamps(this.lamps); w.R.lens.play = 0.8;
    // people give the workings their scale
    const man = (look, s = 0.42) => { const a = w.actor(look, 0, 0.25, Math.PI / 2); a.root.scale.setScalar(s); a.noShadow = true; a.root.visible = false; return a; };
    if (m.mode === 'escape') { this.diver = man({ ...lookFor('Goto Dengo', 40), hat: null }, 0.62); this.diver.play('swim'); this.diver.pitch = 1.4; this.diver.setRim(0xc0e0ff, 3); this.diver.keyK = 3; this.diver.root.visible = true; this.at = new THREE.Vector3(...this.xy(m.pos), FRONT - 0.35); }
    else if (m.budget !== undefined && m.mode !== 'melt') for (let i = 0; i < 2; i++) this.crew.push({ a: man(i ? { ...extraLook('jsoldier', 3, 40), hat: null } : lookFor('Goto Dengo', 40)), i: -1 });
    if (m.mode === 'melt') w.fx.weather('motes', 0.5);
    await settled();
    this.ui(); this.frameCam(true); this.sync();
  }
  xy(i) { return [(i % this.m.W) - this.m.W / 2 + 0.5, this.m.H / 2 - ((i / this.m.W) | 0) - 0.5]; }
  frameCam(cut) {
    // fit the section into the gap between the header and the controls
    const a = this.w.cam.aspect, t = Math.tan((a < 1 ? 68 : 55) * Math.PI / 360), H = this.w.H || 720;
    const head = this.root.previousElementSibling, W = this.w.W || 1280, side = H <= 520 && a >= 1, m = this.m;
    const top = side ? 0 : head?.offsetHeight || 110, bot = side ? 0 : (this.root.offsetHeight || 90) + (this.root.nextElementSibling?.offsetHeight || 64);
    if (!side && bot !== this.bot) { this.bot = bot; document.getElementById('hud')?.style.setProperty('--both', bot + 'px'); }
    const left = side ? head?.offsetWidth || 0 : 0, right = side ? this.root.offsetWidth : 0;
    const gap = Math.max(0.3, (H - top - bot) / H), span = Math.max(0.3, (W - left - right) / W);
    const d = Math.max((m.H / 2 + 0.9) / (t * gap), (m.W / 2 + 0.5) / (t * a * span)) + 0.8, cy = (top - bot) / H * t * d, cx = -(left - right) / W * t * a * d;
    if (cut) this.w.cut = true;
    const s = Math.sin(this.w.time * 0.2) * 0.6 * this.w.motion;
    this.w.place(new THREE.Vector3(cx + s, cy + 0.6 + d * T.cutTiltK, d), new THREE.Vector3(cx, cy, 0), 0.016); this.w.R.focus.set(0, 0, 0);
  }
  ui() {
    const m = this.m; this.info = h('div.tinfo'); this.tools = h('div.row.wrap.tools');
    if (m.mode === 'survey') this.tools.append(btn('Probe', () => m.act('tool', 'probe'), '', { 'data-t': 'probe' }), btn('Site the vault', () => m.act('tool', 'site'), '', { 'data-t': 'site' }));
    if (m.mode === 'escape') this.tools.append(btn('Swim on ▶', () => m.act('swim', 'go'), 'primary'), this.restB = btn('Breathe in pocket', () => m.act('swim', 'rest')));
    if (m.mode === 'dam') this.tools.append(...m.cols.map((c, k) => btn(String(k + 1), () => m.act('drop', k), 'sm', { 'aria-label': `Drop boulder in column ${k + 1}` })));
    const soil = ['#a86a3a', 'Soil 1'], rock = ['#8a8a8a', 'Rock 2'], hard = ['#262a36', 'Hard rock 4'], water = ['#2a6ad0', 'Water −5'], goal = ['#40c0ff', '◆ Target'];
    const legend = { dig: [soil, rock, hard, water, ['#e0a020', 'Vault']], traps: [soil, rock, hard, water, goal], secret: [soil, rock, hard, ['#b02a20', 'Official workings'], goal], melt: [soil, rock, hard, water, ['#e0a020', 'Vault'], ['#40c0ff', '◆ Outflow']],
      survey: [['#ffc040', '◆ Candidate site'], ['#8a8a8a', 'Sound rock'], ['#2a6ad0', 'Water'], ['#262a36', 'Fault']], dam: [['#8a8a70', 'No column may stand more than two above its neighbour']], escape: [['#40c0ff', '◆ Air pocket']] }[m.mode];
    this.meter = h('i'); this.root.className = 'desk-tunnel';
    this.root.replaceChildren(this.info, ...(m.mode === 'escape' ? [h('div.bar.good', this.meter)] : []), this.tools, h('div.legend', legend.map(([c, l]) => h('span', { style: `--c:${c}` }, l))));
  }
  sync() {
    const m = this.m, C = this.C, list = []; this.rev = m.rev; C.sync();
    const put = (i, c, k, s = 1) => list.push([...this.xy(i), ...c, k, s]);
    for (let i = 0; i < m.g.length; i++) {
      const v = m.g[i];
      if (v === CELL.GOAL && !(m.mode === 'escape' && m.pos === i)) put(i, m.reached.has(i) ? [0.3, 2, 0.5] : [0.3, 1.4, 3], 1, m.mode === 'escape' ? 0.8 : m.reached.has(i) ? 0.7 : 1.1);
      if (m.sites?.includes(i) && !m.over) put(i, m.mark === i ? [0.3, 3, 0.5] : [3, 2, 0.4], 2, 1.3);
      if (m.budget !== undefined && !m.over && m.canDig(i)) put(i, m.mark === i ? [0.2, 3, 0.4] : v === CELL.WATER ? [2.2, 0.3, 0.2] : [1.5, 1.15, 0.55], m.mark === i ? 3 : 0);
      if (i === this.cur) put(i, [3, 3, 3], 3, 1.12);
    }
    C.mark(list);
    // the nearest lamps also light whoever stands in the workings
    const S = C.S, spots = [];
    if (this.diver) spots.push({ x: this.at.x, y: this.at.y + 0.3, c: 0xd0e8ff, p: 10 });
    for (const q of this.crew) if (q.i >= 0) spots.push({ x: S.cx(q.i), y: S.cy(q.i) + 0.3, c: 0xffc080, p: 3 });
    const gold = S.kind.findIndex(k => k === K.GOLD), room = S.kind.findIndex(k => k === K.ROOM);
    if (gold >= 0) { const all = [...S.kind.keys()].filter(i => S.kind[i] === K.GOLD); for (let j = 0; j < 3; j++) { const i = all[Math.floor(all.length * (j + 0.5) / 3)]; spots.push({ x: S.cx(i), y: S.cy(i), c: 0xff8020, p: 4 }); } }
    else if (room >= 0) spots.push({ x: S.cx(room) + 1, y: S.cy(room), c: 0xffc070, p: 2.5 });
    this.lamps.forEach((l, j) => { const s = spots[j]; if (s) Object.assign(l, { x: s.x, y: s.y, color: s.c, power: s.p }); else l.power = 0; });
    this.placeCrew();
    this.readout();
  }
  // a digger stands at the newest face, another further back
  placeCrew() {
    const S = this.C.S, W = this.m.W; if (!this.crew.length) return;
    const stand = i => i >= 0 && worked(S.kind[i]) && S.kind[i] !== K.PLAN && S.kind[i] !== K.ROOM && !S.kind[i + W];
    const free = [...S.kind.keys()].filter(stand);
    this.crew.forEach((q, j) => {
      let i = j === 0 ? (stand(this.last) ? this.last : free.find(f => f !== this.crew[1]?.i) ?? -1) : stand(q.i) && q.i !== this.crew[0].i ? q.i : free.find(f => Math.abs(f - this.crew[0].i) > 2) ?? -1;
      if (j === 0 && i < 0 && this.last >= 0) i = this.m.nb(this.last).find(stand) ?? -1;
      q.i = i; q.a.root.visible = i >= 0; if (i < 0) return;
      const dir = S.kind[i + 1] && !S.kind[i - 1] ? -1 : 1;
      q.a.place(S.cx(i) - dir * 0.05, S.cy(i) - HALF + 0.0, 0.5, dir * 1.25);
      if (j === 0) { if (q.a.state !== 'use') q.a.play('use'); }
    });
  }
  readout() {
    const m = this.m;
    const s = { survey: `Probes left: ${m.probes}`, dam: `Boulders left: ${m.stones} · Height ${Math.min(...(m.hgt || [0]))} / ${m.need}`, escape: `Breath ${Math.round(m.air * 100)}%${m.rest ? ' · resting' : [...(m.pockets?.values() || [])].includes(m.k) ? ' · air pocket here!' : ''}` }[m.mode]
      ?? `Labour left: ${Math.max(0, m.budget)} / ${m.total}` + (m.mode === 'melt' ? ` · Bores ${m.stage ? 3 : m.linked().length} / 3` : m.goals.length ? ` · ${m.reached.size} / ${m.goals.length}` : '');
    text(this.info, s);
    if (m.mode === 'escape') { this.meter.style.width = m.air * 100 + '%'; this.restB.disabled = ![...m.pockets.values()].includes(m.k); text(this.restB, m.rest ? 'Leave pocket' : 'Breathe in pocket'); }
    for (const b of this.tools.children) if (b.dataset.t) b.classList.toggle('on', b.dataset.t === m.tool);
  }
  turf(x, y, M, col) { const im = this.layers.grass, n = im.count++; M.makeScale(1.03, 0.18, 1.04).setPosition(x, y + 0.45, 0.02); im.setMatrixAt(n, M); im.setColorAt(n, col.setRGB(0.2, 0.42, 0.1)); }
  pick(px, py) {
    const r = new THREE.Raycaster(); r.setFromCamera(new THREE.Vector2(px / this.w.W * 2 - 1, -(py / this.w.H) * 2 + 1), this.w.cam);
    const p = r.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), -0.8), new THREE.Vector3()); if (!p) return -1;
    const x = Math.floor(p.x + this.m.W / 2), y = Math.floor(this.m.H / 2 - p.y); return this.m.at(x, y) < 0 ? -1 : y * this.m.W + x;
  }
  tap(px, py) { const i = this.pick(px, py); if (i < 0) return; if (this.m.mode === 'escape') this.m.act(this.m.pockets.has(i) ? 'tap' : 'swim', this.m.pockets.has(i) ? i : 'go'); else this.m.act('tap', i); }
  key(e) {
    const m = this.m, c = e.code;
    if (m.mode === 'escape') { if (['Space', 'ArrowRight', 'ArrowLeft', 'KeyD', 'KeyW', 'Enter'].includes(c)) return m.act('swim', 'go'), true; if (['ArrowUp', 'KeyE', 'KeyR'].includes(c)) return m.act('swim', 'rest'), true; return false; }
    if (m.mode === 'dam') { const d = /^Digit([1-6])$/.exec(c); if (d) return m.act('drop', d[1] - 1), true; }
    if (m.mode === 'survey' && c === 'KeyT') return m.act('tool', m.tool === 'probe' ? 'site' : 'probe'), true;
    const d = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1, ArrowUp: -m.W, KeyW: -m.W, ArrowDown: m.W, KeyS: m.W }[c];
    if (d) { if (this.cur < 0) this.cur = m.sites?.[0] ?? [...m.g.keys()].find(i => m.budget !== undefined && m.canDig(i)) ?? (m.mode === 'dam' ? m.I(7, 6) : 0); else if (m.g[this.cur + d] !== undefined) this.cur += d; this.sync(); return true; }
    if ((c === 'Enter' || c === 'Space') && this.cur >= 0) return m.act('tap', this.cur), true;
    return false;
  }
  event(e) {
    const fx = this.w.fx;
    if (e.type === 'flood' && e.i === undefined && this.m.mode === 'dam') { for (let k = 0; k < 6; k++) fx.burst(-2.5 + k, this.C.floor + this.m.hgt[k] + 0.5, 0.8, 8, { k: PK.smoke, speed: 2, vz: 2, s: 0.4, s1: 1.4, life: 1.2, c: [0.8, 0.85, 0.9], a: 0.4 }); this.w.kick(0.3); }
    if (e.i === undefined) return; const [x, y] = this.xy(e.i);
    if (e.type === 'dig') {
      this.last = e.i; if (this.m.mode === 'dam') return;
      this.w.dust(x, y, FRONT + 0.2, 8, [0.4, 0.33, 0.26]); this.w.sparks(x, y, FRONT + 0.2, [4, 2.4, 1], e.hard ? 14 : 4);
      fx.burst(x, y, FRONT + 0.1, 14, { k: PK.flake, speed: 3, vz: 1.5, s: 0.06, s1: 0.05, life: 1.1, c: e.hard ? [0.08, 0.08, 0.1] : [0.3, 0.22, 0.15], g: 12, spin: 8, hold: 0.8 });
      fx.flash(x, y, 1.8, 6, 0.25, 0xffb070, 5); this.w.kick(0.12);
    }
    if (e.type === 'flood') { fx.burst(x, y, 1, 30, { speed: 4, s: 0.08, life: 0.8, c: [0.5, 1.2, 2], g: 8 }); fx.burst(x, y, 1, 8, { k: PK.smoke, speed: 2, s: 0.3, s1: 1, life: 1, c: [0.6, 0.75, 0.9], a: 0.4 }); }
    if (e.type === 'good' || e.type === 'ping') this.w.glint(x, y + 0.3, 1.2, [1, 3, 2]);
    if (e.type === 'ping') fx.spawn({ k: PK.ring, add: true, x, y, z: 1.1, s: 0.3, s1: 2.4, life: 0.8, c: [0.6, 1.4, 1.2], hold: 0, ease: true });
    if (e.type === 'swim') fx.burst(x, y, 0.9, 8, { k: PK.ring, add: true, speed: 0.8, vy: 1, s: 0.05, s1: 0.09, life: 1, c: [0.6, 0.9, 1] });
  }
  frame(dt) {
    const m = this.m; if (this.rev !== m.rev) this.sync(); this.frameCam();
    this.C.tick(dt, p => { this.w.dust(p.x, p.y - 0.4, 1, 6); this.w.kick(0.15); });
    if (this.diver) {
      const [x, y] = this.xy(m.pos), a = this.diver, k = 1 - Math.exp(-(dt || 0.016) * 7), nx = m.path[m.k + 1];
      const vx = x - this.at.x, vy = y - this.at.y; this.at.x += vx * k; this.at.y += vy * k;
      let dx = vx, dy = vy; if (Math.hypot(dx, dy) < 0.05 && nx !== undefined) { const [tx, ty] = this.xy(nx); dx = tx - x; dy = ty - y; }
      if (Math.abs(dx) > 0.05) a.yaw = dx < 0 ? -Math.PI / 2 + 0.35 : Math.PI / 2 - 0.35; else if (!a.turned) a.yaw = -Math.PI / 2 + 0.35; a.turned = true;
      a.still = m.rest; a.pitch = m.rest ? 0.1 : clamp(Math.atan2(Math.abs(dx) + 0.15, dy), 0.3, 1.6); a.speed = 3;
      a.place(this.at.x, this.at.y - 0.62 * 0.95, this.at.z);
      this.C.halo(this.at.x, this.at.y, [0.25, 0.4, 0.5]); Object.assign(this.lamps[0], { x: this.at.x - 0.3, y: this.at.y + 0.4, z: 1.8 });
      this.bub = (this.bub || 0) - dt; if (this.bub <= 0 && !m.rest) { this.bub = 0.25; this.w.fx.spawn({ k: PK.ring, add: true, x: this.at.x - 0.3, y: this.at.y + 0.1, z: 0.9, vy: 0.7, vx: 0.1, s: 0.03, s1: 0.06, life: 0.9, c: [0.5, 0.8, 1] }); }
    }
    if (m.mode === 'melt' && m.over && m.status === 'won') {
      this.emb = (this.emb || 0) - dt;
      if (this.emb <= 0) { this.emb = 0.05; const S = this.C.S, i = (this.w.fx.r() * S.kind.length) | 0; if (S.kind[i] === K.GOLD) this.w.fx.burst(S.cx(i), S.cy(i), 1, 3, { k: PK.spark, speed: 3, up: 0.5, s: 0.03, life: 0.9, c: [10, 4, 0.8], g: 3 }); }
    }
  }
  destroy() { this.root.replaceChildren(); this.root.className = ''; this.w.clearDyn(); this.C?.dispose(); this.w.fx.clear(); this.w.R.setLamps([]); }
}
