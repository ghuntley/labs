// Prop builders for act 3, including the models other sets can host through `btr-kit`.
import { THREE, isFallback, kitScene, proto, std, mesh, box, sprite, canvasTex, once, dispose, retain, own } from './core.js';
import { cat } from './cat.js';
import { litter, handset } from './litter.js';
import { shotRig } from './rig.js';
import { rng } from '../../../core/util.js';
export { cat };

const grp = (...c) => { const g = new THREE.Group(); for (const o of c) g.add(o); return g; };

function phone(K, kind, V) {
  const g = grp(proto(K, kind)), h = proto(K, 'k_handset'); h.position.set(0, 0.1, -0.05); g.add(h);
  let t = 0; const end = new THREE.Vector3();
  g.userData.update = (dt, d, p) => { t += dt; h.visible = p.state < 1.5 && !(kind === 'k_rotary' && p.state >= 1); const ring = kind !== 'k_rotary' && p.state > 0.5 && p.state < 1.5 && (t % 2.4) < 1; h.position.y = 0.1 + (ring ? Math.abs(Math.sin(t * 90)) * 0.006 : 0); h.rotation.z = ring ? Math.sin(t * 70) * 0.04 : 0;
    // Tie a lifted handset's cord back to its base.
    if (!h.visible && V?.figs) for (const f of V.figs.values()) { const o = f.held.handR; if (o?.id === 'handset' && o.obj && f.fig.root.position.distanceTo(g.position) < 2) o.obj.userData.cordEnd = end.set(p.pos[0], p.pos[1] + 0.05, p.pos[2]); }
  };
  return g;
}
function drape(K, p) {
  const [w, h] = p.size || [3, 3.3, 0.15], g = new THREE.Group(), halves = [-1, 1].map(s => { const o = proto(K, 'k_drape'); o.position.x = s * w / 2; o.userData.s = s; g.add(o); return o; });
  box(w + 0.3, 0.04, 0.04, std(0x8a7030, 0.4, 0.8), 0, h + 0.02, 0, g);
  g.userData.update = (dt, d, p) => { for (const o of halves) o.scale.set(-o.userData.s * (w / 3) * (1 - 0.72 * p.state), h / 3.3, 1 + p.state); };
  return g;
}
function blocks(K) {
  const g = new THREE.Group(), r = rng(5), list = [];
  for (let i = 0; i < 9; i++) { const b = proto(K, 'k_block' + (i % 5)); g.add(b); b.scale.setScalar(0.8); list.push({ b, a: i * 2.4, ph: r() * 6, sp: 0.5 + r() * 0.5 }); }
  let t = 0;
  g.userData.update = (dt, d, p) => {
    t += dt; const s = p.state, up = Math.min(1, s), wide = Math.max(0, Math.min(1, s - 1)), ring = Math.max(0, Math.min(1, s - 2));
    list.forEach((o, i) => {
      // A loose column hovering just over a seated child's hands.
      const a = o.a + t * 0.35 * o.sp, rad = 0.08 + (i % 3) * 0.06 + wide * 0.08;
      let x = Math.cos(a) * rad, y = 0.04 + up * (0.4 + i * 0.05 + Math.sin(t * 1.3 + o.ph) * 0.03) + wide * 0.06, z = Math.sin(a) * rad * 0.7;
      const ra = i / 9 * 6.283 + t, rx = -0.12 + Math.cos(ra) * 0.22, ry = 0.64 + Math.sin(ra) * 0.22;
      o.b.position.set(x + (rx - x) * ring, y + (ry - y) * ring, z * (1 - ring)); o.b.rotation.set(t * 0.5 * o.sp + o.ph, t * 0.7 + o.ph, 0);
    });
  };
  return g;
}
function beads(K, p) {
  const [w, h] = p.size, cols = 26, rows = 34, g = new THREE.Group();
  const im = new THREE.InstancedMesh(new THREE.SphereGeometry(0.014, 6, 4), std(0xffffff, 0.5), cols * rows); const m4 = new THREE.Matrix4(), c = new THREE.Color();
  for (let i = 0; i < cols * rows; i++) im.setColorAt(i, c.setHSL(0.07 + ((i * 7) % 5) * 0.01, 0.5, 0.18 + ((i / rows | 0) % 3) * 0.06));
  im.frustumCulled = false; g.add(im); g.userData.dispose = () => { im.dispose(); im.geometry.dispose(); }; let t = 0, e = 0, last = -1;
  g.userData.update = (dt, d, p) => {
    t += dt; e = Math.max(p.state, e - dt * 0.4); if (e <= 0 && last === 0) return; last = e;
    for (let i = 0; i < cols; i++) { const x0 = (i / (cols - 1) - 0.5) * (w - 0.05), mid = Math.max(0, 1 - Math.abs(x0) / (w * 0.45));
      for (let j = 0; j < rows; j++) { const v = (j + 1) / rows, push = e * mid * v; m4.makeScale(1, 1.9, 1).setPosition(x0 + Math.sign(x0 || 1) * push * 0.35, h - 0.04 - v * (h - 0.25) * (1 - push * 0.1), -push * 0.5 + Math.sin(t * 5 + i) * 0.05 * e * v); im.setMatrixAt(i * rows + j, m4); } }
    im.instanceMatrix.needsUpdate = true;
  };
  return g;
}
function tvTex() {
  return once('tvnight', () => canvasTex(256, 192, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#0a2a5a'); g.addColorStop(1, '#3a8ac8'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.fillStyle = '#cfe8ff'; c.beginPath(); c.arc(190, 40, 16, 0, 7); c.fill(); c.fillStyle = '#06142a'; c.fillRect(0, 150, w, 50);
    for (const [x, s] of [[70, 1], [130, 1.3], [190, 0.9]]) { c.beginPath(); c.ellipse(x, 140, 22 * s, 16 * s, 0, 0, 7); c.arc(x + 16 * s, 124 * 1 - (s - 1) * 20, 11 * s, 0, 7); c.fill(); c.fillRect(x + 10 * s, 80 - (s - 1) * 50, 5 * s, 40 * s); c.fillRect(x + 19 * s, 82 - (s - 1) * 50, 5 * s, 40 * s); }
    c.fillStyle = 'rgba(0,0,0,.25)'; for (let y = 0; y < h; y += 3) c.fillRect(0, y, w, 1);
  }, { flip: true }));
}

/** Builders by prop kind: (K, prop, V) -> Object3D */
export const KINDS = {
  car: K => proto(K, 'k_car'), truck: K => proto(K, 'k_truck'), openbin: K => grp(proto(K, 'k_openbin'), litter()), cellphone: (K, p, V) => handset(V),
  cruiser: (K, p, V) => { const g = proto(K, 'k_cruiser'), a = sprite(g, [-0.33, 1.6, -0.3], 0xff2010, 3, 0.9), b = sprite(g, [0.33, 1.6, -0.3], 0x2060ff, 3, 0.9); let t = 0; g.userData.update = (dt, d, p) => { t += dt; const on = p.state > 0, k = V?.settings?.flash ?? 1, ph = k > 0.2 ? (t * 2.5 | 0) % 2 : -1; a.visible = on && ph !== 1; b.visible = on && ph !== 0; a.material.opacity = b.material.opacity = 0.4 + 0.5 * k; }; return g; },
  cane: K => { const o = proto(K, 'k_cane'); o.rotation.x = -Math.PI / 2; o.scale.z = 0.75; o.position.y = 0.075; return grp(o); },   // stood upright between the knees
  door: (K, p) => { const leaf = proto(K, p.style === 'green' ? 'k_door' : 'k_doorwood'), g = grp(leaf); g.userData.update = (dt, d, p) => { leaf.rotation.y = (p.swing || 1.5) * p.state; }; return g; },
  liftdoors: (K, p) => { const a = proto(K, 'k_liftleaf'), b = proto(K, 'k_liftleaf'), g = grp(a, b); g.userData.update = (dt, d, p) => { const o = 0.275 + p.state * 0.56; a.position.x = -o; b.position.x = o; }; return g; },
  blocks, beads, cat: (K, p, V) => cat(V),
  vase: K => proto(K, 'k_vase'), shards: K => proto(K, 'k_shards'), cookies: K => proto(K, 'k_cookies'), coats: K => proto(K, 'k_coats'),
  tvscreen: (K, p, V) => { const m = new THREE.MeshBasicMaterial({ map: tvTex() }), g = grp(own(mesh(new THREE.PlaneGeometry(p.size[0], p.size[1]), m, 0, p.size[1] / 2, 0.005), true)); let t = 0; g.userData.update = (dt, d, p) => { t += dt; m.color.setScalar((p.state > 1 ? 1.6 : 1.1) * (1 - 0.07 * (V?.settings?.flash ?? 1) * (1 + Math.sin(t * 23) * Math.sin(t * 7)))); }; return g; },
  drape,
  wallhole: K => { const o = proto(K, 'k_wallhole'), g = grp(o); g.userData.update = (dt, d, p) => { o.visible = p.state > 0.5; }; return g; },
  pedsink: K => proto(K, 'k_pedsink'), bathmirror: K => proto(K, 'k_bathmirror'), tilepanel: K => {
    // Grimed to sit in the old wall around it.
    const g = proto(K, 'k_tilepanel'), mine = [];
    g.traverse(o => { if (o.isMesh) { const m = o.material = o.material.clone(); m.color.setRGB(0.2, 0.22, 0.17); m.roughness = m.roughnessMap ? 2.4 : 0.6; m.userData.finish = { kind: 'tile' }; mine.push(m); } });
    g.userData.dispose = () => mine.forEach(m => m.dispose());
    return g;
  },
  grate: K => { const piv = new THREE.Group(), o = proto(K, 'k_grate'); piv.position.x = -0.7; o.position.x = 0.7; piv.add(o); const g = grp(piv); g.userData.update = (dt, d, p) => { piv.rotation.z = p.state * 1.9; }; return g; },
  manhole: K => {
    // The shaft itself is cut into the road. The cover is pushed up and forward, then shoved clear to one side.
    const o = proto(K, 'k_manhole'), g = grp(o);
    g.userData.update = (dt, d, p) => { const s = p.state, a = Math.min(1, s * 2), b = Math.max(0, s * 2 - 1), up = Math.min(1, a * 4), lift = Math.sin(Math.min(1, a) * Math.PI); o.position.set(a * 0.6 + b * 0.15, -0.07 + 0.082 * up + lift * 0.04, b * 0.8); o.rotation.set(0, b * 0.8, lift * 0.12); };
    return g;
  },
  deskphone: (K, p, V) => phone(K, 'k_deskphone', V), rotary: (K, p, V) => phone(K, 'k_rotary', V),
  phonetable: K => proto(K, 'k_phonetable'), jackchair: K => proto(K, 'k_jackchair'), poster: (K, p, V) => {
    const o = proto(K, 'k_poster'), g = grp(o), k = p.data?.scale || 1; o.scale.setScalar(k);
    own(mesh(new THREE.PlaneGeometry(0.7, 1.0).rotateY(Math.PI), std(0xb8b0a0, 0.8), 0, 0.5, 0.005, o));
    // While someone reads it, the sheet hangs between their hands.
    const l = new THREE.Vector3(), r = new THREE.Vector3();
    g.userData.update = (dt, d) => {
      const a = d.by && V?.g?.actors.get(d.by), f = a && V.figure(a);
      if (!f) { o.position.set(0, 0, 0); return; }
      g.updateMatrixWorld(true); f.socket('handL').getWorldPosition(l); f.socket('handR').getWorldPosition(r);
      g.worldToLocal(l.lerp(r, 0.5));
      if (l.length() < 0.6) o.position.set(l.x, l.y - (d.grip ?? 0.4) * k, l.z + 0.01); else o.position.set(0, 0, 0);
    };
    return g;
  }, brickfill: K => proto(K, 'k_brickfill'),
  guncase: K => { const lid = proto(K, 'k_guncaselid'), guns = proto(K, 'k_guns'), g = grp(proto(K, 'k_guncase'), guns, lid); lid.position.set(0, 0.16, -0.25); g.userData.update = (dt, d, p) => { lid.rotation.x = -Math.min(1, p.state) * 1.8; guns.visible = p.state < 1.5; }; return g; },
  arcrifle: K => { const o = proto(K, 'k_arcrifle'); o.rotation.z = Math.PI / 2; o.position.y = 0.05; return grp(o); },
  stash: K => { const tarp = proto(K, 'k_tarp'), g = grp(proto(K, 'k_stash'), tarp); g.userData.update = (dt, d, p) => { const s = Math.min(1, p.state); tarp.position.set(0, 0, -s * 0.6); tarp.scale.y = 1 - s * 0.7; }; return g; },
};

/** Rides along in shared sets as a temporary prop, drawing torches and head-worn props. */
function guest(V) {
  const g = new THREE.Group(), S = { V, R: V.R, root: g, def: {}, q: V.q, ups: [], t: 0, fb: isFallback(V.R), guest: true }, worn = new Map();
  import('./set.js').then(m => m.torches(S));
  const id = V.g?.setId, room = S.fb ? [] : (V.R.sys?.lights?.list || []).filter(l => !l.temp && !l.fxOwned && !l.native);
  const kept = room.map(l => [l, l.intensity, l.distance]);
  if (id === 'neb-core') {
    // Seven wide lamps overlap everywhere on the deck. Shorter reach leaves room for the shot's own.
    for (const l of room) l.distance = Math.min(l.distance, l.kind === 'spot' ? 9 : 7.5);
    shotRig(S, { key: '#e4eeec', rim: '#60c8d8', k: 1.0, r: 1.3, ang: 62, el: 28, zone: p => (p[2] < -5 && Math.abs(p[0]) < 1.2 ? { key: '#e0ece8', k: 1.5, ang: 85, el: 25, side: -1, track: false, r: 1.7, rang: 35 } : null) });
  }
  if (id === 'lafayette') {
    // Daylight from the windows carries the room; the overhead fill steps back.
    const bricked = V.g.variant === 'bricked';
    room.forEach((l, i) => { if (l.kind !== 'spot') l.intensity = kept[i][1] * (bricked ? 0.45 : 0.35); else if (bricked) l.intensity = kept[i][1] * 1.6; });
    shotRig(S, { key: '#eef0dc', rim: '#c0e8d0', k: 1.0, r: 1.2, ang: 62, from: [0, 2.5, -8] });
  }
  g.userData.S = S;
  const release = retain(V);
  g.addEventListener('removed', () => { S.rig?.off(); for (const [l, i, d] of kept) { l.intensity = i; l.distance = d; } release(); dispose(g); for (const c of [...g.children]) if (c.isMxLight) c.remove(); });
  g.userData.update = dt => {
    const G = V.g; if (!G) return; S.t += dt; for (const f of S.ups) f(dt, G);
    for (const a of G.actors.values()) {
      let w = worn.get(a);
      if (!a.data.wear) { if (w) w.visible = false; continue; }
      if (!a.visible) continue;
      const fig = V.figure(a); if (!fig) continue;
      if (!w) worn.set(a, w = held(a.data.wear));
      w.visible = true; const sock = fig.socket('head'); if (w.parent !== sock) sock.add(w);
    }
  };
  return g;
}

export async function kit(V, p) { if (p.data?.kind === 'guest') return guest(V); const f = KINDS[p.data?.kind || p.kind]; return f ? hosted(V, K => f(K, p, V)) : new THREE.Group(); }
export async function sedan(V) { return hosted(V, K => proto(K, 'k_car')); }
/** A prop living in someone else's set keeps the kit loaded until it is removed. */
async function hosted(V, make) {
  const release = retain(V); let o;
  try { o = make(await kitScene(V, release)); } catch (e) { release(); throw e; }
  const end = () => { dispose(o); release(); };
  o.addEventListener('removed', end);
  // The shell drops props whose set went away while they loaded.
  setTimeout(() => { if (!o.parent) end(); }, 1000);
  return o;
}

/** Head-worn props the cast does not provide. */
export function held(id) {
  if (id === 'btr-headset') {
    // One-sided operator's headset: a thin band, a single cup and a boom microphone.
    return once('headset', headset).clone(true);
  }
  return null;
}
function headset() {
  const g = new THREE.Group(), m = std(0x1c1e20, 0.45, 0.4), pad = std(0x0c0c0c, 0.9); g.position.set(0, -0.08, -0.1);
  const band = mesh(new THREE.TorusGeometry(0.088, 0.005, 6, 24, Math.PI), m, 0, 0.1, 0.005, g); band.scale.set(1, 1.28, 2);
  mesh(new THREE.CylinderGeometry(0.028, 0.03, 0.022, 16).rotateZ(Math.PI / 2), m, -0.09, 0.085, 0.005, g);
  mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.012, 16).rotateZ(Math.PI / 2), pad, -0.078, 0.085, 0.005, g);
  box(0.012, 0.03, 0.03, pad, 0.086, 0.11, 0.005, g);
  const curve = new THREE.CatmullRomCurve3([[-0.095, 0.075, 0.02], [-0.09, 0.045, 0.07], [-0.065, 0.025, 0.115], [-0.035, 0.02, 0.135]].map(p => new THREE.Vector3(...p)));
  mesh(new THREE.TubeGeometry(curve, 12, 0.003, 5), m, 0, 0, 0, g);
  mesh(new THREE.SphereGeometry(0.009, 8, 6), pad, -0.035, 0.02, 0.135, g);
  return grp(g);
}
