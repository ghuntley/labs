// Contact-sheet renderer driven by ../sheet.mjs.
import * as THREE from '../../../../games/the-matrix/vendor/three.module.min.js';
import { mannequin } from './mannequin.js';
import { inflate, readPack } from '../../../../games/the-matrix/anim/codec.js';
import { BODY, NB, Pose, HC } from '../../../../games/the-matrix/anim/skeleton.js';
import { fingerPose, FINGER_BONES } from '../../../../games/the-matrix/anim/hands.js';
import { rootAt, CLIP_META } from '../../../../games/the-matrix/anim/meta.js';

const G = '../../../../games/the-matrix/';
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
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
function heldModel(id) {
  if (/pistol|deagle/.test(id)) return gun(0.2);
  if (/rifle|shotgun/.test(id)) return gun(0.75);
  if (/smg/.test(id)) return gun(0.35);
  const real = cast?.prop?.(id); if (real) return real;
  const m = new THREE.Mesh(new THREE.BoxGeometry(...(/duffel/.test(id) ? [0.2, 0.3, 0.5] : [0.015, 0.14, 0.05])), new THREE.MeshStandardMaterial({ color: 0x202020 }));
  if (/duffel/.test(id)) m.position.y = -0.17; return m;
}
function dress(name, fig) {
  props.clear();
  for (const s of ['handL', 'handR']) fig.socket(s).clear();
  const m = clips[name]?.m || {};
  if (m.kind === 'sit' && m.seat) box(0, m.seat / 2, -0.05, 0.45, m.seat, 0.45);
  if (/sit_type|sit_eat|sit_table|sit_slump/.test(name)) box(0, 0.73, 0.65, 1, 0.04, 0.6);
  if (m.kind === 'lie' && m.seat) box(0, m.seat / 2, 0, 0.9, m.seat, 2);
  if (m.kind === 'chair') {
    const r = 25 * Math.PI / 180, l = 14 * Math.PI / 180;
    box(0, 0.55, 0.02, 0.54, 0.1, 0.55); box(0, 0.55 + 0.45 * Math.sin(r), -0.22 - 0.45 * Math.cos(r), 0.52, 0.1, 0.9, 0x8a6a50, r);
    box(0, 0.52 - 0.28 * Math.sin(l), 0.28 + 0.28 * Math.cos(l), 0.46, 0.09, 0.56, 0x8a6a50, l);
    for (const s of [-1, 1]) box(s * 0.36, 0.76, 0, 0.1, 0.06, 0.5);
  }
  const prop = (sx, sy, sz, y = 0, z = 0, c = 0x202020) => { const g = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), new THREE.MeshStandardMaterial({ color: c })); g.position.set(0, y, z); fig.attach('handR', g); };
  if (/phone/.test(name)) prop(0.02, 0.048, 0.14, 0, 0.02);
  if (/drink|carry_front/.test(name)) prop(0.07, 0.1, 0.07, 0, 0, 0x88aa99);
  if (/carry_side/.test(name)) prop(0.1, 0.3, 0.4, -0.17);
  if (/carry_light|^search$/.test(name)) prop(0.04, 0.04, 0.2, 0, 0.05);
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
  const [az, el] = Array.isArray(view) ? view : ({ front: [0, 8], side: [90, 5], rside: [-90, 5], q: [35, 12], qr: [-35, 12], back: [180, 10], top: [0, 80], qb: [145, 15], p: [65, 8] })[view] || [35, 12];
  const a = az * Math.PI / 180, e = el * Math.PI / 180;
  cam.position.set(c[0] + Math.sin(a) * Math.cos(e) * dist, c[1] + Math.sin(e) * dist, c[2] + Math.cos(a) * Math.cos(e) * dist);
  cam.lookAt(c[0], c[1], c[2]);
}

window.P = {
  // Proportions and face landmarks of cast figures, in metres.
  async measure(ids) {
    const { Animator } = await import(G + 'anim/animator.js'), res = {};
    for (const id of ids) {
      const fig = await figure(0, id); fig.root.updateMatrixWorld(true);
      const an = new Animator({ clips: {}, get: () => null, live: new Map() }, fig, { cast: id });
      const w = n => fig.bones[n].getWorldPosition(new THREE.Vector3()).toArray().map(v => +v.toFixed(3));
      res[id] = { k: an.k, hipOff: an.hipOff, arm: an.sk.armLen, leg: an.sk.legLen, grip: an.gripR, eye: an.eyeAt, marks: an.marks, refit: an.refit, b: Object.fromEntries([...BODY, 'eyeL'].map(n => [n, w(n)])) };
    }
    return res;
  },
  // Grid of single moments: [{scene, t, view, dist, focus, label}].
  async grid(o) {
    const { runScene } = await import('./scenes.js');
    anim ||= await (await import(G + 'anim/index.js')).createAnim({ tier: 'high', assets: { buffer: async p => (await fetch(G + p)).arrayBuffer() } });
    const W = o.w || 260, H = o.h || 260, cols = o.cols || 6, list = o.shots;
    out.width = cols * W; out.height = Math.ceil(list.length / cols) * H;
    const g2 = out.getContext('2d'); g2.fillStyle = '#222'; g2.fillRect(0, 0, out.width, out.height);
    renderer.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix();
    for (const f of figs) if (f) f.fig.dispose(); figs.length = 0;
    const pool = new Map(), v = new THREE.Vector3();
    for (let n = 0; n < list.length; n++) {
      const sh = list[n], R2 = await runScene(sh.scene), { g } = R2;
      props.clear();
      const live = new Map(), ctx = { g, world: g.world, ground: (x, y, z) => g.world.ground(x, y, z)?.y ?? y, dist: 2, held: {} };
      let t = 0;
      while (t < sh.t - 1e-6) {
        const before = g.time; await R2.step(1 / 60); t += 1 / 60; const dt = g.time - before;
        for (const a of g.actors.values()) {
          let L = live.get(a);
          if (!L) {
            const id = o.cast ? a.cast + ':' + a.costume : null, key = id + '#' + live.size;
            if (!pool.has(key)) { const f = await figure(pool.size, id); pool.set(key, f); }
            const fig = pool.get(key); fig.root.visible = true; fig.teleport?.();
            for (const s of ['handL', 'handR']) fig.socket(s).clear();
            if (R2.sc.props === 'sit' || /^sit/.test(a.base || '')) box(a.pos[0], 0.225, a.pos[2] - 0.05, 0.45, 0.45, 0.45);
            L = { fig, an: anim.bind(fig, a), held: {} }; live.set(a, L);
          }
          const { fig, an } = L;
          fig.root.position.fromArray(a.pos); fig.root.rotation.set(a.pitch, a.yaw, a.roll, 'YXZ');
          for (const s in L.held) if (L.held[s].id !== a.held[s]) { L.held[s].obj?.removeFromParent(); delete L.held[s]; }
          for (const s in a.held) if (!L.held[s]) { const obj = heldModel(a.held[s]); fig.attach(s, obj); L.held[s] = { id: a.held[s], obj }; }
          if (sh.sync) an.baseT = Math.max(0, t - 0.2);
          ctx.held = L.held; an.update(dt, a, ctx);
          fig.update(dt, ctx);
        }
      }
      const first = [...live.values()][0]; first.fig.root.updateMatrixWorld(true);
      first.fig.bones[sh.focus || o.focus || 'head'].getWorldPosition(v);
      const ctr = [v.x, v.y + (sh.dy ?? o.dy ?? 0), v.z];
      sun.target.position.set(ctr[0], 0, ctr[2]); sun.position.set(ctr[0] + 2.5, ctr[1] + 6, ctr[2] + 4);
      aim(sh.view || o.view || 'qr', ctr, sh.dist || o.dist || 1.6, o);
      renderer.render(scene, cam);
      const x = (n % cols) * W, y = Math.floor(n / cols) * H;
      g2.drawImage(renderer.domElement, x, y);
      g2.fillStyle = 'rgba(0,0,0,.55)'; g2.fillRect(x, y, W, 14); g2.fillStyle = '#fff'; g2.font = '11px sans-serif';
      g2.fillText(sh.label || `${sh.scene.replace(/^clip:/, '')} ${sh.t.toFixed(2)}`, x + 3, y + 11);
      g2.strokeStyle = '#222'; g2.strokeRect(x, y, W, H);
      for (const L of live.values()) { L.an.dispose(); L.fig.root.visible = false; }
    }
    for (const f of pool.values()) f.dispose(); figs.length = 0;
    return out.toDataURL('image/jpeg', 0.88);
  },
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
      const span = row.pair && o.whole ? Math.max(c.dur, CLIP_META[row.pair.clip]?.dur || 0) : c.dur;
      const n = row.n || N, times = row.times && !(row.pair && o.whole) ? row.times : Array.from({ length: n }, (_, i) => (span * i) / (c.loop ? n : Math.max(1, n - 1)));
      dress(o.props === false ? '' : row.dress || row.clip, fig);
      let fig2 = null, c2 = null;
      if (figs[1]) figs[1].fig.root.visible = false;
      if (row.pair) { fig2 = await figure(1, o.cast2 || o.cast); fig2.root.visible = true; c2 = clips[row.pair.clip]; fig2.root.position.set(row.pair.x || 0, 0, row.pair.dist); fig2.root.rotation.y = row.pair.yaw ?? Math.PI; }
      c.sample(times[0], p);
      const c0 = [p.p[0], p.p[1], p.p[2]];
      for (let i = 0; i < times.length; i++) {
        const t = times[i]; c.sample(t, p); apply(fig, p);
        if (o.cast) { fig.teleport?.(); fig.update(1 / 30, {}); fig.update(1 / 30, {}); }
        if (fig2) {
          // the partner travels along its authored path
          const tr = rootAt(row.pair.clip, t), yaw = row.pair.yaw ?? Math.PI, cs = Math.cos(yaw), sn = Math.sin(yaw);
          fig2.root.position.set((row.pair.x || 0) + tr[0] * cs + tr[2] * sn, 0, row.pair.dist - tr[0] * sn + tr[2] * cs);
          c2.sample(Math.min(t, c2.dur), p2); apply(fig2, p2); if (o.cast) { fig2.teleport?.(); fig2.update(1 / 30, {}); }
        }
        const follow = row.follow ?? o.follow;
        let ctr = follow ? [p.p[0], Math.max(0.7, p.p[1] * 0.95), p.p[2]] : [0, o.cy ?? 0.95, 0];
        if (row.pair) ctr = [fig2.root.position.x / 2, 0.95, fig2.root.position.z / 2];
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
  // Run scripted situations through the real simulation and animator.
  async live(o) {
    const { runScene, SCENES } = await import('./scenes.js');
    anim ||= await (await import(G + 'anim/index.js')).createAnim({ tier: 'high', assets: { buffer: async p => (await fetch(G + p)).arrayBuffer() } });
    const W = o.w || 240, H = o.h || 240, list = o.scenes.map(n => [n, o.at || SCENES[n.split(':')[0]].at]);
    const cols = Math.max(...list.map(l => l[1].length));
    out.width = cols * W; out.height = list.length * H;
    const g2 = out.getContext('2d'); g2.fillStyle = '#222'; g2.fillRect(0, 0, out.width, out.height);
    renderer.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix();
    for (const f of figs) if (f) { f.fig.dispose(); } figs.length = 0;
    for (let r = 0; r < list.length; r++) {
      const [name, times] = list[r], R2 = await runScene(name), { g, sc } = R2;
      props.clear();
      for (const c of sc.set?.colliders || []) {
        if (c.box) box(...c.box, 0x8a8078).material.opacity = 0.6;
        if (c.ramp) { const [x, y, z, sx, rise, sz] = c.ramp, a = Math.atan2(rise, sz); box(x, y + rise / 2 - 0.02, z, sx, 0.04, Math.hypot(rise, sz), 0x8a8078, -a); }
      }
      if (sc.props === 'sit') box(0, 0.225, -0.05, 0.45, 0.45, 0.45);
      if (sc.props === 'chair') { const rr = 25 * Math.PI / 180; box(0, 0.55, 0.02, 0.54, 0.1, 0.55); box(0, 0.55 + 0.45 * Math.sin(rr), -0.22 - 0.45 * Math.cos(rr), 0.52, 0.1, 0.9, 0x8a6a50, rr); }
      const live = new Map(), ctx = { g, world: g.world, ground: (x, y, z) => g.world.ground(x, y, z)?.y ?? y, dist: 2, held: {} };
      const v = new THREE.Vector3();
      let t = 0, i = 0;
      while (i < times.length) {
        const before = g.time; await R2.step(1 / 60); t += 1 / 60;
        const dt = g.time - before;
        for (const a of g.actors.values()) {
          let L = live.get(a);
          if (!L) { const fig = await figure(live.size, o.cast ? a.cast + ':' + a.costume : null); fig.root.visible = true; L = { fig, an: anim.bind(fig, a), tp: a.teleported, held: {} }; live.set(a, L); }
          const { fig, an } = L;
          fig.root.position.fromArray(a.pos); fig.root.rotation.set(a.pitch, a.yaw, a.roll, 'YXZ');
          if (L.tp !== a.teleported) { L.tp = a.teleported; an.reset(); fig.teleport?.(); }
          for (const s in L.held) if (L.held[s].id !== a.held[s]) { L.held[s].obj?.removeFromParent(); delete L.held[s]; }
          for (const s in a.held) if (!L.held[s]) { const obj = heldModel(a.held[s]); fig.attach(s, obj); L.held[s] = { id: a.held[s], obj }; }
          ctx.held = L.held; an.update(dt * a.timeScale, a, ctx); fig.update(dt * a.timeScale, ctx);
        }
        if (t + 1e-6 < times[i]) continue;
        const ctr = [0, 0, 0];
        for (const L of live.values()) { L.fig.root.updateMatrixWorld(true); L.fig.bones.hips.getWorldPosition(v); ctr[0] += v.x / live.size; ctr[1] += v.y / live.size; ctr[2] += v.z / live.size; }
        ctr[1] = o.cy ?? Math.max(0.8, sc.follow ? ctr[1] : 0.95);
        if (o.focus) { [...live.values()][0].fig.bones[o.focus].getWorldPosition(v); ctr[0] = v.x; ctr[1] = v.y; ctr[2] = v.z; }
        sun.target.position.set(ctr[0], 0, ctr[2]); sun.position.set(ctr[0] + 2.5, ctr[1] + 6, ctr[2] + 4);
        aim(o.view || sc.view || 'q', ctr, o.dist || sc.dist || 4.6, o);
        renderer.render(scene, cam);
        g2.drawImage(renderer.domElement, i * W, r * H);
        g2.fillStyle = 'rgba(0,0,0,.55)'; g2.fillRect(i * W, r * H, W, 26); g2.fillStyle = '#fff'; g2.font = '10px sans-serif';
        g2.fillText(`${i === 0 ? name + ' ' : ''}${t.toFixed(2)}`, i * W + 3, r * H + 10);
        g2.fillText([...live.values()].map(L => ((L.an.actClip || L.an.auto?.clip || L.an.tr?.clip)?.name || (L.an.ragW > 0.5 ? 'ragdoll' : L.an.moveW > 0.5 ? 'moving' : L.an.cur?.name)) + (L.an.upClip && L.an.upW > 0.3 ? '+' + L.an.upClip.name : '')).join(' | '), i * W + 3, r * H + 22);
        g2.strokeStyle = '#222'; g2.strokeRect(i * W, r * H, W, H);
        i++;
      }
      for (const L of live.values()) { L.an.dispose(); L.fig.dispose(); }
      figs.length = 0;
    }
    return out.toDataURL('image/jpeg', 0.88);
  },
};
window.ready = true;
