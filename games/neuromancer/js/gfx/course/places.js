// The courses outside cyberspace: drives, flights, space crossings and the inner passages.
import * as THREE from '../three.js';
import { C, rgb, tex, shader, share, mat4, Many, haze, volLight } from './common.js';
import { glows, halo, plume, pillarGeo, pillarMat, traffic } from './fx.js';
import { buildTrack, openWater } from './track.js';
import { makeSky, loadEarth } from '../sky.js';
import { U } from '../materials.js';

const TAU = Math.PI * 2;

export function place(cv) {
  return ({ stray, road, axis, siberia, overbeach, orbit: space, dock: space, nerve, mercury })[cv.d.theme](cv);
}

// ------------------------------------------------------------------ drives
async function riders(cv, who) {
  if (cv.R.q.lite) return;
  const [{ person, lightPerson, dropPerson }, { caster, makeLight }] = await Promise.all([import('../people.js'), import('../world/light.js')]);
  const figs = await Promise.all(who.map(w => person(w, { prop: null, crowd: true }).catch(() => null)));
  figs.forEach((f, i) => {
    if (!f) return;
    const p = cv.kit.mark('c_' + cv.craftId, 'seat' + i), L = makeLight(), col = [0, 0, 0];
    caster(f.root); cv.model.add(f.root); cv.disposers.push(() => dropPerson(f));
    let acc = 1;
    cv.late.push((t, dt) => {
      f.update(dt, { x: p[0], y: p[1] - 0.46, z: p[2], yaw: Math.PI, pose: 'sit', dist: 6, look: i ? 0.3 * Math.sin(t * 0.4) : 0 });
      if ((acc += dt) > 0.1) {
        acc = 0; cv.figureAt(cv.c.x, 1.5, -cv.c.s, L);
        for (let k = 0; k < 3; k++) col[k] = L.sh[k] + L.keys.reduce((s, q) => s + q.col[k] * 0.4, 0);
        lightPerson(f, col, L); f.u.uKey.value.copy(L.dir).multiplyScalar(0.8);
      }
    });
  });
}
const _v = new THREE.Vector3();
function headlamps(cv, col, i, y = 0.7) {
  const prev = cv.light, c = rgb(col);
  cv.light = (dt, lights) => { lights.unshift({ x: cv.c.x, y, z: -cv.c.s - 5, r: 16, c, i }); prev(dt, lights); };
}

function stray(cv) {
  cv.gateC = '#ffc060'; cv.bitC = '#ffd890'; cv.reach = 150; cv.dof = { k: 0.4, band: 50 };
  cv.props = { gate: 'c_post', gateH: 3.2, bit: 'c_coin', bitS: 0.32, rocks: ['c_hoard', 'c_trolley', 'rugpile', 'c_hoard'], rockS: { c_trolley: 1.15, rugpile: 1.1 }, rockFixed: { c_hoard: 0, rugpile: 0, c_trolley: 0 } };
  cv.kitLight = { rim: ['#ffc080', 0.35], wear: [0.7, 0.3, 0.8], norm: 0.6 }; cv.kitFloor = 0.6;
  return { needs: [], build: async () => { await buildTrack(cv, 't_stray', { near: 50 }); headlamps(cv, '#ffe0b0', 30); }, after: async () => {
    await riders(cv, ['case3', 'maelcum3']);
    const sp = cv.kit.mark('c_cart', 'spark'); let acc = 0;
    cv.late.push((t, dt) => { acc += dt; if (acc > (cv.c.id === 'cart2' || cv.c.boosting ? 0.12 : 0.5)) { acc = 0; _v.set(sp[0] + (cv.er() - 0.5), sp[1] - 0.5, sp[2]).applyMatrix4(cv.model.matrixWorld); cv.fx.burst(_v.x, _v.y, _v.z, '#70a0ff', { n: 4, sp: 3, s: 0.03, g: -9, life: 0.4, dir: [0, 0.5, 1], spread: 0.6 }); } });
  } };
}

function road(cv) {
  cv.gateC = '#ff4080'; cv.bitC = '#ffe040'; cv.reach = 260; cv.dof = { k: 0.35, band: 90 };
  cv.props = { gate: 'c_pylon', gateH: 3.3, bit: 'c_cell', bitS: 0.5, rocks: ['c_trike2', 'c_roadwork', 'c_trike2', 'c_planter'], rockFixed: { c_trike2: 0, c_roadwork: 0, c_planter: 0 }, rockS: { c_trike2: 1.05, c_planter: 0.9 }, rockTint: { c_trike2: ['#80c0ff', '#a0ffa0', '#ffe080'] } };
  cv.kitLight = { rim: ['#8090ff', 0.4], wear: [0.3, 0.1, 0.6], norm: 0.5 }; cv.kitFloor = 0.7;
  return { needs: [], lod: { c_trike2: 1 }, build: async () => { await buildTrack(cv, 't_road', { near: 90 }); headlamps(cv, '#fff0d8', 40); }, after: async () => {
    await riders(cv, ['bruce', 'case2']);
    let acc = 0;
    cv.late.push((t, dt) => { acc += dt; if (acc > 0.08 && cv.exh) { acc = 0; for (const e of cv.exh) { _v.copy(e).applyMatrix4(cv.model.matrixWorld); cv.fx.smoke(_v.x, _v.y, _v.z, '#a0a8c0', { n: 1, sp: 0.5, s: 0.08, s1: 0.4, life: 0.5, a: cv.c.boosting ? 0.25 : 0.1, g: 0.5 }); } } });
  } };
}

function axis(cv) {
  cv.gateC = '#ffb060'; cv.bitC = '#ffffff'; cv.reach = 200; cv.dof = { k: 0.3, band: 80 };
  cv.props = { gate: 'c_ring', gateK: 0.8, gateE: 0.6, bit: 'c_bit', bitS: 0.6, rocks: [] };
  cv.kitLight = { rim: ['#c0d8ff', 0.4], norm: 0.5 };
  cv.motes = { c: '#c0d0ff', k: 0.5, box: [16, 16, 120], size: 0.025 };
  return { needs: [], build: async () => {
    await buildTrack(cv, 't_axis', { near: 60 });
    const h = halo(cv.bag, '#c0d8ff', 30, 0.5); cv.group.add(h); cv.late.push(() => h.position.set(0, 0, -cv.c.s - 200));
  } };
}

// ------------------------------------------------------------------ flights
function landmark(cv, kit, n, x, y, ahead, s, par = 0.5, o = {}) {
  // thinner haze than the land around it, so that it reads from afar
  const f = cv.world.u.uFog.value, m = kit.make(n, { ...o, fog: [f.x, f.y, f.z, f.w * 0.5] }); m.scale.setScalar(s); m.position.set(x, y, 0); cv.group.add(m);
  // held off in the distance so that it is in sight from the start
  cv.late.push(() => { m.position.z = -cv.c.s - ahead - (cv.c.len - cv.c.s) * par; });
  return m;
}

function siberia(cv) {
  const { c, r, bag } = cv, floor = cv.floor = -c.def.h - 24;
  cv.gateC = '#80ffb0'; cv.bitC = '#80ffb0'; cv.foeC = '#ff2020'; cv.beamC = '#ff2010'; cv.dof = { k: 0.3, band: 300 };
  cv.props = { gate: 'c_ring', gateK: 0.7, bit: 'c_cell', bitS: 1.3, rocks: [], emitter: null, beamLen: 260, beamK: 0.7,
    beamMake: (o, it, len) => {
      const u = o.userData, t = cv.kit.make('c_turret'); o.add(t);
      if (it.vert) { for (const b of u.body) b.position.y = floor + 8 + len / 2 - 20; t.scale.setScalar(0.6); t.position.y = floor - 1; }
      else { // a mast on the flank sweeping the beam across the valley
        t.scale.setScalar(0.8); t.rotation.z = -Math.PI / 2; for (const b of u.body) b.position.y = 100 - len / 2 + 20;
        const mast = cv.mesh(cv.geo('mast', () => new THREE.CylinderGeometry(1.2, 2.5, 1, 8).rotateZ(Math.PI / 2)), cv.geo('mastM', () => new THREE.MeshBasicMaterial({ color: '#10141e' })), 0, 112, 0, o);
        u.tick = () => { t.position.set(floor - o.position.y - 1, 112, 0); mast.position.x = t.position.x / 2; mast.scale.x = -t.position.x; };
      }
    } };
  cv.kitLight = { rim: ['#a0b8ff', 0.6], wear: [0.6, 0.2, 0.8], norm: 0.3 }; cv.kitFloor = 0.5;
  cv.motes = { c: '#c0d0ff', k: 0.18, box: [90, 50, 160], size: 0.035, drift: 1, clear: 3 };
  return { needs: [['c_nightwing', 1], 'c_turret', 'c_kirensk'], build: async () => {
    await buildTrack(cv, 't_siberia', { y: floor, sun: 1.3, near: 300, back: 60 });
    await openWater(cv, { x0: -400, x1: 400, c: '#18243a', scale: 70, amp: 0.1, glint: 2.5, rough: 0.16, flow: [0.1, 0.8] });
  }, after: kit => {
    const K = landmark(cv, kit, 'c_kirensk', 20, floor - 2, 480, 1.5, 0.35, { emit: 2.5 }); K.scale.y = 1.9;
    K.add(halo(bag, '#ffb060', 240, 0.3)); K.children.at(-1).position.y = 60;
    // searchlights sweeping over the complex
    const pm = pillarMat(bag, 0.35, 0.0006); pm.uniforms.uC.value.set('#a0c0ff');
    const pg = bag.own(pillarGeo());
    for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(pg, pm); b.scale.set(7, 400, 7); b.position.set(-150 + i * 100, 10, 40); K.add(b); cv.ticks.push(t => b.rotation.set(Math.sin(t * 0.5 + i * 2) * 0.4, 0, Math.cos(t * 0.4 + i) * 0.5)); }
    // the rest of the flight
    for (let i = 0; i < (cv.R.q.lite ? 2 : 5); i++) {
      const w = kit.make('c_nightwing'); w.scale.setScalar(0.8); cv.group.add(w);
      const ox = (i % 2 ? 1 : -1) * (32 + i * 9), oy = r.range(-3, 10), oz = -30 - i * 28, end = 0.55 + i * 0.07;
      cv.ticks.push(t => {
        const fall = Math.max(0, (c.progress - end) * 25);
        w.position.set(ox + Math.sin(t * 0.5 + i) * 5, oy + Math.sin(t * 0.7 + i) * 2 - fall * fall * 6, -c.s + oz + fall * 8);
        w.rotation.set(-fall * 0.3, 0, Math.cos(t * 0.5 + i) * 0.3 + fall * 1.5 * (i % 2 ? 1 : -1)); w.visible = fall < 3;
        if (fall > 0 && fall < 3) cv.fx.glow(w.position.x, w.position.y, w.position.z, 5, '#ff6020', 0.8, 3);
      });
    }
  } };
}

function overbeach(cv) {
  const { c } = cv, floor = cv.floor = -c.def.h - 24;
  cv.gateC = '#e0e8ff'; cv.bitC = '#ffffff'; cv.dof = { k: 0.3, band: 300 };
  cv.props = { gate: 'c_ring', gateK: 0.5, gateE: 0.5, bit: 'c_bit', bitS: 1.5, rocks: [] };
  cv.kitLight = { rim: ['#e0e8ff', 0.3], norm: 0.3, spec: 1.3 };
  cv.motes = { c: '#ffffff', k: 0.2, size: 0.04 };
  return { needs: ['c_ruins'], build: async () => {
    await buildTrack(cv, 't_beach', { y: floor, near: 300, back: 60 });
    // the same waterline the track was built on
    await openWater(cv, { x0: -2500, x1: 150, c: '#3a444e', scale: 90, amp: 0.16, glint: 0.8, rough: 0.2, flow: [0.8, 0.1], foam: 1,
      shore: '10.0+22.0*sin(p.y*0.007854)+7.0*sin(p.y*0.031416+2.0)' });
  }, after: kit => { landmark(cv, kit, 'c_ruins', 200, floor - 6, 700, 1.3, 0.4); } };
}

// ------------------------------------------------------------------ space
function space(cv) {
  const { c, r, bag, R, d } = cv, dock = d.theme === 'dock', L = c.len;
  const captive = c.lines.some(l => /HANIWA/.test(l.text || ''));
  cv.gateC = dock ? '#40ff80' : '#ffc040'; cv.bitC = '#80c0ff'; cv.dof = { k: 0.2, band: 400 };
  cv.props = { gate: dock ? 'c_sqgate' : 'c_ring', gateK: 0.8, bit: 'c_cell', bitS: 1.4, rocks: ['c_junk0', 'c_junk1', 'c_junk2', 'c_junk3', 'c_rock0'], rockK: 1.05 };
  const sun = dock ? [-0.8, 0.45, 0.25] : [0.75, 0.45, 0.3], earth = dock ? [0.75, -0.4, -0.6] : [-0.75, -0.45, -0.55];
  const skyO = { sun: '#fff4e8', dir: sun, earth, p: [10, 5, 0, 0] };
  cv.kitLight = { top: '#303848', bottom: '#5070b0', k: 0.9, side: [[earth, '#6080c0', 0.5]], key: [sun, '#fff4e8', 5], fill: [[0.3, 0.3, 0.9], '#8090b0', 0.4], rim: ['#a0c0ff', 0.2], wear: [0.8, 0.35, 0.9] };
  cv.motes = { c: '#c0c8d8', k: 0.3, size: 0.035 };
  cv.env = { key: { dir: new THREE.Vector3(...sun).normalize(), k: 0.5 }, vol: null, aoScale: dock ? 3 : 1.5 };
  const own = o => { bag.own(o.geometry); bag.own(o.material); return o; };
  cv.probeScene = () => { const sc = new THREE.Scene(); sc.add(own(makeSky('space', skyO))); return sc; };
  const needs = ['c_freeside', 'c_sat', ...['c_junk0', 'c_junk1', 'c_junk2', 'c_junk3'].map(n => [n, 1])];
  if (dock) needs.push('c_dock', 'c_haniwa'); else needs.push('c_zion', 'c_garvey', ...(captive ? ['c_haniwa'] : []));
  return { needs, build: async () => {
    await loadEarth();
    await R.setLook({ env: 'studio', envI: 0.25, bg: '#000000', fog: null, sun: ['#fff4e8', 3, sun], grade: { bloom: 0.07, streak: 0.4, contrast: 1.08, vig: 0.35 } }); R.lamps = [];
    cv.group.add(own(makeSky('space', skyO)));
  }, after: kit => {
    const big = (n, x, y, z, s, ry = 0, parent = cv.group) => { const m = kit.make(n); m.position.set(x, y, z); m.scale.setScalar(s); m.rotation.y = ry; parent.add(m); return m; };
    // Freeside turning about its own axis; Straylight crowns the +z tip
    const spindle = (x, y, z, s, ry, rx, spin) => { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.set(rx, ry, 0, 'YXZ'); cv.group.add(g); const m = big('c_freeside', 0, 0, 0, s, 0, g); cv.ticks.push(t => { m.rotation.z = t * spin; }); return g; };
    if (!dock) {
      // the spindle lies across the sky, clear of the flight path
      const fs = spindle(430, 90, -1300, 3.6, -1.05, 0.12, 0.02); cv.late.push(() => { fs.position.z = -1300 - c.s * 0.55; });
      const z = big('c_zion', -230, 70, -420, 2.2); z.rotation.set(0.35, 0, 0.4); cv.ticks.push((t, dt) => z.rotateY(dt * 0.03));
      const gv = big('c_garvey', 0, 0, -L - 70, 3, 0.6);
      const h = halo(bag, '#ffc040', 10, 0.5); h.position.y = 3; gv.add(h);
      if (captive) { const hn = big('c_haniwa', 4, 26, -L - 85, 2.2, 0.6); hn.rotation.z = 0.1; }
    } else {
      big('c_dock', 0, 0, -L - 100, 1.6);
      // the spindle runs off at an angle behind the dock, so that its length shows
      const ry = 0.8, rx = -0.12, s = 5, ax = new THREE.Vector3(0, 0, 1).applyEuler(new THREE.Euler(rx, ry, 0, 'YXZ'));
      spindle(-ax.x * 118 * s, -ax.y * 118 * s, -L - 100 - 150 - ax.z * 118 * s, s, ry, rx, 0.01);
      const hn = big('c_haniwa', 0, 0, 0, 1.1);
      for (const i of [0, 1]) { const p = kit.mark('c_haniwa', 'eng' + i), pl = plume(bag, '#80b0ff', 1.5); pl.position.set(p[0], p[1], p[2]); pl.scale.set(p[3], p[3], p[3] * 5); hn.add(pl); }
      cv.late.push(t => {
        const k = Math.min(1, c.progress * 1.1);
        hn.position.set(c.x * 0.7 + 48 * (1 - k * 0.6), c.y * 0.7 + 20 * (1 - k * 0.3) + Math.sin(t * 0.5), -c.s - 75 + k * 10); hn.rotation.set(0, 0.08, Math.sin(t * 0.3) * 0.05);
        // tow lines
        if (cv.craft.visible) for (const q of [-1, 1]) cv.fx.beam(c.x + q * 1.5, c.y + 1, -c.s - 3, hn.position.x + q * 6, hn.position.y - 6, hn.position.z + 5, 0.06, '#c0c8d0', 0.5, 1);
      });
      // the green square shrinks onto the red
      const sq = (col, w) => { const g = bag.own(new THREE.RingGeometry(20 - w, 20, 4, 1).rotateZ(Math.PI / 4)); const m = bag.own(new THREE.MeshBasicMaterial({ color: C(col, 4), side: THREE.DoubleSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); return cv.mesh(g, m, 0, 0, -L - 60); };
      sq('#ff3020', 1.6); const b = sq('#40ff60', 1.2); b.position.z += 1;
      const h = halo(bag, '#ff3020', 50, 0.35); h.position.set(0, 0, -L - 65); cv.group.add(h);
      cv.ticks.push(() => { b.scale.setScalar(1 + (1 - c.progress) * 4); });
    }
    for (let i = 0; i < 4; i++) { const s = i % 2 ? 1 : -1, m = big('c_sat', s * r.range(110, 220), r.range(-60, 80), -L * (0.2 + i * 0.22), r.range(1, 1.8), r() * 3); m.rotation.x = r.range(-0.5, 0.5); cv.ticks.push((t, dt) => m.rotateY(dt * 0.03)); }
    // drifting debris for parallax, gathered in loose clusters
    const per = R.q.lite ? 2 : R.tier === 'low' ? 5 : 8;
    const cl = Array.from({ length: 6 }, () => { const a = r() * TAU, dd = r.range(80, 170); return [Math.cos(a) * dd, Math.sin(a) * dd * 0.7, r() * 900]; });
    ['c_junk0', 'c_junk1', 'c_junk2', 'c_junk3'].forEach((n, j) => {
      const M = kit.many(n, per, { tint: '#a0a0a0' }); cv.group.add(M);
      const P = Array.from({ length: per }, (_, i) => { const q = cl[(i + j) % 6]; return [q[0] + r.range(-25, 25), q[1] + r.range(-18, 18), q[2] + r.range(-60, 60), r.range(0.7, 2.2), r() * 6, r.range(-0.3, 0.3)]; });
      cv.late.push(t => { P.forEach((p, i) => { const z = -c.s + 100 - ((((p[2] - c.s) % 900) + 900) % 900); M.set(i, mat4(p[0], p[1], z, p[3], p[3], p[3], p[4] + t * p[5], p[4] * 2 + t * p[5] * 0.7, j)); }); M.flush(per); });
    });
    // navigation lights of far traffic
    const G = []; for (let i = 0; i < 30; i++) { const a = r() * TAU, dd = r.range(300, 900); G.push([Math.cos(a) * dd, Math.sin(a) * dd * 0.6, -r() * (L + 800), r.range(3, 6), rgb(r.pick(['#ff4030', '#40ff80', '#ffffff', '#ffc080']), 1.5), r() < 0.5 ? r.range(1, 4) : 0]); }
    cv.group.add(glows(bag, G, { fog: 0.0003 }));
  } };
}

// ------------------------------------------------------------------ inner passages
// A tube of radius R along z, with u around and v along in metres.
function tubeGeo(R, len, na, nz) {
  const g = new THREE.CylinderGeometry(R, R, len, na, nz, true); g.rotateX(Math.PI / 2); g.translate(0, 0, -len / 2 + 30); return g;
}
// Branching fibres as tapered tubes. aT: distance along the fibre, fibre seed.
function fibres(r, R, len, n, sides) {
  const P = [], N = [], T = [], I = []; let v = 0;
  const strand = (pts, w0, w1, seed, t0) => {
    const cur = new THREE.CatmullRomCurve3(pts), m = pts.length * 5, L = cur.getLength(), fr = cur.computeFrenetFrames(m, false), base = v;
    for (let i = 0; i <= m; i++) {
      const t = i / m, p = cur.getPointAt(t), w = w0 + (w1 - w0) * t;
      for (let j = 0; j <= sides; j++) { const a = j / sides * TAU, nx = fr.normals[i].clone().multiplyScalar(Math.cos(a)).addScaledVector(fr.binormals[i], Math.sin(a)); P.push(p.x + nx.x * w, p.y + nx.y * w, p.z + nx.z * w); N.push(nx.x, nx.y, nx.z); T.push(t0 + t * L, seed); v++; }
    }
    for (let i = 0; i < m; i++) for (let j = 0; j < sides; j++) { const a = base + i * (sides + 1) + j, b = a + sides + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
    return { cur, L };
  };
  for (let i = 0; i < n; i++) {
    let a = r() * TAU, rad = R * r.range(1.0, 1.5); const z0 = -r() * len, l = r.range(40, 90), seed = r(), pts = [], w = r.range(0.15, 0.45);
    for (let k = 0; k <= 6; k++) { a += r.range(-0.15, 0.15); rad = Math.max(R, rad + r.range(-1, 1)); pts.push(new THREE.Vector3(Math.cos(a) * rad, Math.sin(a) * rad, z0 - k / 6 * l)); }
    const { cur, L } = strand(pts, w, w * 0.3, seed, 0);
    for (let b = 0; b < 4; b++) {
      const t = r.range(0.1, 0.8), p = cur.getPointAt(t), q = [p.clone()]; let aa = Math.atan2(p.y, p.x), rr = Math.hypot(p.x, p.y), zz = p.z; const da = r.range(-0.3, 0.3);
      for (let k = 0; k < 4; k++) { aa += da; rr += r.range(0, 2.5); zz -= r.range(3, 8); q.push(new THREE.Vector3(Math.cos(aa) * rr, Math.sin(aa) * rr, zz)); }
      strand(q, w * (1 - t * 0.7) * 0.6, 0.02, seed, t * L);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(I);
  return g;
}

function nerve(cv) {
  const { c, r, bag, R, d } = cv, rad = Math.hypot(d.w, d.h) + 3.5, lite = R.q.lite;
  cv.gateC = '#80d0ff'; cv.bitC = '#ffffff'; cv.reach = 260; cv.dof = { k: 0.4, band: 80 };
  cv.props = { gate: null, gateK: 0.9, bit: 'c_bit', bitS: 0.6, rocks: [] };
  cv.kitLight = { top: '#8060a0', bottom: '#a03040', k: 1.5, key: [[0.3, 0.6, 0.7], '#c0d8ff', 3], rim: ['#80d0ff', 0.8], wear: [0.2, 0, 0.5], spec: 1.5 };
  cv.kitFog = ['#08040a', 0.012];
  cv.motes = { c: '#ff6080', c2: '#80d0ff', k: 0.8, box: [30, 30, 160], size: 0.04, drift: 0.5 };
  return { needs: ['c_star'], build: async () => {
    const [tissue, cloud] = await Promise.all([tex('tissue'), tex('clouds')]);
    await R.setLook({ env: 'studio', envI: 0.3, bg: '#040206', fog: null, grade: { bloom: 0.09, vig: 0.6, contrast: 1.1, sat: 1.05 } }); R.lamps = [];
    // the wall of the passage: wet tissue lit from the traveller, with impulses running through its vessels
    const wall = bag.own(shader(`uniform float uTime; varying vec3 vW; varying vec3 vL;
      void main(){ vec4 w = modelMatrix*vec4(position,1.0); float a = atan(position.y,position.x);
        float k = 1.0+0.08*sin(w.z*0.07+a*3.0)+0.05*sin(w.z*0.19-a*5.0)+0.03*sin(w.z*0.1+uTime*7.0);
        w.xy *= k; vW = w.xyz; vL = position; gl_Position = projectionMatrix*viewMatrix*w; }`,
      `uniform sampler2D tT, tC; varying vec3 vW; varying vec3 vL;
      void main(){ float a = atan(vL.y,vL.x)/6.2832; vec2 uv = vec2(a*6.0, vW.z/16.0);
        vec2 gx = dFdx(uv), gy = dFdy(uv); gx.x -= 6.0*floor(gx.x/6.0+0.5); gy.x -= 6.0*floor(gy.x/6.0+0.5);
        vec3 t = textureGrad(tT, uv, gx, gy).rgb; vec3 t2 = textureGrad(tT, uv*vec2(0.5,0.61)+0.3, gx*vec2(0.5,0.61), gy*vec2(0.5,0.61)).rgb;
        vec3 V = cameraPosition-vW; float dist = length(V); V/=dist;
        vec3 n0 = -normalize(vec3(vL.xy,0.0)); vec3 T = vec3(-n0.y,n0.x,0.0);
        vec2 nm = (t.rg*2.0-1.0)+(t2.rg*2.0-1.0)*0.7; vec3 N = normalize(n0+T*nm.x*1.2+vec3(0.0,0.0,nm.y*1.2));
        vec3 Ld = cameraPosition+vec3(0.0,0.0,-6.0)-vW; float l2 = dot(Ld,Ld); Ld*=inversesqrt(l2);
        float att = 700.0/(l2+150.0); float nl = dot(N,Ld);
        float cl = texture2D(tC, vec2(a*2.0, vW.z*0.01)).r;
        vec3 alb = mix(vec3(0.16,0.03,0.05), vec3(0.10,0.06,0.14), cl);
        // wrapped diffuse and light bleeding through the flesh
        vec3 col = alb*(sat((nl+0.5)/1.5))*att*vec3(0.8,0.85,1.0) + vec3(0.25,0.02,0.03)*att*0.25*(1.0-sat(nl));
        float sp = pow(sat(dot(N,normalize(V+Ld))),60.0); col += vec3(0.7,0.8,1.0)*sp*att*0.5;
        float ves = max(t.b, t2.b*0.8);
        float wave = pow(fract(vW.z*0.008+uTime*0.9+cl*0.5),10.0);
        float beat = pow(0.5+0.5*sin(uTime*7.5),4.0);
        col += mix(vec3(1.0,0.15,0.2), vec3(0.4,0.75,1.0), wave)*ves*(0.3+wave*4.0+beat*0.4);
        col *= exp(-dist*0.011);
        gl_FragColor = vec4(col+vec3(0.004,0.002,0.006),1.0); }`, { tT: tissue, tC: cloud }, { side: THREE.BackSide }));
    const wm = cv.mesh(bag.own(tubeGeo(rad + 7, 320, lite ? 24 : 64, lite ? 16 : 80)), wall); wm.frustumCulled = false;
    cv.late.push(() => { wm.position.z = -Math.floor(c.s / 20) * 20; });

    // branching tributaries of the nerves
    const len = 300, fg = bag.own(fibres(r, rad, len, lite ? 14 : R.tier === 'low' ? 24 : 40, lite ? 4 : 6));
    const fm = bag.own(shader(`attribute vec2 aT; varying vec2 vT; varying vec3 vN; varying vec3 vW; void main(){ vT = aT; vN = normal; vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
      `varying vec2 vT; varying vec3 vN; varying vec3 vW;
      void main(){ vec3 V = cameraPosition-vW; float d = length(V); V/=d; vec3 N = normalize(vN); float f = pow(1.0-abs(dot(N,V)),2.0);
        float run = pow(fract(vT.x*0.02-uTime*(0.6+vT.y)+vT.y*7.0),12.0);
        float node = smoothstep(0.9,1.0,fract(vT.x*0.4));
        vec3 c = mix(vec3(1.0,0.25,0.3), vec3(0.5,0.4,1.0), step(0.6,vT.y));
        vec3 col = c*(0.12+f*0.6+node*0.3) + mix(c,vec3(0.6,0.85,1.0),0.6)*run*3.5;
        gl_FragColor = vec4(col*exp(-d*0.012)*smoothstep(4.0,30.0,d),1.0); }`, {}, { side: THREE.DoubleSide }));
    const f1 = cv.mesh(fg, fm), f2 = cv.mesh(fg, fm); f1.frustumCulled = f2.frustumCulled = false;
    cv.late.push(() => { const k = Math.floor((c.s - 60) / len); f1.position.z = -k * len; f2.position.z = -(k + 1) * len; });

    // faces from the neon forest, glimpsed as smears of coloured light
    cv.group.add(traffic(bag, lite ? 16 : 40, () => { const a = r() * TAU, q = rad + r.range(0, 5); return { x: Math.cos(a) * q, y: Math.sin(a) * q, z: r() * 400, v: r.range(20, 60) * (r() < 0.5 ? 1 : -1), len: r.range(6, 18), c: rgb(r.pick(['#ff3070', '#30c0ff', '#ffb020', '#40ff90', '#c060ff'])), w: r.range(0.06, 0.16) }; }, { span: 400, k: 0.8, fog: 0.012 }));
    const end = halo(bag, '#80c0ff', 40, 0.6); cv.group.add(end); cv.late.push(t => { end.position.set(0, 0, -c.s - 220); end.material.uniforms.uK.value = 0.5 + 0.2 * Math.sin(t * 7.5); });
    const vol = haze(R, { d: 0.006, c: '#30102a', k: 0.6, far: 150, noise: 0.8 }); if (vol) bag.own(vol.tex);
    cv.env = { key: null, vol, aoScale: 1.5 };
    for (let s = 100; s < c.len + 200; s += 120) cv.volLights.push(volLight(r.range(-6, 6), r.range(-6, 6), -s, 40, rgb(r.pick(['#ff3050', '#4080ff', '#a040ff'])), 500, 40));
  }, after: kit => {
    // his stars
    const n = lite ? 6 : 14, M = kit.many('c_star', n); cv.group.add(M);
    const P = Array.from({ length: n }, () => { const a = r() * TAU; return [Math.cos(a) * (rad - 0.5 + r() * 2), Math.sin(a) * (rad - 0.5 + r() * 2), r() * 300, r.range(0.6, 1.3), r() * 6]; });
    cv.late.push(t => { P.forEach((p, i) => { const z = -c.s + 20 - ((((p[2] - c.s) % 300) + 300) % 300); M.set(i, mat4(p[0], p[1], z, p[3], p[3], p[3], 0.4 * Math.sin(p[4]), 0.4 * Math.cos(p[4]), t * 2 + p[4])); }); M.flush(n); });
  } };
}

function mercury(cv) {
  const { c, r, bag, R, d } = cv, floor = cv.floor = -d.h - 3, lite = R.q.lite;
  cv.gateC = '#d8e4ff'; cv.bitC = '#ffc840'; cv.reach = 300; cv.dof = { k: 0.35, band: 100 }; cv.volK = 0.3;
  cv.props = { gate: 'c_ring', gateK: 0.7, gateE: 0.5, bit: 'c_bit', bitS: 0.6, rocks: [] };
  const beat = { value: 0 };
  // a grey studio of soft panels, with the colours of the dub low on the horizon
  const ENV = `uniform float uBeat; uniform sampler2D tC;
    vec3 dubAt(float a){ float k = a*0.477+0.5; return k<0.5 ? mix(vec3(0.9,0.1,0.06), vec3(1.0,0.62,0.08), smoothstep(0.3,0.5,k)) : mix(vec3(1.0,0.62,0.08), vec3(0.1,0.7,0.25), smoothstep(0.5,0.7,k)); }
    vec3 env(vec3 d){ float h = d.y, a = atan(d.x,-d.z);
      vec3 c = mix(vec3(0.2,0.205,0.215), vec3(0.02,0.021,0.024), pow(sat(h),0.6));
      float n = textureLod(tC, vec2(a*0.3183, h*0.8)+uTime*0.003, 0.0).r;
      c *= 0.6+0.8*n;
      c += dubAt(a)*exp(-abs(h-0.04)*16.0)*(0.12+uBeat*0.22)*(0.5+0.5*sin(a*5.0+uTime*0.5));
      c += vec3(0.4)*exp(-abs(h)*90.0);
      return h<0.0 ? mix(c*0.3, vec3(0.006), sat(-h*6.0)) : c; }
    // what the quicksilver mirrors: the same sky broken into bright and dark bands
    vec3 chrome(vec3 d){ float h = d.y, a = atan(d.x,-d.z);
      float pan = smoothstep(0.06,0.0,abs(fract(a*0.9549)-0.5)-0.28);
      vec3 c = env(d)*2.2;
      c += vec3(2.5)*smoothstep(0.02,0.0,abs(h-0.3)-0.05)*pan + vec3(2.0)*smoothstep(0.03,0.0,abs(h-0.8)-0.1);
      c += dubAt(a)*0.8*smoothstep(0.02,0.0,abs(h+0.25)-0.03)*(1.0-pan)*(0.4+uBeat);
      return c; }`;
  const U_ = { uBeat: share(beat) };
  cv.kitLight = { top: '#a0a4aa', bottom: '#202024', k: 1.2, key: [[0.3, 0.8, 0.4], '#ffffff', 2], rim: ['#ffffff', 0.3], wear: [0.1, 0, 0.4] };
  cv.kitFog = ['#6a6c70', 0.006];
  cv.motes = { c: '#ffffff', k: 0.3, size: 0.025 };
  let cloud;
  const skyMat = () => bag.own(shader(`varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.0); gl_Position = p.xyww; }`,
    `${ENV} varying vec3 vD;
    void main(){ vec3 d = normalize(vD); vec3 c = env(d); float a = atan(d.x,-d.z);
      // fine screens shifting: moire and halftone
      vec2 p = vec2(a*3.0, d.y*3.0);
      float m1 = sin(length(p-vec2(sin(uTime*0.2),0.6))*110.0), m2 = sin(length(p-vec2(cos(uTime*0.17)*1.2,0.8))*104.0);
      float mo = smoothstep(0.2,1.0,m1*m2)*smoothstep(0.05,0.3,d.y)*(1.0-smoothstep(0.5,0.9,d.y));
      float n = texture2D(tC, p*0.08+uTime*0.004).r;
      vec2 g = fract(rot(0.6)*p*40.0)-0.5; float ht = 1.0-smoothstep(n*0.5-0.05,n*0.5+0.05,length(g));
      c = c*(0.75+0.4*ht) + vec3(0.03)*mo*(0.6+uBeat);
      gl_FragColor = vec4(c,1.0); }`, { ...U_, tC: cloud }, { side: THREE.BackSide, depthWrite: false }));
  const skyG = bag.own(new THREE.SphereGeometry(10, 32, 16));
  const sky = () => { const o = new THREE.Mesh(skyG, skyMat()); o.frustumCulled = false; o.renderOrder = 5; return o; };
  cv.probeScene = () => { const sc = new THREE.Scene(); sc.add(sky()); return sc; };
  return { needs: [], build: async () => {
    cloud = await tex('clouds');
    await R.setLook({ env: 'studio', envI: 0.5, bg: '#202024', fog: null, refl: floor, reflK: 1, grade: { bloom: 0.06, vig: 0.55, contrast: 1.1, sat: 0.9 } }); R.lamps = [];
    cv.group.add(sky());
    cv.ticks.push(t => { const b = (t * 1.25) % 1; beat.value = (Math.exp(-b * 5) + 0.5 * Math.exp(-(((t * 1.25 + 0.5) % 1)) * 8)) * (cv.calm ? 0.3 : 1); });

    // a plain of black mirror
    const fm = bag.own(shader(`varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
      `${ENV} uniform sampler2D tRefl; uniform mat4 uReflM; uniform vec4 uReflK; varying vec3 vW;
      void main(){ vec3 V = cameraPosition-vW; float d = length(V); V/=d; vec2 p = vW.xz;
        vec2 q = p-cameraPosition.xz+vec2(0.0,20.0); float rr = length(q);
        float rip = sin(rr*0.8-uTime*6.0)*exp(-rr*0.03)*(0.3+uBeat);
        vec2 o = (texture2D(uNoise,p*0.02+uTime*0.01).rg-0.5)*0.03 + normalize(q+1e-3)*rip*0.03;
        vec3 N = normalize(vec3(o.x,1.0,o.y)); float fr = 0.2+0.8*pow(1.0-sat(dot(N,V)),4.0);
        vec3 refl = env(reflect(-V,N));
        ${R.q.refl ? `if (uReflK.x>0.0){ vec4 rc = uReflM*vec4(vW,1.0); refl = min(textureLod(tRefl, rc.xy/rc.w+o*0.5, 0.5).rgb, vec3(6.0)); }` : ''}
        // the angles of an invisible maze
        vec2 cell = floor(p/8.0), f = fract(p/8.0); float h = h21(cell);
        float e = h<0.5 ? abs(f.x-f.y) : abs(f.x+f.y-1.0);
        float maze = (1.0-smoothstep(0.0,0.02+fwidth(e),e))*smoothstep(0.4,0.7,texture2D(uNoise,p*0.004+uTime*0.02).r);
        vec3 col = refl*fr + vec3(0.5,0.55,0.6)*maze*0.2*(0.5+uBeat)*(1.0-smoothstep(60.0,200.0,d));
        col = mix(col, env(normalize(vec3(-V.x,0.02,-V.z))), 1.0-exp(-d*0.006));
        gl_FragColor = vec4(col,1.0); }`, { ...U_, tC: cloud, tRefl: share(U.uRefl), uReflM: share(U.uReflM), uReflK: share(U.uReflK) }));
    const fl = cv.follow(cv.mesh(bag.own(new THREE.PlaneGeometry(3000, 3000).rotateX(-Math.PI / 2)), fm, 0, floor, 0)); fl.frustumCulled = false; fl.userData.floor = true;

    // beads of quicksilver, breaking and flowing together
    const bm = bag.own(shader(`attribute vec4 aI; uniform float uTime, uBeat; varying vec3 vN; varying vec3 vW;
      void main(){ vec3 p = position; float w = sin(p.x*4.0+uTime*3.0+aI.x*20.0)*sin(p.z*3.0-uTime*2.0+p.y*3.0); p *= 1.0+w*0.06*(0.5+uBeat);
        vec3 o = aI.yzw*smoothstep(0.1,0.9,0.5+0.5*sin(uTime*1.3+aI.x*6.28));
        vec4 q = modelMatrix*instanceMatrix*vec4(p,1.0); q.xyz += o; vW = q.xyz; vN = normalize(mat3(instanceMatrix)*normal); gl_Position = projectionMatrix*viewMatrix*q; }`,
      `${ENV} varying vec3 vN; varying vec3 vW;
      void main(){ vec3 V = cameraPosition-vW; float d = length(V); V/=d; vec3 N = normalize(vN);
        vec3 c = chrome(reflect(-V,N))*vec3(0.92,0.95,1.0)+0.01; c = mix(c, env(normalize(vec3(-V.x,0.02,-V.z))), 1.0-exp(-d*0.006)); gl_FragColor = vec4(c,1.0); }`, { ...U_, tC: cloud }));
    const M = new Many(bag.own(new THREE.SphereGeometry(1, lite ? 10 : 18, lite ? 8 : 12)), bm, 4);
    for (let i = 0; i < (lite ? 24 : R.tier === 'low' ? 40 : 64); i++) {
      const s = r() < 0.5 ? -1 : 1, x = s * r.range(d.w + 9, 50), z = 50 - r() * (c.len + 350), onF = r() < 0.5, y = onF ? floor : r.range(floor + 3, 18), R0 = r.range(1.2, 3.5), sd = r();
      for (let k = 0; k < (lite ? 2 : 4); k++) { const a = r() * TAU, q = k ? R0 * r.range(0.25, 0.5) : R0, sp = k ? R0 * r.range(1.2, 2.5) : 0;
        M.add(mat4(x, y + (onF ? q * 0.3 : 0), z, q, onF ? q * 0.6 : q, q), [1, 1, 1], [sd, Math.cos(a) * sp, onF ? 0 : r.range(-1, 1) * sp, Math.sin(a) * sp]); }
    }
    const beads = M.build(bag); beads.frustumCulled = false; cv.group.add(beads);

    // chain link and gulls frozen above dark water
    const cm = bag.own(shader(`varying vec2 vP; varying vec3 vW; void main(){ vP = position.xy; vec4 w = modelMatrix*instanceMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
      `varying vec2 vP; varying vec3 vW; void main(){ vec2 p = rot(0.785)*vP*0.7; vec2 f = abs(fract(p)-0.5); float w = fwidth(p.x);
        float l = 1.0-smoothstep(0.03,0.03+w*1.5,0.5-max(f.x,f.y)); l = mix(l,0.15,sat(w*2.0));
        float d = length(cameraPosition-vW); float edge = 1.0-smoothstep(0.6,1.0,max(abs(vP.x)/30.0,abs(vP.y)/15.0));
        gl_FragColor = vec4(vec3(0.01), l*0.8*edge*(1.0-smoothstep(80.0,250.0,d))); }`, {}, { transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    const F = new Many(bag.own(new THREE.PlaneGeometry(60, 30)), cm);
    const gp = [0, 0, 0.5, 0, 0, -0.5];
    const wing = s => [0, 0, 0.3, s * 1, 0.35, 0.2, 0, 0, -0.3, s * 1, 0.35, 0.2, s * 1, 0.3, -0.35, 0, 0, -0.3, s * 1, 0.35, 0.2, s * 2.3, -0.15, -0.4, s * 1, 0.3, -0.35];
    const gull = new THREE.BufferGeometry(); gull.setAttribute('position', new THREE.Float32BufferAttribute([...wing(1), ...wing(-1), ...gp, 0.15, 0.05, 0, ...gp, -0.15, 0.05, 0], 3)); bag.own(gull);
    const G = new Many(gull, bag.own(new THREE.MeshBasicMaterial({ color: C('#d8d8d8', 0.8), side: THREE.DoubleSide })));
    for (let z = -80, i = 0; z > -c.len - 100; z -= 110, i++) {
      const s = i % 2 ? 1 : -1; F.add(mat4(s * (d.w + 16), floor + 15, z, 1, 1, 1, 0, -s * 1.2));
      for (let k = 0; k < 7; k++) { const q = r.range(1, 2); G.add(mat4(s * r.range(d.w + 25, 80), r.range(4, 30), z - r.range(0, 80), q, q, q, 0, r() * 3, r.range(-0.3, 0.3))); }
    }
    for (const m of [F.build(bag), G.build(bag)]) if (m) { m.frustumCulled = false; cv.group.add(m); }
    const vol = haze(R, { d: 0.002, c: '#606268', k: 0.4, far: 200, h: 0.05, y: floor, noise: 0.6 }); if (vol) bag.own(vol.tex);
    cv.env = { key: null, vol, aoScale: 1.5 };
  } };
}
