// Dressing and overlays for balancing, running, sneaking, searching, stashing and herding.
import { THREE, V3, vec, staged, prop, sprite, clamp, damp } from './kit.js';
import { C, overlay, circle, ink, shape, vignette, proj, recent } from './hud.js';
import { FEEL } from '../tuning.js';
import { run as RUN } from '../trek.js';

const rnd = (a = 1) => (Math.random() * 2 - 1) * a;
const lift = (p, h) => ({ x: p.x, y: p.y + h, z: p.z });
const grp = (...kids) => { const o = new THREE.Group(); for (const k of kids) o.add(k); return o; };

// Loose bits that tumble and settle.
function litter(S, g, max = 14) {
  const L = [];
  S.ticks.push(dt => {
    for (const b of L) {
      if (b.rest) { b.t += dt; if (b.t > 3) b.o.scale.setScalar(Math.max(0.001, b.k * (1 - (b.t - 3) * 2))); continue; }
      b.v.y -= 14 * dt; b.o.position.addScaledVector(b.v, dt); b.o.rotation.x += b.w.x * dt; b.o.rotation.z += b.w.z * dt;
      const fl = g.world.ground(b.o.position.x, b.o.position.z, b.o.position.y + 0.5);
      if (b.o.position.y < fl) { b.o.position.y = fl; if (Math.abs(b.v.y) < 2.5) { b.rest = true; b.o.rotation.x = 0; b.o.rotation.z = 0; } b.v.y *= -0.35; b.v.x *= 0.6; b.v.z *= 0.6; }
    }
    while (L.length && (L.length > max || L[0].t > 3.5)) S.root.remove(L.shift().o);
  });
  return (name, at, v, k = 1) => { const o = S.put(grp(prop(name))); o.scale.setScalar(k); o.position.copy(vec(at)); L.push({ o, v: V3(v.x, v.y, v.z), w: V3(rnd(9), 0, rnd(9)), t: 0, k }); return o; };
}
// Screen-right in the world.
const camRight = S => V3(1, 0, 0).applyQuaternion(S.V.R.cam.quaternion).setY(0).normalize();
function chevrons(c, x, y, ang, r, col, t, n = 3) {
  c.save(); c.translate(x, y); c.rotate(ang);
  for (let i = 0; i < n; i++) { c.globalAlpha = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 10 - i * 1.3)); ink(c, () => { c.beginPath(); c.moveTo(i * r * 0.9 - r * 0.4, -r * 0.7); c.lineTo(i * r * 0.9 + r * 0.3, 0); c.lineTo(i * r * 0.9 - r * 0.4, r * 0.7); }, col, 4); }
  c.restore(); c.globalAlpha = 1;
}
function speedLines(c, w, h, t, k, col = '255,255,255') {
  if (k < 0.05) return; c.strokeStyle = `rgba(${col},${0.2 * k})`; c.lineWidth = 1.5; c.beginPath(); const R = Math.hypot(w, h) / 2;
  for (let i = 0; i < 26; i++) { const a = i * 2.39996 + Math.floor(t * 18) * 0.7, r0 = R * (0.74 + ((i * 0.37) % 0.2)); c.moveTo(w / 2 + Math.cos(a) * r0, h / 2 + Math.sin(a) * r0); c.lineTo(w / 2 + Math.cos(a) * R, h / 2 + Math.sin(a) * R); } c.stroke();
}

// ------------------------------------------------------------ balance
export const balanceView = staged((S, s, g) => {
  const a = s.who, drop = litter(S, g);
  S.makers.stack = () => {
    const o = new THREE.Group(), H = [0.28, 0.24, 0.22, 0.2, 0.3], parts = []; let y = 0; o.scale.setScalar(1.05);
    ['case0', 'case1', 'case2', 'case3', 'hatbox'].forEach((n, i) => { const m = prop(n); m.position.y = y; m.userData = { y, n, r: (i % 2 ? 0.12 : -0.1), off: 0, gone: 0 }; o.add(m); parts.push(m); y += H[i]; });
    S.stack = parts;
    return { o, up(dt) {
      const lean = s.v * (s.sideK || 1);
      parts.forEach((m, i) => {
        const d = m.userData; d.off = damp(d.off, -lean * i * i * 0.012, 14 - i * 2, dt || 1);
        m.position.x = d.off + (Math.abs(s.v) > 0.7 ? rnd(0.006 * i) : 0); m.rotation.set(0, d.r + Math.sin(S.t * 3 + i) * 0.03 * i, lean * i * 0.05);
        if (d.gone > 0) { d.gone -= dt; m.scale.setScalar(d.gone > 0 ? 0.001 : 1); } else m.scale.setScalar(damp(m.scale.x, 1, 12, dt));
      });
    } };
  };
  S.makers.tray = () => { const m = prop('tray', { s: 1.2 }); return { o: grp(m), up() { m.rotation.z = Math.sin(S.t * 30) * Math.max(0, Math.abs(s.v) - 0.5) * 0.1; } }; };
  if (!a || s.o.dressing === false) return;
  S.on.drop = e => {
    const R = camRight(S).multiplyScalar(e.side);
    if (S.stack) { const m = S.stack[S.stack.length - 1 - ((s.drops - 1) % 2)], at = m.getWorldPosition(V3()); m.userData.gone = 1.2; drop(m.userData.n, at, { x: R.x * 2.5, y: 3, z: R.z * 2.5 }); S.burst(at, { c: [0xffffff, 0xf0a0c0, 0x90c0ff], n: 14, sys: 'soft', size: 0.16, s1: 0.12, st: 0, speed: 3, up: 2, grav: 5, life: 1, a: 0.9 }); }
    else if (s.load?.o.dress === 'tray') S.burst(s.load, { c: [0xffe080, 0xffffff], n: 20, speed: 3, dir: R, up: 2, size: 0.07 });
    S.burst(a.head, { c: [0xffe060, 0xffffff], n: 8, sys: 'star', size: 0.25, st: 0, speed: 3, grav: 3, life: 0.7, i: 1.5 });
  };
  S.on.save = () => S.wave(lift(a, 0.06), 0x60ff80, 1.4, 0.4);
  S.on.steady = () => { S.wave(lift(a, 0.06), 0x60c0ff, 1.8, 0.45); S.burst(a.chest, { c: 0x80c8ff, n: 12, speed: 2.5, grav: 0 }); };
  S.ticks.push(() => {
    const R = camRight(S), push = s.jolt + (s.gustNow || 0) * 0.5;
    if ((s.style === 'march' || s.style === 'grip') && s.named && Math.random() < (0.2 + Math.abs(push)) * S.k) {
      const d = Math.sign(push) || 1, sand = s.style === 'march';
      S.emit({ x: a.x - R.x * d * 3 + rnd(1.5), y: a.y + Math.random() * 2.2, z: a.z - R.z * d * 3 + rnd(1.5) }, sand ? { sys: 'soft', c: 0xd8b080, vx: R.x * d * 7, vz: R.z * d * 7, s0: 0.5, s1: 1.4, life: 0.9, a: 0.25, drag: 0, fadeIn: true } : { c: 0xc0d0ff, vx: R.x * d * 9, vz: R.z * d * 9, s0: 0.03, life: 0.6, st: 0.08, drag: 0, i: 1 });
    }
    if (s.path && !s.out && s.o.trail !== false && s.named) { const q = s.path[s.path.length - 1]; S.floor({ x: q.x, y: g.world.ground(q.x, q.z, q.y + 0.5), z: q.z }, 0.9, 0xffc040, 0, 3, 0.8); }
    if (s.steady > 0) S.floor(a, 0.9, 0x60c0ff, 0, 3, 0.9);
  });
});
export const balanceDraw = overlay((c, w, h, s, g, V, u) => {
  if (s.out) return;
  const m = Math.abs(s.v);
  if (m > 0.55) { // the side we are falling toward glows
    const right = s.v > 0, gr = c.createLinearGradient(right ? w : 0, 0, right ? w * 0.75 : w * 0.25, 0); gr.addColorStop(0, 'rgba(255,60,40,.6)'); gr.addColorStop(1, 'rgba(255,60,40,0)');
    c.globalAlpha = clamp((m - 0.55) / 0.45, 0, 1) * (0.75 + 0.25 * Math.sin(s.t * 20)); c.fillStyle = gr; c.fillRect(0, 0, w, h); c.globalAlpha = 1;
  }
  if (s.next && s.big) { const d = Math.sign(s.next); chevrons(c, d > 0 ? w * 0.08 : w * 0.92, h * 0.5, d > 0 ? 0 : Math.PI, 22 * u, C.red, s.t); }
  if (s.style === 'march' && s.named) vignette(c, w, h, 'rgba(255,170,60,.5)', 0.5 + m * 0.5);
  if (s.style === 'grip' && s.named && (V.opts.motion ?? 1) > 0) speedLines(c, w, h, s.t, 0.6 + m);
});

// ------------------------------------------------------------ run
export const runView = staged((S, s, g) => {
  const p = g.player, drop = litter(S, g, 10);
  const row = (name, span, each) => { const o = new THREE.Group(), n = Math.max(1, Math.round(span * 2 / each)), k = span * 2 / (n * each); for (let i = 0; i < n; i++) { const m = prop(name); m.position.x = -span + (i + 0.5) * each * k; m.scale.x = k; o.add(m); } return o; };
  S.makers.obs = pr => {
    const b = pr.data.ob, o = new THREE.Group(); let body, door = null, fall = 0, vel = 0;
    const look = b.look, span = b.span || s.w;
    if (look === 'rope') { body = row('rope', span, 2); const n = body.children.length; for (let i = 0; i <= n; i++) { const m = prop('post'); m.position.x = -span + i * span * 2 / n; body.add(m); } }
    else if (look === 'banner') { body = grp(prop('banner')); body.children[0].scale.x = span / 2; for (const d of [-1, 1]) { const m = prop('pole'); m.position.x = d * span; body.add(m); } }
    else if (look === 'overhead') { body = grp(prop('overhead')); body.children[0].scale.x = span / 2.2; }
    else if (look === 'door') { door = prop('blastdoor'); door.scale.x = span / 2; door.position.y = 3; body = grp(door); }
    else if (b.kind === 'hurdle') body = row(look, span, look === 'log' ? 2 : 1.6);
    else if (b.kind === 'high') { body = row(look, span, 2); }
    else { body = grp(prop(look)); body.rotation.y = Math.PI + (b.i % 3 - 1) * 0.25; if (b.kind === 'tall') body.scale.set(1.3, 2.2, 1.3); }
    o.add(body);
    return { o, up(dt) {
      if (door) { const t = (b.d - s.d) / Math.max(2, s.vel); door.position.y = b.done ? damp(door.position.y, 0, 8, dt) : 1.05 + clamp((t - 0.4) / 2.5, 0, 1) * 2; if (b.done && door.position.y < 0.2) o.visible = false; }
      if (b.hit && !door) {
        if (b.kind === 'low' || b.kind === 'tall') { fall += dt; vel += 16 * dt; body.position.z += 4 * dt * Math.max(0, 1 - fall * 1.5); body.rotation.x = Math.min(1.5, body.rotation.x + vel * dt * 0.8); if (look === 'cake' || look === 'urn') body.scale.set(1.2, damp(body.scale.y, 0.5, 12, dt), 1.2); }
        else { fall += dt; body.rotation.x = Math.sin(fall * 30) * 0.15 * Math.max(0, 1 - fall * 1.5); }
      }
      if (b.kind === 'high' && s.d > b.d + 3.5) o.visible = false;
      if (!b.done && b.d - s.d < 30) {
        if (b.kind === 'high' || b.kind === 'hurdle') { const a0 = RUN.at(s, b.d - 3.2, 0), a1 = RUN.at(s, b.d - 0.4, 0); a0.y = a1.y = pr.y; S.lane(a0, a1, Math.min(span, s.w) * 0.7, b.kind === 'high' ? 0x40b0ff : 0xffa020, 0, 0.3); }
        else S.floor(pr, b.half + 0.15, 0xff4020, 0, 3, 0.6);
      }
    } };
  };
  S.makers.coin = pr => { const m = prop('coin', { s: 0.3, shadow: false }), hl = sprite(0xffc040, 1.1, 0.5), o = grp(m, hl), ph = pr.z; return { o, end: () => hl.material.dispose(), up() { m.rotation.y = S.t * 4 + ph; m.position.y = Math.sin(S.t * 4 + ph) * 0.08; } }; };
  S.on.coin = e => { S.burst(e.at, { c: [0xffd040, 0xffffff], n: 10, speed: 3, grav: 2, vx: Math.sin(p.yaw) * s.vel * 0.6, vz: Math.cos(p.yaw) * s.vel * 0.6 }); S.glow(e.at, 0xffc040, 1.4, 0.15); };
  S.on.crash = e => {
    const b = e.b, at = lift(b.p, 0.7), f = { x: Math.sin(p.yaw), y: 0.5, z: Math.cos(p.yaw) };
    S.burst(p.head, { c: [0xffe060, 0xffffff], n: 10, sys: 'star', size: 0.3, st: 0, speed: 4, grav: 4, life: 0.7, i: 1.5 });
    const cols = { cake: [0xffffff, 0xf0a0b8], urn: [0xe05070, 0xffffff, 0x408030], gifts: [0xc8a0e0, 0xf0d890, 0xa0c8e8], boulder: [0xc0a080], log: [0xc0a080] }[b.look];
    if (cols) S.burst(at, { c: cols, n: 24, sys: 'soft', size: 0.22, s1: 0.15, st: 0, speed: 4, dir: f, up: 3, grav: 8, life: 1, a: 1, floor: b.p.y });
    else S.burst(at, { c: [0xffc060, 0xffffff], n: 18, speed: 6, dir: f });
    S.smoke(lift(b.p, 0.3), { n: 4, c: 0x998877, a: 0.35 }); S.fovKick = -4;
    if (b.look === 'gifts') drop('hatbox', lift(b.p, 0.8), { x: f.x * 5, y: 5, z: f.z * 5 });
  };
  S.on.clear = () => { S.fovKick = 3; S.burst(p.chest, { c: 0x80e0ff, n: 8, speed: 2, grav: 0 }); };
  S.on.land = () => S.smoke(lift(p, 0.1), { n: 2, c: 0xaa9988, a: 0.25, scale: 0.6 });
  const end = RUN.at(s, s.len, 0); end.y = g.world.ground(end.x, end.z, end.y + 0.5);
  S.ticks.push(() => {
    if (s.slide > 0 && Math.random() < 0.7) S.emit(lift(p, 0.1), { sys: 'soft', c: 0xb0a090, vy: 0.6, vx: rnd(), vz: rnd(), s0: 0.3, s1: 0.9, life: 0.6, a: 0.35 });
    if (s.boost > 0) S.emit({ x: p.x + rnd(0.3), y: p.y + 0.5 + Math.random(), z: p.z + rnd(0.3) }, { c: 0x60c0ff, s0: 0.25, life: 0.3, i: 1.5 });
    if (s.o.finish !== false) { S.floor(end, Math.max(1.2, s.w), 0x60ff90, 0, 3, 0.9); if (!S.min) S.pillar(end, 0x60ff90, Math.max(1, s.w * 0.8), 4, 0.25 * S.lum); }
    if (s.style === 'escape' && s.o.style && Math.random() < 0.08 * S.k) { const q = RUN.at(s, Math.min(s.len, s.d + 8 + Math.random() * 10), (Math.random() < 0.5 ? -1 : 1) * (s.w + 0.5)); S.burst(lift(q, 2.5), { c: [0xffb040, 0xffffff], n: 12, speed: 4, floor: q.y }); }
  });
});
export const runDraw = overlay((c, w, h, s, g, V, u) => {
  if ((V.opts.motion ?? 1) > 0) speedLines(c, w, h, s.t, 0.35 + s.fk * 0.8);
  for (const b of s.obs) {
    if (b.done || (b.kind !== 'high' && b.kind !== 'hurdle')) continue;
    const t = (b.d - s.d) / Math.max(2, s.vel); if (t > 1.6) break;
    const q = proj(V, b.p, b.kind === 'high' ? 2.6 : 1.6); if (!q) continue;
    const up = b.kind === 'hurdle'; chevrons(c, q.x, q.y + (up ? 10 : -10) * u, up ? -Math.PI / 2 : Math.PI / 2, 16 * u, up ? C.gold : C.blue, s.t, 2);
    break;
  }
  for (const e of recent(s, 'crash', 0.4)) vignette(c, w, h, 'rgba(255,80,40,.5)', (1 - (s.t - e.t) / 0.4) * (V.opts.flash ?? 1));
});

// ------------------------------------------------------------ sneak
// A sight cone clipped by the walls.
function sightFan(S, g, N = 20) {
  const pos = new Float32Array((N + 2) * 3), loc = new Float32Array((N + 2) * 3), idx = [];
  for (let i = 0; i < N; i++) idx.push(0, i + 1, i + 2);
  const geo = S.own(new THREE.BufferGeometry()); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('loc', new THREE.BufferAttribute(loc, 3)); geo.setIndex(idx);
  const mat = S.own(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    uniforms: { uC: { value: new THREE.Color() }, uA: { value: 1 }, uT: { value: 0 }, uF: { value: 0 }, uH: { value: 0.7 }, uR: { value: 9 } },
    vertexShader: 'attribute vec3 loc; varying vec3 vL; void main(){ vL=loc; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform vec3 uC; uniform float uA,uT,uF,uH,uR; varying vec3 vL; void main(){ float d=length(vL.xy), r=d/uR, ang=abs(atan(vL.x,vL.y));
      float side=d*sin(max(0.,uH-ang)); float edge=smoothstep(.14,.04,side)*.55+smoothstep(.25,.05,uR-d)*.45;
      float band=smoothstep(.06,0.,abs(fract(r*1.2-uT*.5)-.5))*.14;
      float a=(.34*(1.-r*.5)+edge+band+step(r,uF)*.22)*smoothstep(0.,.4,d); gl_FragColor=vec4(uC*(.75+a*.8),clamp(a,0.,1.)*uA); }` }));
  const m = S.put(new THREE.Mesh(geo, mat)); m.frustumCulled = false; m.renderOrder = 5;
  const A = { x: 0, y: 0, z: 0 }, B = { x: 0, y: 0, z: 0 };
  return { m, u: mat.uniforms, set(a, range, half) {
    pos[0] = a.x; pos[1] = a.y + 0.06; pos[2] = a.z; A.x = a.x; A.y = a.y + 1.5; A.z = a.z; mat.uniforms.uH.value = half; mat.uniforms.uR.value = range;
    for (let i = 0; i <= N; i++) {
      const off = (i / N * 2 - 1) * half, ang = a.yaw + off, dx = Math.sin(ang), dz = Math.cos(ang);
      B.x = a.x + dx * range; B.y = a.y + 1.1; B.z = a.z + dz * range;
      const f = (g.world.cols.length ? g.world.cast(A, B, 'shot') : 1) * range, x = a.x + dx * f, z = a.z + dz * f;
      pos[i * 3 + 3] = x; pos[i * 3 + 4] = (g.set.terrain ? g.world.ground(x, z) : a.y) + 0.06; pos[i * 3 + 5] = z;
      loc[i * 3 + 3] = Math.sin(off) * f; loc[i * 3 + 4] = Math.cos(off) * f;
    }
    geo.attributes.position.needsUpdate = geo.attributes.loc.needsUpdate = true;
  } };
}
export const sneakView = staged((S, s, g) => {
  const p = g.player, fans = s.o.cones === false ? [] : s.guards.map(() => sightFan(S, g));
  const calm = new THREE.Color(0xffd060), hot = new THREE.Color(0xff3020), cool = new THREE.Color(0x8090a0);
  S.on.toss = e => { const o = S.put(prop('coin', { s: 0.1 })); S.anim(0.45, u => { o.position.set(e.from.x + (e.to.x - e.from.x) * u, e.from.y + (e.to.y - e.from.y) * u + Math.sin(u * Math.PI) * 2, e.from.z + (e.to.z - e.from.z) * u); o.rotation.x = u * 12; }, () => S.root.remove(o)); };
  S.on.noise = e => { for (let i = 0; i < 3; i++) S.anim(0.2 + i * 0.2, () => {}, () => S.wave(lift(e.at, 0.08), 0x80c0ff, 4 + i * 2, 0.7)); S.burst(lift(e.at, 0.2), { c: 0xffe080, n: 10 }); };
  S.on.take = e => S.burst(e.a.head, { c: 0xffe060, n: 10, sys: 'star', size: 0.28, st: 0, speed: 3, i: 1.5 });
  S.on.fooled = e => S.wave(lift(e.a, 0.06), 0x60ff90, 1.5);
  S.ticks.push(() => {
    s.guards.forEach((q, i) => {
      const f = fans[i]; if (!f) return; const a = q.a;
      f.m.visible = !s.out && !a.gone && a.visible && q.mode !== 'down' && q.mode !== 'sleep'; if (!f.m.visible) return;
      f.set(a, q.range * (g.assist ? 0.85 : 1), q.fov / 2 + 0.2);
      f.u.uC.value.copy(q.mode === 'busy' ? cool : calm).lerp(hot, q.mode === 'busy' ? 0 : Math.max(q.alert, q.mode === 'look' ? 0.5 : 0));
      f.u.uF.value = q.sees ? s.seen : 0; f.u.uA.value = q.mode === 'busy' ? 0.4 : 0.85; f.u.uT.value = S.t;
    });
    if (s.out) return;
    const to = { x: s.to.x, y: g.world.ground(s.to.x, s.to.z, s.to.y + 0.5), z: s.to.z };
    S.floor(to, s.o.r || 1.8, 0x60ff90, 0, 3, 0.8); if (!S.min && !s.guards.some(q => Math.hypot(q.a.x - to.x, q.a.z - to.z) < 6)) S.pillar(to, 0x60ff90, 0.7, 3.5, 0.25 * S.lum);
    if (s.frozen) S.floor(p, 0.8, 0x60c0ff, s.stam, 0, 0.7);
  });
});
// A wordless gauge over a watcher's head: an eye that fills.
function eye(c, x, y, r, k, col) {
  const path = () => { c.beginPath(); c.moveTo(x - r * 1.5, y); c.quadraticCurveTo(x, y - r * 1.5, x + r * 1.5, y); c.quadraticCurveTo(x, y + r * 1.5, x - r * 1.5, y); c.closePath(); };
  path(); c.fillStyle = 'rgba(0,0,0,.6)'; c.fill();
  if (k > 0) { c.save(); path(); c.clip(); c.fillStyle = col; c.fillRect(x - r * 1.5, y + r - 2 * r * k, r * 3, 2 * r); c.restore(); }
  ink(c, path, col, 2.5); circle(c, x, y, r * 0.35); c.fillStyle = '#fff'; c.fill();
}
export const sneakDraw = overlay((c, w, h, s, g, V, u) => {
  if (s.out) return;
  for (const q of s.guards) {
    if (q.mode === 'down' || q.a.gone) continue;
    const m = proj(V, q.a, q.a.h + 0.75); if (!m) continue;
    if (q.sees || (q.mode === 'look' && s.seen > 0.02)) eye(c, m.x, m.y - 18 * u, 13 * u, Math.max(0.08, s.seen), s.seen > 0.6 ? C.red : C.gold);
    else if ((q.mode === 'patrol' || q.mode === 'look') && q.a.visible && s.o.cones !== false) {
      // a little dial showing which way they look, for when the floor is hard to read
      const e = V.R.cam.position, rel = q.a.yaw - Math.atan2(q.a.x - e.x, q.a.z - e.z), r = 13 * u, y = m.y - 16 * u, dx = s.to && Math.hypot(s.to.x - q.a.x, s.to.z - q.a.z) < 5 ? 40 * u : 0; m.x += dx; const half = q.fov / 2 + 0.2, toward = Math.abs(Math.atan2(Math.sin(q.a.yaw - Math.atan2(g.player.x - q.a.x, g.player.z - q.a.z)), Math.cos(q.a.yaw - Math.atan2(g.player.x - q.a.x, g.player.z - q.a.z)))) < half + 0.3;
      circle(c, m.x, y, r); c.fillStyle = 'rgba(0,0,0,.55)'; c.fill(); c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = 1.5; c.stroke();
      const a = -Math.PI / 2 - rel; c.beginPath(); c.moveTo(m.x, y); c.arc(m.x, y, r, a - half, a + half); c.closePath(); c.fillStyle = toward ? '#ff7040' : C.gold; c.fill();
      circle(c, m.x, y, 2.5 * u); c.fillStyle = '#fff'; c.fill();
    }
    else if (q.mode === 'busy') for (let i = 0; i < 3; i++) { circle(c, m.x + (i - 1) * 11 * u, m.y - Math.max(0, Math.sin(s.t * 8 - i)) * 5, 3.5 * u); c.fillStyle = '#cfe0ff'; c.fill(); c.strokeStyle = '#000'; c.lineWidth = 1.5; c.stroke(); }
  }
  if (s.seen > 0.05) vignette(c, w, h, 'rgba(255,40,20,.6)', s.seen * 0.9);
  if (s.frozen) vignette(c, w, h, 'rgba(60,140,255,.35)', 0.8);
});

// ------------------------------------------------------------ search
function thing(S, name, k = 1, col = 0xffc040, glow = 0.35) {
  const m = prop(name, { s: k }), o = grp(m); let hl = null;
  if (glow) { hl = sprite(col, 1.3, glow); hl.position.y = 0.3; o.add(hl); }
  return { o, m, hl, end: () => hl?.material.dispose() };
}
const SIZE = { vhs: 2.2, find: 1.4, mound: 1, loot: 1, canister: 1.3, pie: 0.6, toys: 1.8, doll: 1.5, trash: 0.8, stash: 1.2, coin: 0.25, jam: 0.4, snack: 1.4, case0: 1, case1: 1, hatbox: 1.4 };
function glint(S, at, col, k = 1) { S.emit(at, { sys: 'star', c: col, s0: 0.1 * k, s1: 0.5 * k, life: 0.25, i: 2 }); S.emit(at, { c: col, s0: 0.9 * k, s1: 0.2, life: 0.5, i: 1.2 }); }
export const searchView = staged((S, s, g) => {
  const p = g.player, col = s.color;
  S.makers['*'] = pr => {
    const n = pr.o.dress, q = pr.data.q, T = thing(S, n, SIZE[n] || 1, col, n === 'mound' ? 0 : 0.3);
    return { o: T.o, end: T.end, up(dt) {
      const near = s.near === q;
      if (n === 'vhs') { T.m.rotation.x = 1.2; T.m.rotation.y = Math.sin(S.t * 1.5 + q.i) * 0.5; }
      T.o.scale.setScalar(damp(T.o.scale.x, near ? 1.2 : 1, 12, dt || 1));
      if (q.done) { T.o.visible = n === 'mound'; T.o.scale.y = 0.3; if (T.hl) T.hl.visible = false; }
    } };
  };
  S.on.glint = e => glint(S, lift(e.q.p, e.q.p.isActor ? 2 : 0.4), col);
  S.on.find = e => { S.burst(e.at, { c: [col, 0xffffff], n: 26, speed: 4, up: 2 }); S.burst(e.at, { c: col, n: 8, sys: 'star', size: 0.25, st: 0, speed: 3, i: 1.5 }); S.wave({ x: e.q.p.x, y: e.q.gy + 0.08, z: e.q.p.z }, col, 2.5, 0.6); S.glow(e.at, col, 2, 0.3); };
  S.on.decoy = e => S.smoke(e.at, { n: 5, c: s.style === 'comb' ? 0xd0b080 : 0x777777, a: 0.5 });
  S.on.ping = e => {
    S.wave(lift(e.at, 0.1), col, 9, 0.9);
    const dx = e.to.x - e.at.x, dz = e.to.z - e.at.z, l = Math.hypot(dx, dz) || 1;
    for (let i = 0; i < 14; i++) { const d = 1 + i * 0.5; if (d > l) break; const x = e.at.x + dx / l * d, z = e.at.z + dz / l * d; S.emit({ x, y: g.world.ground(x, z, e.at.y + 1) + 0.3, z }, { c: col, vx: dx / l * 2, vz: dz / l * 2, vy: 0.4, s0: 0.3, life: 0.6 + i * 0.06, i: 1.6, fadeIn: true }); }
  };
  S.on.beep = e => { if (s.named || s.o.rings) S.wave(lift(p, 0.08), e.k > 0.7 ? 0xff5030 : col, 1 + e.k * 2.5, 0.5); };
  S.on.clue = e => { S.wave(e.at, col, 2.5, 0.9, false); S.anim(0.3, () => {}, () => S.wave(e.at, col, 3.5, 0.9, false)); };
  let gap = 9; for (const a of s.items) for (const b of s.items) if (a !== b) gap = Math.min(gap, Math.hypot(a.p.x - b.p.x, a.p.z - b.p.z) || 9);
  const rr = clamp(gap * 0.42, 0.25, 0.7);
  S.ticks.push(() => {
    if (s.out) return;
    for (const q of s.items) {
      if (q.done) continue; const at = { x: q.p.x, y: q.gy, z: q.p.z };
      if (q === s.near) S.floor(at, rr + 0.1, 0xffffff, 0, 3, 0.9);
      else if (s.o.mark && !q.p.isActor) S.floor(at, rr, col, 0, 3, 0.6);
    }
    if (s.style === 'sense' && s.named) { const hd = S.hand(p); S.halo(hd, col, 0.3 + s.heat * 0.9, 0.6 + s.heat * 1.5); if (Math.random() < s.heat * 0.6) S.emit(hd, { c: col, vy: 1, vx: rnd(0.4), vz: rnd(0.4), s0: 0.08, life: 0.6 }); }
    if (s.style === 'comb' && p.speed > 1 && Math.random() < 0.2 * S.k) S.emit(lift(p.rel(0.3, 0, 0.5), 0.1), { sys: 'soft', c: 0xd8b888, vy: 0.5, s0: 0.3, s1: 0.8, life: 0.8, a: 0.3 });
  });
});
export const searchDraw = overlay((c, w, h, s, g, V, u) => {
  if (s.out || !g.player) return;
  if (s.scan && s.heat > 0.5) vignette(c, w, h, s.style === 'sense' ? 'rgba(60,255,110,.4)' : 'rgba(255,120,50,.35)', (s.heat - 0.5) * 2 * (0.7 + 0.3 * Math.sin(s.t * 8)));
  const age = s.t - (s.pingAt ?? -9);
  if (age < 1.6) {
    const p = g.player, a = proj(V, p, 0.2), b = proj(V, { x: p.x + Math.sin(s.pingDir) * 2, y: p.y, z: p.z + Math.cos(s.pingDir) * 2 }, 0.2);
    if (a) { const ang = b ? Math.atan2(b.y - a.y, b.x - a.x) : Math.PI / 2; chevrons(c, a.x + Math.cos(ang) * 60 * u, a.y + Math.sin(ang) * 60 * u, ang, 14 * u, C.gold, s.t); }
  }
});

// ------------------------------------------------------------ stash
export const stashView = staged((S, s, g) => {
  const p = g.player;
  S.makers['*'] = pr => {
    const n = pr.o.dress, h = pr.data.h, q = pr.data.q, T = thing(S, n, SIZE[n] || 1, 0xffc040, h ? 0 : 0.3); let bump = 0, seen = 0;
    if (n === 'pie') T.m.position.y = 0.05;
    return { o: T.o, end: T.end, up(dt) {
      if (h) { if (h.n !== seen) { seen = h.n; bump = 1; } bump = damp(bump, 0, 8, dt); const k = Math.sin(bump * 9) * bump * 0.2; T.o.scale.set(1 + k, 1 - k, 1 + k); return; }
      if (T.hl) T.hl.visible = q.state === 'out';
      if (q.state === 'out') { const hop = Math.max(0, Math.sin(S.t * 3 + q.i * 1.7)); T.m.position.y = hop ** 8 * 0.12; T.m.rotation.z = Math.sin(S.t * 20) * 0.08 * hop ** 8; S.floor(pr, 0.6, 0xffc040, 0, 3, 0.7); }
      else { T.m.position.y = 0; T.m.rotation.z = 0; }
    } };
  };
  S.on.grab = e => S.burst(e.at, { c: 0xffe0a0, n: 8, speed: 2.5 });
  S.on.store = e => { S.burst(e.at, { c: [0x60ff90, 0xffffff, 0xffd040], n: 18, speed: 4, up: 2 }); S.wave({ x: e.at.x, y: e.h.gy + 0.08, z: e.at.z }, 0x60ff90, 2, 0.45); S.smoke(e.at, { n: 2, c: 0xcccccc, a: 0.3, scale: 0.6 }); };
  S.on.busted = () => S.burst(p.head, { c: 0xff6040, n: 12, speed: 3 });
  S.ticks.push(() => {
    if (s.out) return;
    for (const h of s.hides) { if (h.n >= h.cap) continue; const at = { x: h.p.x, y: h.gy, z: h.p.z }, on = s.hands.length > 0; S.floor(at, 1.1, 0x60ff90, 0, 3, on ? 1 : 0.35); if (on && !S.min) S.pillar(at, 0x60ff90, 0.6, 3, 0.3 * S.lum); }
    if (s.W && (s.warn || s.peek > 0)) S.floor(s.W.a, 1.2, 0xff3020, s.peek > 0 ? 1 : 1 - clamp(s.peekT / FEEL.stash.peekWarnS, 0, 1), 0, 0.9);
  });
});
export const stashDraw = overlay((c, w, h, s, g, V, u) => {
  if (s.out || !g.player) return;
  // pockets carried, shown beside the hero
  const q = proj(V, g.player, g.player.h + 0.35);
  if (q && s.cap > 1 && s.hands.length) for (let i = 0; i < s.cap; i++) { const x = q.x + (i - (s.cap - 1) / 2) * 18 * u; shape(c, 'diamond', x, q.y, 6 * u); c.fillStyle = i < s.hands.length ? C.gold : 'rgba(0,0,0,.4)'; c.fill(); c.strokeStyle = '#000'; c.lineWidth = 1.5; c.stroke(); }
  if (s.W && (s.warn || s.peek > 0)) {
    const k = s.peek > 0 ? 1 : 1 - clamp(s.peekT / FEEL.stash.peekWarnS, 0, 1), m = proj(V, s.W.a, s.W.a.h + 0.9);
    const x = m ? clamp(m.x, 50, w - 50) : w / 2, y = m ? clamp(m.y, 90, h - 90) : h * 0.25;
    eye(c, x, y, 16 * u, k, s.peek > 0 ? C.red : C.gold);
    vignette(c, w, h, 'rgba(255,40,20,.55)', s.peek > 0 ? 0.9 : 0.3 + 0.3 * Math.sin(s.t * 20));
  }
});

// ------------------------------------------------------------ herd
export const herdView = staged((S, s, g) => {
  if (s.o.flag !== false && !g.set.room) { const f = S.put(prop('pen')); f.position.set(s.pen.x, s.pen.y, s.pen.z); }
  const col = s.flee ? 0xffa040 : 0x60ff90;
  S.on.call = e => { S.wave(lift(e.at, 0.1), 0xffffff, FEEL.herd.callRM * (s.flee ? 0.75 : 1), 0.6); S.wave(lift(e.at, 0.1), col, 5, 0.45); };
  S.on.join = e => S.burst(lift(e.a, e.a.h), { c: [0x60ff90, 0xffffff], n: 8, sys: 'star', size: 0.2, st: 0, speed: 2.5, i: 1.5 });
  S.on.home = e => { S.burst(lift(e.a, e.a.h * 0.7), { c: [0xff4060, 0xffd040, 0x40c0ff, 0x60ff80], n: 24, speed: 4, up: 3, life: 0.9, size: 0.1, st: 0 }); S.wave(lift(e.a, 0.08), 0xffc040, 1.8, 0.5); };
  S.ticks.push(() => {
    S.floor(s.pen, s.penR, 0xffc040, 0, 3, 1); if (!S.min) S.pillar(s.pen, 0xffc040, s.penR * 0.9, 2.5, 0.12 * S.lum);
    if (s.out) return;
    for (const f of s.flock) {
      if (f.state === 'home') continue;
      S.floor(f.a, 0.55, f.state === 'follow' ? 0x60ff90 : f.state === 'run' ? 0xff5030 : col, 0, 3, 0.8);
      if (f.state === 'run' && Math.random() < 0.15 * S.k) S.emit(lift(f.a, 0.15), { sys: 'soft', c: 0xb0a080, vy: 0.5, s0: 0.3, s1: 0.8, life: 0.6, a: 0.3 });
    }
  });
});
export const herdDraw = overlay((c, w, h, s, g, V, u) => {
  if (s.out) return;
  for (const f of s.flock) if (f.state === 'run') { const q = proj(V, f.a, f.a.h + 0.8); if (q) { c.fillStyle = '#fff'; ink(c, () => { c.beginPath(); c.moveTo(q.x, q.y - 12 * u); c.lineTo(q.x, q.y - 2 * u); c.moveTo(q.x, q.y + 5 * u); c.lineTo(q.x, q.y + 6 * u); }, C.gold, 4); } }
});
