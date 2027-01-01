// Visible stand-ins for everything the course throws at the racer.
import * as THREE from 'three';
import { Kit, G, prism, starShape, toon, sign, canvasTex, shade, FONT, BODY, rr, fitText } from './kit.js';
import { geo, mesh, sparkGeo, crownGeo, RIDES, BLOCKS, CROSSERS, ROLLERS, hurdleGeo, clerkGeo, stampGeo, buttonGeo, buttonTopGeo } from './props.js';
import { drawIcon } from './icons.js';
import { ROAD } from './world.js';
import { LANES } from '../course.js';
import { PERKS } from '../content.js';
import { crosserX, rollerS, flightY } from '../sim.js';
import { T } from '../tuning.js';
import { clamp, rng } from '../rng.js';

const PI = Math.PI, INK = '#2a1840';
const V = new THREE.Vector3();

// ---------------------------------------------------------------- shared decals
const texs = {};
const once = (k, f) => texs[k] ??= f();
const chevronTex = () => once('chev', () => { const t = canvasTex(128, 128, g => { g.lineCap = 'round'; g.lineJoin = 'round'; for (const [w, c] of [[30, 'rgba(120,40,0,0.55)'], [18, '#fff6b0']]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(22, 88); g.lineTo(64, 44); g.lineTo(106, 88); g.stroke(); } }); t.wrapT = THREE.RepeatWrapping; return t; });
const blobTex = () => once('blob', () => canvasTex(64, 64, g => { const r = g.createRadialGradient(32, 32, 4, 32, 32, 32); r.addColorStop(0, 'rgba(30,10,50,0.75)'); r.addColorStop(1, 'rgba(30,10,50,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }));
const beamTex = () => once('beam', () => canvasTex(8, 128, g => { const l = g.createLinearGradient(0, 0, 0, 128); l.addColorStop(0, 'rgba(255,255,255,0)'); l.addColorStop(1, 'rgba(255,255,255,0.9)'); g.fillStyle = l; g.fillRect(0, 0, 8, 128); }));
const targetTex = () => once('target', () => canvasTex(256, 256, g => {
  g.fillStyle = 'rgba(255,40,90,0.35)'; g.beginPath(); g.arc(128, 128, 120, 0, 7); g.fill();
  g.strokeStyle = '#ff2a5a'; g.lineWidth = 16; g.setLineDash([40, 18]); g.beginPath(); g.arc(128, 128, 114, 0, 7); g.stroke(); g.setLineDash([]);
  g.lineWidth = 26; g.lineCap = 'round'; g.strokeStyle = '#fff'; g.beginPath(); g.moveTo(84, 84); g.lineTo(172, 172); g.moveTo(172, 84); g.lineTo(84, 172); g.stroke();
  g.lineWidth = 14; g.strokeStyle = '#ff2a5a'; g.stroke();
}));
const flat = (w, h) => once(`flat${w}:${h}`, () => new THREE.PlaneGeometry(w, h).rotateX(-PI / 2));
export function blob(size = 1.6) {
  const m = new THREE.Mesh(flat(1, 1), once('blobM', () => new THREE.MeshBasicMaterial({ map: blobTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })));
  m.scale.set(size, 1, size); m.renderOrder = 1; return m;
}
function beam(color, r, h, opacity = 0.5) {
  const m = new THREE.Mesh(once('beamG', () => new THREE.CylinderGeometry(1, 1, 1, 20, 1, true).translate(0, 0.5, 0)), new THREE.MeshBasicMaterial({ map: beamTex(), color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  m.material.opacity = opacity * 0.55; m.scale.set(r, h, r); return m;
}
function glowMat(color, opacity = 0.6) { return new THREE.MeshBasicMaterial({ color, transparent: true, opacity: opacity * 0.7, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }); }

// ---------------------------------------------------------------- builders
const WALLS = {
  suburb: { a: '#e8b070', b: '#c98a4a', bits: ['#e8b070', '#c98a4a', '#ff5a4a', '#ffffff'], frame: '#ff5a4a' },
  office: { a: '#fbf8ee', b: '#e4dcc8', bits: ['#ffffff', '#fff3c4', '#e8323a', '#ffe14d'], frame: '#e8323a' },
  beach: { a: '#f4d08a', b: '#dcae62', bits: ['#f4d08a', '#ffe8b0', '#ff5a6a', '#27c4f5'], frame: '#ff5a6a' },
  mesa: { a: '#ffb84a', b: '#f08a3a', bits: ['#ffb84a', '#ff7a3a', '#fff0c0', '#ff4b6e'], frame: '#ff4b6e' },
};
function wallGeo(id, w) {
  return geo(`wall:${id}:${w}`, k => {
    const r = rng(w * 10 + id.length), S = WALLS[id], h = 3.6;
    const cols = Math.round(w / 1.5), cw = w / cols;
    for (let i = 0; i < cols; i++) for (let j = 0; j < 3; j++) {
      const x = -w / 2 + (i + 0.5) * cw, y = 0.6 + j * 1.2, hh = j === 2 && r.chance(0.3) ? 0.8 : 1.18;
      if (id === 'beach') { k.rbox(j % 2 ? S.a : S.b, x, y, 0, cw * 1.02, 1.22, 1.3); if (j === 2 && i % 2 === 0) { k.cyl(S.a, x, h + 0.4, 0, cw, 0.9, cw, 0.85, 8); k.cone('#ff5a6a', x, h + 1.3, 0, cw * 0.9, 1, cw * 0.9, 8); } continue; }
      if (id === 'office') { for (let q = 0; q < 4; q++) k.box(q === 2 && r.chance(0.4) ? r.pick(['#ffe14d', '#9fd8ff', '#ffb3cf']) : q % 2 ? S.a : '#efe8d6', x + r.range(-0.06, 0.06), y - 0.45 + q * 0.3, 0, cw * 0.97, 0.29, 1.1, 0, r.range(-0.05, 0.05)); continue; }
      k.rbox((i + j) % 2 ? S.a : S.b, x, y - (1.18 - hh) / 2, r.range(-0.08, 0.08), cw * 0.98, hh, 1.2, 0, r.range(-0.06, 0.06), 0);
      if (id === 'suburb') k.box('#f8e0b0', x, y + 0.1, 0.61, 0.3, hh * 0.8, 0.03);
      else k.box('#fff0c0', x, y, 0.62, cw * 0.7, 0.16, 0.04, 0, 0, (i + j) % 2 ? 0.6 : -0.6);
    }
    // red tape X across the face: the universal "smash me"
    const len = Math.hypot(w, h), ang = Math.atan2(h, w);
    for (const s of [-1, 1]) k.box('#ff2a3a', 0, h / 2, 0.72, len * 0.98, 0.34, 0.06, 0, 0, s * ang);
    for (const s of [-1, 1]) { k.cyl('#ffcc00', s * (w / 2 + 0.1), 2.2, 0.3, 0.4, 4.4, 0.4, 1, 8); k.ball('#ff2a3a', s * (w / 2 + 0.1), 4.6, 0.3, 0.7); }
  });
}
export const KICK = { len: 8, h: 1.5 };
export const kickProfile = u => u * 0.45 + u * u * 0.55;
function kickerGeo(w) {
  return geo('kick' + w, k => {
    const L = KICK.len, H = KICK.h, N = 8, pts = [[0, 0], [L, 0]];
    for (let i = N; i >= 1; i--) pts.push([(L * i) / N, +(H * kickProfile(i / N)).toFixed(3)]);
    k.add(prism(pts, w), '#ff7a1a', 0, 0, 0, 1, 1, 1, 0, PI / 2, 0, '#e8402a');
    const n = w > 8 ? 3 : 1;
    for (let i = 0; i < N; i++) {
      const u0 = i / N, u1 = (i + 1) / N, y0 = H * kickProfile(u0), y1 = H * kickProfile(u1), ang = Math.atan2(y1 - y0, L / N), len = Math.hypot(L / N, y1 - y0) + 0.02;
      const z = -(i + 0.5) * (L / N), y = (y0 + y1) / 2;
      for (const s of [-1, 1]) k.box(i % 2 ? '#ffffff' : '#ff2a6a', s * (w / 2 - 0.2), y + 0.06, z, 0.45, 0.16, len, ang);
      k.box(i % 2 ? '#ffb000' : '#ff9500', 0, y + 0.01, z, w - 0.8, 0.06, len, ang);
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) {
      const x = -w / 2 + (i + 0.5) * (w / n), u = 0.25 + j * 0.28, y = H * kickProfile(u), ang = Math.atan((H * (0.45 + 1.1 * u)) / L);
      k.at(x, y + 0.08, -u * L, 0, 1, ang);
      for (const s of [-1, 1]) k.box('#fff6d0', s * 0.42, 0, 0, 1.15, 0.05, 0.34, 0, s * 0.6, 0);
      k.end();
    }
    for (const s of [-1, 1]) {
      k.cyl('#ffffff', s * (w / 2 + 0.25), 2.6, -L + 0.3, 0.25, 5.2, 0.25, 1, 6);
      k.add(prism(s > 0 ? [[0, 0], [1.8, -0.6], [0, -1.2]] : [[0, 0], [0, -1.2], [-1.8, -0.6]], 0.08), '#ff2a6a', s * (w / 2 + 0.25), 5.2, -L + 0.3);
    }
  });
}
const DOORC = ['#ff4b6e', '#ffb000', '#18b5d8'];
function doorFrameGeo() {
  return geo('doorframe', k => {
    const xs = [-6.6, -2.1, 2.1, 6.6];
    for (const x of xs) { k.rbox('#fff7e6', x, 2.6, 0, 0.7, 5.2, 1.0, 0, 0, 0, '#d8c8e8'); k.ball('#ffd23f', x, 7.6, 0, 0.9); }
    k.rbox('#7c5cff', 0, 6.2, 0, 14.6, 2.2, 1.1, 0, 0, 0, '#5a3ad8');
    for (let i = 0; i < 15; i++) k.lo(i % 2 ? '#fff6b0' : '#ffd23f', -6.65 + i * 0.95, 5.15, 0.6, 0.3);
    LANES.forEach((x, i) => { k.box(DOORC[i], x, 4.95, 0, 3.6, 0.4, 1.2); });
  });
}
const doorGeo = i => geo('door' + i, k => { // hinge at x=0, slab extends +x
  k.rbox(DOORC[i], 1.75, 2.35, 0, 3.5, 4.7, 0.3, 0, 0, 0, shade(DOORC[i], 0.75));
  for (const y of [1.2, 3.4]) k.rbox(shade(DOORC[i], 1.15), 1.75, y, 0.16, 2.5, 1.5, 0.08);
  k.ball('#fff6b0', 3.05, 2.3, 0.3, 0.4);
});
function perkTex(id) {
  return once('perk' + id, () => canvasTex(256, 320, (g, w, h) => {
    const P = PERKS[id];
    rr(g, 8, 8, w - 16, h - 16, 36); const l = g.createLinearGradient(0, 0, 0, h); l.addColorStop(0, '#7c5cff'); l.addColorStop(1, '#3a1a9a'); g.fillStyle = l; g.fill();
    g.lineWidth = 10; g.strokeStyle = '#ffe14d'; g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.16)'; g.beginPath(); g.arc(w / 2, 100, 68, 0, 7); g.fill();
    drawIcon(g, P.icon, w / 2, 100, 96, '#ffe14d', 2.3);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff';
    fitText(g, P.name, w - 40, 40); g.fillText(P.name, w / 2, 200);
    g.font = `700 25px ${BODY}`; g.fillStyle = '#e0d8ff';
    const words = P.text.split(' '); let line = '', y = 244; const lines = [];
    for (const wd of words) { if (g.measureText(line + ' ' + wd).width > w - 44) { lines.push(line); line = wd; } else line = line ? line + ' ' + wd : wd; }
    lines.push(line); for (const ln of lines) { g.fillText(ln, w / 2, y); y += 29; }
  }));
}
function trapTex(label) {
  return once('trap' + label, () => canvasTex(256, 512, (g, w, h) => {
    g.fillStyle = 'rgba(70,40,140,0.82)'; rr(g, 4, 4, w - 8, h - 8, 30); g.fill();
    g.save(); g.clip(); g.strokeStyle = 'rgba(190,160,255,0.28)'; g.lineWidth = 22;
    for (let y = -w; y < h + w; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y - w * 0.6); g.stroke(); }
    g.restore();
    g.strokeStyle = '#d8c8ff'; g.lineWidth = 8; g.setLineDash([28, 16]); rr(g, 10, 10, w - 20, h - 20, 26); g.stroke(); g.setLineDash([]);
    // clock
    g.fillStyle = '#fff'; g.beginPath(); g.arc(w / 2, 170, 62, 0, 7); g.fill(); g.lineWidth = 10; g.strokeStyle = INK; g.stroke();
    g.lineCap = 'round'; g.beginPath(); g.moveTo(w / 2, 170); g.lineTo(w / 2, 130); g.moveTo(w / 2, 170); g.lineTo(w / 2 + 30, 185); g.stroke();
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const parts = label.split(' '); const lines = parts.length > 1 ? [parts[0], parts.slice(1).join(' ')] : parts;
    lines.forEach((l, i) => { g.save(); g.translate(w / 2, 310 + i * 90); g.scale(1, 1.5); fitText(g, l, w - 40, 54); g.fillText(l, 0, 0); g.restore(); });
  }));
}
function queueTex() {
  return once('queue', () => { const t = canvasTex(128, 256, (g, w, h) => {
    g.fillStyle = 'rgba(90,80,130,0.55)'; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,0.5)'; g.font = `34px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.save(); g.translate(w / 2, h / 2); g.scale(1, 1.8); g.fillText('WAIT', 0, 0); g.restore();
  }); return new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); });
}
const padTex = () => once('pad', () => canvasTex(128, 192, (g, w, h) => {
  rr(g, 4, 4, w - 8, h - 8, 20); g.fillStyle = '#18c8a0'; g.fill(); g.lineWidth = 7; g.strokeStyle = '#eafff8'; g.stroke();
  g.lineWidth = 16; g.lineCap = g.lineJoin = 'round';
  for (let i = 0; i < 3; i++) { g.strokeStyle = i === 1 ? '#fff' : '#c8fff0'; g.beginPath(); g.moveTo(28, 70 + i * 46); g.lineTo(64, 36 + i * 46); g.lineTo(100, 70 + i * 46); g.stroke(); }
}));
function archGeo(kind) {
  return geo('arch' + kind, k => {
    const c = kind === 'finish' ? ['#2a1840', '#ffffff'] : ['#ff4b6e', '#ffd23f'];
    for (const s of [-1, 1]) {
      for (let i = 0; i < 8; i++) k.cyl(c[i % 2], s * 8.4, 0.6 + i * 1.2, 0, 1.5, 1.2, 1.5, 1, 12);
      k.ball('#ffd23f', s * 8.4, 10.2, 0, 2.2);
      for (let i = 0; i < 5; i++) k.ball(['#ff4b6e', '#27c4f5', '#ffd23f', '#7c5cff', '#3ecf5a'][i], s * (9.6 + (i % 2) * 0.9), 11.5 + i * 0.7, (i % 3) - 1, 1.5, 1.8, 1.5);
    }
    k.rbox(kind === 'finish' ? '#2a1840' : '#ff4b6e', 0, 8.6, 0, 17.5, 2.8, 0.8);
    if (kind === 'finish') for (let i = 0; i < 34; i++) for (let j = 0; j < 2; j++) k.box((i + j) % 2 ? '#ffffff' : INK, -8.25 + i * 0.5, 6.95 - j * 0.5 + 0.0, 0, 0.5, 0.5, 0.5);
  });
}

// ---------------------------------------------------------------- manager
export class Things {
  constructor(view) {
    this.view = view; this.course = view.course; this.root = new THREE.Group(); view.scene.add(this.root);
    this.live = new Map(); this.items = this.course.things.filter(t => t.type !== 'spark');
    const sparks = this.course.things.filter(t => t.type === 'spark');
    this.sparks = sparks;
    this.sparkMesh = new THREE.InstancedMesh(sparkGeo(), new THREE.MeshBasicMaterial({ vertexColors: true }), 160);
    this.sparkMesh.frustumCulled = false; this.sparkMesh.count = 0; this.root.add(this.sparkMesh);
    this.halo = new THREE.InstancedMesh(new THREE.PlaneGeometry(2.2, 2.2), new THREE.MeshBasicMaterial({ map: once('halo', () => canvasTex(64, 64, g => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,220,120,0.8)'); r.addColorStop(1, 'rgba(255,160,40,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); })), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), 160);
    this.halo.frustumCulled = false; this.halo.count = 0; this.root.add(this.halo);
    // Airborne sparks follow a nominal arc.
    for (const t of sparks) if (t.air) { const g = this.course.gaps.find(g => t.s >= g.s && t.s <= g.s + g.len); const s0 = g.s - 1, s1 = g.s + g.len + T.landPadM; t.ay = flightY({ apex: g.mega ? T.megaApexM : T.flyApexM + 1.5 }, (t.s - s0) / (s1 - s0)) + 1; }
    this.m4 = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(); this.one = new THREE.Vector3(1, 1, 1);
    this.addArch(24, 'start', 'JUST SEND IT!');
    this.addArch(this.course.length, 'finish', 'SENT IT!');
    for (const L of this.course.legs.slice(1)) this.addArch(L.s0 + 16, 'leg', L.district.name.toUpperCase());
  }
  at(o, s, x, y = 0) { const p = this.course.path; o.position.set(p.x(s) + x, p.y(s) + y, -s); return o; }
  addArch(s, kind, text) {
    const g = this.at(new THREE.Group(), s, 0);
    g.add(new THREE.Mesh(archGeo(kind === 'finish' ? 'finish' : 'start'), toon()));
    const sg = sign(text, 15, { bg: null, fg: '#ffffff', edge: INK, w: 1024, h: 150, size: 120 }); sg.position.set(0, 8.6, 0.45); g.add(sg);
    if (kind === 'finish') { const c = new THREE.Mesh(flat(ROAD * 2, 3), once('chk', () => new THREE.MeshBasicMaterial({ map: canvasTex(256, 64, g => { for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) % 2 ? '#fff' : INK; g.fillRect(i * 16, j * 16, 16, 16); } }), polygonOffset: true, polygonOffsetFactor: -2 }))); c.position.y = 0.03; g.add(c); }
    this.root.add(g);
    return g;
  }
  lane(w, len, color = '#ffb000') { // glowing run-up strip with scrolling chevrons
    const g = new THREE.Group();
    const base = new THREE.Mesh(flat(1, 1), new THREE.MeshBasicMaterial({ color, map: once('laneG', () => canvasTex(64, 128, (c, W, H) => { const l = c.createLinearGradient(0, 0, 0, H); l.addColorStop(0, 'rgba(255,255,255,0.85)'); l.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = l; c.fillRect(0, 0, W, H); c.fillStyle = '#fff'; c.fillRect(0, 0, 4, H); c.fillRect(W - 4, 0, 4, H); })), transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
    base.scale.set(w, 1, len);
    const n = Math.max(1, Math.round(w / 4.4)), tex = chevronTex().clone(); tex.needsUpdate = true; tex.repeat.set(1, len / 4);
    const cm = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.9, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    for (let i = 0; i < n; i++) { const c = new THREE.Mesh(flat(1, 1), cm); c.scale.set(Math.min(3.4, w / n), 1, len); c.position.set(-w / 2 + (i + 0.5) * (w / n), 0.02, 0); g.add(c); }
    g.userData = { tex, base, cm };
    return g;
  }

  make(t) {
    const D = this.course.legs[t.leg].district, o = { t, g: new THREE.Group(), k: 0 };
    const g = this.at(o.g, t.s, t.x);
    const add = (m, x = 0, y = 0, z = 0, parent = g) => { m.position.set(x, y, z); parent.add(m); return m; };
    const shadowed = m => { m.castShadow = this.view.q.shadows > 0; return m; };
    const runup = (w, len = 22, x = 0, c) => { o.lane = add(this.lane(w, len, c), x, 0.06, len / 2 + 1); const p = this.course.path; o.lane.rotation.x = Math.atan2(p.y(t.s) - p.y(t.s - len), len); return o.lane; };
    switch (t.type) {
      case 'gap': {
        const wide = t.kickHalf > 50, w = wide ? 13 : 4.6;
        o.kick = add(new THREE.Mesh(kickerGeo(w), toon()), t.kickX, 0, KICK.len); o.kick.receiveShadow = true;
        if (t.mega) { o.kick.scale.set(1, 1.8, 1.3); o.kick.position.z = KICK.len * 1.3; }
        runup(w, 26, t.kickX);
        o.lane.position.z += o.kick.position.z - 1;
        const label = t.mega ? (t.final ? 'FINAL SEND!' : 'MEGA SEND!') : null;
        if (label) {
          for (const s of [-1, 1]) add(mesh('megaPost', k => { for (let i = 0; i < 8; i++) k.cyl(i % 2 ? '#ffffff' : '#ff4b6e', 0, 0.7 + i * 1.4, 0, 1.3, 1.4, 1.3, 1, 10); k.add(prism(starShape(5, 0.5, 0.24), 0.3, 0.05), '#ffd23f', 0, 12.8, 0, 3.6, 3.6, 2); }), s * 8.6, 0, 2);
          o.sign = add(sign(label, 13, { bg: null, fg: '#ffe14d', edge: '#c2185b', w: 1024, h: 170, size: 140 }), 0, 10.5, 2);
        } else {
          const sg = add(sign(wide ? 'SEND IT!' : 'SEND\nIT!', wide ? 5 : 3, wide ? { bg: '#ffcc00', fg: INK, edge: INK } : { bg: '#ffcc00', fg: INK, edge: INK, w: 256, h: 256, size: 100, r: 60 }), wide ? -9 : t.kickX, wide ? 4.5 : 6.2, 0);
          o.sign = sg;
          if (wide) add(mesh('post', k => k.cyl('#ffffff', 0, 2, 0, 0.25, 4, 0.25, 1, 6)), -9, 0, -0.1);
        }
        break;
      }
      case 'wall': {
        const w = t.full ? 13.4 : 4.4;
        o.body = add(shadowed(new THREE.Mesh(wallGeo(D.id, w), toon())));
        const text = D.walls[t.label % D.walls.length];
        add(sign(text, t.full ? 8 : 4.1, { bg: '#fff7e6', fg: '#e8102a', edge: INK, w: 512, h: t.full ? 128 : 170, size: 84 }), 0, 1.9, 0.82, o.body);
        o.sign = add(sign('SMASH!', 3.6, { bg: null, fg: '#ffe14d', edge: '#c2185b', w: 384, h: 128, size: 96 }), 0, 5.6, 0);
        runup(t.full ? 13 : 4.2, 20);
        break;
      }
      case 'pins': {
        o.pins = [];
        const rows = t.n === 6 ? [1, 2, 3] : [1, 3]; let i = 0;
        rows.forEach((n, rI) => { for (let j = 0; j < n; j++, i++) { const m = add(shadowed(new THREE.Mesh(clerkGeo((i + t.id) % 3), toon())), (j - (n - 1) / 2) * 1.35, 0, -rI * 1.5); m.userData.home = m.position.clone(); o.pins.push(m); } });
        if (!t.loose) { runup(4.2, 18); o.sign = add(sign('STRIKE!', 3.4, { bg: null, fg: '#ffe14d', edge: '#c2185b', w: 384, h: 128, size: 96 }), 0, 3.6, 0); }
        break;
      }
      case 'doors': {
        add(shadowed(new THREE.Mesh(doorFrameGeo(), toon())));
        o.doors = LANES.map((x, i) => {
          const d = add(new THREE.Mesh(doorGeo(i), toon()), x - 1.75, 0, 0);
          add(sign('?', 1.8, { bg: null, fg: '#ffffff', edge: INK, w: 128, h: 128, size: 110 }), 1.75, 2.5, 0.24, d);
          add(sign(D.doors[t.set][i], 4.0, { bg: DOORC[i], fg: '#ffffff', edge: INK, w: 384, h: 128, size: 70 }), x, 6.25, 0.6);
          const glowIn = add(new THREE.Mesh(once('doorGlow', () => new THREE.PlaneGeometry(3.5, 4.8)), glowMat('#fff0a0', 0.0)), x, 2.4, -0.3);
          return { d, glowIn, open: 0 };
        });
        o.sign = add(sign('PICK ONE. ANY ONE.', 9, { bg: null, fg: '#ffffff', edge: INK, w: 1024, h: 128, size: 96 }), 0, 8.6, 0);
        break;
      }
      case 'ride': {
        o.body = add(shadowed(mesh('ride' + D.ride, RIDES[D.ride])));
        o.body.scale.setScalar(1.15);
        o.ring = add(new THREE.Mesh(once('ringG', () => new THREE.RingGeometry(1.7, 2.1, 32).rotateX(-PI / 2)), glowMat('#40f0ff', 0.8)), 0, 0.08, 0);
        o.beam = add(beam('#40e0ff', 1.8, 6, 0.35));
        o.sign = add(sign('RIDE!', 3.2, { bg: null, fg: '#7ff4ff', edge: '#123a8a', w: 384, h: 128, size: 96 }), 0, 3.8, 0);
        runup(4, 18, 0, '#20c8ff');
        break;
      }
      case 'hurdle': { const w = t.half > 50 ? 13.6 : +(t.half * 2).toFixed(1); o.body = add(shadowed(new THREE.Mesh(hurdleGeo(D.hurdle, w), toon()))); break; }
      case 'block': o.body = add(shadowed(mesh('block' + D.block, BLOCKS[D.block]))); add(blob(4.4), 0, 0.05, 0); break;
      case 'crosser': {
        o.body = add(shadowed(mesh('cross' + D.crosser, CROSSERS[D.crosser]))); o.body.scale.setScalar(1.15);
        o.sh = add(blob(3), 0, 0.05, 0);
        add(new THREE.Mesh(flat(13, 1.6), once('trackM', () => new THREE.MeshBasicMaterial({ color: '#ff2a5a', transparent: true, opacity: 0.22, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }))), 0, 0.04, 0);
        break;
      }
      case 'roller': {
        o.body = add(shadowed(mesh('roll' + D.roller, ROLLERS[D.roller])), 0, 1.2, 0); o.sh = add(blob(3), 0, 0.05, 0);
        o.warn = add(new THREE.Mesh(flat(2.2, 30), once('rollM', () => new THREE.MeshBasicMaterial({ map: canvasTex(32, 128, (c, W, H) => { const l = c.createLinearGradient(0, 0, 0, H); l.addColorStop(0, 'rgba(255,40,90,0.7)'); l.addColorStop(1, 'rgba(255,40,90,0)'); c.fillStyle = l; c.fillRect(0, 0, W, H); }), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }))), 0, 0.05, 15);
        break;
      }
      case 'trap': {
        const m = add(new THREE.Mesh(flat(1, 1), once('trapM' + D.traps[t.label], () => new THREE.MeshLambertMaterial({ map: trapTex(D.traps[t.label]), emissive: '#ffffff', emissiveMap: trapTex(D.traps[t.label]), emissiveIntensity: 0.45, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }))), 0, 0.05, -t.len / 2);
        m.scale.set(t.half * 2 + 0.2, 1, t.len);
        const p = this.course.path; m.rotation.x = Math.atan2(p.y(t.s + t.len) - p.y(t.s), t.len); m.position.y += (p.y(t.s + t.len / 2) - p.y(t.s));
        add(mesh('trapbits', k => { // a dreary little meeting
          for (const [x, z] of [[-1.6, -1], [1.6, -1], [-1.6, -9], [1.6, -9]]) { k.cyl('#5b4a8a', x, 0.5, z, 0.16, 1, 0.16, 1, 6); k.lo('#b8a8ff', x, 1.1, z, 0.4); }
          for (const x of [-1.6, 1.6]) k.box('#b8a8ff', x, 0.9, -5, 0.06, 0.08, 8);
        }));
        o.fog = add(beam('#8a6aff', 1.9, 2.6, 0.3), 0, 0, -t.len / 2); o.fog.scale.z = t.len / 2;
        break;
      }
      case 'queue': {
        add(new THREE.Mesh(flat(4, 10), queueTex()), 0, 0.05, -5);
        add(mesh('queuebits', k => {
          for (const x of [-1.95, 1.95]) { for (let z = 0; z >= -10; z -= 2.5) { k.cyl('#c8a040', x, 0.5, z, 0.12, 1, 0.12, 1, 6); k.lo('#ffd23f', x, 1.05, z, 0.24); k.cyl('#c8a040', x, 0.04, z, 0.45, 0.08, 0.45, 1, 8); } k.box('#8a2a5a', x, 0.85, -5, 0.07, 0.1, 10); }
        }));
        for (let i = 0; i < 2; i++) { const c = add(new THREE.Mesh(clerkGeo((t.id + i) % 3), toon()), (i ? 0.9 : -0.9), 0, -6.5 - i * 2.2); c.rotation.y = PI; c.scale.setScalar(0.85); }
        if (!this.course.things.some(q => q.type === 'queue' && q.s === t.s && q.id < t.id)) add(sign('QUEUE · 6 WEEKS', 3.8, { bg: '#5b4a8a', fg: '#ffffff', edge: INK, w: 512, h: 110, size: 60 }), 0, 3.1, -1);
        break;
      }
      case 'stamp': {
        o.mark = add(new THREE.Mesh(flat(1, 1), new THREE.MeshBasicMaterial({ map: targetTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })), 0, 0.08, 0);
        o.mark.scale.setScalar(t.r * 2.1);
        o.body = add(shadowed(new THREE.Mesh(stampGeo(), toon())), 0, 30, 0); o.body.visible = false;
        add(sign('DENIED', 3.4, { bg: '#fff7e6', fg: '#e8102a', edge: '#e8102a', w: 384, h: 110, size: 80 }), 0, 0.98, 1.93, o.body);
        o.mark.visible = !t.aim; o.mark.material.opacity = 0.45;
        break;
      }
      case 'button': {
        add(new THREE.Mesh(buttonGeo(), toon())); o.body = add(new THREE.Mesh(buttonTopGeo(), toon()), 0, 0.7, 0);
        o.beam = add(beam('#ff3050', 1.5, 7, 0.4));
        o.sign = add(sign('DO NOT PRESS', 4.4, { bg: '#ffffff', fg: '#e8102a', edge: INK, stripe: '#ffcc00', w: 512, h: 128, size: 64 }), 0, 3.6, 0);
        break;
      }
      case 'pad': add(new THREE.Mesh(flat(3.6, 5.4), once('padM', () => new THREE.MeshBasicMaterial({ map: padTex(), transparent: true, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }))), 0, 0.06, 0); break;
      case 'gold': {
        o.body = add(new THREE.Mesh(crownGeo(), toon()), 0, 1.6, 0); o.body.scale.setScalar(1.25);
        o.beam = add(beam('#ffb000', 1.1, 14, 0.5));
        add(blob(2.6), 0, 0.05, 0);
        break;
      }
      case 'perks': {
        o.cards = t.offer.map((id, i) => {
          const c = add(new THREE.Group(), LANES[i], 0, 0);
          const card = add(new THREE.Mesh(once('cardG', () => new THREE.PlaneGeometry(3.7, 4.625)), once('perkM' + id, () => new THREE.MeshBasicMaterial({ map: perkTex(id), transparent: true, alphaTest: 0.5, side: THREE.DoubleSide }))), 0, 3.6, 0, c);
          add(mesh('perkpost', k => { for (const s of [-1, 1]) k.cyl('#ffe14d', s * 2.08, 0.7, -0.1, 0.25, 1.4, 0.25, 1, 6); k.box('#7c5cff', 0, 0.05, 0, 3.9, 0.1, 1.2); }), 0, 0, 0, c);
          const b = add(beam('#9a7aff', 1.9, 5, 0.3), 0, 0, 0, c);
          return { c, card, b };
        });
        add(sign('GRAB A PERK!', 8, { bg: null, fg: '#ffe14d', edge: '#3a1a9a', w: 768, h: 128, size: 100 }), 0, 8, 0);
        break;
      }
    }
    this.root.add(g);
    return o;
  }

  // ------------------------------------------------------------- reactions
  onEvent(e) {
    const o = e.thing && this.live.get(e.thing.id);
    if (!o) return;
    const t = o.t, D = this.course.legs[t.leg].district, fx = this.view.fx, pos = o.g.position;
    const mine = e.r === this.view.race.me;
    switch (e.type) {
      case 'send':
        if (t.type === 'doors') { const d = o.doors[e.lane]; d.open = Math.max(d.open, 0.01); d.age = 0; if (mine) d.mine = true; }
        if (mine && o.lane) o.done = true;
        if (mine && t.type === 'ride') { o.taken = true; }
        break;
      case 'smash':
        if (t.type === 'wall') {
          const S = WALLS[D.id];
          V.set(this.course.path.x(t.s) + e.r.x, pos.y + 1.6, pos.z);
          if (!mine && (o.broken || Math.abs(e.r.s - this.view.race.me.s) > 60)) break;
          const push = -(Math.max(e.r.v, 24) + 8);
          fx.burst(V, { n: mine ? 40 : 12, colors: S.bits, speed: 9, up: 8, vz: push, size: 0.42, life: 1.0, spread: 1.4, floor: pos.y + 0.2, split: true });
          fx.burst(V, { n: mine ? 36 : 8, kind: 'paper', colors: ['#ffffff', '#fff3c4', '#ff2a3a'], speed: 8, up: 9, vz: push, size: 0.45, life: 1.2, g: 7, spread: 1.5, split: true, drag: 0.8 });
          if (mine) { o.broken = true; o.body.visible = false; if (o.sign) o.sign.visible = false; fx.ring(V, { color: '#ffcc44', size: 9, vz: push }); fx.dust(V, 8, { speed: 8, size: 1.8, vz: push }); }
        } else this.scatter(o, e.r, mine ? 1 : 0.8);
        break;
      case 'bump': if (mine) this.scatter(o, e.r, 0.4); break;
      case 'fumble': if (mine && t.type === 'wall') o.sink = 0.001; break;
      case 'plough': case 'hit': case 'shield':
        if (!mine) break;
        if (e.type !== 'hit' && o.body && t.type !== 'stamp') { o.flung = { vx: (t.x >= e.r.x ? 1 : -1) * 9, vy: 13, vz: -e.r.v - 6, t: 0 }; if (o.sh) o.sh.visible = false; if (o.warn) o.warn.visible = false; }
        else if (o.body) o.wob = 1;
        break;
      case 'button': if (mine || !o.pressed) { o.pressed = true; if (mine) { o.beam.visible = false; o.sign.visible = false; } } break;
      case 'perk': if (mine) { o.pick = e.lane; o.k = 0.001; } break;
      case 'stampWarn': if (mine) { o.armed = e; this.at(o.g, t.s, e.x); o.mark.visible = true; } break;
      case 'stamp': if (mine) { o.fell = 0.001; V.copy(pos); V.y += 0.3; fx.ring(V, { color: '#ff4b6e', size: 5, flat: true }); fx.dust(V, 10, { speed: 7, size: 1.6, color: '#ffd0dc' }); } break;
    }
  }
  scatter(o, r, k) {
    if (o.scattered) return;
    o.scattered = true; if (o.sign) o.sign.visible = false;
    o.pins.forEach((p, i) => { p.userData.v = { x: ((p.position.x - (r.x - o.t.x)) || (i % 2 - 0.5)) * 5 + (i % 2 ? 3 : -3), y: (7 + Math.random() * 8) * k, z: -(6 + Math.random() * 12) * k - r.v * k, s: (Math.random() - 0.5) * 20, t: 0 }; });
    V.copy(o.g.position); V.y += 1.2;
    this.view.fx.burst(V, { n: 26 * k, kind: 'paper', colors: ['#ffffff', '#fff3c4', '#ffe14d'], speed: 7, up: 9, vz: -r.v - 4, size: 0.4, life: 1.1, g: 8, drag: 0.8, split: true });
  }

  // ------------------------------------------------------------- per frame
  update(dt, time) {
    const race = this.view.race, me = race.me, s = this.view.focusS, far = s + Math.min(this.view.q.view, 260);
    for (const [id, o] of this.live) if (o.t.s < s - 40 || o.t.s > far + 30) { this.root.remove(o.g); this.free(o); this.live.delete(id); }
    for (const t of this.items) {
      if (t.s > far) break;
      if (t.s < s - 40 || this.live.has(t.id)) continue;
      const o = this.make(t); this.live.set(t.id, o);
      if (me.used.has(t.id) && t.s < me.s) { o.done = true; if (t.type === 'wall' || t.type === 'pins') o.g.visible = false; }
    }
    const path = this.course.path;
    for (const o of this.live.values()) {
      const t = o.t, d = t.s - me.s, active = me.target === t;
      if (o.lane) {
        const u = o.lane.userData; u.tex.offset.y -= dt * (active ? 2.6 : 1.2);
        const want = o.done || d < -2 ? 0 : active ? 1 : 0.55;
        o.lk = (o.lk ?? 0.55) + (want - (o.lk ?? 0.55)) * Math.min(1, dt * 10);
        u.base.material.opacity = o.lk * 0.6; u.cm.opacity = o.lk; o.lane.visible = o.lk > 0.02;
      }
      if (o.sign) {
        o.sign.userData.s ??= o.sign.scale.x; o.sign.userData.y ??= o.sign.position.y; o.sign.userData.a ??= o.sign.scale.y / o.sign.scale.x;
        const k = o.sign.userData.s * (active ? 1.25 + Math.sin(time * 18) * 0.08 : 1) * clamp((d + 2) / 14, 0.001, 1);
        o.sign.scale.set(k, k * o.sign.userData.a, 1); o.sign.position.y = o.sign.userData.y + Math.sin(time * 4 + t.id) * 0.15;
      }
      if (o.wob > 0) { o.wob = Math.max(0, o.wob - dt * 2.5); o.body.rotation.z = Math.sin(o.wob * 20) * 0.12 * o.wob; }
      if (o.flung) { const f = o.flung; f.t += dt; f.vy -= 25 * dt; o.body.position.x += f.vx * dt; o.body.position.y += f.vy * dt; o.body.position.z += f.vz * dt; o.body.rotation.x -= dt * 9; o.body.rotation.z += dt * 5; if (f.t > 1.5) o.body.visible = false; continue; }
      switch (t.type) {
        case 'wall':
          if (active && !o.broken) o.body.position.x = Math.sin(time * 60) * 0.03;
          if (o.sink) { o.sink += dt; o.body.scale.y = Math.max(0.02, 1 - o.sink * 2.5); if (o.sign) o.sign.visible = false; }
          break;
        case 'pins':
          o.pins.forEach((p, i) => {
            const v = p.userData.v;
            if (v) { v.t += dt; v.y -= 26 * dt; p.position.x += v.x * dt; p.position.y += v.y * dt; p.position.z += v.z * dt; p.rotation.x -= dt * 10; p.rotation.z += v.s * dt; if (p.position.y < 0) { p.position.y = 0; v.y *= -0.4; v.z *= 0.6; v.x *= 0.6; } if (v.t > 1.6) p.scale.setScalar(Math.max(0.01, 1 - (v.t - 1.6) * 3)); }
            else { p.position.x = p.userData.home.x + Math.sin(time * 3 + i * 2) * 0.12; p.rotation.z = Math.sin(time * 7 + i) * (d < 40 ? 0.14 : 0.05); p.position.y = d < 30 ? Math.abs(Math.sin(time * 14 + i)) * 0.25 : 0; }
          });
          break;
        case 'doors':
          o.doors.forEach((dr, i) => {
            const hover = active && Math.abs(me.x - LANES[i]) < 2.1;
            if (dr.open > 0) dr.open = Math.min(1, dr.open + dt * 5);
            const want = dr.open > 0 ? 1.75 * dr.open : hover ? 0.12 : 0;
            dr.d.rotation.y += (want - dr.d.rotation.y) * Math.min(1, dt * 18);
            if (dr.open > 0) dr.age += dt;
            dr.glowIn.material.opacity = dr.open > 0 && d > 0 ? Math.max(0, 0.8 - dr.age) : 0;
            // A rival went through ahead of us: swing it shut again.
            if (dr.open > 0 && !dr.mine && dr.age > 0.9 && d > 12) dr.open = 0;
          });
          break;
        case 'ride':
          o.body.visible = o.ring.visible = o.beam.visible = o.sign.visible = !o.taken;
          o.body.position.y = Math.abs(Math.sin(time * 5)) * 0.25; o.body.rotation.y = Math.sin(time * 2) * 0.5;
          o.ring.scale.setScalar(1 + Math.sin(time * 8) * 0.08);
          break;
        case 'crosser': {
          const x = crosserX(t, Math.max(0, race.t)), x2 = crosserX(t, Math.max(0, race.t) + 0.05);
          o.body.position.x = o.sh.position.x = x; o.body.rotation.z = -(x2 - x) * 0.6;
          if (this.course.legs[t.leg].district.crosser === 'tumble') { o.body.rotation.z = -x * 0.8; o.body.position.y = Math.abs(Math.sin(time * 5)) * 0.6 + 1.3 * (1 - Math.cos(x * 0.8)) ; o.body.position.x = x - Math.sin(x * 0.8) * 1.3; }
          else o.body.position.y = Math.abs(Math.sin(time * 12)) * 0.12;
          break;
        }
        case 'roller': {
          let rs = rollerS(t, me);
          if (me.used.has(t.id) || d < -15) { o.rs = (o.rs ?? rs) - dt * 9; rs = o.rs; } else o.rs = rs;
          this.at(o.g, rs, t.x); o.body.rotation.x = (t.s - rs) / 1.2;
          o.warn.visible = rs - me.s > 0 && rs - me.s < 90;
          break;
        }
        case 'stamp': {
          if (o.armed && !o.fell) {
            const u = clamp(1 - d / Math.max(1, o.d0 ??= Math.max(d, 1)), 0, 1);
            o.mark.material.opacity = 0.6 + Math.sin(time * 30) * 0.3; o.mark.rotation.y += dt * 3;
            const f = clamp((u - 0.6) / 0.4, 0, 1); o.body.position.y = 22 * (1 - f * f); o.body.visible = u > 0.6;
          } else if (o.fell) { o.fell += dt; o.body.visible = true; o.body.position.y = o.fell > 0.5 ? (o.fell - 0.5) * 30 : 0; const q = Math.max(0, 1 - o.fell * 5); o.body.scale.set(1 + q * 0.15, 1 - q * 0.25, 1 + q * 0.15); o.mark.material.opacity = Math.max(0, 0.8 - o.fell); if (o.fell > 1.5) o.g.visible = false; }
          else if (!t.aim) o.mark.material.opacity = 0.35 + Math.sin(time * 6) * 0.1;
          break;
        }
        case 'button': o.body.position.y = o.pressed ? 0.5 : 0.7 + Math.abs(Math.sin(time * 6)) * 0.15; break;
        case 'gold': {
          const got = race.crowns[t.i];
          if (got) { o.k += dt; o.body.position.y += dt * 14; o.body.scale.setScalar(Math.max(0.01, 1.25 * (1 - o.k * 2.5))); o.g.visible = o.k < 0.4; }
          else { o.body.position.y = 1.5 + Math.sin(time * 3) * 0.3; }
          o.body.rotation.y = time * 2.5;
          break;
        }
        case 'perks':
          if (!o.k && d < -1) { o.k = 0.001; o.pick = -1; }
          if (o.k > 0) o.k += dt;
          o.cards.forEach((c, i) => {
            const near = !o.k && d < 45 && Math.abs(me.x - LANES[i]) < 2.1;
            let sc = near ? 1.12 : 0.95;
            if (o.k > 0) sc = i === o.pick ? Math.max(0.01, 1.2 - o.k * 3) : Math.max(0.01, 1 - o.k * 4);
            c.card.scale.setScalar(c.card.scale.x + (sc - c.card.scale.x) * Math.min(1, dt * 14));
            c.card.position.y = 3.6 + Math.sin(time * 3 + i) * 0.15 + (o.k > 0 && i === o.pick ? o.k * 6 : 0);
            c.card.rotation.y = Math.sin(time * 2 + i) * 0.15;
            c.b.visible = !o.k;
          });
          break;
      }
    }
    // sparks
    let n = 0; const cam = this.view.camera, f = me.flight;
    for (const t of this.sparks) {
      if (t.s > s + 170 || n >= 160) break;
      if (t.s < s - 10 || me.used.has(t.id)) continue;
      let y = t.air ? t.ay : t.y;
      if (t.air && f && t.s > f.s0 && t.s < f.s1) y = flightY(f, (t.s - f.s0) / (f.s1 - f.s0)) + 1.1;
      V.set(path.x(t.s) + t.x, path.y(t.s) + y + Math.sin(time * 4 + t.s * 0.3) * 0.12, -t.s);
      this.q.setFromEuler(this.e.set(0, Math.sin(time * 3 + t.s * 0.2) * 0.9, 0));
      this.sparkMesh.setMatrixAt(n, this.m4.compose(V, this.q, this.one));
      this.halo.setMatrixAt(n, this.m4.compose(V, cam.quaternion, this.one));
      n++;
    }
    this.sparkMesh.count = this.halo.count = n;
    this.sparkMesh.instanceMatrix.needsUpdate = this.halo.instanceMatrix.needsUpdate = true;
  }
  free(o) { if (o.lane) { o.lane.userData.tex.dispose(); o.lane.userData.base.material.dispose(); o.lane.userData.cm.dispose(); } }
  reset() { for (const o of this.live.values()) { this.root.remove(o.g); this.free(o); } this.live.clear(); }
  dispose() { this.reset(); this.view.scene.remove(this.root); this.sparkMesh.dispose(); this.halo.dispose(); }
}
