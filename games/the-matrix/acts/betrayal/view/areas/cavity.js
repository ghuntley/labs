// The wet wall, bathroom 608 and the basement. See ../set.js for the hooks an area module may export.
import { THREE, proto, sprite, beam, box, once } from '../core.js';
import { grp, shaft, haze } from '../kit.js';
import { shotRig, lampFor } from '../rig.js';
import { grips } from '../grips.js';
import { dampUniforms, weather, weatherModel, soilAll, cavityAir, spray } from '../damp.js';
import { rng } from '../../../../core/util.js';
import { plasterWall, loadPlaster, dropPlaster } from '../plaster.js';

/**
 * Shards of tile and glass bursting off the wall behind Smith, hanging in slowed time. Each is a thin
 * irregular flake; those turned to catch the window flash, the rest stay dim.
 */
function burst(S, at) {
  const n = S.q.detail < 1 ? 0 : Math.round(1300 * (S.q.particles ?? 1));
  if (!n) return { update() {}, dispose() {} };
  const r = rng(41), geo = new THREE.InstancedBufferGeometry();
  // A flake: five corners around a slightly domed middle.
  const rim = [[-0.5, -0.25], [0.1, -0.4], [0.6, -0.05], [0.25, 0.3], [-0.35, 0.28]], pos = [];
  rim.forEach((a, i) => { const b = rim[(i + 1) % 5]; pos.push(0, 0, 0.08, a[0], a[1], 0, b[0], b[1], 0); });
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const A = new Float32Array(n * 4), B = new Float32Array(n * 4);
  for (let i = 0; i < n * 4; i++) { A[i] = r(); B[i] = r(); }
  geo.setAttribute('sa', new THREE.InstancedBufferAttribute(A, 4)); geo.setAttribute('sb', new THREE.InstancedBufferAttribute(B, 4));
  geo.instanceCount = n;
  const U = { uT: { value: 0 }, uAt: { value: new THREE.Vector3(...at) }, uEx: { value: 1 } };
  const mat = new THREE.ShaderMaterial({
    uniforms: U, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
attribute vec4 sa; attribute vec4 sb; uniform float uT; uniform vec3 uAt; varying vec3 vC;
mat3 rot(vec3 a){ vec3 c = cos(a), s = sin(a); return mat3(c.y*c.z, c.y*s.z, -s.y, s.x*s.y*c.z-c.x*s.z, s.x*s.y*s.z+c.x*c.z, s.x*c.y, c.x*s.y*c.z+s.x*s.z, c.x*s.y*s.z-s.x*c.z, c.x*c.y); }
void main(){
  float u = 0.3 + mod(sb.w * 0.7 + uT * 0.02, 0.7);
  float a = sa.x * 6.2832, d = 0.25 + 0.75 * sa.y;
  vec3 o = vec3((sa.z - 0.5) * 0.35, (sa.w - 0.5) * 0.7, 0.0);
  vec3 v = vec3(cos(a) * d * 0.6 - 0.1, sin(a) * d * 0.75 + 0.12, 0.03 + sb.x * sb.x * 0.35);
  vec3 p = uAt + o + v * u - vec3(0.0, 0.35 * u * u, 0.0);
  float k = 0.008 + 0.05 * pow(sb.y, 3.0);
  vec3 l = position * vec3(1.0 + sb.z * 1.2, 0.5 + sa.z * 0.7, 1.0) * k;
  l.x += l.y * (sa.w - 0.5) * 1.5;
  mat3 R = rot(sa.zwx * 40.0 + uT * (0.3 + sb.x * 0.5));
  vec3 w = p + R * l, nrm = normalize(R * normalize(vec3(position.xy * 0.5, 1.0)));
  vec3 V = normalize(cameraPosition - w); if (dot(nrm, V) < 0.0) nrm = -nrm;
  vec3 Ld = normalize(vec3(-0.7, 0.55, 0.45));
  float dif = max(dot(nrm, Ld), 0.0), spec = pow(max(dot(reflect(-Ld, nrm), V), 0.0), 8.0);
  float glass = step(0.45, fract(sb.y * 7.31));
  float lit = 0.3 + 0.7 * smoothstep(0.7, -0.2, p.x - uAt.x);
  vec3 tile = vec3(0.62, 0.6, 0.55) * (0.12 + 1.5 * dif) * (0.5 + sa.x);
  vec3 gl = vec3(0.12, 0.13, 0.13) + vec3(0.9, 0.95, 0.95) * (pow(1.0 - abs(dot(nrm, V)), 2.0) * 0.8 + 0.5 * step(0.8, fract(sa.w * 13.7)));
  vC = (mix(tile, gl, glass) + vec3(1.0, 0.98, 0.92) * spec * mix(2.0, 7.0, glass)) * lit;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`,
    fragmentShader: /* glsl */`uniform float uEx; varying vec3 vC; void main(){ gl_FragColor = vec4(vC * uEx, 1.0); }`,
  });
  mat.userData.noMx = true;
  const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.visible = false; m.userData.noGI = m.userData.noAO = true; S.root.add(m);
  return {
    update(t, on, ex) { m.visible = on; if (on) { U.uT.value = t; U.uEx.value = ex; } },
    dispose() { geo.dispose(); mat.dispose(); },
  };
}

/** Loaded beside the set's model. */
export const preload = (V, def) => (def.props?.plaster ? loadPlaster(V) : null);
/** Called once the set's props are made. */
export const loaded = () => dropPlaster();
/** Builders by prop kind: (K, prop, V, S) -> Object3D */
export const kinds = {
  pedsink: K => proto(K, 'k_pedsink'), bathmirror: K => proto(K, 'k_bathmirror'), tilepanel: K => proto(K, 'k_tilepanel'),
  grate: K => { const piv = new THREE.Group(), o = proto(K, 'k_grate'); piv.position.x = -0.7; o.position.x = 0.7; piv.add(o); const g = grp(piv); g.userData.update = (dt, d, p) => { piv.rotation.z = p.state * 1.9; }; return g; },
  plasterwall: (K, p, V) => plasterWall(V, p),
};

/** Per-set staging, run once the model, lamps and props are in place. May be async. */
export const sets = {
  walls(S) {
    const sec = S.node('section'), breach = S.node('breach');
    if (sec) { sec.visible = false; sec.traverse(o => { o.userData.noGI = true; }); }
    if (breach) breach.visible = false;
    // Which part of the set a point lies in.
    const zoneAt = (x, y) => (y < 4.6 ? 'base' : x < 0.8 ? 'shaft' : 'bath');
    let here = 'shaft', cutOn = false, open = false;
    S.zone = () => (cutOn ? 'cut' : here);
    S.cull((o, c, g) => {
      if (o.zone === 'shaft') {
        if (here !== 'shaft') return false;
        const ly = g.cam.look[1];
        if (!cutOn && Math.abs(ly - c.y) > 4) return o.pos[1] < c.y - 1 && o.pos[1] > c.y - 15;   // the long look down
        return Math.abs(o.pos[1] - (cutOn ? c.y : ly)) < 5.5;
      }
      if (o.zone === 'bath') return here === 'bath' || (here === 'shaft' && open && !cutOn && o.target);
      return here === 'base' || (here === 'shaft' && !cutOn && c.y < 9 && o.pos[0] === 0);
    });
    const damp = dampUniforms(), clean = [weatherModel(S.model, damp)];
    for (const o of Object.values(S.props)) o.traverse(m => { if (m.userData.damp) weather(m.material, damp); });
    soilAll(S);
    const air = cavityAir(S, [-0.4, -1.9, 0.65, 1.9]);
    // A pipe burst beside the window throws water across the light.
    const jet = spray(S, [5.66, 15.25, -3.7], [-0.1, 2.8, 0.12], { spread: 0.9, flat: 0.2, glint: 1.2, gain: 1.1, life: 0.9, floor: 14, n: 3000, size: 0.0018, mist: 1.3 });
    const shards = burst(S, [5.6, 15.7, -3.76]); clean.push(shards.dispose);
    const jet2 = spray(S, [5.0, 14.6, 3.6], [0.2, 3.4, -1.6], { spread: 0.8, life: 1.0, floor: 14, n: 2400, size: 0.004, mist: 2.2, glint: 1.4, gain: 1.6 });
    // Water shaken out of the broken ceiling over the middle of the room.
    const jet3 = spray(S, [3.0, 17.5, 1.6], [0.3, -0.5, -0.2], { spread: 0.5, life: 0.9, floor: 14, n: 1400, size: 0.003, mist: 1.6, glint: 1.2, gain: 1.1, streak: 12 });
    clean.push(air.dispose, jet2.dispose, jet3.dispose, jet.dispose);
    shaft(S, [4.6, 16.3, -3.8], [4.2, 14.2, 0.5], 1.5, 1.6, 0xfff4dc, 0.6, { soft: 0.6 });
    for (const z of [-4, 4.5]) shaft(S, [15.5, 1.9, z], [5, 0.6, z * 0.8], 1.4, 1.6, 0xc8e4e8, 0.35, { falloff: 1.2 });
    haze(S, { box: [-9, 0, -8, 11, 1.5, 8], density: 0.03, color: '#b0c0b8' });
    // Torchlight leaking through cracks as a patrol passes.
    const leak = new THREE.Group(); S.root.add(leak);
    for (let i = 0; i < 7; i++) beam(leak, [0.66, i * 0.45 - 0.4, -1.7 + (i % 4) * 0.7], [-0.6, i * 0.45 - 0.9, -1.7 + (i % 4) * 0.7], 0.05, 0.3, 0xdfeaff, 0.5, 2);
    let fill, front = null;
    if (S.fb) { fill = new THREE.PointLight(0xd8e0d0, 0, 9, 1.2); S.root.add(fill); }
    else {
      const o = { pos: [0, 20, 0], intensity: 0, volumetric: 0, bounce: 0, fxShare: 0, priority: 4, parent: S.root };
      fill = S.R.addLight({ ...o, color: '#d8dcc8', range: 6, radius: 0.3, specular: 0.8 });
      front = S.R.addLight({ ...o, pos: [0, 20, -6], color: '#c8d0c0', range: 12, radius: 0.5, specular: 0.8 });
    }
    // Risers that braced climbers hold on to, and loose dressing that narrows the cavity around a close-up.
    const loose = n => { const o = S.node(n); if (o) { o.visible = false; o.traverse(c => { c.userData.noGI = true; }); } return o; };
    const holds = grips(S); for (const m of holds.mats) weather(m, damp);
    S.extraDispose = () => { holds.dispose(); for (const f of clean) f(); };
    const fgP = loose('fg_pipes'), fgW = loose('fg_wall'), fgB = loose('fg_back');
    // Pieces beside the lens stay in half shadow, framing the face.
    const dimmed = new Map();
    for (const o of [fgP, fgW]) o?.traverse(m => {
      if (!m.isMesh || !m.material.isMeshStandardMaterial) return;
      if (!dimmed.has(m.material)) { const c = m.material.clone(); c.color.multiplyScalar(0.55); c.roughness = Math.max(c.roughness, 1.2); c.userData.finish = false; weather(c, damp); dimmed.set(m.material, c); clean.push(() => c.dispose()); }
      m.material = dimmed.get(m.material);
    });
    for (const n of ['cutaway', 'section', 'breach', 'lathmid', 'fg_pipes', 'fg_wall', 'fg_back']) { const o = S.node(n); if (o) o.userData.bake = 'dynamic'; }
    const mid = S.node('lathmid');
    const Z = {
      shaft: { key: '#ecdcc0', rim: '#c0d8c8', k: 0.7, r: 1.3, ang: 72, el: 42, dist: 1.2, cone: 0.6, spec: 1.0, from: [3, 16, 0], reach: 4 },
      bath: { key: '#fff4e0', rim: '#fff0d8', k: 1.0, r: 1.5, ang: 66, el: 30, spec: 0.7, from: [4.6, 16.5, -6] },
      base: { key: '#d8e4dc', rim: '#a8d0d0', k: 0.8, r: 1.3, from: [16, 2, 0] },
      cut: { off: true },
    };
    shotRig(S, { zone: (p, g) => (g.btr?.cutaway ? Z.cut : Z[zoneAt(p[0], p[1])]) });
    // Muzzle flash for the first-person fight, kept small so it never clouds the lens.
    const flash = sprite(S.root, [0, 0, 0], 0xffc070, 0.22, 0); flash.visible = false; const mz = new THREE.Vector3(); let shots = 0, fl = 0;
    let k = 0;
    S.ups.unshift((dt, g) => {
      const cut = g.props.get('cutaway'); if (sec) sec.visible = !!cut && !cut.visible;
      const pl = g.props.get('plaster'); if (breach) breach.visible = (pl?.state || 0) > 0.8;
      if (mid) mid.visible = (pl?.state || 0) < 0.8;
      const d = pl?.data || {}; k += ((d.sweep || 0) - k) * Math.min(1, dt * 5 || 1);
      holds(g, d.risers, dt); holds.hold(g, d.hold);
      const fg = d.fg && d.fg.cut === g.cam.cuts ? d.fg : null;
      for (const [o, p] of [[fgP, fg?.pipes], [fgW, fg?.wall], [fgB, fg?.back]]) if (o) { o.visible = !!p; if (p) { o.position.set(p[0], p[1], p[2]); o.rotation.y = p[3]; } }
      if ((d.shots || 0) !== shots) { shots = d.shots || 0; if (shots) { fl = 1; const m = S.V.figs?.get(g.player)?.held?.handR?.obj?.userData?.muzzle; if (m?.isObject3D) { m.getWorldPosition(mz); flash.position.copy(mz); } else flash.position.set(0.25, S.R.camera.position.y - 0.15, 0.2); flash.material.rotation = S.t * 7; if (!S.fb) S.R.flashLight?.(flash.position.toArray(), '#ffb060', 1.5, 0.06, 3); } }
      fl = Math.max(0, fl - dt * 14); flash.visible = fl > 0 && !!d.gun; flash.material.opacity = fl * (0.4 + 0.6 * S.flash); flash.scale.setScalar(0.12 + fl * 0.14);
      leak.visible = k > 0.02; leak.position.set(0, (d.sweepY || 0) + Math.sin(S.t * 1.5) * 0.15, -2.2); leak.children.forEach(b => { b.userData.mat.opacity = 0.5 * k; });
      const c = S.R.camera.position, on = cutOn = !!sec?.visible, L = g.cam.look;
      here = on ? 'shaft' : zoneAt(c.x, c.y); open = (pl?.state || 0) > 0.8;
      const inShaft = here === 'shaft', y = c.y - 0.2;
      const ex = S.fb ? 1 : 1 / Math.max(0.2, S.R.exposure || 1);
      const deep = Math.abs(L[1] - c.y) > 4;
      const long = deep && inShaft && !on && !S.fb, play = g.cam.mode === 'custom';
      damp.btrDamp.value.y = long ? 0.6 : d.gun ? 0.15 : 1; damp.btrDamp.value.z = S.t; damp.btrDamp.value.w = inShaft && !on && !d.gun ? (deep ? (play ? 0.25 : 0.4) : 0.5) : 0;
      if (long) damp.btrHaze.value.setRGB(0.06, 0.085, 0.08).multiplyScalar(ex); else damp.btrHaze.value.setRGB(0.07, 0.075, 0.06).multiplyScalar(ex);
      const close = inShaft && !on && !d.gun && !deep;
      if (!S.fb) for (const e of S.lights) if (e.o.zone === 'shaft') { e.l.intensity = e.base * (long && !play ? 0.7 : close ? 0.45 : 1); e.l.specular = long || close ? 0.3 : e.o.specular; }
      air.g.visible = inShaft && !on;
      if (air.g.visible) air.update(dt, [0, deep ? c.y - 4 : L[1], 0], ex, d.gun || deep ? 0.5 : d.dust || 1.2);
      const wet = here === 'bath' ? (d.spray || 0) * ex : 0;
      jet.update(dt, wet); shards.update(S.t, here === 'bath' && !!d.burst, ex); const s1 = g.props.get('sink1'); jet2.update(dt, d.spray > 1 && s1 && (s1.broken || !s1.visible) ? wet * 0.6 : 0); jet3.update(dt, d.spray > 1 ? wet * 0.5 : 0);
      // Light that travels with the camera inside the shaft, raking across the wet surfaces.
      if (on) { fill.intensity = S.fb ? 6 : 7; fill.position.set(0.2, y + 1.6, -4.2); }
      else if (inShaft) {
        if (S.fb) { fill.intensity = 5; fill.position.set(0.3, L[1] + 1.2, Math.max(-1.7, Math.min(1.7, c.z + (L[2] - c.z) * 0.6))); }
        else if (d.gun) { fill.intensity = 2.2; fill.position.set(-0.6, c.y + 1.6, -0.6); }
        // Down the length of the shaft the light falls off gently, so nearby pipes don't burn out.
        else if (long) { fill.intensity = lampFor(S.R, play ? 1.1 : 0.6, 3) / 3; fill.position.set(0.1, c.y - (play ? 2.2 : 3), 0.2); }
        else if (Math.abs(L[1] - c.y) > 3) { fill.intensity = lampFor(S.R, 1.0, 3); fill.position.set(0.3, c.y - 2.5, 0.8); }
        else if (fg) { fill.intensity = lampFor(S.R, 0.8, 1.6); fill.position.set(0.1, L[1] + 1.5, L[2] + Math.sign(L[2] - c.z || 1) * 0.3); }   // from overhead, clear of the pieces beside the lens
        else { fill.intensity = lampFor(S.R, 0.9, 1.4); fill.position.set(0.35, L[1] + 0.9, Math.max(-1.75, Math.min(1.75, L[2] + Math.sign(L[2] - c.z || 1) * 0.9))); }
      } else fill.intensity = 0;
      if (front) {
        if (on) { front.intensity = 4; front.position.set(1.2, y + 1.5, -7); front.only = null; }
        else if (inShaft && d.gun) { front.intensity = lampFor(S.R, 0.5, 1.5); front.position.set(1.2, c.y + 1.3, 0.4); front.only = 'chars'; }   // an edge of light on the troopers beyond
        else if (inShaft && !d.gun && Math.abs(L[1] - c.y) <= 3) { front.intensity = lampFor(S.R, 0.25, 1.2); front.position.set(0.1, L[1] + 0.5, c.z); front.only = 'world'; }
        else if (here === 'bath' && d.above === g.cam.cuts) { front.intensity = 18; front.position.set(4.6, c.y - 0.2, 0.8); front.only = null; front.specular = 0.2; }
        else front.intensity = 0;
        if (!on) front.distance = here === 'bath' ? 8 : 4; else front.distance = 12;
        if (here !== 'bath') front.specular = 0.8;
      }
      if (!S.fb) { fill.only = on || d.gun || Math.abs(L[1] - c.y) > 3 || !S.rig ? null : 'world'; fill.distance = long ? 12 : on ? 8 : 6; fill.decay = long ? 1 : 2; fill.specular = long || fg ? 0.3 : d.gun ? 0.05 : 0.8; }
    });
  },
};
