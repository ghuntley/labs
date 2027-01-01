// Painted boards, enamel notices and chalk, lettered on one canvas atlas.
import * as THREE from 'three';
import { Builder, L } from './build.js';
import { rng } from '../coal.js';
import * as M from '../mine.js';
import { RANKS } from '../career.js';

const SLAB = '"Alfa Slab One", Georgia, serif', COND = 'Oswald, "Arial Narrow", sans-serif', TYPE = '"Courier Prime", "Courier New", monospace';

function grime(x, w, h, r, k = 1) {
  for (let i = 0; i < 260 * k; i++) {
    x.fillStyle = `rgba(${r() < 0.7 ? '20,14,10' : '90,60,30'},${r() * 0.12})`;
    x.beginPath(); x.arc(r() * w, r() * h, 2 + r() * 26, 0, 7); x.fill();
  }
  for (let i = 0; i < 18 * k; i++) {
    const px = r() * w, g = x.createLinearGradient(0, 0, 0, h * (0.3 + r() * 0.7));
    g.addColorStop(0, 'rgba(30,20,10,0.28)'); g.addColorStop(1, 'rgba(30,20,10,0)');
    x.fillStyle = g; x.fillRect(px, 0, 2 + r() * 8, h);
  }
  const g = x.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.7);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(10,6,4,0.6)');
  x.fillStyle = g; x.fillRect(0, 0, w, h);
}
function fit(x, text, font, size, maxW, weight = '') {
  let s = size;
  do { x.font = `${weight} ${s}px ${font}`; s -= 2; } while (x.measureText(text).width > maxW && s > 8);
}
function planks(x, w, h, r, base = [92, 70, 50]) {
  const n = Math.max(2, Math.round(h / 60));
  for (let i = 0; i < n; i++) {
    const t = 0.8 + r() * 0.3;
    x.fillStyle = `rgb(${base.map((v) => v * t)})`; x.fillRect(0, (i * h) / n, w, h / n);
    for (let k = 0; k < 40; k++) { x.fillStyle = `rgba(20,10,5,${r() * 0.18})`; x.fillRect(r() * w - 50, (i * h) / n + (r() * h) / n, 60 + r() * 200, 1 + r() * 2); }
    x.fillStyle = 'rgba(0,0,0,0.6)'; x.fillRect(0, (i * h) / n, w, 2);
  }
}
const centre = (x) => { x.textAlign = 'center'; x.textBaseline = 'middle'; };

const STYLES = {
  painted(x, w, h, r, [a, b]) {
    planks(x, w, h, r); centre(x);
    x.fillStyle = 'rgba(232,222,196,0.88)';
    fit(x, a, SLAB, h * (b ? 0.42 : 0.55), w * 0.88); x.fillText(a, w / 2, h * (b ? 0.4 : 0.54));
    if (b) { fit(x, b, COND, h * 0.2, w * 0.86, '500'); x.fillText(b, w / 2, h * 0.78); }
    grime(x, w, h, r);
  },
  enamel(x, w, h, r, [a, b, c], col = '#7d1a12') {
    x.fillStyle = '#d8d0b8'; x.fillRect(0, 0, w, h);
    x.fillStyle = col; x.fillRect(8, 8, w - 16, h * 0.36);
    x.strokeStyle = '#1b1b1b'; x.lineWidth = 5; x.strokeRect(8, 8, w - 16, h - 16);
    centre(x); x.fillStyle = '#e8e0c8'; fit(x, a, COND, h * 0.27, w * 0.86, '700'); x.fillText(a, w / 2, 8 + h * 0.19);
    x.fillStyle = '#1b1b1b';
    fit(x, b, COND, h * 0.17, w * 0.86, '600'); x.fillText(b, w / 2, h * (c ? 0.58 : 0.68));
    if (c) { fit(x, c, COND, h * 0.12, w * 0.86, '500'); x.fillText(c, w / 2, h * 0.8); }
    for (const [i, j] of [[20, 20], [w - 20, 20], [20, h - 20], [w - 20, h - 20]]) { x.fillStyle = '#222'; x.beginPath(); x.arc(i, j, 5, 0, 7); x.fill(); }
    for (let i = 0; i < 14; i++) { x.fillStyle = '#2a1a10'; x.beginPath(); x.arc(r() < 0.5 ? r() * w : r() < 0.5 ? 6 : w - 6, r() < 0.5 ? r() * h : h - r() * 20, 2 + r() * 7, 0, 7); x.fill(); }
    grime(x, w, h, r, 0.8);
  },
  chalk(x, w, h, r, lines) {
    x.fillStyle = '#1d201f'; x.fillRect(0, 0, w, h);
    x.strokeStyle = '#5a4430'; x.lineWidth = 16; x.strokeRect(0, 0, w, h);
    for (let i = 0; i < 30; i++) { x.fillStyle = 'rgba(255,255,255,0.025)'; x.beginPath(); x.ellipse(r() * w, r() * h, 60, 20, r(), 0, 7); x.fill(); }
    x.fillStyle = 'rgba(235,235,225,0.85)'; x.textBaseline = 'middle'; x.textAlign = 'left';
    lines.forEach((l, i) => { fit(x, l, i ? TYPE : COND, i ? h * 0.1 : h * 0.14, w - 60, i ? '700' : '600'); x.fillText(l, 30, h * (0.17 + i * 0.155)); });
    grime(x, w, h, r, 0.4);
  },
  arrow(x, w, h, r, [a, dir]) {
    planks(x, w, h, r, [80, 62, 46]); centre(x);
    x.fillStyle = 'rgba(232,222,196,0.9)';
    const up = a.endsWith('^'), t = up ? a.slice(0, -1) : a, has = dir || up, aw = has ? h * 0.75 : 0;
    const left = dir < 0 || up;
    fit(x, t, COND, h * 0.58, w * 0.9 - aw, '700'); x.fillText(t, w / 2 + (left ? aw / 2 : -aw / 2), h * 0.54);
    if (has) {
      x.save(); x.translate(left ? h * 0.55 : w - h * 0.55, h / 2); x.rotate(up ? -Math.PI / 2 : dir < 0 ? Math.PI : 0); x.scale(h / 100, h / 100);
      x.beginPath(); x.moveTo(-28, -8); x.lineTo(2, -8); x.lineTo(2, -24); x.lineTo(30, 0); x.lineTo(2, 24); x.lineTo(2, 8); x.lineTo(-28, 8); x.closePath(); x.fill(); x.restore();
    }
    grime(x, w, h, r, 0.6);
  },
  papers(x, w, h, r) {
    x.fillStyle = '#3b3a2c'; x.fillRect(0, 0, w, h);
    const notes = [['NOTICE', 'Quota revised', 'upward.'], ['LOST', 'One (1) canary.', 'Answers to "Sir".'], ['MEMO', 'Lumps must be', 'stowed square.'], ['SHIFT ROTA', 'Mon–Sat: You', 'Sun: Also you'], ['REWARD', 'For the return of', 'the Deputy’s pencil'], ['SAFETY', 'Days without', 'incident: 0']];
    notes.forEach((n, i) => {
      x.save(); x.translate(w * (0.18 + (i % 3) * 0.32), h * (0.27 + Math.floor(i / 3) * 0.47)); x.rotate((r() - 0.5) * 0.14);
      const pw = w * 0.27, ph = h * 0.4;
      x.fillStyle = ['#cfc4a4', '#c9b48a', '#b9b8a8'][i % 3]; x.fillRect(-pw / 2, -ph / 2, pw, ph);
      centre(x); x.fillStyle = i === 5 ? '#7d1a12' : '#222';
      fit(x, n[0], SLAB, ph * 0.17, pw * 0.85); x.fillText(n[0], 0, -ph * 0.28);
      x.fillStyle = '#222'; fit(x, n[1], TYPE, ph * 0.11, pw * 0.88, '700'); x.fillText(n[1], 0, -ph * 0.04); x.fillText(n[2], 0, ph * 0.1);
      for (let k = 0; k < 3; k++) x.fillRect(-pw * 0.38, ph * (0.24 + k * 0.07), pw * (0.5 + r() * 0.26), 2);
      x.fillStyle = '#811'; x.beginPath(); x.arc(0, -ph * 0.44, 5, 0, 7); x.fill();
      x.restore();
    });
    grime(x, w, h, r, 0.5);
  },
  dial(x, w, h, r) {
    const c = w / 2;
    x.fillStyle = '#d9d2bc'; x.fillRect(0, 0, w, h);
    x.strokeStyle = x.fillStyle = '#1a1a1a'; centre(x);
    for (let i = 0; i <= 50; i++) {
      const a = (-225 + (i / 50) * 270) * (Math.PI / 180), big = i % 5 === 0;
      x.lineWidth = big ? 5 : 2; x.beginPath();
      x.moveTo(c + Math.cos(a) * c * 0.9, c + Math.sin(a) * c * 0.9); x.lineTo(c + Math.cos(a) * c * (big ? 0.76 : 0.83), c + Math.sin(a) * c * (big ? 0.76 : 0.83)); x.stroke();
      if (i % 10 === 0) { x.font = `700 ${w * 0.085}px ${COND}`; x.fillText(String(i * 2), c + Math.cos(a) * c * 0.62, c + Math.sin(a) * c * 0.62); }
    }
    x.font = `${w * 0.06}px ${SLAB}`; x.fillText('KILOGRAMS', c, c + c * 0.42);
    x.font = `500 ${w * 0.045}px ${COND}`; x.fillText('BLACKHOLLOW CO. · CERTIFIED HONEST', c, c + c * 0.62);
    grime(x, w, h, r, 0.4);
  },
};

export function buildSigns(engine, world) {
  const S = 2048, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const x = cv.getContext('2d'), r = rng(8);
  let cx = 0, cy = 0, rowH = 0;
  const builders = new Map();
  const slot = (w, h, draw) => {
    if (cx + w > S) { cx = 0; cy += rowH + 4; rowH = 0; }
    x.save(); x.translate(cx, cy); x.beginPath(); x.rect(0, 0, w, h); x.clip(); draw(x, w, h, r); x.restore();
    const uv = [cx / S, cy / S, (cx + w) / S, (cy + h) / S];
    cx += w + 4; rowH = Math.max(rowH, h);
    return uv;
  };
  // place a sign of `wm` metres wide centred at p, facing yaw (its front looks along (sin, cos))
  const put = (style, text, px, wm, p, yaw, o = {}) => {
    const [w, h] = px, uv = slot(w, h, (x, w, h, r) => STYLES[style](x, w, h, r, text, o.col));
    const hm = (wm * h) / w;
    const key = o.parent || Math.floor(p[0] / 16) + ',' + Math.floor(p[2] / 16);
    let b = builders.get(key);
    if (!b) builders.set(key, (b = { b: new Builder(), back: new Builder(), parent: o.parent, d: o.d }));
    b.b.mat(L.flat, [0.62, 0.62, 0.62], o.rough ?? 0.8, 0, o.emit ?? 0.015);
    b.b.push(p[0], p[1], p[2], yaw, 0, o.roll || 0);
    if (o.round) {
      const n = 32, c0 = b.b.vert(0, 0, 0, 0, 0, 1, (uv[0] + uv[2]) / 2, (uv[1] + uv[3]) / 2);
      for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2; b.b.vert(Math.cos(a) * wm / 2, Math.sin(a) * wm / 2, 0, 0, 0, 1, (uv[0] + uv[2]) / 2 + (Math.cos(a) * (uv[2] - uv[0])) / 2, (uv[1] + uv[3]) / 2 - (Math.sin(a) * (uv[3] - uv[1])) / 2); }
      for (let i = 0; i < n; i++) b.b.idx.push(c0, c0 + 1 + i, c0 + 2 + i);
    } else {
      b.b.quad([-wm / 2, -hm / 2, 0.022], [wm / 2, -hm / 2, 0.022], [wm / 2, hm / 2, 0.022], [-wm / 2, hm / 2, 0.022], uv);
      b.back.mat(L.wood, [0.4, 0.36, 0.32], 0.9); b.back.push(p[0], p[1], p[2], yaw, 0, o.roll || 0); b.back.box(wm + 0.03, hm + 0.03, 0.04, 0, 0, 0);
      if (o.hang) { b.back.mat(L.iron, [0.4, 0.4, 0.4], 0.6, 0.5); for (const s of [-0.38, 0.38]) b.back.box(0.015, o.hang, 0.015, s * wm, hm / 2 + o.hang / 2, 0); }
      if (o.post) for (const s of [-0.4, 0.4]) b.back.box(0.07, p[1] - o.post + 0.1, 0.07, s * wm, -(p[1] - o.post) / 2, -0.05);
      b.back.pop();
    }
    b.b.pop();
  };

  // Large pieces first for tidy packing.
  put('painted', ['BLACKHOLLOW No. 4', 'THROUGH THESE GATES PASS THE FINEST COLLIERS AVAILABLE'], [1020, 250], 3.4, [0.3, 3.05, -2.6], 0, { hang: 0.8 });
  put('papers', null, [760, 500], 1.52, [M.STATIONS.board.x + Math.sin(world.boardYaw) * 0.012, 1.5, M.STATIONS.board.z + Math.cos(world.boardYaw) * 0.012], world.boardYaw);
  const d = world.dial;
  put('dial', null, [400, 400], 0.7, [d.x + Math.sin(d.ry) * 0.075, d.y, d.z + Math.cos(d.ry) * 0.075], d.ry, { round: true, rough: 0.4, emit: 0.12 });
  put('painted', ['COMPANY STORE', 'SCRIP ONLY · NO CREDIT · NO REFUNDS · NO'], [800, 200], 2.9, [-4.6, 2.38, 1.2], Math.PI / 2);
  put('painted', ['WEIGHBRIDGE'], [600, 130], 1.7, [4.6, 2.75, -0.6], -1.0, { hang: 0.9 });
  put('enamel', ['CAUTION', 'MIND THE CAGE', 'SIGNAL: 2 TO RAISE · 3 TO LOWER · 1 TO COMPLAIN'], [420, 260], 0.9, [-2.3, 1.75, 5.98], Math.PI + 0.1);
  put('chalk', ['THIS WEEK’S QUOTA', 'Coal ........ MORE', 'Slack ....... LESS', 'Complaints .. NIL', 'Ponies ...... 0 (retired)'], [420, 320], 1.2, [5.95, 1.9, 3.4], -Math.PI / 2 - 0.1);
  put('enamel', ['NOTICE', 'ALL COAL TO BE CARRIED BY HAND', 'THE PONY HAS BEEN PROMOTED'], [420, 260], 0.9, [2.2, 1.6, 6.1], Math.PI + 0.1, { col: '#1f3d5a' });

  // Waymarks hang from the cap of a timber set, or stand on a post against the rib.
  const hangOn = (a, b2, t, text, dir, o = {}) => {
    const road = M.ROADS.find((r) => r.a === a && r.b === b2);
    let best = null;
    for (const q of world.sets) if (q.road === road && (!best || Math.abs(q.t - t) < Math.abs(best.t - t))) best = q;
    if (!best) return;
    const back = o.back ? -1 : 1, off = o.off || 0;
    // facing back up the road toward those coming down it
    const fx = -road.ux * back, fz = -road.uz * back, yaw = Math.atan2(fx, fz);
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);
    const wm = o.w || 1.15, [style, px] = o.style ? [o.style, [420, 260]] : ['arrow', [420, 100]];
    if (o.style) {
      // nailed flat to a post, turned to face the traffic but kept out of the headroom
      const sd = Math.sign(off), px2 = best.x + rx * sd * (road.w - 0.42) + fx * 0.16, pz2 = best.z + rz * sd * (road.w - 0.42) + fz * 0.16;
      put(style, text, px, 0.62, [px2, best.y + 1.45, pz2], yaw - sd * 0.5, { roll: (r() - 0.5) * 0.08 });
      return;
    }
    const hm = (wm * px[1]) / px[0], drop = o.drop ?? 0.06;
    put(style, o.style ? text : [text, dir], px, wm, [best.x + fx * 0.14 + rx * off, best.y + best.hgt - 0.11 - drop - hm / 2, best.z + fz * 0.14 + rz * off], yaw, { hang: drop + 0.05, roll: (r() - 0.5) * 0.05 });
  };
  hangOn('mouth', 'brow1', 0.8, 'TOP SEAM', 1, { off: 0.45 });
  hangOn('brow1', 'j1', 0.6, 'TOP SEAM', -1, { off: -0.5 });
  hangOn('brow1', 'j1', 0.6, 'LONG BROW^', 0, { off: 0.62, w: 1.0 });
  hangOn('brow1', 'e1', 0.3, 'No. 1 STALL', 0, { w: 0.9 });
  hangOn('j1', 't1', 0.5, 'No. 2 & 3 STALLS', 0);
  hangOn('brow3', 'j2', 0.5, 'CANNEL', -1, { off: -0.6, w: 0.95 });
  hangOn('brow3', 'j2', 0.5, 'WET LEVEL', 1, { off: 0.6, w: 0.95 });
  hangOn('j2', 'l1', 0.4, ['DANGER', 'THE LADDER · STEEP', 'FALLING COAL HAS RIGHT OF WAY'], 0, { style: 'enamel', w: 0.75, off: 0.75 });
  hangOn('l2', 'j3', 0.5, 'DEEP HARD', -1, { off: -0.6, w: 0.95 });
  hangOn('l2', 'j3', 0.5, 'LOW SEAM', 1, { off: 0.6, w: 0.95 });
  hangOn('j1', 'brow2', 0.5, 'TO THE CAGE^', 0, { back: true, w: 1.0 });
  hangOn('l1', 'l2', 0.5, 'TO THE CAGE^', 0, { back: true, w: 1.0 });
  hangOn('d1', 'd2', 0.3, ['DEEP HARD', 'ANTHRACITE WORKINGS', 'IT IS FURTHER BACK THAN IT WAS COMING'], 0, { style: 'enamel', w: 0.8, off: -0.8 });
  for (const g of world.gates) {
    const D = M.DISTRICTS[g.g.district], R = RANKS[D.rank];
    put('enamel', [D.name.toUpperCase(), `${R.name.toUpperCase()}S ONLY`, `BY ORDER OF THE DEPUTY · ${R.kg} KG`], [420, 260], 1.0, [g.w / 2, Math.min(1.35, g.h * 0.62), 0.1], 0, { parent: g.pivot, d: g.dyn });
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  for (const { b, back, parent, d } of builders.values()) {
    if (parent) {
      parent.add(new THREE.Mesh(b.geometry(), d.mat({ map: tex })), new THREE.Mesh(back.geometry(), d.mat()));
    } else {
      const g = b.geometry(engine.bakeFn(1.5));
      const m = engine.addStatic(g, engine.propMaterial({ map: tex }));
      if (back.count) engine.addStatic(back.geometry(engine.bakeFn(1.2)), engine.propMaterial({ lights: m.material.uniforms }));
    }
  }
  // needle
  const nb = new Builder(); nb.mat(L.flat, [0.5, 0.03, 0.02], 0.5, 0, 0.1); nb.box(0.018, 0.3, 0.008, 0, 0.11, 0); nb.mat(L.flat, [0.02, 0.02, 0.02], 0.5); nb.cyl(0.03, 0.02, 0, 0, 0, { rx: Math.PI / 2, n: 10 });
  const nd = world.dyn(nb, d.x + Math.sin(d.ry) * 0.09, d.y, d.z + Math.cos(d.ry) * 0.09, d.ry);
  world.needle = nd.mesh;
  world.setNeedle = (kg) => { nd.mesh.rotation.z = -((-225 + 90) + Math.min(1, kg / 100) * 270) * (Math.PI / 180); };
  world.setNeedle(0);
}
