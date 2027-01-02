// Contact-sheet renderer driven by ../sheet.mjs.
import * as THREE from '../../../../games/the-matrix/vendor/three.module.min.js';
import { mannequin } from './mannequin.js';
import { inflate, readPack } from '../../../../games/the-matrix/anim/codec.js';
import { BODY, NB, Pose, HC } from '../../../../games/the-matrix/anim/skeleton.js';
import { fingerPose, FINGER_BONES } from '../../../../games/the-matrix/anim/hands.js';

const G = '../../../../games/the-matrix/';
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x5a6068);
scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x403830, 1.6));
const sun = new THREE.DirectionalLight(0xfff4e8, 2.6); sun.position.set(2.5, 6, 4); sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 0.5, far: 20 }); sun.shadow.bias = -0.0005;
scene.add(sun, sun.target);
const rim = new THREE.DirectionalLight(0xaaccff, 1.2); rim.position.set(-3, 3, -4); scene.add(rim);
const cam = new THREE.PerspectiveCamera(30, 1, 0.05, 100);

// checker floor, 0.5 m squares
const cv = document.createElement('canvas'); cv.width = cv.height = 128; const cx = cv.getContext('2d');
cx.fillStyle = '#7c7f84'; cx.fillRect(0, 0, 128, 128); cx.fillStyle = '#6c6f74'; cx.fillRect(0, 0, 64, 64); cx.fillRect(64, 64, 64, 64);
const tex = new THREE.CanvasTexture(cv); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(60, 60); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }));
floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
const props = new THREE.Group(); scene.add(props);
const out = document.createElement('canvas'); document.body.append(out);

let clips = {}, cast = null, anim = null;
const figs = [];
const R = { THREE, scene, camera: cam, renderer, tier: 'high', q: { tier: 'high', detail: 3, cloth: 1, shadows: 1024, texSize: 1024 }, settings: {} };

async function figure(i, id) {
  const key = id || 'm';
  if (figs[i]?.key === key) return figs[i].fig;
  if (figs[i]) figs[i].fig.dispose();
  let fig;
  if (!id) fig = mannequin(i ? { color: 0x6a7060 } : {});
  else {
    if (!cast) { R.assets = (await import(G + 'app/assets.js')).assets; cast = await (await import(G + 'cast/index.js')).createCast(R); }
    await cast.preload([id]); fig = cast.create(id, { hero: true, seed: 1 });
  }
  scene.add(fig.root); figs[i] = { key, fig }; return fig;
}
const fq = new Float32Array(60);
function apply(fig, p) {
  for (let b = 0; b < NB; b++) fig.bones[BODY[b]]?.quaternion.fromArray(p.q, b * 4);
  const k = (fig.hipHeight || 0.98) / 0.98; fig.bones.hips.position.set(p.p[0] * k, p.p[1] * k, p.p[2] * k);
  for (let s = 0; s < 2; s++) { fingerPose(fq, p.c, s * HC, s); FINGER_BONES[s].forEach((n, i) => fig.bones[n]?.quaternion.fromArray(fq, i * 4)); }
  fig.root.updateMatrixWorld(true);
}
function box(x, y, z, sx, sy, sz, c = 0x8a6a50, rx = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, transparent: true, opacity: 0.75 }));
  m.position.set(x, y, z); m.rotation.x = rx; m.receiveShadow = true; props.add(m); return m;
}
function gun(len) { const g = new THREE.Group(), m = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.05, len), new THREE.MeshStandardMaterial({ color: 0x151515 })); m.position.set(0, 0.04, len / 2 - 0.05); g.add(m); const h = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.1, 0.04), m.material); g.add(h); return g; }
function dress(name, fig) {
  props.clear();
  for (const s of ['handL', 'handR']) fig.socket(s).clear();
  if (/^sit|sit_down|stand_up/.test(name) && !/floor/.test(name)) box(0, 0.225, -0.05, 0.45, 0.45, 0.45);
  if (/sit_type|sit_eat|sit_table/.test(name)) box(0, 0.73, 0.65, 1, 0.04, 0.6);
  if (/^(lie|lie_front|lie_down|wake)$/.test(name)) box(0, 0.25, 0, 0.9, 0.5, 2);
  if (/lie_chair|chair_/.test(name)) { box(0, 0.3, 0, 0.6, 0.6, 0.4); box(0, 0.72, -0.55, 0.6, 0.08, 0.85, 0x8a6a50, 25 * Math.PI / 180); box(0, 0.45, 0.55, 0.5, 0.08, 0.8, 0x8a6a50, 0.3); }
  if (/^(type|operate)$/.test(name)) box(0, 0.52, 0.7, 1, 1.04, 0.5);
  if (/lean_wall|wall_slam/.test(name)) box(0, 1.2, -0.35, 2, 2.4, 0.1, 0x777777).material.opacity = 0.35;
  if (/wall_run_l/.test(name)) box(0.5, 1.5, 0, 0.05, 3, 3, 0x777777).material.opacity = 0.3;
  if (/wall_run_r/.test(name)) box(-0.5, 1.5, 0, 0.05, 3, 3, 0x777777).material.opacity = 0.3;
  if (/^(hang|climb|shimmy)$/.test(name)) box(0, 2.1, 0.3, 1.5, 0.04, 0.04);
  if (/pistol|^reload$|quickdraw|standoff|aim_hold|deagle|^cover_idle|^draw|holster/.test(name)) fig.attach('handR', gun(0.2));
  if (/dual|dive_shoot|shoot_dodge/.test(name)) { fig.attach('handR', gun(0.25)); fig.attach('handL', gun(0.25)); }
  if (/rifle|shotgun/.test(name)) { const w = gun(0.75), b = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.08, 0.25), w.children[0].material); b.position.set(0, 0.02, -0.15); w.add(b); fig.attach('handR', w); }
  if (/smg/.test(name)) fig.attach('handR', gun(0.4));
  if (/minigun/.test(name)) fig.attach('handR', gun(0.9));
}
function aim(view, c, dist, o) {
  const [az, el] = Array.isArray(view) ? view : ({ front: [0, 8], side: [90, 5], rside: [-90, 5], q: [35, 12], qr: [-35, 12], back: [180, 10], top: [0, 80], qb: [145, 15] })[view] || [35, 12];
  const a = az * Math.PI / 180, e = el * Math.PI / 180;
  cam.position.set(c[0] + Math.sin(a) * Math.cos(e) * dist, c[1] + Math.sin(e) * dist, c[2] + Math.cos(a) * Math.cos(e) * dist);
  cam.lookAt(c[0], c[1], c[2]);
}

window.P = {
  async load(url) { clips = { ...clips, ...readPack(await inflate(await (await fetch(url)).arrayBuffer())) }; return Object.keys(clips); },
  info: () => Object.fromEntries(Object.entries(clips).map(([k, c]) => [k, c.m])),
  // rows: [{clip, times?, n?, view?, pair?, label?}]
  async sheet(o) {
    const W = o.w || 200, H = o.h || 240, N = o.n || 8, rows = o.rows;
    const cols = Math.max(...rows.map(r => (r.times ? r.times.length : r.n || N)));
    const per = o.per || 1;
    out.width = cols * W * per; out.height = Math.ceil(rows.length / per) * H;
    const g = out.getContext('2d'); g.fillStyle = '#222'; g.fillRect(0, 0, out.width, out.height);
    renderer.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix();
    const fig = await figure(0, o.cast);
    for (const f of figs) if (f) f.fig.root.visible = false;
    fig.root.visible = true;
    const p = new Pose(), p2 = new Pose();
    for (let r = 0; r < rows.length; r++) {
      const row = rows[r], c = clips[row.clip]; if (!c) { console.error('missing ' + row.clip); continue; }
      const n = row.n || N, times = row.times || Array.from({ length: n }, (_, i) => (c.dur * i) / (c.loop ? n : Math.max(1, n - 1)));
      dress(o.props === false ? '' : row.clip, fig);
      let fig2 = null, c2 = null;
      if (figs[1]) figs[1].fig.root.visible = false;
      if (row.pair) { fig2 = await figure(1, o.cast2 || o.cast); fig2.root.visible = true; c2 = clips[row.pair.clip]; fig2.root.position.set(row.pair.x || 0, 0, row.pair.dist); fig2.root.rotation.y = row.pair.yaw ?? Math.PI; }
      c.sample(times[0], p);
      const c0 = [p.p[0], p.p[1], p.p[2]];
      for (let i = 0; i < times.length; i++) {
        const t = times[i]; c.sample(t, p); apply(fig, p);
        if (o.cast) { fig.teleport?.(); fig.update(1 / 30, {}); }
        if (fig2) { c2.sample(Math.min(t, c2.dur), p2); apply(fig2, p2); if (o.cast) { fig2.teleport?.(); fig2.update(1 / 30, {}); } }
        const follow = row.follow ?? o.follow;
        let ctr = follow ? [p.p[0], Math.max(0.7, p.p[1] * 0.95), p.p[2]] : [0, o.cy ?? 0.95, 0];
        if (row.pair) ctr = [0, 0.95, row.pair.dist / 2];
        if (o.focus) { const v = new THREE.Vector3(); fig.bones[o.focus].getWorldPosition(v); ctr = [v.x, v.y, v.z]; }
        sun.target.position.set(ctr[0], 0, ctr[2]); sun.position.set(ctr[0] + 2.5, 6, ctr[2] + 4);
        aim(row.view || o.view || 'q', ctr, row.dist || o.dist || (row.pair ? 6.5 : 4.6), o);
        renderer.render(scene, cam);
        const x = ((r % per) * cols + i) * W, y = Math.floor(r / per) * H;
        g.drawImage(renderer.domElement, x, y);
        const hit = (row.hits || c.m.hits || []).some(h => Math.abs(h - t) < 0.012);
        g.fillStyle = hit ? '#c00' : 'rgba(0,0,0,.55)'; g.fillRect(x, y, W, 14);
        g.fillStyle = '#fff'; g.font = '11px sans-serif'; g.fillText(`${i === 0 || per > 1 ? (row.label || row.clip) + ' ' : ''}${t.toFixed(2)}`, x + 3, y + 11);
        g.strokeStyle = '#222'; g.strokeRect(x, y, W, H);
      }
    }
    return out.toDataURL('image/jpeg', 0.88);
  },
};
window.ready = true;
