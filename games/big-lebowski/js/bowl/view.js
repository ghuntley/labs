// Draws whatever bowling state the simulation keeps in g.state.lanes, and dresses the alley's lanes.
// Same hooks as a scene's graphics module.
import { THREE, pbr, canvasTex, image, dispose, matQuality, SURF } from '../app/kit.js';
import { LANE, SPEC, SPOTS, laneX } from './lane.js';
import { pinGeometry, pinTexture, pinMaterial, ballMaterial, Mirror, laneMaterial, laneGeometry, blobs, deckU } from './look.js';
import { sheet } from './score.js';
import { pinMap } from './hud.js';
import { BT } from './tuning.js';

const V = () => new THREE.Vector3();
const _m = new THREE.Matrix4(), _o = new THREE.Matrix4(), _p = V(), _q = new THREE.Quaternion(), _s = V(), _a = V(), _b = V(), _up = V(), _e = new THREE.Euler();
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const MAXP = 260;

// Shared across scenes.
let shared = null;
function common() {
  const lv = matQuality.level;
  if (shared?.lv === lv) return shared;
  shared = { lv, balls: {}, pin: pinGeometry(lv >= 3 ? 24 : lv >= 2 ? 16 : 10, lv >= 3 ? 30 : lv >= 2 ? 20 : 12), pinLo: pinGeometry(lv >= 2 ? 12 : 8, lv >= 2 ? 14 : 10),
    ball: new THREE.SphereGeometry(SPEC.ballR, lv >= 2 ? 40 : 20, lv >= 2 ? 28 : 14) };
  shared.pinMat = pinMaterial(pinTexture(lv >= 2 ? 512 : 256));
  shared.wood = SURF.lanes_maple ? image('tex/x/lanes_maple.webp', { repeat: true, max: lv >= 3 ? 0 : 512 }).catch(() => null) : Promise.resolve(null);
  return shared;
}
const ballMat = c => (common().balls[c] ||= ballMaterial(c));
function plainWood() {
  const t = canvasTex(256, 256, (x, W, H) => { for (let i = 0; i < 39; i++) { const l = 60 + ((i * 37) % 11); x.fillStyle = `hsl(34,55%,${l}%)`; x.fillRect(i * W / 39, 0, W / 39 + 1, H); } });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

// lane space -> the frame of a root turned to face down the lane
const toLocal = (o, x, y, d) => o.set(-x, y, d);
const toQuat = (o, q) => o.set(q[0], -q[1], -q[2], q[3]);

export default function (S, g) {
  const A = g.x?.alley, lv = matQuality.level;
  const root = new THREE.Group(), live = new Map(), returns = new Map(), monitors = new Map();
  let C, pins, pinsLo, shadow, mirror = null, lane = null, laneMat = null, guide = null, own = [];
  const keep = o => (own.push(o), o);

  // ------------------------------------------------------------ machines
  let kitM = null;
  async function machines() {
    const W = SPEC.kick * 2 - 0.04;
    const bar = await pbr(new THREE.BoxGeometry(W, 0.16, 0.05), 'enamel', '#2b2b30');
    const stripe = await pbr(new THREE.BoxGeometry(W, 0.035, 0.056), 'enamel', '#c8402c');
    const arm = await pbr(new THREE.BoxGeometry(0.03, 0.9, 0.05).translate(0, 0.45, 0), 'metal', '#8a8c90');
    const table = await pbr(new THREE.BoxGeometry(1.12, 0.06, 1.05), 'metal', '#55585c');
    const cell = await pbr(new THREE.CylinderGeometry(0.045, 0.05, 0.1, 10), 'rubber', '#1a1a1a');
    const post = await pbr(new THREE.BoxGeometry(0.04, 1.2, 0.04).translate(0, 0.6, 0), 'metal', '#777a7e');
    kitM = { bar, stripe, arm, table, cell, post };
  }
  const part = (k, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(kitM[k].geometry, kitM[k].material); m.position.set(x, y, z); m.userData.m = 1; m.receiveShadow = true; return m; };
  function machine() {
    const sw = new THREE.Group(), dk = new THREE.Group();
    sw.add(part('bar'), part('stripe', 0, -0.03), part('arm', -0.72, 0.05), part('arm', 0.72, 0.05));
    dk.add(part('table', 0, 0.1, 0), part('post', -0.4, 0.1, 0.1), part('post', 0.4, 0.1, 0.1));
    for (const [x, d] of SPOTS) dk.add(part('cell', -x, 0.03, d - LANE.length - 0.4));
    dk.position.z = LANE.length + 0.4; sw.visible = dk.visible = false;
    return { sw, dk };
  }

  // ------------------------------------------------------------ a lane standing on its own
  async function standalone(st) {
    const grp = new THREE.Group(), X = x => -x, Z = d => d;
    const mat = keep(laneMaterial({ map: C.map }));
    const geo = laneGeometry([{ x0: -SPEC.half, x1: SPEC.half, d0: 0, d1: SPEC.deck, cx: 0, i: 0 }, { x0: -LANE.pitch / 2, x1: LANE.pitch / 2, d0: -LANE.approach, d1: 0, cx: 0, i: 0, app: 1 }], X, Z, 0.004);
    const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; grp.add(m);
    const add = async (geo, name, c) => { const q = await pbr(geo, name, c); grp.add(q); return q; };
    const jobs = [add(new THREE.BoxGeometry(LANE.width, 0.3, SPEC.deck).translate(0, -0.152, SPEC.deck / 2), 'wood', '#8a5a34'),
      add(new THREE.BoxGeometry(LANE.pitch, 0.3, LANE.approach).translate(0, -0.152, -LANE.approach / 2), 'wood', '#8a5a34'),
      add(new THREE.BoxGeometry(SPEC.kick * 2, 0.05, 0.9).translate(0, -SPEC.pit, SPEC.deck + 0.45), 'rubber', '#151515'),
      add(new THREE.BoxGeometry(SPEC.kick * 2, 1.1, 0.05).translate(0, 0.2, SPEC.pitEnd + 0.05), 'matte', '#121212')];
    for (const s of [-1, 1]) {
      const gx = s * (SPEC.half + LANE.gutter / 2), L = SPEC.kickFrom;
      const gut = new THREE.CylinderGeometry(LANE.gutter / 2, LANE.gutter / 2, L, 12, 1, true, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2).scale(1, 0.45, 1);
      const idx = gut.index.array; for (let i = 0; i < idx.length; i += 3) { const t = idx[i]; idx[i] = idx[i + 2]; idx[i + 2] = t; }
      const n = gut.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
      gut.translate(gx, 0, L / 2);
      jobs.push(add(gut, 'gloss', '#4a3a34'), add(new THREE.BoxGeometry(LANE.gutter, 0.02, SPEC.deck - L).translate(gx, -SPEC.channel, (SPEC.deck + L) / 2), 'matte', '#1c1a1a'));
      const w = LANE.pitch / 2 - SPEC.kick, kx = s * (SPEC.kick + w / 2), KL = SPEC.pitEnd - L;
      jobs.push(add(new THREE.BoxGeometry(w, 0.3, L).translate(kx, -0.13, L / 2), 'gloss', '#7a3a22'), add(new THREE.BoxGeometry(w, SPEC.kickH + 0.3, KL).translate(kx, (SPEC.kickH - 0.3) / 2, L + KL / 2), 'paint', '#2a2422'));
    }
    await Promise.all(jobs);
    return grp;
  }

  // ------------------------------------------------------------ aim guide
  function makeGuide() {
    const n = BT.guideDots;
    const geo = new THREE.CircleGeometry(1, 14).rotateX(-Math.PI / 2);
    const mat = keep(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, depthWrite: false, fog: false }));
    const dots = new THREE.InstancedMesh(geo, mat, n); dots.frustumCulled = false; dots.renderOrder = 5; dots.setColorAt(0, new THREE.Color());
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.75, 1, 32).rotateX(-Math.PI / 2), keep(new THREE.MeshBasicMaterial({ color: 0xffc040, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, fog: false })));
    ring.renderOrder = 6;
    const grp = new THREE.Group(); grp.add(dots, ring); grp.visible = false; root.add(grp);
    return { grp, dots, ring, n, c: new THREE.Color() };
  }
  function drawGuide(st, t) {
    const G2 = st?.guide; guide.grp.visible = !!G2?.pts;
    if (!G2?.pts) return;
    place(guide.grp, st);
    const P = G2.pts, end = P[P.length - 1][1], len = end * clamp(G2.len, 0.1, 1), hot = G2.hot || G2.pull;
    let j = 0;
    for (let i = 0; i < guide.n; i++) {
      const u = (i + ((t * 1.5) % 1)) / guide.n, d = 0.2 + u * (len - 0.2);
      while (j < P.length - 2 && P[j + 1][1] < d) j++;
      const a = P[j], b = P[j + 1] || a, w = clamp((d - a[1]) / Math.max(1e-6, b[1] - a[1]), 0, 1);
      const r = 0.03 + d * 0.004;
      guide.dots.setMatrixAt(i, _m.compose(toLocal(_p, a[0] + (b[0] - a[0]) * w, 0.012, d), _q.identity(), _s.set(r, 1, r * (1.6 + d * 0.12))));
      const fade = (0.55 + 0.45 * Math.sin(u * 20 - t * 6)) * Math.min(1, u * 12) * (G2.len < 1 ? 1 - u * u : 1);
      if (G2.gutter) guide.c.setRGB(1.6, 0.15, 0.1); else if (hot) guide.c.setRGB(0.2, 1.5, 0.5); else guide.c.setRGB(0.25, 1.1, 1.9);
      guide.dots.setColorAt(i, guide.c.multiplyScalar(0.5 + 0.5 * fade));
    }
    guide.dots.instanceMatrix.needsUpdate = guide.dots.instanceColor.needsUpdate = true;
    const last = P[P.length - 1]; guide.ring.visible = G2.len >= 1;
    toLocal(guide.ring.position, last[0], 0.02, last[1]); const r = 0.13 + 0.015 * Math.sin(t * 5); guide.ring.scale.set(r, 1, r * 1.8);
    guide.ring.material.color.setRGB(G2.gutter ? 2 : 2, G2.gutter ? 0.3 : 1.3, 0.3);
  }
  const place = (o, st) => { o.position.set(st.O.x, st.O.y, st.O.z); o.rotation.y = st.O.ry; o.scale.setScalar(st.k || 1); o.updateMatrixWorld(true); };

  // ------------------------------------------------------------ overhead monitors
  function monitor(i) {
    let M = monitors.get(i);
    if (M) return M;
    const tex = canvasTex(512, 276, () => {});
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.74, 0.4), keep(new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(1.3, 1.3, 1.3) })));
    const pair = Math.floor((i - A.first) / 2), cx = laneX(A.first + pair * 2) + LANE.pitch / 2, side = (i - A.first) % 2 ? 1 : -1;
    const hold = new THREE.Group(); hold.position.set(cx + side * 0.44, A.mon[0], A.mon[1]); hold.rotation.x = 0.22; m.position.z = 0.128; hold.add(m); root.add(hold);
    M = { tex, hold, key: '' }; monitors.set(i, M); return M;
  }
  function drawMonitor(M, st, i) {
    const sh = st.sheet, on = st.pins.filter(p => p.on && !p.down).map(p => p.n), call = st.call || '';
    const key = JSON.stringify([sh, on, call, st.foul]); if (key === M.key) return; M.key = key;
    M.tex.redraw((x, W, H) => {
      x.fillStyle = '#0c1858'; x.fillRect(0, 0, W, H);
      x.fillStyle = '#a81e28'; x.fillRect(0, 0, W, 40);
      x.font = 'bold 26px monospace'; x.textBaseline = 'middle'; x.textAlign = 'left'; x.fillStyle = '#ffe060'; x.fillText(`LANE ${i + 20}`, 12, 21);
      x.textAlign = 'right'; x.fillStyle = '#fff'; x.fillText(String(sh?.name || '').toUpperCase().slice(0, 14), W - 12, 21);
      if (call || st.foul) {
        x.fillStyle = st.foul ? '#c01818' : '#e8a020'; x.fillRect(0, 40, W, H - 40);
        x.fillStyle = st.foul ? '#fff' : '#1a1030'; x.textAlign = 'center'; x.font = 'bold 64px sans-serif'; x.fillText((st.foul ? 'FOUL' : call).toUpperCase(), W / 2, 150, W - 30);
      } else if (sh) {
        const F = sheet(sh.rolls, sh.count), n = Math.min(F.length, 10), per = n > 5 ? 5 : n, cw = (W - 20) / per;
        F.forEach((fr, k) => {
          const cx = 10 + (k % per) * cw, cy = 50 + Math.floor(k / per) * 78;
          x.strokeStyle = '#5a82ff'; x.lineWidth = 2; x.strokeRect(cx, cy, cw, 72);
          x.textAlign = 'center'; x.font = 'bold 24px monospace'; x.fillStyle = '#ffe060'; x.fillText(fr.marks.join(' '), cx + cw / 2, cy + 20);
          x.fillStyle = '#fff'; x.fillText(fr.total ?? '', cx + cw / 2, cy + 52);
        });
        if (n <= 5) pinMap(x, 110, 200, 30, on, { cream: '#fff', dim: '#3a50a0', rust: '#f44' });
        x.textAlign = 'right'; x.font = 'bold 54px monospace'; x.fillStyle = '#60ff90'; x.fillText(String(sh.total ?? 0), W - 16, 238);
      } else pinMap(x, W / 2, 160, 44, on, { cream: '#fff', dim: '#3a50a0', rust: '#f44' });
      x.fillStyle = 'rgba(0,0,0,.18)'; for (let y = 0; y < H; y += 4) x.fillRect(0, y, W, 1);
    });
  }

  // ------------------------------------------------------------ per lane
  function open(key, st) {
    const grp = new THREE.Group(); root.add(grp); place(grp, st);
    const ball = new THREE.Mesh(C.ball, ballMat(st.ball.color)); ball.castShadow = true; root.add(ball);
    const v = { st, grp, ball, color: st.ball.color, held: false, from: V(), blend: 1, mach: null, t: 0 };
    if (kitM && (A || st.lane === null) && !st.bare) { v.mach = machine(); grp.add(v.mach.sw, v.mach.dk); }
    if (st.lane === null && !st.bare) standalone(st).then(o => { if (live.get(key) === v) grp.add(o); else dispose(o); });
    live.set(key, v); return v;
  }
  function close(key) {
    const v = live.get(key); if (!v) return;
    if (A && v.st.lane !== null && v.used) giveBack(v.st);
    v.ball.removeFromParent(); dispose(v.grp); live.delete(key);
    const M = monitors.get(v.st.lane); if (M) M.hold.visible = false;
  }
  // The ball comes back up the return.
  function giveBack(st) {
    const pair = Math.floor((st.lane - A.first) / 2), slot = (st.lane - A.first) % 2, id = pair * 2 + slot;
    let R = returns.get(id);
    if (!R) { R = { m: new THREE.Mesh(C.ball, ballMat(st.ball.color)), t: 0 }; root.add(R.m); returns.set(id, R); }
    R.m.material = ballMat(st.ball.color); R.t = 0; R.x = laneX(A.first + pair * 2) + LANE.pitch / 2; R.z = A.ret[1] - slot * 0.23; R.m.visible = true; R.lane = st.lane;
  }

  function handPos(st, out) {
    const f = st.who && S.fig(st.who);
    if (!f || !f.bonePos || f.animal) return null;
    try {
      if (f.ballPos && f.ballPos(out)) return out;
      f.bonePos('handR', out);
      if (st.phase === 'ready') { f.bonePos('handL', _b); if (_b.distanceTo(out) < 0.5) out.lerp(_b, 0.5); }
      const ry = st.O.ry; out.x += Math.sin(ry) * 0.07; out.z += Math.cos(ry) * 0.07; out.y += st.phase === 'ready' ? 0.03 : -0.04;
      return out;
    } catch { return null; }
  }

  let nHi = 0, nLo = 0;
  function putPin(hi, O, x, y, d, q, k) {
    toLocal(_p, x, y, d); if (q) toQuat(_q, q); else _q.identity();
    _m.compose(_p, _q, _s.set(1, 1, 1)).premultiply(O);
    if (hi) pins.setMatrixAt(nHi++, _m); else pinsLo.setMatrixAt(nLo++, _m);
    if (shadow && d < SPEC.deck) {
      _a.setFromMatrixPosition(_m); const h = y - SPEC.pinCg;
      _up.set(0, 1, 0).applyQuaternion(_q);
      const lying = 1 - Math.abs(_up.y), a = 0.75 * clamp(1 - h * 2.5, 0, 1) * (Math.abs(x) > SPEC.half ? 0 : 1);
      if (a > 0.02) {
        _up.transformDirection(O);
        shadow.add(_a.x, O.elements[13], _a.z, (0.2 + lying * 0.02) * k, (0.2 + lying * 0.3) * k, Math.atan2(_up.x, _up.z), a);
      }
    }
  }

  const closedLane = i => g.tags.has('closed') && i <= -2 && i >= -5;
  let time = 0, frame = 0;

  return {
    async load() {
      C = common();
      if (A) await setup();
    },
    update(dt) {
      time += dt; frame++;
      // dressing that stands unless a scene clears it with the tag `no<name>`
      if (A?.shown) for (const t of A.shown) { const on = !g.tags.has('no' + t); if (on) g.tags.add(t); else g.tags.delete(t); for (const o of S.v.set?.tagged?.[t] || []) o.visible = on; }
      const L = g.state.lanes || {};
      g.state.touchUI = document.body.classList.contains('touch');
      if (!pins) { if (Object.keys(L).length && !this.loading) { this.loading = true; setup(); } return; }
      for (const k of live.keys()) if (L[k] !== live.get(k).st) close(k);
      nHi = nLo = 0; shadow?.begin();
      let guided = null; const cam = S.v.cam.position;
      if (A) deckU.uDeck.value.x = g.vars.deckLight ?? 2.2;
      if (laneMat) { laneMat.userData.u.uFoul.value.set(99, 0); laneMat.userData.u.uDark.value.set(g.tags.has('closed') ? -5 : 99, -2); }
      if (A) {
        for (let i = A.first; i <= A.last; i++) {
          if (L['bowl' + i] || closedLane(i) || g.vars.emptyLanes) continue;
          _o.makeRotationY(Math.PI).setPosition(laneX(i), 0, 0);
          const near = Math.abs(cam.x - laneX(i)) < 3 && cam.z < -10;
          for (let n = 0; n < 10; n++) { _q.setFromAxisAngle(_up.set(0, 1, 0), n * 2.4 + i); putPin(near, _o, SPOTS[n][0], SPEC.pinCg, SPOTS[n][1], [0, _q.y, 0, _q.w], 1); }
        }
      }
      for (const k in L) {
        const st = L[k], v = live.get(k) || open(k, st), K = st.k || 1;
        place(v.grp, st); _o.copy(v.grp.matrixWorld);
        const hi = !st.bg || lv >= 3;
        for (const p of st.pins) if (p.on && nHi + nLo < MAXP - 1) putPin(hi, _o, p.x, p.y, p.d, p.q, K);
        // ball
        const b = st.ball; v.ball.visible = b.on;
        if (v.color !== b.color) { v.color = b.color; v.ball.material = ballMat(b.color); }
        if (b.on) {
          toLocal(_p, b.x, b.y, b.d).applyMatrix4(_o);
          if (b.held) {
            v.held = true; v.blend = 0;
            if (K === 1 && handPos(st, _a)) _p.copy(_a);
            v.from.copy(_p);
            v.ball.quaternion.setFromEuler(_e.set(0.3, st.O.ry + Math.PI, 0, 'YXZ'));
            if (A && st.lane !== null) for (const R of returns.values()) if (R.lane === st.lane) R.m.visible = false;
          } else {
            // a staged roll that starts partway down the lane skips the blend out of the hand
            if (v.held) { v.held = false; v.blend = v.from.distanceTo(_p) > 2.5 * K ? 1 : 0; v.used = true; }
            v.blend = Math.min(1, v.blend + dt * 9);
            if (v.blend < 1) _p.lerpVectors(v.from, _p, v.blend * v.blend * (3 - 2 * v.blend));
            toQuat(v.ball.quaternion, b.q).premultiply(v.grp.quaternion);
            if (shadow && b.d < SPEC.deck && b.y < 0.3) shadow.add(_p.x, st.O.y, _p.z, 0.34 * K, 0.34 * K, 0, Math.abs(b.x) > SPEC.half ? 0 : 0.8);
          }
          v.ball.position.copy(_p); v.ball.scale.setScalar(K);
        }
        if (v.mach) {
          const { sw, dk } = v.mach, on = st.sweep.on;
          sw.visible = on; dk.visible = on;
          if (on) {
            sw.position.set(0, 0.1 + st.sweep.y * 0.95, st.sweep.d);
            // the setter rides just over the pins it carries
            let top = 0; for (const p of st.pins) if (p.on && !p.down) top = Math.max(top, p.y - SPEC.pinCg);
            dk.position.y = st.deck.y <= 0.001 ? 0.36 : Math.max(0.36 + top, 0.36 + (top > 0.001 ? 0 : st.deck.y * 0.75));
          }
        }
        if (st.ret && A && st.lane !== null) { st.ret = 0; giveBack(st); v.used = false; }
        if (st.guide) guided = st;
        if (laneMat && st.foul && st.lane !== null) laneMat.userData.u.uFoul.value.set(st.lane, 0.6 + 0.4 * Math.sin(time * 10) * (S.opts.flash ?? 1));
        if (A && st.lane !== null && (!st.bg || st.sheet) && A.mons.includes(Math.floor((st.lane - A.first) / 2))) { const M = monitor(st.lane); M.hold.visible = true; drawMonitor(M, st, st.lane); }
      }
      for (const R of returns.values()) {
        if (!R.m.visible) continue;
        R.t += dt; const u = clamp(R.t / 1.3, 0, 1), e = 1 - (1 - u) * (1 - u), z = A.ret[0] + (R.z - A.ret[0]) * e;
        R.m.position.set(R.x, A.ret[2] + 0.01 * (1 - e), z); R.m.rotation.set(z / SPEC.ballR, 0.4, 0);
      }
      pins.count = nHi; pinsLo.count = nLo; pins.instanceMatrix.needsUpdate = pinsLo.instanceMatrix.needsUpdate = true;
      shadow?.end();
      drawGuide(guided, time);
    },
    after() {
      if (!mirror || !lane) return;
      const c = S.v.cam.position;
      // nothing to mirror from behind the pinsetters or far down the concourse
      const on = c.z > -20.2 && c.z < 18.5;
      laneMat.userData.u.uGloss.value = on ? (g.vars.gloss ?? 1) : 0;
      if (on && (lv >= 3 || frame % 2 === 0 || S.cutNow || !this.once)) { mirror.render(); this.once = true; }
    },
    dispose() {
      for (const k of [...live.keys()]) { const v = live.get(k); v.used = false; close(k); }
      mirror?.dispose(); pins?.dispose(); pinsLo?.dispose(); shadow?.mesh.dispose(); shadow?.mesh.material.dispose(); guide?.dots.dispose();
      for (const M of monitors.values()) M.tex.dispose();
      for (const m of own) m.dispose();
      own = []; root.removeFromParent();
      deckU.uDeck.value.x = 0; deckU.uLift.value = 0;
    },
  };

  async function setup() {
    C.map ||= (await C.wood) || plainWood();
    if (lv > 0 || A) await machines().catch(() => {});
    if (S.g !== g) return;
    const mk = geo => { const m = new THREE.InstancedMesh(geo, C.pinMat, MAXP); m.frustumCulled = false; m.count = 0; m.castShadow = !A; m.receiveShadow = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); root.add(m); return m; };
    if (A) {
      if (lv >= 2 && S.v.post) mirror = new Mirror(S.v, lv >= 3 ? 0.5 : 0.35);
      laneMat = keep(laneMaterial({ map: C.map, mirror }));
      const list = [];
      for (let i = A.first; i <= A.last; i++) list.push({ x0: -SPEC.half, x1: SPEC.half, d0: 0, d1: SPEC.deck, cx: laneX(i), i }, { x0: -LANE.pitch / 2, x1: LANE.pitch / 2, d0: -LANE.approach, d1: 0, cx: laneX(i), i, app: 1 });
      lane = new THREE.Mesh(laneGeometry(list, x => x, d => -d, 0), laneMat); lane.receiveShadow = true; root.add(lane);
      deckU.uDeck.value.set(g.vars.deckLight ?? 2.2, A.mask[0], 0, 0);
    } else deckU.uLift.value = S.v.indoor ? 0.6 : 0.15;
    guide = makeGuide();
    if (lv > 0) { shadow = blobs(MAXP + 20); root.add(shadow.mesh); }
    if (mirror) mirror.hide.push(lane, guide.grp, shadow.mesh);
    pinsLo = mk(C.pinLo); pins = mk(C.pin);
    S.add(root);
  }
}
