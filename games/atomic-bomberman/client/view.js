// Canvas renderer and effects for one arena.
import { T, V, FEEL } from '../core/tuning.js';
import { W, H, N, DX, DY, ARENAS, SPIRAL, EMPTY, SOLID, BRICK, BURNING, WALL, ARROW, BELT, WARP, TRAMP, rng } from '../core/arenas.js';
import { cx, cy, cellOf, ITEMS, itemName, isCurse, ALIVE, DYING, GHOST, OUT, REST, SLIDE, FLY, HELD,
  TRIGGER, JELLY, ghostTarget, blastCells, extraAt } from '../core/sim.js';
import { ATLAS } from './atlas.js';
import { art, COLORS, ITEM_INFO, bomberSheet, drawFrame, drawProp, drawTile, loadBg, canvas, rrect, shade } from './art.js';
import { fx, initFx, tintGlow, flamePiece, FLAME_FRAMES } from './fx.js';

const K = 0.8, MX = 5, MY = 4;
const DIRC = ['u', 'r', 'd', 'l'];
const THEME_FX = {
  meadow: { debris: ['#c85a3a', '#e07a50', '#8a3a28'], amb: 'pollen', bg: '#3d7f2c' },
  temple: { debris: ['#c07a48', '#e0b070', '#8a4e30'], amb: 'sand', bg: '#c89858' },
  foundry: { debris: ['#b07a44', '#7a5030', '#d0602a'], amb: 'ember', bg: '#2a2a2e' },
  mine: { debris: ['#a07a58', '#7a5a40', '#ffc030'], amb: 'mote', bg: '#2a2430' },
  jungle: { debris: ['#d8c070', '#a08040', '#5a9a30'], amb: 'firefly', bg: '#1f4a24' },
  rink: { debris: ['#e8485a', '#ffd040', '#ffffff'], amb: 'snow', bg: '#b8c8dc' },
  manor: { debris: ['#b06a3a', '#f08a2a', '#5a2e1c'], amb: 'wisp', bg: '#1e2a2a' },
  reactor: { debris: ['#d89a28', '#3a3a40', '#40ff90'], amb: 'spark', bg: '#1a2026' },
};
const WARP_COL = ['#40e0ff', '#ff60e0', '#ffe040'];
const easeOut = t => 1 - (1 - t) ** 3;
const backOut = t => { const c = 1.9; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function createView(cv, prefs) {
  const ctx = cv.getContext('2d', { alpha: false });
  initFx();
  const view = {
    cv, ctx, w: 0, h: 0, dpr: 1, cell: 48, ox: 0, oy: 0, rect: null,
    time: 0, trauma: 0, parts: [], pops: [], rings: [], anim: [], banner: null, cam: null,
    g: null, scorch: null, rand: rng(7), amb: [], itemBorn: new Map(), wallBorn: new Map(), goldCells: new Set(),
    me: [], quality: 1, showTags: true, flashes: [], springs: new Map(),
  };
  const R = () => view.rand();

  view.resize = (rect) => {
    const w = cv.clientWidth || innerWidth, h = cv.clientHeight || innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, V.maxPixelRatio, Math.max(1, Math.sqrt(3.2e6 / (w * h)))) * view.quality;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    view.w = w; view.h = h; view.dpr = dpr;
    if (rect) view.rect = rect;
    const r = view.rect ?? { x: 0, y: 0, w, h };
    // Leave room for the rim where ghosts float.
    const padX = r.padX ?? 0.9, padT = r.padT ?? 1.25, padB = r.padB ?? 0.95;
    const cell = Math.max(8, Math.min(r.w / (W + padX * 2), r.h / (H * K + padT + padB)));
    view.cell = cell;
    view.ox = r.x + (r.w - W * cell) / 2 + cell / 2;
    view.oy = r.y + (r.h - (H * K + padT + padB) * cell) / 2 + (padT + K / 2) * cell;
  };
  const X = x => view.ox + x * view.cell;
  const Y = (y, z = 0) => view.oy + (y * K - z) * view.cell;

  view.reset = (g, seed = 7) => {
    view.g = g; view.parts = []; view.pops = []; view.rings = []; view.flashes = []; view.trauma = 0;
    view.rand = rng(seed); view.itemBorn.clear(); view.wallBorn.clear(); view.goldCells.clear(); view.springs.clear();
    view.anim = g.players.map(() => ({ sq: 0, sv: 0, walk: 0, idle: 0, lx: 0, ly: 0, flash: 0, lean: 0, fidget: 0 }));
    view.theme = ARENAS[g.arena].id;
    view.tfx = THEME_FX[view.theme];
    loadBg(view.theme);
    view.scorch = canvas(W * 24, H * 24); view.scorched = false;
    view.sctx = view.scorch.getContext('2d');
    view.variant = Uint8Array.from({ length: N }, (_, i) => ((i * 2654435761) >>> 7) % 10);
    view.amb = Array.from({ length: 24 }, () => ({ x: R() * (W + 8) - 4.5, y: R() * (H + 6) - 3.5, p: R() * 6.28, s: 0.5 + R() }));
    view.seenItems = new Uint8Array(N);
    view.banner = null;
  };

  // ---------- particles ----------
  function part(o) {
    if (!FEEL.particles) return;
    if (view.parts.length >= V.maxParticles * view.quality) view.parts.shift();
    view.parts.push({ x: 0, y: 0, z: 0.3, vx: 0, vy: 0, vz: 0, g: 0, drag: 0, life: 0.5, t: 0, size: 0.2, grow: 0, kind: 'dot', col: '#fff', rot: 0, vr: 0, add: false, ...o });
  }
  view.part = part;
  function burst(x, y, n, o = {}) {
    n = Math.ceil(n * (prefs.reduced ? 0.4 : 1) * view.quality);
    for (let i = 0; i < n; i++) {
      const a = o.dir !== undefined ? o.dir + (R() - 0.5) * (o.spread ?? 1) : R() * 6.283;
      const sp = (o.speed ?? 3) * (0.4 + R() * 0.8);
      part({ x, y, z: o.z ?? 0.3, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: (o.up ?? 2) * (0.5 + R()), g: o.g ?? 9, drag: o.drag ?? 2,
        life: (o.life ?? 0.5) * (0.6 + R() * 0.7), size: (o.size ?? 0.12) * (0.6 + R() * 0.8), grow: o.grow ?? 0, kind: o.kind ?? 'dot',
        col: Array.isArray(o.col) ? o.col[i % o.col.length] : o.col ?? '#fff', add: !!o.add, rot: R() * 6, vr: (R() - 0.5) * 20, bounce: o.bounce, t: -(o.delay ?? 0) });
    }
  }
  const pop = (x, y, text, col = '#fff', size = 1) => {
    // Stack popups that land on the same spot.
    let lift = 0;
    for (const p of view.pops) if (Math.abs(p.x - x) < 1.5 && Math.abs(p.y - y) < 1 && p.t < 0.5) lift += 0.45;
    view.pops.push({ x, y, text, col, size, t: 0, lift });
    if (view.pops.length > 14) view.pops.shift();
  };
  view.pop = pop;
  const shake = a => { if (FEEL.shake) view.trauma = Math.min(1, view.trauma + a); };
  const kick = (i, a) => { const s = view.anim[i]; if (s && FEEL.squash) s.sv -= a * 12; };
  const colorOf = p => COLORS[teamColor(view.g, p)];

  view.showBanner = (text, sub = '', col = '#ffd23a', dur = V.bannerSec, style = 'slam') => { view.banner = { text, sub, col, dur, t: 0, style }; };

  // ---------- events ----------
  view.event = (e) => {
    const g = view.g; if (!g) return;
    const [type, a, b, c, d] = e;
    const P = g.players;
    switch (type) {
      case 'drop': kick(a, 0.5); view.springs.set('b' + b, view.time); burst(cx(b), cy(b), 4, { kind: 'puff', speed: 1.2, up: 0.3, g: 0, z: 0.05, size: 0.25, grow: 0.4, life: 0.3 }); break;
      case 'boom': {
        const x = cx(a), y = cy(a), gold = !!(d & 2), chain = d >> 2;
        shake(V.traumaPerBlast * (gold ? 2.2 : 1) * (chain > 3 ? 0.6 : 1));
        view.rings.push({ x, y, t: 0, life: 0.35, r: gold ? 2.2 : 1.2, col: gold ? '#fff0a0' : '#ffcf70' });
        view.flashes.push({ x, y, t: 0, life: 0.4, r: gold ? 4 : 2.6 });
        burst(x, y, gold ? 22 : 12, { kind: 'spark', col: ['#fff2a0', '#ffb030', '#ff7020'], speed: 6, up: 3, g: 6, life: 0.45, size: 0.06, add: true });
        burst(x, y, 3, { kind: 'smoke', speed: 1, up: 1.2, g: -0.5, life: 0.9, size: 0.6, grow: 0.9, drag: 2, delay: 0.3 });
        const mark = (mx, my) => {
          if (gold) view.goldCells.add(cellOf(mx, my)); else view.goldCells.delete(cellOf(mx, my));
          if (FEEL.scorch) { view.scorched = true; view.sctx.globalAlpha = 0.35; view.sctx.drawImage(fx.scorch, mx * 24 - 2, my * 24 - 2, 28, 28); }
        };
        mark(x, y);
        for (let k = 0; k < 4; k++) {
          const n = (b >> (k * 4)) & 15;
          for (let i = 1; i <= n; i++) {
            mark(x + DX[k] * i, y + DY[k] * i);
            if (i % 2 === 0 || i === n) burst(x + DX[k] * i, y + DY[k] * i, 1, { kind: 'spark', col: '#ffc040', speed: 2, up: 3, g: 4, life: 0.5, size: 0.05, add: true });
          }
          if (n) burst(x + DX[k] * n, y + DY[k] * n, 1, { kind: 'smoke', speed: 0.6, up: 1, g: -0.4, life: 0.8, size: 0.5, grow: 0.7, delay: 0.3 });
        }
        break;
      }
      case 'brick':
        burst(cx(a), cy(a), 9, { kind: 'chunk', col: view.tfx.debris, speed: 3.2, up: 4.5, g: 16, life: 0.8, size: 0.16, z: 0.4, bounce: true, drag: 1 });
        burst(cx(a), cy(a), 2, { kind: 'smoke', speed: 0.8, up: 1, g: -0.3, life: 0.7, size: 0.6, grow: 0.6, delay: 0.25 });
        break;
      case 'burnitem': burst(cx(a), cy(a), 8, { kind: 'spark', col: ['#ffffff', '#ffd060'], speed: 3, up: 3, life: 0.4, add: true }); break;
      case 'pick': {
        const p = P[a], k = itemName(b); if (!p || !k) break;
        const bad = isCurse(b);
        kick(a, -0.6);
        view.rings.push({ x: cx(c), y: cy(c), t: 0, life: 0.3, r: 0.9, col: bad ? '#b070ff' : '#ffffff' });
        burst(p.x, p.y, bad ? 10 : 10, { kind: bad ? 'puff' : 'star', col: bad ? '#90e040' : ['#ffffff', '#ffe060', ITEM_INFO[k].bg], speed: 2.5, up: 3, g: 5, life: 0.55, size: bad ? 0.3 : 0.16, z: 0.6 });
        if (!bad && (view.me.includes(a) || ['gold', 'trigger', 'punch', 'glove', 'line', 'kick', 'jelly'].includes(k) || d))
          pop(p.x, p.y, (d ? '? ' : '') + ITEM_INFO[k].name, k === 'gold' ? '#ffe040' : '#ffffff', view.me.includes(a) ? 1 : 0.8);
        break;
      }
      case 'appear': view.itemBorn.set(a, view.time); burst(cx(a), cy(a), 5, { kind: 'star', col: '#fff', speed: 1.5, up: 2, life: 0.4, size: 0.12 }); break;
      case 'kick': kick(a, 0.4); burst(cx(b), cy(b), 6, { kind: 'star', col: '#fff', speed: 3, dir: Math.atan2(DY[c], DX[c]), spread: 1.6, up: 1, g: 2, life: 0.25, size: 0.14 }); break;
      case 'punch': kick(a, 0.5); { const p = P[a]; burst(p.x + DX[b] * 0.7, p.y + DY[b] * 0.7, 10, { kind: 'star', col: ['#fff', '#ffd040'], speed: 4, up: 2, g: 3, life: 0.3, size: 0.18 }); pop(p.x + DX[b], p.y + DY[b], 'POW!', '#ff6040', 1.1); } shake(0.1); break;
      case 'throw': case 'haunt': kick(a, 0.5); break;
      case 'grab': kick(a, -0.4); break;
      case 'land': case 'thud': view.springs.set('b' + a, view.time); burst(cx(a), cy(a), 4, { kind: 'puff', speed: 1.4, up: 0.2, g: 0, z: 0.05, size: 0.25, grow: 0.4, life: 0.3 }); break;
      case 'line': kick(a, 0.6); for (let i = 1; i <= d; i++) view.springs.set('b' + (b + (DX[c] + DY[c] * W) * i), view.time + i * 0.03); break;
      case 'bonk': { const p = P[a]; kick(a, 1.2); pop(p.x, p.y, 'BONK!', '#ffe040', 1.2); burst(p.x, p.y, 8, { kind: 'star', col: '#ffe040', speed: 2.5, up: 2, z: 1.2, life: 0.5, size: 0.16 }); break; }
      case 'die': {
        const p = P[a]; if (!p) break;
        shake(V.traumaPerKill * (view.me.includes(a) ? 1.3 : 0.6));
        const s = view.anim[a]; if (s) { s.flash = 0.12; s.dx = p.x; s.dy = p.y; s.seed = R(); }
        burst(p.x, p.y, 10, { kind: 'star', col: [colorOf(p).ui, '#ffffff', '#ffd040'], speed: 4, up: 3, g: 6, life: 0.5, size: 0.16, z: 0.6 });
        if (d >= 2 && P[b]) {
          view.pops = view.pops.filter(o => o.tag !== 'multi' + b);
          pop(P[b].x, P[b].y, d === 2 ? 'DOUBLE!' : d === 3 ? 'TRIPLE!' : `${d}× MAYHEM!`, '#ff8040', 1.4);
          view.pops[view.pops.length - 1].tag = 'multi' + b;
        }
        break;
      }
      case 'wall':
        view.wallBorn.set(a, view.time); shake(V.traumaPerWall);
        burst(cx(a), cy(a), 5, { kind: 'puff', speed: 2, up: 0.3, g: 0, z: 0.05, size: 0.35, grow: 0.5, life: 0.4 });
        break;
      case 'regrow': view.wallBorn.set(a, view.time); burst(cx(a), cy(a), 8, { kind: 'dot', col: '#b080ff', speed: 1, up: 2, g: -1, life: 0.7, add: true }); break;
      case 'warp': burst(cx(b), cy(b), 14, { kind: 'dot', col: WARP_COL[g.extraArg[b] % 3], speed: 1.5, up: 3, g: 0, life: 0.5, add: true, size: 0.14 }); break;
      case 'arrive': burst(cx(b), cy(b), 14, { kind: 'dot', col: WARP_COL[g.extraArg[b] % 3], speed: 3, up: 2, g: 2, life: 0.4, add: true, size: 0.14 }); kick(a, -0.8); break;
      case 'spring': view.springs.set('t' + b, view.time); kick(a, -1); break;
      case 'touchdown': kick(a, 1); burst(cx(b), cy(b), 6, { kind: 'puff', speed: 1.8, up: 0.2, g: 0, z: 0.05, size: 0.3, grow: 0.4, life: 0.35 }); break;
      case 'revive': { const p = P[a]; view.rings.push({ x: cx(b), y: cy(b), t: 0, life: 0.6, r: 2.5, col: '#a0f0ff' }); burst(cx(b), cy(b), 24, { kind: 'star', col: ['#a0f0ff', '#ffffff', colorOf(p).ui], speed: 4, up: 4, g: 4, life: 0.8, size: 0.18 }); pop(cx(b), cy(b), 'REVIVED!', '#a0f0ff', 1.3); break; }
      case 'swap': for (const i of [a, b]) { const p = P[i]; if (p) burst(p.x, p.y, 14, { kind: 'star', col: '#e080ff', speed: 3, up: 3, life: 0.5, size: 0.16 }); } break;
      case 'ghost': { const p = P[a]; if (p) burst(p.x, p.y, 8, { kind: 'puff', speed: 1.5, up: 1, g: 0, life: 0.5, size: 0.35, grow: 0.4 }); break; }
    }
  };

  // ---------- per-frame update ----------
  view.update = (dt) => {
    view.time += dt;
    view.trauma = Math.max(0, view.trauma - V.traumaDecayPerSec * dt);
    for (const p of view.parts) {
      p.t += dt;
      if (p.t < 0) continue;
      const dr = Math.exp(-p.drag * dt);
      p.vx *= dr; p.vy *= dr; p.vz -= p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.vr * dt;
      if (p.z < 0) { if (p.bounce && p.vz < -1.5) { p.z = 0; p.vz *= -0.4; p.vx *= 0.6; p.vy *= 0.6; } else { p.z = 0; p.vz = 0; p.vx *= 0.8; p.vy *= 0.8; p.vr = 0; } }
    }
    view.parts = view.parts.filter(p => p.t < p.life);
    for (const l of [view.pops, view.rings, view.flashes]) for (const o of l) o.t += dt;
    view.pops = view.pops.filter(p => p.t < V.popupSec);
    view.rings = view.rings.filter(p => p.t < p.life);
    view.flashes = view.flashes.filter(p => p.t < p.life);
    if (view.banner && (view.banner.t += dt) > view.banner.dur) view.banner = null;
    const g = view.g;
    if (!g) return;
    g.players.forEach((p, i) => {
      const s = view.anim[i] ?? (view.anim[i] = { sq: 0, sv: 0, walk: 0, idle: 0, lx: p.x, ly: p.y, flash: 0, lean: 0, fidget: 0 });
      const acc = -V.springStiffness * s.sq - V.springDamping * s.sv;
      s.sv += acc * Math.min(dt, 0.033); s.sq = clamp(s.sq + s.sv * Math.min(dt, 0.033), -0.4, 0.4);
      const moved = Math.min(0.5, Math.hypot(p.x - s.lx, p.y - s.ly));
      s.walk += moved * 2.6 + (p.moving && moved < 0.001 ? dt * 8 : 0);
      const vx = dt > 0 ? (p.x - s.lx) / dt : 0;
      s.lean += (clamp(vx, -8, 8) * 0.012 - s.lean) * (1 - Math.exp(-14 * dt));
      if (p.moving) { s.idle = 0; if (p.skates >= 2 && R() < dt * 14) part({ x: p.x, y: p.y, z: 0.05, kind: 'puff', size: 0.18, grow: 0.3, life: 0.3 }); }
      else s.idle += dt;
      if (g.theme.ice && p.moving && R() < dt * 10) part({ x: p.x, y: p.y, z: 0.02, vx: (R() - .5), vy: (R() - .5), vz: 1, g: 5, kind: 'dot', col: '#ffffff', size: 0.06, life: 0.3 });
      if (p.sick && p.state === ALIVE && R() < dt * 6) part({ x: p.x + (R() - .5) * 0.5, y: p.y, z: 0.8, vz: 0.8, kind: 'dot', col: '#a0f040', size: 0.09, life: 0.7 });
      if ((p.gold || p.r.bonus && g.t < 6) && p.state === ALIVE && R() < dt * 8) part({ x: p.x + (R() - .5) * 0.7, y: p.y, z: 0.3 + R(), vz: 0.5, kind: 'star', col: '#ffe060', size: 0.1, life: 0.5 });
      s.lx = p.x; s.ly = p.y; s.flash -= dt;
      if (p.state === DYING) deathFx(p, s, dt);
    });
    for (const b of g.bombs) {
      if (b.mode <= SLIDE && b.kind !== TRIGGER && R() < dt * 10) part({ x: b.x + 0.28, y: b.y, z: 0.95, vx: (R() - .5) * 1.5, vy: (R() - .5), vz: 1 + R(), g: 5, kind: 'spark', col: '#ffd060', size: 0.06, life: 0.25, add: true });
      if (b.mode === SLIDE && R() < dt * 25) part({ x: b.x, y: b.y, z: 0.05, kind: 'puff', size: 0.2, grow: 0.3, life: 0.3 });
    }
    for (let c = 0; c < N; c++) {
      const it = g.items[c];
      if (it && !view.seenItems[c] && !view.itemBorn.has(c)) view.itemBorn.set(c, view.time);
      if (!it && view.seenItems[c]) view.itemBorn.delete(c);
      view.seenItems[c] = it;
    }
  };

  function deathFx(p, s, dt) {
    const t = p.deadT, once = (k, at) => { if (t >= at && !(s[k] === p.deathStyle + ':' + g_round())) { s[k] = p.deathStyle + ':' + g_round(); return true; } return false; };
    const col = colorOf(p).hex;
    switch (p.deathStyle) {
      case 0: if (t > 0.5 && t < 1.3 && R() < dt * 20) part({ x: p.x + (R() - .5) * .4, y: p.y, z: 0.6, vz: 1, kind: 'smoke', size: 0.3, grow: 0.5, life: 0.7 });
        if (once('k1', 1.0)) burst(p.x, p.y, 16, { kind: 'chunk', col: ['#333', '#555', '#222'], speed: 1.5, up: 1.5, z: 0.5, life: 0.7 }); break;
      case 1: if (t > 0.25 && t < 1.2) part({ x: p.x, y: p.y, z: launchZ(t), kind: 'smoke', size: 0.35, grow: 0.5, life: 0.5 });
        if (once('k1', 1.25)) burst(p.x, p.y, 10, { kind: 'star', col: '#fff', speed: 3, up: 0, g: 0, z: 9, life: 0.5, size: 0.4 }); break;
      case 2: if (once('k1', 0.75)) { burst(p.x, p.y, 26, { kind: 'chunk', col: [col, '#fff', col], speed: 6, up: 5, g: 14, z: 0.8, life: 1, size: 0.18, bounce: true }); view.rings.push({ x: p.x, y: p.y, t: 0, life: 0.3, r: 1.8, col: '#fff' }); pop(p.x, p.y, 'POP!', '#ff80c0', 1.3); } break;
      case 4: if (t < 1.2 && R() < dt * 12) part({ x: p.x + (R() - .5) * .8, y: p.y, z: 0.1, vz: 0.6, kind: 'dot', col, size: 0.12, life: 0.5 }); break;
      case 5: if (t < 1 && R() < dt * 30) burst(p.x, p.y, 1, { kind: 'spark', col: ['#a0e0ff', '#fff'], speed: 5, up: 2, g: 0, z: 0.7, life: 0.2, add: true }); break;
      case 7: if (once('k1', 0.6)) burst(p.x, p.y, 28, { kind: 'shard', col: ['#bfeaff', '#ffffff', '#80c8ff'], speed: 5, up: 5, g: 15, z: 0.7, life: 0.9, size: 0.16, bounce: true }); break;
      case 3: if (R() < dt * 10) part({ x: p.x + (R() - .5) * .6, y: p.y, z: 0.5 + t, vz: -0.3, kind: 'star', col: '#fff6b0', size: 0.1, life: 0.6 }); break;
    }
  }
  const g_round = () => view.g.round + '/' + (view.g.seed ?? 0);
  const launchZ = t => (t < 0.25 ? 0 : ((t - 0.25) ** 2) * 14);

  // ---------- drawing ----------
  function shadow(x, y, r, a = 1) {
    const s = r * view.cell;
    ctx.globalAlpha = a;
    ctx.drawImage(fx.shadow, X(x) - s, Y(y) - s * 0.55 + view.cell * 0.12, s * 2, s * 1.1);
    ctx.globalAlpha = 1;
  }

  function drawExtras(g) {
    const c = view.cell, t = view.time;
    for (let i = 0; i < N; i++) {
      const e = extraAt(g, i);
      if (!e || g.tiles[i] !== EMPTY && e !== BELT) continue;
      if (g.tiles[i] === WALL) continue;
      const x = X(cx(i)), y = Y(cy(i)), arg = g.extraArg[i];
      ctx.save(); ctx.translate(x, y); ctx.scale(c, c * K);
      if (e === BELT) {
        ctx.fillStyle = '#23252c'; ctx.fillRect(-0.5, -0.5, 1, 1);
        ctx.rotate((arg - 1) * Math.PI / 2);
        const gr = ctx.createLinearGradient(0, -0.5, 0, 0.5);
        gr.addColorStop(0, '#4a4e5a'); gr.addColorStop(0.5, '#33363f'); gr.addColorStop(1, '#22242a');
        ctx.fillStyle = gr; ctx.fillRect(-0.505, -0.42, 1.01, 0.84);
        ctx.save(); ctx.beginPath(); ctx.rect(-0.5, -0.42, 1, 0.84); ctx.clip();
        const off = (t * T.beltCellsPerSec) % 0.5;
        ctx.strokeStyle = 'rgba(255,200,60,.75)'; ctx.lineWidth = 0.08; ctx.lineJoin = 'miter';
        for (let k = -1; k < 2; k++) { const o = k * 0.5 + off - 0.1; ctx.beginPath(); ctx.moveTo(o - 0.1, -0.25); ctx.lineTo(o + 0.1, 0); ctx.lineTo(o - 0.1, 0.25); ctx.stroke(); }
        ctx.restore();
        ctx.fillStyle = '#8a90a0'; ctx.fillRect(-0.505, -0.5, 1.01, 0.09); ctx.fillRect(-0.505, 0.41, 1.01, 0.09);
      } else if (e === ARROW) {
        ctx.fillStyle = 'rgba(40,20,10,.55)'; rrect(ctx, -0.44, -0.44, 0.88, 0.88, 0.16); ctx.fill();
        ctx.strokeStyle = '#e8b040'; ctx.lineWidth = 0.06; ctx.stroke();
        ctx.rotate((arg - 1) * Math.PI / 2);
        const pulse = 0.04 * Math.sin(t * 6);
        ctx.translate(pulse, 0);
        ctx.beginPath(); ctx.moveTo(0.34, 0); ctx.lineTo(0.02, -0.3); ctx.lineTo(0.02, -0.12); ctx.lineTo(-0.3, -0.12); ctx.lineTo(-0.3, 0.12); ctx.lineTo(0.02, 0.12); ctx.lineTo(0.02, 0.3); ctx.closePath();
        ctx.fillStyle = '#ffcf40'; ctx.fill(); ctx.strokeStyle = '#7a3a00'; ctx.lineWidth = 0.05; ctx.stroke();
      } else if (e === WARP) {
        const col = WARP_COL[arg % 3];
        const gr = ctx.createRadialGradient(0, 0, 0, 0, 0, 0.5);
        gr.addColorStop(0, '#000'); gr.addColorStop(0.6, '#1a1030'); gr.addColorStop(0.85, col); gr.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(0, 0, 0.5, 0, 7); ctx.fill();
        ctx.strokeStyle = col; ctx.lineWidth = 0.06; ctx.lineCap = 'round';
        for (let k = 0; k < 3; k++) {
          ctx.rotate(2.094 + (k === 0 ? t * 4 : 0));
          ctx.beginPath(); for (let j = 0; j <= 8; j++) { const r = 0.08 + j * 0.04, a = j * 0.3; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.stroke();
        }
      } else if (e === TRAMP) {
        const since = t - (view.springs.get('t' + i) ?? -9), wob = since < 0.6 ? Math.sin(since * 40) * 0.08 * (1 - since / 0.6) : 0;
        ctx.fillStyle = '#5a3a1a'; ctx.beginPath(); ctx.arc(0, 0.05, 0.47, 0, 7); ctx.fill();
        ctx.fillStyle = '#ff4a6a'; ctx.beginPath(); ctx.arc(0, 0, 0.46, 0, 7); ctx.fill();
        ctx.fillStyle = '#fff'; for (let k = 0; k < 8; k++) { ctx.beginPath(); ctx.arc(0, 0, 0.46, k * 0.785, k * 0.785 + 0.39); ctx.arc(0, 0, 0.36, k * 0.785 + 0.39, k * 0.785, true); ctx.fill(); }
        ctx.fillStyle = '#2a3a8a'; ctx.beginPath(); ctx.arc(0, 0, 0.35 + wob, 0, 7); ctx.fill();
        ctx.strokeStyle = '#ffe040'; ctx.lineWidth = 0.07; ctx.beginPath();
        for (let k = 0; k < 10; k++) { const r = k % 2 ? 0.1 : 0.24 + wob, a = k * 0.628 - 1.57; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
        ctx.closePath(); ctx.stroke();
      }
      ctx.restore();
      if (e === WARP) { // one to three pips, so pairs read without colour
        ctx.fillStyle = '#fff';
        for (let k = 0; k <= arg; k++) { ctx.beginPath(); ctx.arc(x + (k - arg / 2) * c * 0.14, y + c * 0.02, c * 0.045, 0, 7); ctx.fill(); }
      }
    }
  }

  function drawDanger(g) {
    if (!prefs.danger) return;
    const c = view.cell, seen = new Set();
    ctx.fillStyle = 'rgba(255,40,40,.22)';
    for (const b of g.bombs) {
      if (b.mode > SLIDE) continue;
      blastCells(g, cellOf(b.x, b.y), b.range, (n, d, kind) => {
        if (kind !== 0 || seen.has(n)) return; seen.add(n);
        ctx.fillRect(X(cx(n)) - c / 2 + 1, Y(cy(n)) - c * K / 2 + 1, c - 2, c * K - 2);
      });
    }
  }

  function drawWallWarn(g) {
    if (!g.hurry || g.decided || g.walls >= g.wallMax) return;
    const c = view.cell;
    let shown = 0;
    for (let k = g.walls; k < g.wallMax && shown < 6; k++) {
      const i = SPIRAL[k];
      if (g.tiles[i] === SOLID) continue;
      const a = (0.45 - shown * 0.06) * (0.7 + 0.3 * Math.sin(view.time * 14));
      ctx.fillStyle = `rgba(255,30,30,${a})`;
      ctx.fillRect(X(cx(i)) - c / 2, Y(cy(i)) - c * K / 2, c, c * K);
      shown++;
    }
  }

  const ROT = [-Math.PI / 2, 0, Math.PI / 2, Math.PI];
  function drawFlames(g) {
    const c = view.cell;
    const lit = (x, y) => x >= 0 && y >= 0 && x < W && y < H && g.flame[y * W + x] > 0;
    const piece = (sheet, fr, row, rot, len = 1.02, off = 0, th = 1) => {
      ctx.save(); ctx.rotate(rot); flamePiece(ctx, sheet, fr, row, -c * len / 2 + off * c, -c * th / 2, c * len, c * th); ctx.restore();
    };
    for (let i = 0; i < N; i++) {
      const f = g.flame[i];
      if (f <= 0) continue;
      const fr = Math.min(FLAME_FRAMES - 1, Math.floor((1 - f / T.flameSec) * FLAME_FRAMES));
      const sh = g.flameShape[i], sheet = view.goldCells.has(i) ? fx.goldFlame : fx.flame, gx = cx(i), gy = cy(i);
      ctx.save(); ctx.translate(X(gx), Y(gy) - c * 0.1); ctx.scale(1, K);
      // Beams are drawn a touch thicker across the foreshortened axis.
      const th = d => (d % 2 ? 1.2 : 1.05);
      if (sh === 0) {
        for (let d = 0; d < 4; d++) if (lit(gx + DX[d], gy + DY[d])) piece(sheet, fr, 4, ROT[d], 0.53, 0.25, th(d));
        piece(sheet, fr, 0, 0, 1.2, 0, 1.3);
      } else {
        let d = sh >= 3 ? sh - 3 : sh === 1 ? 2 : 1;
        if (sh <= 2 && !lit(gx - DX[d], gy - DY[d]) && lit(gx + DX[d], gy + DY[d])) d = (d + 2) % 4;
        const cross = sh <= 2 && (lit(gx + DX[(d + 1) % 4], gy + DY[(d + 1) % 4]) || lit(gx + DX[(d + 3) % 4], gy + DY[(d + 3) % 4]));
        const open = lit(gx + DX[d], gy + DY[d]);
        piece(sheet, fr, sh >= 3 && !open ? 2 : open ? 1 : 3, ROT[d], 1.03, 0, th(d));
        if (cross) {
          for (const e of [(d + 1) % 4, (d + 3) % 4]) {
            const n = (gy + DY[e]) * W + gx + DX[e];
            if (lit(gx + DX[e], gy + DY[e]) && (g.flameShape[n] === (e % 2 ? 2 : 1) || g.flameShape[n] === 3 + e)) piece(sheet, fr, 4, ROT[e], 0.53, 0.25, th(e));
          }
        }
      }
      ctx.restore();
    }
  }

  // Sprites pre-scaled to the current cell size are far cheaper to blit.
  let scaled = { key: '', map: new Map() };
  function tile(name, x, y) {
    const c = view.cell;
    if (view.cam) return drawTile(ctx, name, x, y, c);
    const key = c * view.dpr;
    if (scaled.key !== key) scaled = { key, map: new Map() };
    let sp = scaled.map.get(name);
    if (!sp) {
      const A = ATLAS.tiles, f = art.tileAt[name]; if (!f) return;
      const k = key / A.unit, cv2 = canvas(A.w * k, A.h * k), x2 = cv2.getContext('2d');
      x2.imageSmoothingQuality = 'high';
      x2.drawImage(art.tiles, f[0], f[1], A.w, A.h, 0, 0, A.w * k, A.h * k);
      scaled.map.set(name, sp = { img: cv2, ax: A.ax * c / A.unit, ay: A.ay * c / A.unit, w: cv2.width / view.dpr, h: cv2.height / view.dpr });
    }
    const q = view.dpr;
    ctx.drawImage(sp.img, Math.round((x - sp.ax) * q) / q, Math.round((y - sp.ay) * q) / q, sp.w, sp.h);
  }
  let bgCache = { key: '' };
  function backdrop(bg) {
    const c = view.cell, bx = X(-MX - 0.5), by = Y(-MY - 0.5), bw = (W + 2 * MX) * c, bh = (H + 2 * MY) * K * c;
    if (view.cam) { ctx.drawImage(bg, bx, by, bw, bh); return; }
    const key = `${view.theme}|${cv.width}|${cv.height}|${c}|${view.ox}|${view.oy}`;
    if (bgCache.key !== key) {
      const M = 16, cv2 = canvas(cv.width + 2 * M * view.dpr, cv.height + 2 * M * view.dpr), x2 = cv2.getContext('2d');
      x2.fillStyle = view.tfx.bg; x2.fillRect(0, 0, cv2.width, cv2.height);
      x2.setTransform(view.dpr, 0, 0, view.dpr, M * view.dpr, M * view.dpr);
      x2.imageSmoothingQuality = 'high';
      x2.drawImage(bg, bx, by, bw, bh);
      const edge = (x0, y0, x1, y1, rx, ry, rw, rh) => { const gr = x2.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, view.tfx.bg); gr.addColorStop(1, view.tfx.bg + '00'); x2.fillStyle = gr; x2.fillRect(rx, ry, rw, rh); };
      const e = c * 2.5;
      if (by > -M) edge(0, by, 0, by + e, bx, by - 1, bw, e + 1);
      if (by + bh < view.h + M) edge(0, by + bh, 0, by + bh - e, bx, by + bh - e, bw, e + 1);
      if (bx > -M) { edge(bx, 0, bx + e, 0, bx - 1, by, e + 1, bh); edge(bx + bw, 0, bx + bw - e, 0, bx + bw - e, by, e + 1, bh); }
      bgCache = { key, img: cv2, M, w: cv2.width / view.dpr, h: cv2.height / view.dpr };
    }
    ctx.drawImage(bgCache.img, -bgCache.M, -bgCache.M, bgCache.w, bgCache.h);
  }

  function tileName(i, kind) {
    const v = view.variant[i];
    return `${view.theme}_${kind}${kind === 'pillar' ? (v < 2 ? 1 : 0) : (v < 3 ? 1 : 0)}`;
  }
  function drawBlock(g, i) {
    const t = g.tiles[i], x = X(cx(i)), y = Y(cy(i)), c = view.cell;
    if (t === SOLID) return tile(tileName(i, 'pillar'), x, y);
    const born = view.wallBorn.get(i), age = born === undefined ? 9 : view.time - born;
    if (t === WALL) {
      const z = age < 0.18 ? (1 - age / 0.18) * 3 : 0;
      return tile('common_pillar0', x, y - z * c);
    }
    if (t === BRICK) {
      if (age < 0.4) { ctx.globalAlpha = age / 0.4; tile(tileName(i, 'brick'), x, y + (1 - age / 0.4) * c * 0.3); ctx.globalAlpha = 1; return; }
      return tile(tileName(i, 'brick'), x, y);
    }
    if (t === BURNING) {
      const k = clamp(1 - g.burn[i] / T.burnSec, 0, 1);
      const T_ = ATLAS.tiles, f = art.tileAt[tileName(i, 'brick')], s = c / T_.unit;
      ctx.save(); ctx.translate(x + Math.sin(k * 60) * c * 0.03 * (1 - k), y + c * 0.3);
      ctx.scale(1 + k * 0.15, Math.max(0.05, 1 - k * k));
      ctx.globalAlpha = 1 - k * 0.7;
      ctx.drawImage(art.tiles, f[0], f[1], T_.w, T_.h, -T_.ax * s, -T_.ay * s - c * 0.3, T_.w * s, T_.h * s);
      ctx.restore();
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = (1 - k) * 0.9 * Math.max(0.3, prefs.flash);
      const fr = Math.min(FLAME_FRAMES - 1, Math.floor(k * FLAME_FRAMES));
      flamePiece(ctx, fx.flame, fr, 0, x - c * 0.7, y - c * 0.9, c * 1.4, c * 1.4);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
  }

  function drawItem(g, i) {
    const it = g.items[i], c = view.cell;
    let k = itemName(it);
    if (k === 'random') k = Math.floor(view.time * 8) % 4 === 0 ? 'random' : ITEMS[(Math.floor(view.time * 8) * 7) % 10];
    const age = view.time - (view.itemBorn.get(i) ?? -9);
    const sc = age < 0.35 ? backOut(clamp(age / 0.35, 0, 1)) : 1;
    const bob = Math.sin(view.time * 4 + i) * 0.05;
    const x = X(cx(i)), y = Y(cy(i), 0.36 + bob), s = c * 0.84 * sc;
    shadow(cx(i), cy(i), 0.4, 0.8);
    if (isCurse(it) || it === 3 || it === 10) {
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.35 + 0.2 * Math.sin(view.time * 6);
      ctx.drawImage(tintGlow(isCurse(it) ? '#b060ff' : '#ffd040'), x - c * 0.8, y - c * 0.8, c * 1.6, c * 1.6);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
    const wob = Math.sin(view.time * 3 + i * 1.7) * 0.06;
    ctx.drawImage(art.icons[k], x - s / 2 * (1 + wob * 0.3), y - s / 2, s * (1 + wob * 0.3), s);
  }

  const bombSprite = b => (b.ghost ? 'bomb_ghost' : b.kind === TRIGGER ? 'bomb_trigger' : b.kind === JELLY ? 'bomb_jelly' : 'bomb_normal');
  function bombZ(b) {
    if (b.mode === FLY && b.fly) { const k = clamp(b.fly.t / b.fly.dur, 0, 1); return Math.sin(k * Math.PI) * (b.fly.big ? 1.7 : 0.6); }
    return b.mode === HELD ? 1.12 : 0;
  }
  function drawBomb(b) {
    const c = view.cell, z = bombZ(b);
    let x = b.x, y = b.y;
    if (b.mode === FLY) { x = ((x + 1) % (W + 2) + W + 2) % (W + 2) - 1; }
    const urgency = b.kind === TRIGGER ? 0.3 : 1 - clamp(b.fuse / Math.max(0.1, b.total), 0, 1);
    const ph = view.time * (V.bombPulseHz + urgency * 6) * 6.283 / 2 + b.id;
    let sx = 1 + Math.sin(ph) * 0.06, sy = 1 - Math.sin(ph) * 0.06;
    if (b.kind === JELLY) { sx += Math.sin(ph * 1.7) * 0.07; sy -= Math.sin(ph * 1.7) * 0.07; }
    const born = view.springs.get('b' + cellOf(b.x, b.y));
    if (born !== undefined && b.mode === REST) {
      const a = view.time - born;
      if (a < 0) return;
      if (a < 0.25) { const q = Math.sin(a / 0.25 * Math.PI * 1.5) * (1 - a / 0.25) * 0.3; sx += q; sy -= q; }
    }
    if (b.mode !== HELD) shadow(x, y, 0.45 * (1 - Math.min(0.5, z * 0.25)), 1);
    const size = c * 1.45;
    ctx.save(); ctx.translate(X(x), Y(y, z) + c * 0.22);
    if (b.mode === SLIDE) ctx.rotate(Math.sin(view.time * 30) * 0.08 + DX[b.dir] * 0.15);
    if (b.mode === FLY) { ctx.translate(0, -size * 0.3); ctx.rotate(view.time * 12); ctx.translate(0, size * 0.3); }
    ctx.scale(sx * (1 + urgency * 0.08), sy * (1 + urgency * 0.08));
    // Owner pip under the bomb.
    const o = view.g.players[b.owner];
    if (o && b.mode === REST) { ctx.strokeStyle = colorOf(o).ui; ctx.lineWidth = c * 0.06; ctx.globalAlpha = 0.75; ctx.beginPath(); ctx.ellipse(0, -c * 0.1, c * 0.4, c * 0.2, 0, 0, 7); ctx.stroke(); ctx.globalAlpha = 1; }
    drawProp(ctx, bombSprite(b), 0, -size * 0.36, size);
    if (b.kind !== TRIGGER && urgency > 0.6 && b.mode <= SLIDE) {
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = ((urgency - 0.6) / 0.4) * (0.5 + 0.5 * Math.sin(ph)) * 0.8 * prefs.flash;
      ctx.drawImage(tintGlow('#ff3010'), -c * 0.6, -size * 0.3 - c * 0.6, c * 1.2, c * 1.2);
    }
    if (b.kind === TRIGGER && Math.sin(view.time * 10) > 0) {
      ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(tintGlow('#ff4020'), c * 0.2 - c * 0.3, -size * 0.72 - c * 0.3, c * 0.6, c * 0.6);
    }
    ctx.restore();
  }

  const charScale = () => view.cell / ATLAS.bomber.unit * 0.84;

  function frameFor(p, s, g) {
    const d = DIRC[p.face] ?? 'd';
    if (g.decided && g.winner >= 0 && (g.winner === p.id || (g.rules.teams && g.players[g.winner]?.r.team === p.r.team)) && !p.moving) return 'cheer' + [0, 1, 2, 3, 2, 1][Math.floor(view.time * 9) % 6];
    if (p.stun > 0) return 'dizzy' + (Math.floor(view.time * 5) % 2);
    if (p.air) return p.air.kind === TRAMP ? 'spin' + (Math.floor(p.air.t * 16) % 8) : 'idle_d';
    if (p.held) return (p.moving && Math.floor(s.walk) % 2 ? 'carryw_' : 'carry_') + d;
    if (p.actT > 0) return p.lastAct === 1 ? 'kick_' + d : p.lastAct === 2 ? 'punch_' + d : 'idle_' + d;
    if (p.moving) return `walk_${d}${Math.floor(s.walk * 1.6) % 8}`;
    if (p.trapped && g.bombs.length) return 'panic' + (Math.floor(view.time * 8) % 4);
    if (s.idle > 5) {
      const k = (s.idle - 5) % 6;
      if (k < 0.8) return 'look0'; if (k < 1.6) return 'look1';
      if (k > 2.5 && k < 4.5) return 'tap' + (Math.floor(k * 5) % 2);
    }
    return 'idle_' + d;
  }

  function drawPlayer(g, p, alpha) {
    const s = view.anim[p.id], c = view.cell;
    let x = p.px + (p.x - p.px) * alpha, y = p.py + (p.y - p.py) * alpha;
    if (Math.abs(p.x - p.px) + Math.abs(p.y - p.py) > 1.5) { x = p.x; y = p.y; }
    if (p.state === DYING) return drawDeath(g, p, s);
    if (p.state === GHOST) return drawGhost(g, p);
    if (p.state !== ALIVE) return;
    let z = 0, sc = 1, a = 1;
    if (p.air) {
      const k = clamp(p.air.t / p.air.dur, 0, 1);
      if (p.air.kind === TRAMP) z = Math.sin(k * Math.PI) * 2.6;
      else { sc = Math.abs(k - 0.5) * 2; a = sc; }
    }
    if (p.shield > 0 && Math.floor(view.time * 12) % 2) a *= 0.45;
    shadow(x, y, 0.42 * (1 - Math.min(0.5, z * 0.15)), a);
    const mine = view.me.includes(p.id);
    if (mine) {
      ctx.strokeStyle = colorOf(p).ui; ctx.lineWidth = Math.max(2, c * 0.06); ctx.globalAlpha = 0.9;
      ctx.beginPath(); ctx.ellipse(X(x), Y(y) + c * 0.14, c * 0.42, c * 0.24, 0, 0, 7); ctx.stroke(); ctx.globalAlpha = 1;
    }
    const fr = frameFor(p, s, g);
    const breathe = p.moving ? 0 : Math.sin(view.time * 3 + p.id) * 0.015;
    const q = s.sq * V.squashAmount * 2 + breathe;
    ctx.save(); ctx.translate(X(x), Y(y, z) + c * 0.2);
    ctx.rotate(s.lean + (p.air?.kind === WARP ? p.air.t * 20 : 0));
    ctx.scale((1 - q) * sc, (1 + q) * (p.air?.kind === WARP ? 1 + (1 - sc) : 1));
    ctx.globalAlpha = a;
    const k = charScale();
    drawFrame(ctx, bomberSheet(colorOf(p).hex), fr, 0, 0, k);
    if (p.sick) { ctx.globalAlpha = a * (0.35 + 0.25 * Math.sin(view.time * (prefs.reduced ? 3 : 10))); drawFrame(ctx, bomberSheet('', 'sick'), fr, 0, 0, k); }
    ctx.restore();
    if (p.stun > 0) for (let i = 0; i < 3; i++) {
      const an = view.time * 7 + i * 2.1;
      star(X(x) + Math.cos(an) * c * 0.35, Y(y, 1.15) + Math.sin(an) * c * 0.1, c * 0.11, '#ffe040');
    }
  }

  function star(x, y, r, col, n = 5) {
    ctx.fillStyle = col; ctx.beginPath();
    for (let i = 0; i < n * 2; i++) { const rr = i % 2 ? r * 0.45 : r, a = i * Math.PI / n - Math.PI / 2; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    ctx.fill();
  }

  function drawDeath(g, p, s) {
    const t = p.deadT, c = view.cell, k = charScale();
    const sheet = bomberSheet(colorOf(p).hex);
    const x = X(p.x), y = Y(p.y) + c * 0.2;
    const fade = clamp((T.deathSec - t) / 0.4, 0, 1);
    ctx.save(); ctx.translate(x, y); ctx.globalAlpha = fade;
    const F = (sh, fr, dx = 0, dy = 0, m = 1) => drawFrame(ctx, sh, fr, dx, dy, k * m);
    if (t < 0.1 && prefs.flash > 0) { F(sheet, 'shock'); ctx.globalAlpha = prefs.flash; F(bomberSheet('', 'flash'), 'shock'); ctx.restore(); return; }
    switch (p.deathStyle) {
      case 0: // charred, blinks, crumbles to ash
        if (t < 1.0) {
          const ch = bomberSheet('', 'char');
          if (t < 0.4) { ctx.globalAlpha = fade; F(sheet, 'shock'); ctx.globalAlpha = t / 0.4; }
          F(ch, t < 0.7 ? 'shock' : 'slump', t < 0.5 ? Math.sin(t * 80) * c * 0.03 : 0);
        }
        else { const q = clamp((t - 1) / 0.3, 0, 1); ctx.fillStyle = '#2a2626'; ctx.beginPath(); ctx.ellipse(0, -c * 0.05, c * 0.45 * q, c * 0.18 * q, 0, Math.PI, 0); ctx.fill();
          ctx.fillStyle = '#fff'; for (const o of [-1, 1]) { ctx.beginPath(); ctx.arc(o * c * 0.09, -c * 0.2, c * 0.055, 0, 7); ctx.fill(); } }
        break;
      case 1: { // launched into the sky
        const z = launchZ(t);
        if (t < 0.25) { ctx.scale(1.2, 0.75); F(sheet, 'shock'); }
        else if (z < 12) { ctx.translate(0, -z * c - c * 0.5); ctx.rotate(t * 18); F(sheet, 'spin' + (Math.floor(t * 20) % 8), 0, c * 0.5, Math.max(0.3, 1 - z / 14)); }
        break;
      }
      case 2: // inflates and pops
        if (t < 0.75) { const q = 1 + easeOut(t / 0.75) * 0.9; ctx.translate(Math.sin(t * 60) * c * 0.03 * t, -c * 0.5); ctx.scale(q * 1.1, q); F(sheet, 'shock', 0, c * 0.5); }
        break;
      case 3: { // angel ascends
        F(sheet, 'slump');
        const z = Math.max(0, t - 0.3) * 1.3;
        if (t > 0.3) {
          ctx.globalAlpha = fade * 0.85; ctx.translate(Math.sin(t * 5) * c * 0.15, -z * c - c * 0.3);
          ctx.fillStyle = '#fff';
          for (const o of [-1, 1]) { ctx.save(); ctx.translate(o * c * 0.25, -c * 0.45); ctx.rotate(o * (0.4 + Math.sin(t * 18) * 0.4)); ctx.beginPath(); ctx.ellipse(o * c * 0.25, 0, c * 0.3, c * 0.14, 0, 0, 7); ctx.fill(); ctx.restore(); }
          F(sheet, 'cheer2', 0, 0, 0.8);
          ctx.strokeStyle = '#ffe040'; ctx.lineWidth = c * 0.06; ctx.beginPath(); ctx.ellipse(0, -c * 1.2, c * 0.22, c * 0.07, 0, 0, 7); ctx.stroke();
        }
        break;
      }
      case 4: { // melts into a puddle
        const q = easeOut(clamp(t / 1.2, 0, 1));
        ctx.fillStyle = colorOf(p).hex; ctx.strokeStyle = 'rgba(0,0,0,.3)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(0, -c * 0.05, c * (0.3 + q * 0.45), c * (0.12 + q * 0.2), 0, 0, 7); ctx.fill(); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,.4)'; ctx.beginPath(); ctx.ellipse(-c * 0.2 * q, -c * 0.1, c * 0.15 * q, c * 0.04, 0, 0, 7); ctx.fill();
        if (q < 0.97) { ctx.transform(1, 0, Math.sin(t * 10) * 0.15, 1, 0, 0); ctx.scale(1 + q * 0.6, 1 - q); F(sheet, 'panic' + (Math.floor(t * 10) % 4)); }
        else { ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; for (const o of [-1, 1]) { ctx.beginPath(); ctx.arc(o * c * 0.12, -c * 0.08, c * 0.08, 0, 7); ctx.fill(); ctx.stroke(); } }
        break;
      }
      case 5: // electrocuted x-ray
        if (t < 1.0) {
          const on = Math.floor(t * (prefs.reduced || prefs.flash < 0.5 ? 3 : 14)) % 2;
          ctx.strokeStyle = '#a0e0ff'; ctx.lineWidth = c * 0.05; ctx.beginPath();
          for (let i = 0; i < 10; i++) { const a = i * 0.63 + Math.floor(t * 20), r = c * (0.6 + ((i * 7 + Math.floor(t * 20)) % 3) * 0.15); ctx.moveTo(Math.cos(a) * c * 0.3, -c * 0.6 + Math.sin(a) * c * 0.3); ctx.lineTo(Math.cos(a + 0.2) * r * 0.8, -c * 0.6 + Math.sin(a + 0.2) * r * 0.8); ctx.lineTo(Math.cos(a) * r, -c * 0.6 + Math.sin(a) * r); }
          ctx.stroke();
          F(bomberSheet('', on ? 'flash' : 'char'), 'shock', (on ? 1 : -1) * c * 0.03);
        } else F(bomberSheet('', 'char'), 'slump');
        break;
      case 6: { // spins down a drain
        const q = clamp(t / 1.3, 0, 1);
        ctx.fillStyle = 'rgba(20,0,40,.7)'; ctx.beginPath(); ctx.ellipse(0, 0, c * 0.55 * Math.sin(q * Math.PI * 0.5 + 0.3), c * 0.25, 0, 0, 7); ctx.fill();
        if (q < 1) { ctx.beginPath(); ctx.rect(-c * 2, -c * 3, c * 4, c * 3); ctx.clip(); ctx.translate(0, q * q * c * 1.4); ctx.scale(1 - q * 0.6, 1); F(sheet, 'spin' + (Math.floor(t * (14 + q * 30)) % 8)); }
        break;
      }
      case 7: // frozen then shattered
        if (t < 0.6) {
          F(bomberSheet('', 'ice'), 'shock', t > 0.4 ? Math.sin(t * 90) * c * 0.03 : 0);
          ctx.fillStyle = 'rgba(160,220,255,.35)'; ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 2;
          const h = c * 1.4 * easeOut(clamp(t / 0.25, 0, 1));
          rrect(ctx, -c * 0.5, -h, c, h, c * 0.08); ctx.fill(); ctx.stroke();
        }
        break;
      default: // flattened by a wall... drawn as a pancake sliding out
        ctx.translate(0, c * 0.25); ctx.scale(1.3, 1); F(sheet, 'flat');
    }
    ctx.restore();
  }

  function ghostPos(p) {
    // Pull the rim in a little so ghosts hover over the border.
    return [clamp(p.x, -0.85, W - 0.15), clamp(p.y, -0.45, H - 0.2)];
  }
  function drawGhost(g, p) {
    const c = view.cell, [x, y] = ghostPos(p);
    const mine = view.me.includes(p.id);
    const bob = Math.sin(view.time * 3 + p.id) * 0.1;
    if (mine && !g.decided && g.walls <= 120) {
      const tg = ghostTarget(g, p.rim);
      ctx.strokeStyle = p.ghostCd > 0 ? 'rgba(255,255,255,.35)' : colorOf(p).ui; ctx.lineWidth = Math.max(2, c * 0.06);
      ctx.setLineDash([c * 0.12, c * 0.1]); ctx.lineDashOffset = -view.time * c;
      ctx.beginPath(); ctx.moveTo(X(x), Y(y)); ctx.lineTo(X(tg.x), Y(tg.y)); ctx.stroke(); ctx.setLineDash([]);
      ctx.beginPath(); ctx.ellipse(X(tg.x), Y(tg.y), c * 0.35, c * 0.28, 0, 0, 7); ctx.stroke();
    }
    const sx = X(x), sy = Y(y, 0.55 + bob);
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.6;
    ctx.drawImage(tintGlow(colorOf(p).ui), sx - c * 0.7, sy - c * 0.7, c * 1.4, c * 1.4);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = mine ? 0.95 : 0.7;
    drawProp(ctx, 'ghost' + (Math.floor(view.time * 8 + p.id) % 4), sx, sy - c * 0.05, c * 1.35);
    ctx.globalAlpha = 1;
    ctx.fillStyle = colorOf(p).hex; ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(sx, sy - c * 0.52, c * 0.1, 0, 7); ctx.fill(); ctx.stroke();
    if (mine && p.ghostCd > 0) {
      ctx.strokeStyle = '#fff'; ctx.lineWidth = c * 0.07; ctx.beginPath();
      ctx.arc(sx, sy, c * 0.55, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - p.ghostCd / T.ghostCooldownSec)); ctx.stroke();
    }
  }

  function drawParts(front) {
    const c = view.cell;
    for (let pass = 0; pass < 2; pass++) {
    ctx.globalCompositeOperation = pass ? 'lighter' : 'source-over';
    for (const p of view.parts) {
      if (p.t < 0 || p.add !== !!pass) continue;
      const low = p.kind === 'puff' && p.z < 0.2;
      if (low === front) continue;
      const k = p.t / p.life, s = Math.max(0.5, (p.size + p.grow * k) * c), x = X(p.x), y = Y(p.y, p.z);
      switch (p.kind) {
        case 'smoke': ctx.globalAlpha = Math.min(1, k * 5) * (1 - k) * 0.4; ctx.drawImage(fx.smoke, x - s / 2, y - s / 2, s, s); break;
        case 'puff': ctx.globalAlpha = (1 - k) * 0.5; ctx.drawImage(p.col === '#fff' ? fx.puff : tintGlow(p.col), x - s / 2, y - s / 2, s, s); break;
        case 'spark': {
          ctx.globalAlpha = 1 - k; ctx.strokeStyle = p.col; ctx.lineWidth = s; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - p.vx * c * 0.03, y - (p.vy * K - p.vz) * c * 0.03); ctx.stroke(); break;
        }
        case 'star': ctx.globalAlpha = 1 - k * k; star(x, y, s * (1 - k * 0.5), p.col, 4); break;
        case 'chunk': {
          ctx.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1; ctx.fillStyle = p.col;
          const w = s * (0.6 + 0.4 * Math.abs(Math.cos(p.rot)));
          ctx.fillRect(x - w / 2, y - s / 2, w, s * 0.8); ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.fillRect(x - w / 2, y + s * 0.05, w, s * 0.25); break;
        }
        case 'shard': {
          ctx.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1; ctx.fillStyle = p.col;
          const co = Math.cos(p.rot) * s, si = Math.sin(p.rot) * s;
          ctx.beginPath(); ctx.moveTo(x + co, y + si); ctx.lineTo(x - co * 0.6 - si * 0.6, y - si * 0.6 + co * 0.6); ctx.lineTo(x - co * 0.4 + si * 0.5, y - si * 0.4 - co * 0.5); ctx.fill(); break;
        }
        case 'confetti': ctx.globalAlpha = 1; ctx.fillStyle = p.col; ctx.fillRect(x - s / 2, y - s / 4, s, s / 2 * Math.abs(Math.cos(p.rot * 2)) + 1); break;
        default: ctx.globalAlpha = 1 - k; ctx.fillStyle = p.col; ctx.beginPath(); ctx.arc(x, y, s / 2 * (1 - k * 0.5), 0, 7); ctx.fill();
      }
    }
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
  view.confetti = (n = 80) => {
    for (let i = 0; i < n * (prefs.reduced ? 0.3 : 1); i++) part({ x: R() * W, y: R() * H, z: 6 + R() * 4, vx: (R() - .5) * 2, vz: -2 - R() * 2, g: 0.5, kind: 'confetti', col: COLORS[i % 10].ui, size: 0.18, life: 4, vr: (R() - .5) * 12, rot: R() * 6 });
  };

  function drawAmbient(dt) {
    if (prefs.reduced) return;
    const kind = view.tfx.amb, c = view.cell, t = view.time;
    ctx.save();
    if (kind !== 'snow' && kind !== 'sand') ctx.globalCompositeOperation = 'lighter';
    for (const a of view.amb) {
      let col = '#fff', r = 0.04, al = 0.5, add = true;
      switch (kind) {
        case 'snow': a.y += dt * a.s * 1.2; a.x += Math.sin(t + a.p) * dt * 0.4; add = false; r = 0.05 * a.s; al = 0.8; break;
        case 'ember': a.y -= dt * a.s; a.x += Math.sin(t * 2 + a.p) * dt * 0.5; col = '#ff9030'; al = 0.7; break;
        case 'sand': a.x += dt * a.s * 3; col = '#ffe0a0'; al = 0.25; add = false; break;
        case 'firefly': case 'wisp': case 'mote': a.x += Math.sin(t * 0.7 + a.p) * dt * 0.5; a.y += Math.cos(t * 0.5 + a.p * 2) * dt * 0.4;
          col = kind === 'firefly' ? '#d0ff60' : kind === 'wisp' ? '#90ffc0' : '#80d0ff'; al = 0.3 + 0.3 * Math.sin(t * 2 + a.p); r = 0.07; break;
        case 'spark': a.y -= dt * 0.4 * a.s; col = '#60ffa0'; al = 0.35; break;
        default: a.x += dt * 0.3 * a.s; a.y += Math.sin(t + a.p) * dt * 0.2; col = '#fffbd0'; al = 0.35;
      }
      if (a.y > H + 3) a.y = -3.5; if (a.y < -3.5) a.y = H + 3; if (a.x > W + 4) a.x = -4.5;
      ctx.globalAlpha = Math.max(0, al);
      if (add) { const s = r * c * 5; ctx.drawImage(tintGlow(col), X(a.x) - s / 2, Y(a.y) - s / 2, s, s); }
      else { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(X(a.x), Y(a.y), r * c, 0, 7); ctx.fill(); }
    }
    ctx.restore();
  }

  function label(text, x, y, size, fill, stroke = '#1a0f2e', lw = 0.22) {
    ctx.font = `${size}px Titan, "Arial Black", sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    ctx.lineWidth = size * lw; ctx.strokeStyle = stroke; ctx.strokeText(text, x, y);
    ctx.fillStyle = fill; ctx.fillText(text, x, y);
  }
  view.label = label;

  function drawTags(g) {
    const c = view.cell;
    for (const p of g.players) {
      if (p.state !== ALIVE || p.air) continue;
      const mine = view.me.includes(p.id);
      const intro = g.t < 3;
      if (!view.showTags) continue;
      const x = X(p.x), y = Y(p.y, p.held ? 2.2 : 1.75);
      if (mine) {
        const bob = Math.sin(view.time * 6) * c * 0.06;
        const txt = view.me.length > 1 ? `P${view.me.indexOf(p.id) + 1}` : intro ? 'YOU' : '';
        if (txt) label(txt, x, y - c * 0.25 + bob, Math.max(11, c * 0.36), colorOf(p).ui);
        ctx.fillStyle = colorOf(p).ui; ctx.strokeStyle = '#1a0f2e'; ctx.lineWidth = 2;
        const s = Math.max(5, c * 0.14);
        ctx.beginPath(); ctx.moveTo(x - s, y + bob); ctx.lineTo(x + s, y + bob); ctx.lineTo(x, y + bob + s * 1.2); ctx.closePath(); ctx.stroke(); ctx.fill();
      } else if ((intro && c >= 30) || !p.r.bot) {
        ctx.globalAlpha = p.r.bot ? clamp(3 - g.t, 0, 1) : 0.9;
        label(p.r.name, x, y, Math.max(9, c * 0.26), colorOf(p).ui);
        ctx.globalAlpha = 1;
      }
      if (prefs.marks) label(colorOf(p).mark, x + c * 0.42, Y(p.y, 1.2), Math.max(9, c * 0.26), '#fff');
    }
  }

  function drawBanner() {
    const b = view.banner; if (!b) return;
    const c = view.cell, t = b.t, out = clamp((b.dur - t) / 0.25, 0, 1);
    const x = X(7), y = Y(4.6);
    let size = Math.min(c * 1.5, (W * c * 1.05) / Math.max(6, b.text.length) * 1.6);
    const inT = clamp(t / 0.3, 0, 1);
    const sc = prefs.reduced ? 1 : b.style === 'slam' ? 2.2 - 1.2 * easeOut(inT) : backOut(inT);
    ctx.save(); ctx.translate(x, y); ctx.globalAlpha = Math.min(out, inT * 2);
    ctx.scale(sc * (0.8 + 0.2 * out), sc * (0.8 + 0.2 * out)); ctx.rotate(prefs.reduced ? 0 : -0.04);
    ctx.font = `${size}px Titan, "Arial Black", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    const wmax = view.w * 0.92, mw = ctx.measureText(b.text).width;
    if (mw > wmax) { size *= wmax / mw; ctx.font = `${size}px Titan, "Arial Black", sans-serif`; }
    ctx.lineWidth = size * 0.24; ctx.strokeStyle = '#1a0f2e'; ctx.strokeText(b.text, 0, size * 0.08); ctx.strokeText(b.text, 0, 0);
    ctx.lineWidth = size * 0.1; ctx.strokeStyle = shade(b.col, -0.5); ctx.strokeText(b.text, 0, size * 0.05);
    const gr = ctx.createLinearGradient(0, -size / 2, 0, size / 2);
    gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.45, b.col); gr.addColorStop(1, shade(b.col, -0.3));
    ctx.fillStyle = gr; ctx.fillText(b.text, 0, 0);
    if (b.sub) label(b.sub, 0, size * 0.85, Math.max(13, size * 0.36), '#fff', '#1a0f2e', 0.3);
    ctx.restore();
  }

  let lastDraw = 0;
  view.draw = (alpha = 1) => {
    const g = view.g, dpr = view.dpr;
    const dt = clamp(view.time - lastDraw, 0, 0.1); lastDraw = view.time;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    if (!g || !art.ready || view.cam || !art.bgs[view.theme]?.img) { ctx.fillStyle = g ? view.tfx.bg : '#1a1030'; ctx.fillRect(0, 0, view.w, view.h); }
    if (!g || !art.ready) return;
    // camera + shake
    let zx = 1, tx = 0, ty = 0, rot = 0;
    if (view.cam) { const { x, y, zoom } = view.cam; zx = zoom; rot = view.cam.rot ?? 0; tx = view.w / 2 - X(x) * zoom; ty = view.h / 2 - Y(y) * zoom; }
    const tr = view.trauma * view.trauma * (prefs.reduced ? 0 : prefs.shake);
    if (tr > 0) {
      const m = V.shakeMaxPx * tr * (view.cell / 60), n = view.time * 40;
      // Whole-pixel offsets keep cached sprites cheap to blit.
      tx += Math.round(clamp((Math.sin(n * 1.1) + Math.sin(n * 2.3 + 1)) * 0.5 * m, -14, 14));
      ty += Math.round(clamp((Math.sin(n * 1.3 + 2) + Math.sin(n * 2.9)) * 0.5 * m, -14, 14));
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (rot) { ctx.translate(view.w / 2, view.h / 2); ctx.rotate(rot); ctx.translate(-view.w / 2, -view.h / 2); }
    ctx.translate(tx, ty); ctx.scale(zx, zx);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = view.cam ? 'medium' : 'low';

    const c = view.cell, bg = art.bgs[view.theme]?.img;
    if (bg) backdrop(bg);
    else { ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(X(-0.5), Y(-0.5), W * c, H * K * c); }
    if (FEEL.scorch && view.scorched) ctx.drawImage(view.scorch, X(-0.5), Y(-0.5), W * c, H * K * c);
    drawExtras(g);
    drawDanger(g);
    drawWallWarn(g);
    // landing markers for thrown bombs
    for (const b of g.bombs) if (b.mode === FLY && b.fly?.big) {
      const lx = ((b.fly.x1 % W) + W) % W, ly = ((b.fly.y1 % H) + H) % H;
      ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(X(lx), Y(ly), c * 0.3, c * 0.24, 0, 0, 7); ctx.stroke();
    }
    drawFlames(g);
    drawParts(false);

    // Depth-sorted sprites, row by row.
    const rows = Array.from({ length: H + 2 }, () => []);
    const late = [];
    for (const b of g.bombs) {
      if (b.mode === FLY || b.mode === HELD) late.push(b);
      else rows[clamp(Math.round(b.y), 0, H - 1)].push(b);
    }
    for (const p of g.players) {
      if (p.state === OUT) continue;
      if (p.state === GHOST || (p.air && p.air.kind === TRAMP) || (p.state === DYING && (p.deathStyle === 1 || p.deathStyle === 3 || p.deathStyle === 8))) late.push(p);
      else rows[clamp(Math.floor(p.y + 0.5), 0, H - 1)].push(p);
    }
    for (let r = 0; r < H; r++) {
      for (let q = 0; q < W; q++) {
        const i = r * W + q;
        if (g.tiles[i] !== EMPTY) drawBlock(g, i);
        else if (g.items[i]) drawItem(g, i);
      }
      const list = rows[r];
      if (list.length > 1) list.sort((a, b) => a.y - b.y);
      for (const o of list) o.r ? drawPlayer(g, o, alpha) : drawBomb(o);
    }
    // glow pass
    if (prefs.flash > 0) {
      ctx.globalCompositeOperation = 'lighter';
      for (const f of view.flashes) {
        const k = f.t / f.life, s = f.r * c * (0.7 + k * 0.5);
        ctx.globalAlpha = (1 - k) * 0.55 * prefs.flash;
        ctx.drawImage(fx.glow, X(f.x) - s, Y(f.y) - s, s * 2, s * 2);
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
    for (const r of view.rings) {
      const k = r.t / r.life, s = easeOut(k) * r.r * c;
      ctx.globalAlpha = (1 - k) * 0.5; ctx.strokeStyle = r.col; ctx.lineWidth = c * 0.08 * (1 - k) + 1;
      ctx.beginPath(); ctx.ellipse(X(r.x), Y(r.y), s, s * K, 0, 0, 7); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    for (const o of late) {
      if (o.r) drawPlayer(g, o, alpha);
      else if (o.mode === HELD) { const p = g.players[o.owner]; if (p) { const bx_ = o.x, by_ = o.y; o.x = p.x; o.y = p.y; drawBomb(o); o.x = bx_; o.y = by_; } }
      else drawBomb(o);
    }
    drawParts(true);
    drawAmbient(dt);
    drawTags(g);
    for (const p of view.pops) {
      const k = p.t / V.popupSec, s = Math.max(11, c * 0.36 * p.size) * (k < 0.15 ? backOut(k / 0.15) : 1);
      ctx.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
      label(p.text, X(p.x), Y(p.y, 1.9 + p.lift + easeOut(k) * 0.6), Math.max(1, s), p.col);
    }
    ctx.globalAlpha = 1;
    if (g.hurry && !g.decided && g.wallMax > 0) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const a = (prefs.reduced ? 0.18 : 0.14 + 0.08 * Math.sin(view.time * 5)) * Math.max(0.4, prefs.flash);
      const gr = ctx.createRadialGradient(view.w / 2, view.h / 2, Math.min(view.w, view.h) * 0.4, view.w / 2, view.h / 2, Math.max(view.w, view.h) * 0.7);
      gr.addColorStop(0, 'rgba(255,0,0,0)'); gr.addColorStop(1, `rgba(255,20,0,${a})`);
      ctx.fillStyle = gr; ctx.fillRect(0, 0, view.w, view.h);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (view.overlay) view.overlay(ctx);
    drawBanner();
  };
  return view;
}

export function teamColor(g, p) {
  return g?.rules.teams ? (p.r.team ? 2 : 3) : p.r.color % 10;
}
