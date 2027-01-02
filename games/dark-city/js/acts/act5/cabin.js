// Inside the car the story rides in: light on the faces, lamps sweeping past, and what lies on the dashboard.
import { THREE } from './lib/scene.js';
import { rng, clamp, damp, smooth, wrap } from '../../core/util.js';
import { live, rigFor } from './lib/light.js';
import { type, fill, grad, dot, grime } from './lib/paint.js';
import { toCar, toWorld, seatHead } from './lib/ride.js';
import { T } from './lib/tuning.js';
import { has, put, pic } from './lib/kit.js';

const PI = Math.PI, TAU = PI * 2;
const DASH = 1.03;                       // top of the dashboard
export const GLOBE = [-0.16, DASH, 0.63]; // where the souvenir stands

// o: kind, lamps [{x,y,z}], key, sweep (colours), k, own (the journey is staged here).
// A shot's `cue`: { from (bearing in the car, 0 ahead) or az (off the lens), el, k, edge, other, spread, color }.
export function cabin(S, o = {}) {
  const c = S.thing('car'); if (!c) return;
  const node = S.node('car'), g = S.g;
  c.motion = S.motion; c.heads = {};
  S.end(() => { c.heads = null; });

  // where the heads really are, steadied
  const v = new THREE.Vector3();
  S.on(dt => {
    for (const a of g.actors.values()) {
      const r = S.stage.figs?.get(a.id), f = r?.fig;
      if (a.ride !== 'car' || !f?.bone || !f.root.visible || r.warped !== a.warped) { delete c.heads[a.id]; continue; }
      f.bone('head', v);
      const p = f.root.position, off = toCar({ pos: [p.x, p.y, p.z], yaw: c.yaw }, [v.x, v.y, v.z]), h = [a.seat[0] + off[0], a.seat[1] + off[1], a.seat[2] + off[2]];
      if (!(h[1] > 0.8 && h[1] < 1.7)) continue;
      const m = c.heads[a.id];
      if (!m || !dt) c.heads[a.id] = h; else for (let i = 0; i < 3; i++) m[i] = damp(m[i], h[i], 3, dt);
    }
  });
  if (S.bare) {
    if (o.kind === 'cab') S.into('car', m => { m.m('matte', 0xd8d4c8).cyl(GLOBE[0], GLOBE[1], GLOBE[2], 0.065, 0.025, { fixed: 12 }); m.glow(0x5070d0, 0.8).ball(GLOBE[0], GLOBE[1] + 0.05, GLOBE[2], 0.058, { from: -0.3, rows: 5 }); }, { shadow: false });
    return;
  }

  // ---- light
  const K = o.k ?? 1, own = rigFor(S), base = { parent: node, dynamic: true, rig: true, bounce: false, haze: 0, vol: 0, cast: false, priority: 40 };
  const rigged = own ? {} : { min: 99 };
  const key = S.light(0, 1.4, 0.5, { ...base, target: [0, 1.3, 0], angle: 0.4, penumbra: 0.6, color: o.key ?? 0xffd8a8, intensity: 1, range: 4, priority: 60, ...rigged });
  const other = S.light(0, 1.4, 0.5, { ...base, target: [0, 1.3, 0], angle: 0.4, penumbra: 0.6, color: o.key ?? 0xffd8a8, intensity: 1, range: 4, min: 1, priority: 40, ...rigged });
  const edge = S.light(0, 1.5, -1.3, { ...base, target: [0, 1.3, 0], angle: 0.4, penumbra: 0.6, color: o.rim ?? 0xb0c8b8, intensity: 1, range: 4, min: 1, priority: 40, ...rigged });
  const dash = S.light(0.1, 1.12, 0.5, { ...base, color: o.dash ?? 0xffb060, intensity: 0.12 * K, range: 1.4, min: 2, priority: 2, rig: false });
  const sweep = S.light(0, 3, 0, { ...base, type: 'spot', target: [0, 1.2, -0.3], gobo: 'window', size: [1.3, 0.7], through: 1.6, color: o.sweep ?? 0xffc070, intensity: T.cabinSweep * K, range: 7, priority: 30, rig: false, keep: 0.6 });
  const lamps = (o.lamps || []).filter(l => Math.abs(l.x) < 10);
  const aim = (L, h, az, el, lux, spread = 0.4) => {
    if (!L.obj.target) return;
    // close in and short-ranged, so that the renderer's light grid keeps it
    const d = 0.8, p = [h[0] + Math.sin(az) * Math.cos(el) * d, h[1] + Math.sin(el) * d, h[2] + Math.cos(az) * Math.cos(el) * d];
    L.obj.position.set(p[0], p[1], p[2]); L.obj.target.position.set(h[0], h[1] - 0.06, h[2]);
    L.obj.angle = Math.max(0.8, Math.atan(spread / d)); L.obj.distance = 1.7; L.k(lux * (d * d + 0.16) * 1.1);
  };
  let kk = 0, held = null;
  S.on((dt, t) => {
    const rig = S.stage.rig, cam = toCar(c, rig.pos), at = toCar(c, rig.at), v = live(S), cue = v?.cue;
    const near = !!v && Math.hypot(cam[0], cam[2]) < 6 && Math.hypot(at[0], at[2]) < 3 && !g.vision;
    // whoever the camera favours, and one other
    const riders = [...g.actors.values()].filter(a => a.ride === 'car' && a.show);
    let best = near && cue !== false ? (riders.includes(rig.who) ? rig.who : null) : null;
    if (near && !best && cue !== false) {
      let bs = 1e9;
      for (const a of riders) { const h = seatHead(g, a.id, c), s = Math.hypot(h[0] - at[0], h[2] - at[2]) - (g.line?.a === a ? 0.3 : 0); if (s < bs) { bs = s; best = a; } }
    }
    const C = cue || {}, want = best ? (g.guest ? 0.4 : cue ? 1 : 0.6) * (C.k ?? 1) : 0, snap = rig.cut || !dt;
    kk = snap ? want : damp(kk, want, 6, dt);
    if (best) {
      const h = seatHead(g, best.id, c), id = rig.key + best.id;
      if (!held || held.id !== id) {
        const view = Math.atan2(cam[0] - h[0], cam[2] - h[2]);
        // by default from ahead and across the car, low enough to pass under a hat brim
        const across = h[0] > 0 ? -1 : 1;
        let az = C.from ?? (across * 0.9);
        if (C.az !== undefined) az = view + C.az;
        else if (C.from === undefined && Math.abs(wrap(az - view)) < 0.8) az = view + (wrap(az - view) >= 0 ? 1.0 : -1.0);
        held = { id, az, view, el: C.el ?? T.cabinKeyElRad, spread: C.spread ?? 0.42 };
        key.obj.color?.set(C.color ?? o.key ?? 0xffd8a8);
      }
      held.h = h; held.c = C; held.a = best;
    }
    if (held && kk > 0.01) {
      const { h, az, view, el, spread, c: Q } = held, side = Math.sign(wrap(az - view)) || 1;
      aim(key, h, az, el, T.cabinKey * K * kk, spread);
      aim(edge, h, Q.edgeFrom ?? view - side * 2.3, 0.35, T.cabinEdge * K * kk * (Q.edge ?? 1), spread);
      const o2 = riders.find(a => a !== held.a);
      if (o2) { const h2 = seatHead(g, o2.id, c); aim(other, h2, h2[0] > 0 ? -0.9 : 0.9, el, T.cabinKey * K * kk * (Q.other ?? 0.45), 0.45); } else other.k(0);
    } else { key.k(0); edge.k(0); other.k(0); }
    dash.k(near ? 1 : 0.5);

    // the nearest street lamp draws a band of light across the cabin
    let L = null, ld = 1e9;
    for (const l of lamps) { const q = Math.abs(l.z - c.pos[2]); if (q < ld) { ld = q; L = l; } }
    if (L) {
      const q = toCar(c, [L.x, L.y, L.z]), e = 1 - smooth((ld - 4) / 9), moving = clamp((c.speed || 0) / 3, 0, 1);
      const s = [clamp(q[0], -3, 3) * 0.7, 2.6, clamp(q[2], -6, 6) * 0.45];
      sweep.obj.position.set(s[0], s[1], s[2]);
      sweep.k(e * moving * (0.4 + 0.6 * S.flashK) * (near ? 1 : 0.5));
    }
  });

  // ---- the dashboard
  const cab = o.kind === 'cab';
  const cells = {
    gauge: [128, 128, (x, w) => { fill(x, '#0c0a08', 0, 0, w, w); dot(x, w / 2, w / 2, w * 0.46, '#3a2c18'); for (let i = 0; i <= 12; i++) { const a = 2.4 + i / 12 * 4.6; x.strokeStyle = '#ffd890'; x.lineWidth = i % 3 ? 2 : 4; x.beginPath(); x.moveTo(w / 2 + Math.cos(a) * 40, w / 2 + Math.sin(a) * 40); x.lineTo(w / 2 + Math.cos(a) * 52, w / 2 + Math.sin(a) * 52); x.stroke(); } x.strokeStyle = '#ff6030'; x.lineWidth = 4; x.beginPath(); x.moveTo(64, 64); x.lineTo(40, 34); x.stroke(); dot(x, 64, 64, 6, '#c8a060'); }],
    radio: [256, 64, (x, w, h) => { fill(x, grad(x, 0, 0, w, 0, '#6a4010', '#e8a040', '#6a4010'), 0, 0, w, h); for (let i = 0; i < 20; i++) fill(x, '#2a1808', 16 + i * 11.5, 14, 2, i % 4 ? 10 : 18); ['55', '70', '100', '140'].forEach((s, i) => type(x, s, 30 + i * 64, 46, 12, { color: '#2a1808' })); fill(x, '#c01808', 150, 6, 4, 52); }],
    meter: [192, 96, (x, w, h) => { fill(x, '#100c08', 0, 0, w, h); for (let i = 0; i < 3; i++) { fill(x, '#e8dcc0', 22 + i * 52, 18, 44, 60); type(x, '085'[i], 44 + i * 52, 48, 40, { font: 'slab', color: '#181410' }); } }],
    ticket: [256, 128, (x, w, h, r) => { fill(x, '#d8c890', 0, 0, w, h); type(x, 'GRAND LOTTERY', w / 2, 30, 22, { font: 'slab', color: '#3a3020', max: w - 30 }); type(x, '500', w * 0.7, 84, 44, { font: 'slab', color: '#8a2018' }); x.strokeStyle = '#3a3020'; x.lineWidth = 2; x.beginPath(); x.arc(60, 84, 26, 0, TAU); for (let i = 0; i < 8; i++) { x.moveTo(60, 84); x.lineTo(60 + Math.cos(i) * 26, 84 + Math.sin(i) * 26); } x.stroke(); grime(x, w, h, r, 8); }],
    licence: [192, 128, (x, w, h, r) => { fill(x, '#d8d4c0', 0, 0, w, h); fill(x, '#6a6458', 12, 30, 60, 80); dot(x, 42, 60, 14, '#2a2620'); fill(x, '#2a2620', 22, 80, 40, 30); type(x, 'HACK LICENCE', w / 2, 16, 14, { color: '#222' }); for (let i = 0; i < 6; i++) fill(x, '#555', 84, 36 + i * 12, 90 - (i % 3) * 14, 4); grime(x, w, h, r, 6); }],
    note: [128, 160, (x, w, h, r) => { fill(x, '#d8d0b8', 0, 0, w, h); for (let i = 0; i < 9; i++) { fill(x, 'rgba(60,80,140,.4)', 8, 24 + i * 14, w - 16, 1); fill(x, 'rgba(30,30,40,.6)', 14, 18 + i * 14, 40 + r() * 60, 3); } }],
    beach: [384, 256, beach],
  };
  const art = o.art;
  if (art) for (const n in cells) if (art.has(n)) delete cells[n];
  const A = S.atlas(cells, { w: 512, cap: 512, bg: '#000' });
  S.def('cabLit', S.paint(A.tex, { lit: 0.9, rough: 0.4, color: 0x404040 }));
  const B = art || A, litB = art ? 'cabLit2' : 'cabLit';
  if (art) S.def('cabLit2', S.paint(art.tex, { lit: 0.7, rough: 0.3, color: 0x404040 }));
  S.def('cabPaper', S.paint(B.tex, { lit: art ? 0.2 : 0.12, rough: 0.8, side: THREE.DoubleSide }));
  // a slip of paper, lifting a little at its edges
  const paper = (m, n, x, z, w, d, yaw, y = DASH + 0.002) => m.at(x, y, z, yaw, () => {
    m.use('cabPaper'); const uv = B.uv(B.has?.(n) || !art ? n : 'ticket');
    if (!art || S.lo) { m.flat(0, 0, 0, w, d, { uv }); return; }
    m.grid(6, 3, (u, v) => [(u - 0.5) * w, 0.004 * (Math.abs(u - 0.5) * 2) ** 3 + 0.0015 * Math.sin(v * PI) * (1 - Math.abs(u - 0.5) * 2), (0.5 - v) * d], { uv });
  });

  S.into('car', m => {
    m.at(0, 0, 0.525, PI, () => {
      // in this frame x runs toward the passenger
      m.use('cabLit').disc(-0.4, 0.94, 0.004, 0.052, { uv: A.uv('gauge'), n: 20 }).disc(-0.26, 0.94, 0.004, 0.037, { uv: A.uv('gauge'), n: 16 });
      m.use('chrome').hoop(-0.4, 0.94, 0.004, 0.054, 0.005, { m: 4, n: 20 }).hoop(-0.26, 0.94, 0.004, 0.039, 0.004, { m: 4, n: 16 });
      m.use('cabLit').card(0, 0.95, 0.004, 0.2, 0.05, A.uv('radio'));
      m.use('chrome'); for (const s of [-1, 1]) m.cyl(s * 0.13, 0.95, 0.012, 0.016, 0.024, { axis: 'z', n: 10 });
      m.m('paint', 0x1c1a18).on(0.42, 0.88, 0.34, 0.12, 0.006); m.use('chrome').on(0.42, 0.975, 0.05, 0.012, 0.016);
      m.use('chrome').on(0, 1.012, 1.5, 0.008, 0.006, { bev: 0 });
    });
    // a stalk for the mirror
    if (!o.own) m.use('chrome').rod([0, 1.42, 0.36], [0, 1.56, 0.42], 0.008);
    if (cab) {
      // fare meter
      m.at(-0.5, DASH, 0.64, PI + 0.25, () => {
        if (put(m, 'meter', 0, 0, 0, 0, { main: ['glaze', 0x1a1a1a], brass: 'chrome', trim: ['paint', 0x8a1c14] }, { hero: true })) { m.use(litB).card(0, 0.065, 0.061, 0.15, 0.075, B.uv('meter')); return; }
        m.m('paint', 0x1a1a1a).box(0, 0, 0, 0.2, 0.13, 0.12, { bev: 0.012 });
        m.use(litB).card(0, 0.065, 0.062, 0.15, 0.075, B.uv('meter'));
        m.use('chrome').rod([0.11, 0.06, 0], [0.13, 0.06, 0.05], 0.008);
      });
      if (art) {
        paper(m, 'ticket', -0.045, 0.6, 0.12, 0.06, PI + 0.75, DASH + 0.003);
        paper(m, 'ticket2', 0.0, 0.67, 0.12, 0.06, PI + 0.2);
        paper(m, 'note', -0.29, 0.61, 0.08, 0.1, PI - 0.2);
        paper(m, 'ticket2', -0.3, 0.69, 0.11, 0.055, PI + 0.1, DASH + 0.004);
      } else {
        paper(m, 'ticket', -0.31, 0.62, 0.13, 0.065, PI + 0.3);
        paper(m, 'note', 0.02, 0.66, 0.08, 0.1, PI - 0.4);
        paper(m, 'ticket', 0.06, 0.6, 0.1, 0.05, PI + 0.1, DASH + 0.004);
      }
      // licence on the back of the front seat
      m.at(-0.05, 0.93, -0.27, PI, () => { m.use('chrome').cbox(0, 0, 0, 0.17, 0.12, 0.01); m.use('cabPaper').card(0, 0, 0.007, 0.15, 0.1, B.uv('licence')); }, 0.2);
      // coins
      m.m('gilt', 0xa08850); for (let i = 0; i < 5; i++) if (!put(m, 'coin', 0.1 + (i % 3) * 0.025, DASH + (i > 2 ? 0.003 : 0), 0.58 + (i % 2) * 0.02, i, {}, { light: true })) m.cyl(-0.02 + (i % 3) * 0.025, DASH + (i > 2 ? 0.003 : 0), 0.58 + (i % 2) * 0.02, 0.011, 0.003, { fixed: 10 });
    } else {
      // a police wireless under the dash and its handset
      m.m('paint', 0x1a1c1a).box(0, 0.74, 0.62, 0.26, 0.1, 0.16, { bev: 0.01 });
      m.glow(0xff4020, 1.5).ball(-0.08, 0.79, 0.538, 0.008, { rows: 3 });
      m.m('paint', 0x111111).cbox(-0.16, 0.93, 0.5, 0.05, 0.08, 0.035, { bev: 0.01 });
      m.cable([-0.16, 0.89, 0.5], [-0.1, 0.78, 0.55], 0.005, 0.08);
      paper(m, 'note', -0.3, 0.64, 0.1, 0.13, PI + 0.2);
      m.m('matte', 0x8a7048).box(0.02, DASH, 0.66, 0.3, 0.015, 0.2, { yaw: 0.1, bev: 0 });
    }
  }, { shadow: false });
  if (cab) globe(S, B, !!art);
  if (o.own) { glass(S, c, node); if (o.haze) haze(S, c, node, o.haze); }
  mirror(S, c, node);
}

// The painted back of the souvenir: sky, sea and a bather.
function beach(x, w, h) {
  fill(x, grad(x, 0, 0, 0, h, '#3a5ad0', '#b8c8f0', '#f0f2f4', '#f0f2f4'), 0, 0, w, h);
  for (const [cx, cy, r] of [[110, 50, 24], [150, 40, 30], [190, 52, 22], [270, 56, 22], [300, 50, 24]]) dot(x, cx, cy, r, 'rgba(255,255,255,.85)');
  fill(x, grad(x, 0, h * 0.8, 0, h, '#3a7ac8', '#1a3a88'), 0, h * 0.8, w, h * 0.2);
  x.save(); x.translate(w * 0.42, h * 0.56); x.rotate(-0.12);
  for (const [s, y] of [['SHELL', -26], ['BEACH', 26]]) { type(x, s, 3, y + 3, 42, { font: 'fat', color: '#ffffff', track: 0.03, max: 160 }); type(x, s, 0, y, 42, { font: 'fat', color: '#c8281c', track: 0.03, max: 160 }); }
  x.restore();
  // the bather
  x.save(); x.translate(w * 0.74, h * 0.6); x.scale(0.85, 0.85); x.translate(0, -170);
  const bx = 0; x.lineCap = 'round';
  x.strokeStyle = '#e0a888'; x.lineWidth = 12; x.beginPath(); x.moveTo(bx - 6, 190); x.lineTo(bx - 10, 236); x.moveTo(bx + 6, 190); x.lineTo(bx + 12, 236); x.moveTo(bx + 10, 140); x.lineTo(bx + 34, 104); x.moveTo(bx - 10, 142); x.lineTo(bx - 24, 176); x.stroke();
  fill(x, '#d02a20', bx - 14, 136, 28, 58); dot(x, bx, 120, 14, '#e0a888'); x.fillStyle = '#e8c060'; x.beginPath(); x.arc(bx, 116, 16, PI, 0); x.fill(); x.restore();
}

// A snow globe of Shell Beach.
function globe(S, A, art) {
  const R = 0.052, root = S.group(GLOBE, S.node('car'), PI + 0.35);
  S.def('cabBeach', S.paint(A.tex, { lit: art ? 1.05 : 0.7, rough: 0.4, color: 0x303030 }));
  root.scale.setScalar(1.15);
  S.part(m => {
    const made = has(m, 'globe');
    if (made) {
      // one soft light from above left is carried in the finish, so that the keepsake reads in the dark cab
      const fin = S.ext(S.paint(null, { rough: 0.35, color: 0x808080 }), 'keepsake', {
        vp: 'varying vec3 vKeep; varying vec3 vKeepN;', v: 'vKeep = position; vKeepN = normal;',
        fp: 'varying vec3 vKeep; varying vec3 vKeepN; float keepH(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }',
        emit: `{
          vec3 n = normalize(vKeepN);
          float inside = step(0.0204, vKeep.y) * step(length(vKeep.xz), 0.0499);
          // the turned foot is rounder than its packed normals
          vec2 rd = normalize(vKeep.xz + 1e-6) * length(n.xz); n = normalize(mix(vec3(rd.x, n.y, rd.y), n, inside));
          float key = 0.35 + 0.65 * max(dot(n, normalize(vec3(-0.5, 0.8, 0.45))), 0.0);
          float grain = mix(1.0, 0.88 + 0.24 * keepH(floor(vKeep * 1400.0)), inside * step(0.75, vColor.r / max(vColor.b, 0.001)));
          totalEmissiveRadiance += vColor.rgb * key * grain * mix(vec3(0.24, 0.24, 0.23), vec3(0.30, 0.34, 0.50) * mix(1.0, 0.7, smoothstep(0.03, -0.03, vKeep.z)), inside);
        }`,
      });
      S.def('keepsake', fin);
      put(m, 'globe', 0, 0, 0, 0, { main: ['keepsake', 0xd8d4c8], wood: ['keepsake', 0xb8b8c0], trim: ['keepsake', 0x5a6cb0], glass: art ? pic(['cabBeach', A.uv('beach')]) : null }, { hero: true, dark: 0.6 });
    } else {
    m.m('glaze', 0xd8d4c8).lathe(0, 0, 0, [[0, 0], [R * 1.12, 0], [R * 1.14, 0.006], [R * 1.08, 0.018], [R * 0.95, 0.022], [0, 0.022]], { n: 32 });
    m.m('matte', 0xd8c890).ball(0, 0.02, 0, R * 0.9, { from: 0, sy: 0.25, rows: 4 });
    m.m('glaze', 0x3a68b8);
    for (let i = 0; i < 11; i++) { const a = (i / 10 - 0.5) * 2.4; m.ball(Math.sin(a) * R * 0.74, 0.026, Math.cos(a) * R * 0.74, 0.004 + (i % 2) * 0.0015, { rows: 4, sy: 0.7 }); }
    }
    if (art && made) {
      const at = (u, v) => { const a = (0.5 - u) * 3.5, e = -0.36 + v * 1.92, rr = R * 0.98; return [Math.sin(a) * Math.cos(e) * rr, 0.04 + Math.sin(e) * rr * 1.15, -Math.cos(a) * Math.cos(e) * rr]; };
      m.m('matte', 0x2a3a80).grid(12, 8, at);
      return;
    }
    // the painted card inside the glass
    const uv = A.uv('beach'), y0 = 0.026, hh = 0.066, ww = 0.094, edge = [];
    for (let i = 0; i <= 12; i++) { const y = y0 + i / 12 * hh, e = (y - 0.04) / (R * 1.15); edge.push([Math.min(ww / 2, Math.sqrt(Math.max(0.00002, (R * 0.96) ** 2 * (1 - e * e) - 0.012 ** 2))), y]); }
    const outline = [...edge, ...edge.slice().reverse().map(([x, y]) => [-x, y])], du = ww / (uv[2] - uv[0]), dv = hh / (uv[3] - uv[1]);
    m.use('cabBeach').shape(outline, -0.012, { uv: [-ww / 2 - uv[0] * du, y0 - uv[1] * dv, du, dv] });
    m.m('matte', 0x2a3a80).at(0, 0, -0.013, PI, () => m.shape(outline, 0));
  }, { parent: root, shadow: false });
  // glass
  const glass = S.shader('varying vec3 vN; varying vec3 vV; varying vec3 vO; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vO = position / 0.052; gl_Position = projectionMatrix * mv; }',
    `uniform float uT; varying vec3 vN; varying vec3 vV; varying vec3 vO; void main(){ vec3 n = normalize(vN); float f = pow(1.0 - max(dot(n, normalize(vV)), 0.0), 3.0);
      vec3 r = reflect(-normalize(vV), n); float d = dot(r, normalize(vec3(-0.35, 0.95, 0.1)));
      float s = 0.6 * smoothstep(0.985, 0.995, d) + 0.1 * smoothstep(0.8, 1.0, d);
      float band = smoothstep(0.08, 0.0, abs(fract(r.x * 0.5 + uT * 0.35) - 0.5)) * smoothstep(0.0, 0.4, r.y);
      // the bubble of air caught under the crown
      float air = exp(-pow((vO.y - 1.06) / 0.012, 2.0)) * 0.5 + smoothstep(1.06, 1.1, vO.y) * 0.06;
      gl_FragColor = vec4(vec3(0.3, 0.42, 1.0) * f * 0.4 + vec3(1.0) * s * 0.6 + vec3(1.0, 0.8, 0.5) * band * 0.2 + vec3(0.7, 0.8, 1.0) * air + vec3(0.025, 0.035, 0.08), 1.0); }`, {}, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const shell = S.mesh(new THREE.SphereGeometry(R, 48, 24, 0, TAU, 0, PI * 0.62).scale(1, 1.15, 1), glass, [0, 0.04, 0], root); shell.renderOrder = 5; shell.userData.noBake = true;
  // glitter drifting down
  const r = rng(4), n = S.tier(0, 10, 40), flakes = S.many(m => m.glow(0xffffff, 0.45).cbox(0, 0, 0, 1, 1, 0.3), n, { parent: root });
  const F = Array.from({ length: n }, () => [r() * TAU, r() * R * 0.75, r(), r.range(0.03, 0.08), r.range(0.0006, 0.0013)]);
  // a little light over the dashboard while the camera is close to it
  const [gx, gy, gz] = GLOBE, car = S.thing('car');
  const over = S.light(gx + 0.25, gy + 0.4, gz - 0.2, { parent: S.node('car'), dynamic: true, bounce: false, haze: 0, vol: 0, cast: false, priority: 30, rig: false, target: [gx, gy, gz], angle: 0.7, penumbra: 0.9, color: 0xd8dcc0, intensity: 0.5, range: 1.6, min: 1 });
  over.k(0);
  S.on((dt, t) => {
    if (S.stage?.rig) { const q = toCar(car, S.stage.rig.pos); over.k(live(S) && Math.hypot(q[0] - gx, q[1] - gy, q[2] - gz) < 0.6 ? 1 : 0); }
    F.forEach(([a, d, p, w, s], i) => { const u = (p + t * w) % 1, y = 0.03 + (1 - u) * 0.06, rr = d * Math.sqrt(Math.max(0, 1 - ((y - 0.03) / 0.07) ** 2)); flakes.put(i, Math.sin(a + t * 0.3) * rr, y, Math.cos(a + t * 0.3) * rr, t, a, 0, s); });
    flakes.done();
    root.rotation.z = Math.sin(t * 11) * 0.01 * S.motion * clamp((S.thing('car').speed || 0) / 8, 0, 1);
  });
}

// For the shot that seems to look into the driving mirror: a dark surround with a rounded opening,
// held before the lens while a camera tagged 'mirror' is live.
function mirror(S, c, node) {
  const mat = S.shader('varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    `uniform float uT, uA; varying vec2 vP;
    void main(){
      vec2 p = vP * vec2(uA, 1.0) * 2.0; vec2 b = vec2(min(uA * 0.8, 1.2), 0.36) - 0.14;
      vec2 q = abs(p) - b; float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.14;
      // the street beyond the glass, far out of focus
      float n = 0.5 + 0.25 * sin(p.x * 1.7 + uT * 0.3 + sin(p.y * 2.3)) + 0.25 * sin(p.x * 3.1 - p.y * 1.9 - uT * 0.2);
      vec2 q1 = vec2(fract(p.x * 0.45 + uT * 0.04) - 0.5, p.y * 0.45 - 0.28), q2 = vec2(fract(p.x * 0.3 + 0.4 + uT * 0.025) - 0.5, p.y * 0.3 + 0.22);
      float l = exp(-dot(q1, q1) * 60.0) + 0.6 * exp(-dot(q2, q2) * 80.0);
      vec3 back = vec3(0.06, 0.075, 0.055) * (0.7 + 0.6 * n) * (1.0 - 0.4 * length(vP)) + vec3(0.08, 0.08, 0.05) * l;
      float rim = smoothstep(0.07, 0.05, d) * step(0.0, d);
      vec3 col = mix(back, vec3(0.008) + vec3(0.12, 0.11, 0.08) * smoothstep(0.2, 0.6, p.y) * smoothstep(0.06, 0.02, d), rim);
      float stalk = step(abs(p.x), 0.05) * step(0.4, p.y); col = mix(col, vec3(0.008), stalk * step(0.05, d));
      float a = smoothstep(-0.01, 0.01, d);
      float sheen = (1.0 - a) * (0.05 * smoothstep(0.3, 0.0, abs(p.x * 0.6 + p.y - 0.3)) + 0.5 * smoothstep(-0.12, 0.0, d));
      gl_FragColor = vec4(col * a + vec3(0.004) * sheen, max(a, sheen * 0.8));
    }`, { uA: 1.78 }, { transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
  const me = S.mesh(new THREE.PlaneGeometry(1, 1), mat, null, node); me.visible = false; me.renderOrder = 50; me.frustumCulled = false; me.userData.noBake = true;
  const to = new THREE.Vector3();
  S.on(() => {
    const on = c.view === 'mirror' && S.g.time - c.viewAt < 0.2 && !!S.g.cam.shot;
    me.visible = on; if (!on) return;
    const cam = S.R.camera, d = 0.16, h = 2 * Math.tan(cam.fov * PI / 360) * d;
    const P = new THREE.Vector3(...c.viewFrom); to.set(...c.viewTo);
    const dir = to.clone().sub(P).normalize();
    me.position.copy(P).addScaledVector(dir, d); me.scale.set(h * cam.aspect * 1.02, h * 1.02, 1);
    node.updateMatrixWorld(true); me.lookAt(new THREE.Vector3(...toWorld(c, c.viewFrom)));
    mat.uniforms.uA.value = cam.aspect;
  });
}

// The driving mirror. The one built into the car is taken out, and ours is put away for shots it would cross.
function glass(S, c, node) {
  let cut = false;
  const strip = () => {
    cut = true;
    for (const me of c._car.userData.parts?.body?.children || []) {
      const g0 = me.geometry, P = g0?.attributes.position, I = g0?.index;
      if (!P || !I || g0.groups.length) continue;
      const inside = i => Math.abs(P.getX(i)) < 0.1 && Math.abs(P.getY(i) - 1.4) < 0.035 && Math.abs(P.getZ(i) - 0.35) < 0.02, keep = [];
      for (let i = 0; i < I.count; i += 3) { const a = I.getX(i), b = I.getX(i + 1), d = I.getX(i + 2); if (!(inside(a) && inside(b) && inside(d))) keep.push(a, b, d); }
      if (keep.length === I.count) continue;
      const g1 = new THREE.BufferGeometry(); for (const n in g0.attributes) g1.setAttribute(n, g0.attributes[n]);
      g1.setIndex(keep); g1.boundingSphere = g0.boundingSphere; g1.boundingBox = g0.boundingBox;
      me.geometry = g1; S.end(() => { me.geometry = g0; });
    }
  };
  const M = [0, 1.41, 0.36];
  const part = S.part(m => {
    m.m('paint', 0x1a1a1a).cbox(0, 0, 0, 0.2, 0.065, 0.02, { bev: 0.008 });
    m.use('chrome').cbox(0, 0, -0.008, 0.204, 0.069, 0.006, { bev: 0 });
    m.glow(0x8a9078, 0.35).at(0, 0, -0.012, PI, () => m.face(0, 0, 0, 0.186, 0.052));
    m.m('paint', 0x1a1a1a).rod([0, 0.02, 0.005], [0, 0.16, 0.06], 0.008);
  }, { parent: node, at: M, shadow: false });
  S.on(() => { if (!cut && c._car) strip(); const v = live(S); part.visible = !(v?.subject && v.tag !== 'glass'); });
}

// A soft luminous haze carried round the car, so that faces stand dark against the windows.
function haze(S, c, node, o) {
  const col = new THREE.Vector3(...o.color);
  const mat = S.shader('varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    `uniform vec3 uC; uniform float uK, uT, uRun; uniform sampler2D tN; varying vec3 vP;
    void main(){
      vec3 d = normalize(vP); float a = atan(d.x, d.z);
      float n = texture2D(tN, vec2(a * 0.32 + uRun * 0.004 * sign(d.x), d.y * 0.8 + uT * 0.004)).r;
      float band = exp(-pow(abs(d.y - 0.03) * 4.5, 2.0));
      float lamps = smoothstep(0.62, 0.8, texture2D(tN, vec2(a * 0.16 + uRun * 0.01 * sign(d.x), 0.3)).g);
      gl_FragColor = vec4(uC * uK * band * (0.55 + 0.7 * n + 0.8 * lamps), 1.0);
    }`, { uC: col, uK: 0, uRun: 0, tN: S.noise() }, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide });
  const me = S.mesh(new THREE.SphereGeometry(o.r || 9, 24, 12), mat, [0, 1.3, 0], node); me.renderOrder = 1; me.userData.noBake = true; me.frustumCulled = false;
  S.on(() => {
    const rig = S.stage.rig, v = live(S), cam = toCar(c, rig.pos);
    const inside = v && Math.abs(cam[0]) < 1.2 && Math.abs(cam[2]) < 1.6 && cam[1] < 1.8;
    const k = inside ? (o.k ?? 1) * (v.cue?.haze ?? 1) : 0;
    mat.uniforms.uK.value = k; mat.uniforms.uRun.value = c.pos[2]; me.visible = k > 0;
  });
}
