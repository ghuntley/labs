// Furniture for riding, sliding and flying courses. Models come from tests/shrek-the-third/play/course.py.
import * as THREE from '../vendor/three.module.min.js';
import { SHOW } from './tuning.js';
import { BLEND, gainOf, shared, head } from './marks.js';
import { local, rng } from '../core/math.js';

export const COURSE_MODEL = 'assets/play/course.glb';
export const COURSE_KIT = ['barrel', 'crate', 'log', 'haybale', 'balloons', 'boulder', 'stump', 'pine'];

// Which furniture suits a course. `theme` on the game options overrides the guess.
export function themeOf(s) {
  if (s.theme) return s.theme;
  if (s.course === 'fly') return 'sky';
  if (s.W < SHOW.narrowCourseM) return 'bare';
  return /^c-|rock|boulder|stump|log/.test(s.obstacle) ? 'wild' : 'lists';
}
// Simple stand-ins from the story kits are drawn with the shared, more detailed models.
const SWAP = { 'c-rock': 'boulder', 'c-log': 'log', 'c-stump': 'stump', 'c-canopy': 'spire' };
const BREAKS = { crate: 'wood', barrel: 'wood', haybale: 'hay', hurdle: 'wood', balloons: 'rubber' };
const HUES = ['#b02a30', '#2c4c90', '#3c7a34', '#7a3a88'];

const HALO_V = 'varying vec2 vP; varying vec3 vW; void main(){ vP = position.xy; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
// uK: radius, brightness, burst progress, seed
const HALO_F = `uniform vec3 uC; uniform vec4 uK; varying vec2 vP; varying vec3 vW;
void main(){
  vec2 p = vP / uK.x; float r = length(p), a = atan(p.y, p.x);
  float n = texture2D(tNoise, vec2(a * .477 + uT * .12 + uK.w, r * .5 - uT * .3)).r;
  float d = abs(r - 1.);
  float glow = exp(-d * 9.) * .4 + exp(-d * 24.) * .5;
  float veil = smoothstep(1., .2, r) * (.03 + .14 * n * smoothstep(.3, 1., r));
  float rays = pow(max(0., sin(a * 12. + uT * 1.5)), 8.) * exp(-max(r - 1., 0.) * 4.) * step(1., r) * .2;
  float v = (glow * (.7 + .6 * n) + veil + rays) * uK.y;
  if (uK.z > 0.) { float b = 1. + uK.z * .5; v = (exp(-abs(r - b) * 18.) * 1.1 + exp(-abs(r - b) * 6.) * .25) * (1. - uK.z) * (1. - uK.z); }
  v *= smoothstep(1.9, 1.6, r) * (1. - fogAmt(vW) * .5);
  vec3 c = mix(uC, vec3(1.), sat(v - .7) * .5);
  gl_FragColor = vec4(c * v * uGain * 1.3, sat(v) * .2);
}`;

export function createCourse(V, root) {
  const R = V.R, fx = V.fx;
  let kit = null, loading = null, owner = null, items = [], field = null, theme = '', cloth = [], trail = null, motes = null, lastDust = 0, lastBoost = 0, hot = null;
  const U = { ...shared(R), uGain: { value: 1 }, uT: { value: 0 } };
  const haloGeo = new THREE.PlaneGeometry(2, 2), haloF = head(R) + HALO_F, _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

  const load = () => (loading ||= Promise.resolve(R.loadModel?.(COURSE_MODEL)).then(m => {
    if (!m) return;
    kit = {};
    for (const n of ['post', 'waymark', 'ring', 'wreath', 'hoop', 'hurdle']) { const o = m.getObjectByName(n); if (o) { const g = new THREE.Group(); g.add(o); kit[n] = g; } }
    hot = R.material('gold', { emit: '#ffc050', emitK: 0.9, rough: 0.32, rim: 0.8, vcol: true });
  }).catch(e => { console.warn('course', e); }));

  const prop = (k, o) => { try { return V.world.prop(k, o); } catch { return new THREE.Group(); } };
  const piece = n => kit?.[n]?.clone(true) || null;
  function halo(r, col, seed) {
    const g = haloGeo.clone(); g.scale(r * 1.9, r * 1.9, 1);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: HALO_V, fragmentShader: haloF, ...BLEND, uniforms: { ...U, uC: { value: new THREE.Color(col) }, uK: { value: new THREE.Vector4(r, 0.3, 0, seed) } } }));
    m.renderOrder = 8; m.userData.s3skip = true; m.userData.reactive = true; return m;
  }
  const groundAt = (g, x, y, z) => { const h = g.world.ground(x, y + 1.5, z); return h && Math.abs(h.y - y) < 3 ? h.y : y; };

  function gate(g, s, m, i) {
    const G = new THREE.Group(), it = { m, o: G, posts: [], gold: [], i };
    const fly = s.course === 'fly', body = s.body?.height || 1.8;
    const col = theme === 'wild' ? '#ffd060' : '#ffc040';
    let r = 0.62, y = Math.min(1.7, Math.max(0.9, body * 0.8)), k = 1;
    if (s.gate !== 'ring') { const o = prop(s.gate, { pickup: true }); o.scale.multiplyScalar(2.5); it.spin = o; it.core = new THREE.Group(); it.core.add(o); y = fly ? 0.8 : 1.4; r = 0.8; }
    else {
      const name = fly ? 'hoop' : theme === 'wild' ? 'wreath' : 'ring';
      const o = piece(name) || new THREE.Mesh(new THREE.TorusGeometry(fly ? 2.7 : 0.62, fly ? 0.12 : 0.06, 8, 40), R.material('gold', { emit: '#ffb040', emitK: 0.6 }));
      it.core = new THREE.Group(); it.core.add(o); it.model = o;
      o.traverse(n => { if (n.isMesh && n.material?.userData?.lib === 'gold') it.gold.push([n, n.material]); if (n.isMesh && fly) n.castShadow = false; });
      if (fly) { r = 2.7; y = 0.8; k = body > 5 ? 1.5 : 1; }
      else k = theme === 'bare' ? 0.7 : theme === 'wild' ? 1.05 : 0.9;
    }
    it.r = r * k; it.y = y; it.k = k;
    it.core.position.y = y; it.core.scale.setScalar(k); G.add(it.core);
    it.halo = halo(it.r, col, i * 0.31); it.halo.position.y = y; G.add(it.halo);
    if (!fly && s.gate === 'ring' && (theme === 'lists' || theme === 'wild')) {
      const half = Math.min(2.3, (m.r || 1.9) + 0.3);
      for (const side of [-1, 1]) {
        if (!kit?.post) continue;
        const w = local(m.pos, m.yaw, -side * half, 0, 0); w[1] = groundAt(g, w[0], m.pos[1], w[2]);
        // The waymark's lantern hangs toward the gap.
        it.posts.push({ w, side, yaw: m.yaw + (theme === 'wild' && side < 0 ? Math.PI : 0) });
      }
    }
    return it;
  }

  function obstacle(g, s, m, i) {
    const G = new THREE.Group(), it = { m, o: G, i }, r = rng(i * 7 + 3), fly = s.course === 'fly';
    let k = m.kind || (m.low ? s.lowKind : s.obstacle); k = SWAP[k] || k;
    const add = (kind, x = 0, y = 0, z = 0, sc = 1, yaw = 0, o) => { const p = kind === 'hurdle' ? piece('hurdle') || prop('log') : prop(kind, o); p.position.set(x, y, z); p.scale.multiplyScalar(sc); p.rotation.y = yaw; G.add(p); return p; };
    if (k === 'spire') {
      // A giant pine whose crown reaches the flight path.
      const gy = g.world.base?.(m.pos[0], m.pos[2]) ?? 0, h = Math.max(12, m.pos[1] - gy + 7);
      const p = add('pine', 0, gy - m.pos[1] - 1, 0, 1, r() * 6, { seed: i }); p.scale.set(Math.min(3.2, h / 11), h / 11, Math.min(3.2, h / 11));
      it.surface = 'leaves'; it.fixed = true; return it;
    }
    it.breaks = BREAKS[k]; it.surface = /boulder|rock/.test(k) ? 'stone' : BREAKS[k] || 'wood';
    const sz = V.world.sizes?.[k] || [1, 1, 1];
    if (fly) { const sc = k === 'balloons' ? 2.6 : Math.min(4, 4 / Math.max(sz[0], sz[1])); add(k, 0, 0.8 - sz[1] * sc / 2, 0, sc, r() * 6); if (k === 'balloons') { add(k, 1.3, -1.6, 0.5, 2.2, 2, { variant: 'hearts' }); add(k, -1.2, -2.2, -0.4, 2.3, 4); } it.bob = true; }
    else if (m.low) {
      if (k === 'hurdle') add(k);
      else if (k === 'log') add(k, 0, -0.05, 0, 1.15, r.range(-0.15, 0.15));
      else if (k === 'haybale') { add(k, -0.7, 0, 0, 0.95, 0.1, { variant: 'square' }); add(k, 0.7, 0, 0.1, 0.95, -0.12, { variant: 'square' }); }
      else add(k, 0, 0, 0, 1.3);
    } else if (k === 'crate') { add('crate', -0.45, 0, 0, 1.1, 0.2); add('crate', 0.65, 0, 0.2, 1, -0.3, { variant: 'b' }); add('crate', 0.05, 1.05, 0.1, 0.9, 0.6); }
    else if (k === 'barrel') { add('barrel', -0.5, 0, 0, 1.4); add('barrel', 0.5, 0, 0.15, 1.4, 1, { variant: 'b' }); add('barrel', 0, 0, -0.7, 1.4, 2); }
    else if (k === 'haybale') { add(k, -0.6, 0, 0, 1.1, 0.15, { variant: 'square' }); add(k, 0.75, 0, 0.2, 1.1, -0.2, { variant: 'square' }); add(k, 0.1, 1.05, 0.1, 1, 0.4, { variant: 'square' }); }
    else if (k === 'boulder') add(k, 0, -0.2, 0, 0.85, r() * 6, { variant: 'mossy' });
    else if (k === 'stump') add(k, 0, -0.1, 0, 2, r() * 6, { seed: i });
    else add(k, 0, 0, 0, Math.min(2.5, Math.max(0.6, 2.2 / Math.max(sz[0], sz[1]))));
    return it;
  }

  // Every post on the course is drawn as instances of one model.
  function makeField(name, n) {
    const src = kit?.[name]; if (!src || !n) return null;
    src.updateMatrixWorld(true); const parts = [];
    src.traverse(o => {
      if (!o.isMesh) return;
      const im = new THREE.InstancedMesh(o.geometry, o.material, n); im.count = 0; im.frustumCulled = false; im.receiveShadow = true;
      im.castShadow = /wood_painted|bark/.test(o.material.userData?.lib || ''); im.userData.velocity = false; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      root.add(im); parts.push({ im, local: o.matrixWorld.clone() });
    });
    return { parts, n: 0, put(p, k) { _m.compose(_p.fromArray(p.w), _q.setFromAxisAngle(UP, p.yaw), _s.setScalar(Math.max(0.01, k))); for (const { im, local: L } of parts) im.setMatrixAt(this.n, _l.multiplyMatrices(_m, L)); this.n++; },
      done() { for (const { im } of parts) { im.count = this.n; im.instanceMatrix.needsUpdate = true; } this.n = 0; },
      drop() { for (const { im } of parts) { im.removeFromParent(); im.dispose(); } } };
  }
  const _l = new THREE.Matrix4();

  function build(g, s) {
    theme = themeOf(s); let n = 0;
    for (const m of s.marks) {
      let it;
      if (m.coin) { const o = prop('coin', { pickup: true }); it = { m, o, i: n }; o.position.fromArray(m.pos); o.position.y += s.course === 'fly' ? 0.8 : 1; it.home = o.position.clone(); it.k = o.scale.x; }
      else { it = m.bad ? obstacle(g, s, m, m.i ?? n) : gate(g, s, m, n++); it.o.position.fromArray(m.pos); it.o.rotation.y = m.yaw; }
      it.t = 0; it.lit = false; it.seen = !!m.done; if (m.done && (m.took || m.coin) && !it.posts?.length) it.gone = true;
      it.o.visible = false; root.add(it.o); items.push(it);
    }
    lastDust = s.d; lastBoost = 0;
    field = makeField(theme === 'wild' ? 'waymark' : 'post', items.reduce((c, it) => c + (it.posts?.length || 0), 0));
    if (s.course === 'fly' && fx?.emit && s.body && (s.body.height || 2) < 5) trail = fx.emit('trail', { follow: () => local(s.body.pos, s.yaw, 0, 0.6, -1), variant: 'fairy', width: 0.1, life: 0.6, color: '#ffe0a0' });
    if (fx?.emit) motes = fx.emit('sparkles', { pos: [0, -999, 0], radius: 1, rate: 1.5 });
  }

  function flags(it, s) {
    if (it.flagged || theme !== 'lists' || !fx?.cloth) return; it.flagged = true;
    for (const { w, side } of it.posts) {
      // Pennants stream outward from the gap.
      const h = fx.cloth({ kind: 'pennant', pos: [w[0], w[1] + 3.3, w[2]], size: [1.1, 0.5], yaw: it.m.yaw + (side > 0 ? 0 : Math.PI), color: HUES[it.i % 4], trim: '#f0d080', pattern: it.i % 2 ? 'stripes' : undefined });
      cloth.push({ h, it });
    }
  }
  function clear() {
    for (const it of items) { it.o.removeFromParent(); if (it.halo) { it.halo.geometry.dispose(); it.halo.material.dispose(); } }
    for (const c of cloth) c.h.remove();
    field?.drop(); field = null;
    trail?.stop(); motes?.stop(); trail = motes = null; items = []; cloth = []; owner = null;
  }

  function passed(g, s, it) {
    const { m } = it, f = [Math.sin(m.yaw), 0, Math.cos(m.yaw)];
    if (!m.took || !fx?.spawn) return;
    if (m.coin) { fx.spawn('sparkle', { pos: it.home.toArray(), scale: 0.5 }); return; }
    if (m.bad) {
      const c = [m.pos[0], m.pos[1] + 1, m.pos[2]];
      if (it.breaks && fx.shatter) { it.o.updateMatrixWorld(true); fx.shatter(it.o, { surface: it.breaks, dir: [f[0], 0.5, f[2]], force: 4 }); it.gone = true; if (it.breaks === 'hay') fx.spawn('straw', { pos: c, scale: 1.6 }); }
      else if (it.surface === 'leaves') fx.spawn('leaves', { pos: c, count: 60, scale: 2 });
      else fx.spawn('debris', { pos: c, surface: it.surface, scale: 1.2, dir: f });
      return;
    }
    const c = [m.pos[0], m.pos[1] + it.y, m.pos[2]];
    if (s.course !== 'fly') fx.spawn('pickup', { pos: c, scale: 1 }); else fx.spawn('sparkle', { pos: c, scale: 3 });
    if (theme === 'wild') fx.spawn('leaves', { pos: c, count: 24 });
    else if (theme === 'lists' && s.streak % 4 === 0) fx.spawn('confetti', { pos: [c[0], c[1] + 1.5, c[2]], count: 50 });
    if (s.course !== 'fly') R.flashLight?.(c, '#ffc860', 12, 8, 0.35);
  }

  return {
    load,
    clear,
    update(g, dt) {
      const s = g.ui.activity?.marks ? g.ui.activity : null;
      if (s !== owner) { clear(); if (s) { if (!kit && !loading) load(); owner = s; build(g, s); } }
      if (!s) return;
      U.uT.value += dt; U.uGain.value = gainOf(R);
      const T = U.uT.value, fly = s.course === 'fly', far = Math.min(fly ? SHOW.courseFarM : SHOW.courseNearM, s.reach || Infinity), lite = (R.q?.detail ?? 2) < 1;
      let ahead = 0, next = null, lim = far;
      if (!fly) { let c = 0; for (const it of items) if (it.core && !it.m.done && ++c > SHOW.courseGates) { lim = Math.min(far, it.m.d - s.d); break; } }
      for (const it of items) {
        const { m, o } = it, d = m.d - s.d;
        if (m.done && !it.seen) { it.seen = true; if (d > -8) passed(g, s, it); else if (m.took && !it.posts?.length) it.gone = true; }
        if (it.gone) { o.visible = false; continue; }
        o.visible = d < lim && d > -SHOW.courseBackM;
        if (!o.visible) continue;
        const grow = Math.min(1, (lim - d) / SHOW.courseGrowM);
        if (m.done) it.t += dt;
        if (m.coin) {
          o.rotation.y = T * 4 + m.d;
          if (m.took) { const u = it.t / SHOW.coinOutSec; if (u >= 1) { it.gone = true; o.visible = false; continue; } o.position.y = it.home.y + u * 0.8; o.scale.setScalar(it.k * (1 + Math.sin(u * 3) * 0.5) * (1 - u * u)); }
          else o.scale.setScalar(it.k * grow);
          continue;
        }
        if (o.scale.x !== grow) o.scale.setScalar(Math.max(0.01, grow));
        if (m.bad) { if (it.bob) o.position.y = m.pos[1] + Math.sin(T * 1.3 + it.i) * 0.3; continue; }
        if (field) for (const p of it.posts) field.put(p, grow);
        const on = !m.done && ahead === 0;
        if (!m.done) { if (ahead < (lite ? 1 : SHOW.clothCount)) flags(it, s); ahead++; }
        if (on) next = it;
        if (on !== it.lit) { it.lit = on; if (hot) for (const [n, base] of it.gold) n.material = on ? hot : base; }
        const K = it.halo.material.uniforms.uK.value;
        K.y += ((on ? (fly ? 0.7 : theme === 'wild' ? 1.3 : 0.9) + Math.sin(T * 6) * 0.12 : m.done ? 0 : 0.25) - K.y) * Math.min(1, dt * 8);
        if (it.spin) it.spin.rotation.y = T * 3;
        else if (it.model) { if (fly) it.model.rotation.z = T * (on ? 0.6 : 0.2) + it.i; else it.model.rotation.y = Math.sin(T * 2 + it.i) * 0.5; }
        const bob = fly ? 0 : Math.sin(T * 2.4 + it.i) * 0.08;
        it.core.position.y = it.halo.position.y = it.y + bob;
        if (m.took) {
          const u = Math.min(1, it.t / (fly ? 0.22 : SHOW.gateOutSec)); K.z = Math.max(0.001, u);
          it.core.scale.setScalar(it.k * (1 + u * 0.5)); it.core.visible = u < 0.2; if (u >= 1) { it.halo.visible = false; if (!it.posts.length) it.gone = true; }
        } else if (m.done && fly) { const u = Math.min(1, it.t / 0.5); it.core.scale.setScalar(it.k * Math.max(0.01, 1 - u)); it.halo.visible = false; if (u >= 1) it.gone = true; }
        else it.core.scale.setScalar(it.k * (on ? 1.08 + Math.sin(T * 6) * 0.03 : 1));
      }
      field?.done();
      if (motes) { if (next) motes.set({ pos: [next.m.pos[0], next.m.pos[1] + next.y, next.m.pos[2]], radius: next.r, scale: fly ? 2.5 : 1, rate: 1.5 }); else motes.set({ rate: 0 }); }
      for (let i = cloth.length - 1; i >= 0; i--) if (cloth[i].it.m.d - s.d < -SHOW.courseBackM) { cloth[i].h.remove(); cloth.splice(i, 1); }
      // Dust off the hooves and streaks of air on a boost.
      const b = s.body;
      if (b && fx?.spawn && dt > 0) {
        if (s.course === 'ride' && s.hop <= 0 && s.d - lastDust > SHOW.dustEveryM * (lite ? 2 : 1)) { lastDust = s.d; const k = Math.min(1.6, Math.max(0.6, (b.height || 1.8) * 0.8)); fx.spawn('footstep', { pos: local(b.pos, s.yaw, (Math.round(s.d) % 2 ? 0.3 : -0.3), 0, -0.6), scale: k * 1.6, yaw: s.yaw }); if (Math.round(s.d / SHOW.dustEveryM) % 4 === 0) fx.spawn('skid', { pos: local(b.pos, s.yaw, 0, 0, -0.8), scale: k * 0.6, dir: [-Math.sin(s.yaw), 0, -Math.cos(s.yaw)] }); }
        if (s.boost > 0 && s.d - lastBoost > 6 && (V.settings?.motion ?? 1) > 0) { lastBoost = s.d; fx.spawn('speed_lines', { pos: local(b.pos, s.yaw, 0, 1, 6), dir: [Math.sin(s.yaw), 0, Math.cos(s.yaw)], scale: fly ? 4 : 2.2, dur: 0.4, color: '#fff0c8' }); }
      }
    },
  };
}
