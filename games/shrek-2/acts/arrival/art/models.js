// Runtime side of the act's own models ('arr-<name>').
import * as THREE from '../../../vendor/three.module.min.js';
import { bind, glow, shared } from './mat.js';
import { loadKit, part } from './geo.js';
import { sign, halo } from './dress.js';
import { rng } from '../../../core/math.js';

const HUES = ['#ffc860', '#ff80c0', '#80d0ff', '#a0ff90', '#c8a0ff', '#ff9a60'];
const ALIAS = { food: ['food', 'food1', 'food2', 'food3'], suitcase: ['suitcase', 'suitcase1', 'suitcase2'], cutlery: ['cutlery', 'cutlery1', 'cutlery2', 'cutlery3'] };
// Dishes on the dinner table map by index.
const DISH = ['oysters', 'lobsterdish', 'jelly', 'taco', 'roast'];

function vehicle(kit, name, p) {
  const g = part(kit, name, { placed: false }), ex = kit.extras[name] || {}, wheels = [];
  for (const [x, y, z, s] of ex.wheels || []) { const w = part(kit, ex.wheel || name + '_wheel', { placed: false }); w.position.set(x, y, z); w.scale.setScalar(s); g.add(w); wheels.push([w, y]); }
  let spin = 0;
  g.userData.update = (dt, d, pr) => { if (!pr.speed) return; spin += pr.speed * dt; for (const [w, r] of wheels) w.rotation.x = spin / r; };
  return g;
}

function crowd(V, p) {
  const d = p.data || {}, n = Math.max(1, Math.round((d.n || 20) * (V.q.crowd ?? 1) * ((V.q.level ?? 2) >= 2 ? d.more || 1 : 1))), g = new THREE.Group();
  let c; try { c = V.people.crowd(n, { kind: d.kind || 'town', area: d.area, y: d.y || 0, mood: d.mood, face: d.face }); } catch (e) { console.warn('crowd', e); return g; }
  if (!c?.object) return g;
  g.add(c.object); g.userData.fixed = true; g.userData.crowd = c;
  const r = rng(n * 7 + (d.area?.[0] | 0)), [x0, z0, x1, z1] = d.area || [-5, -5, 5, 5], cnt = c.count ?? n, spots = [];
  for (let i = 0; i < cnt; i++) {
    // `bias` packs people toward the near edge of the area: [axis 0|1, side -1|1].
    const u = ax => { const t = r(); return d.bias && d.bias[0] === ax ? (d.bias[1] < 0 ? t * t : 1 - t * t) : t; };
    const x = x0 + (x1 - x0) * u(0), z = z0 + (z1 - z0) * u(1), y = d.y || 0;
    const yaw = Array.isArray(d.face) ? Math.atan2(d.face[0] - x, d.face[2] - z) + r.range(-0.3, 0.3) : typeof d.face === 'number' ? d.face : d.mood === 'walk' ? (r() < 0.5 ? 0 : Math.PI) : r() * 6.28;
    spots.push([x, y, z, yaw, r.range(0.8, 1.4)]); c.set?.(i, [x, y, z], yaw);
  }
  let mood = d.mood; c.mood?.(mood);
  g.userData.update = (dt, d) => {
    if (d.mood !== mood) { mood = d.mood; c.mood?.(mood); }
    if (d.follow) { const t = V.g?.props.get(d.follow); if (t) { const tx = t.pos[0] - Math.sin(t.yaw) * (d.back || 6), tz = t.pos[2] - Math.cos(t.yaw) * (d.back || 6); if (!g.userData.init) { g.position.set(tx, 0, tz); g.userData.init = 1; for (let i = 0; i < cnt; i++) c.set?.(i, [spots[i][0], 0, spots[i][2]], Math.PI); } g.position.x += (tx - g.position.x) * Math.min(1, dt * 3); g.position.z += (tz - g.position.z) * Math.min(1, dt * 3); g.rotation.y = t.yaw + Math.PI; } }
    // `wrap`: keep the crowd dense along a northbound route by moving those left behind to the far end ahead.
    if (d.wrap) {
      const t = V.g?.props.get(d.wrap);
      if (t) for (let i = 0; i < cnt; i++) {
        const s = spots[i], len = z1 - z0, rel = (((t.pos[2] + 16 - s[2]) % len) + len) % len, z = t.pos[2] + 16 - rel;
        if (Math.abs(z - (s[5] ?? 1e9)) > 1) { s[5] = z; c.set?.(i, [s[0], s[1], z], s[3]); }
      }
    }
    c.update?.(dt);
  };
  return g;
}

function bubble(p) {
  const r = (p.size3?.[0] || 2.4) / 2;
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: shared.time },
    vertexShader: 'uniform float uT; varying vec3 vN; varying vec3 vV; varying vec3 vP; void main(){ vec3 q=position*(1.+0.02*sin(uT*3.+position.y*3.)); vP=position; vec4 mv=modelViewMatrix*vec4(q,1.); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }',
    fragmentShader: 'uniform float uT; varying vec3 vN; varying vec3 vV; varying vec3 vP; void main(){ float f=1.-abs(dot(normalize(vN),normalize(vV))); vec3 ir=0.5+0.5*cos(6.283*(f*1.5+vP.y*0.4+uT*0.2+vec3(0.,0.33,0.67))); float s=pow(max(dot(reflect(-vV,normalize(vN)),normalize(vec3(0.5,0.8,0.3))),0.),40.); gl_FragColor=vec4(mix(vec3(0.8,0.9,1.),ir,0.6)+s, clamp(0.06+f*f*0.7+s,0.,1.)); }' });
  const g = new THREE.Group(), s = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 20), m); s.position.y = r; s.renderOrder = 3; g.add(s); return g;
}

function orb(color, r = 0.2, k = 3) {
  const g = new THREE.Group(), s = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8), glow(color, k)); g.add(s, halo(color, r * 7, 0.7));
  g.userData.update = (dt, d, pr) => { s.scale.setScalar(1 + 0.2 * Math.sin(pr.g.time * 12 + pr.pos[0])); }; return g;
}

function wave(p) {
  const [w, h, d] = p.size3 || [40, 5, 8], geo = new THREE.PlaneGeometry(w, 1, 60, 16), P = geo.attributes.position, C = [];
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), t = P.getY(i) + 0.5, a = t * Math.PI * 1.25, edge = Math.min(1, (w / 2 - Math.abs(x)) / 8);
    const y = Math.max(0, Math.sin(a)) * h * edge * (0.85 + 0.15 * Math.sin(x * 0.7)), z = -Math.cos(a) * d * 0.5 * (t < 0.4 ? 1 + (0.4 - t) * 4 : 1);
    P.setXYZ(i, x, y, z); const f = Math.max(0, (t - 0.55) * 2.2); C.push(0.1 + f * 0.9, 0.45 + f * 0.55, 0.6 + f * 0.4);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); geo.computeVertexNormals();
  const g = new THREE.Group(); g.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.2, side: THREE.DoubleSide, transparent: true, opacity: 0.92 }))); return g;
}

function rope(p) {
  const a = new THREE.Vector3(...(p.data?.a || [0, 0, 0])), b = new THREE.Vector3(...(p.data?.b || [0, 0, 1])), L = a.distanceTo(b), g = new THREE.Group();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, L, 6), new THREE.MeshStandardMaterial({ color: '#a08860', roughness: 1 }));
  m.position.copy(a).lerp(b, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); g.add(m); g.userData.fixed = true; return g;
}

// Glinting cat eyes. With data.actor they sit on that figure's own eyes.
function eyes(V) {
  const g = new THREE.Group(), pair = [], A = new THREE.Vector3(), B = new THREE.Vector3(), F = new THREE.Vector3();
  for (const s of [-1, 1]) {
    const e = new THREE.Group(), ball = new THREE.Mesh(new THREE.SphereGeometry(0.02, 12, 8), glow('#98e040', 2)); ball.scale.set(1.15, 0.85, 0.5);
    const pu = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), new THREE.MeshBasicMaterial({ color: 0 })); pu.scale.set(0.35, 1.35, 0.4); pu.position.z = 0.009;
    e.add(ball, pu); e.position.x = s * 0.045; g.add(e); pair.push(e);
  }
  const h = halo('#90ff60', 0.22, 0.08); g.add(h);
  g.userData.update = (dt, d, pr) => {
    const a = d.actor && pr.g.actor(d.actor), fig = a && V.figs?.get(a)?.fig, L = fig?.bones?.eye_l, R = fig?.bones?.eye_r;
    if (!L || !R) return;
    L.getWorldPosition(A); R.getWorldPosition(B); const gap = A.distanceTo(B); if (gap < 0.01) return;
    F.set(Math.sin(a.yaw), 0, Math.cos(a.yaw));
    g.position.copy(A).add(B).multiplyScalar(0.5).addScaledVector(F, gap * 0.24); g.rotation.set(0, a.yaw, 0); g.scale.setScalar(gap / 0.09);
  };
  return g;
}

export async function make(name, V, p = {}) {
  bind(V.R); const d = p.data || {};
  switch (name) {
    case 'crowd': return crowd(V, p);
    case 'bubble': return bubble(p);
    case 'wave': return wave(p);
    case 'rope': return rope(p);
    case 'orb': return orb(d.color || '#ff80d0', 0.22);
    case 'firefly': return orb(HUES[(d.hue || 0) % 6], 0.1, 5);
    case 'eyes': return eyes(V);
  }
  const kit = await loadKit('props');
  if (kit.extras[name]) return vehicle(kit, name, p);
  let id = ALIAS[name] ? ALIAS[name][(d.v || 0) % ALIAS[name].length] : name;
  if (p.id?.startsWith('dish')) id = DISH[d.v] || id;
  if (name === 'roast' && p.id === 'pig') id = 'pig';
  const g = part(kit, id, { placed: false });
  if (name === 'sign') {
    const [w, h] = p.size3 || [2.4, 2.6]; g.scale.set(w / 2.4, h / 2.6, 1);
    const s = sign(d.text || '', 2.3, 1.1, { sub: d.sub, bg: d.bg || '#5a4030', color: d.color || '#f4e6c0', border: '#c8a878', aspect: w / (h * 0.46) }); s.position.set(0, 1.9, 0.056); g.add(s);
  } else if (name === 'jar') {
    const c = HUES[(d.hue || 0) % 6], core = orb(c, 0.07, 3); core.position.y = 0.22; g.add(core); core.visible = !!d.lit;
    g.userData.set = s => { core.visible = s > 0.5 || !!d.lit; }; const inner = core.userData.update; g.userData.update = (dt, dd, pr) => { inner(dt, dd, pr); core.position.x = Math.sin(pr.g.time * 3 + (d.hue || 0)) * 0.05; };
  } else if (name === 'ring_gold') {
    const h = halo('#ff7020', 0.6, 0.8); g.add(h); g.userData.update = (dt, dd) => { h.material.opacity = (dd.heat ?? 0) * 0.8; };
  } else if (name === 'purse') {
    const c = part(kit, 'coins', { placed: false }); c.visible = false; g.add(c); g.userData.set = s => { c.visible = s > 0.5; };
  } else if (name === 'rock' && p.size3 && p.size3[0] < 2) g.scale.setScalar(p.size3[0] / 2.4);
  else if (name === 'musicbox') g.userData.update = (dt, dd, pr) => { if (pr.state) g.rotation.z = Math.sin(pr.g.time * 8) * 0.03; };
  else if (name === 'hoop') { g.traverse(o => { o.castShadow = false; }); }
  return g;
}
