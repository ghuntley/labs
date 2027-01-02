// Byron's circuit: each socket holds a bulb that wakes when he passes through, the wires between lit
// sockets carry current, and the continent beyond brightens with every one.
import * as THREE from '../../gfx/three.js';
import { Fn, float, int, vec2, vec3, vec4, uniform, uniformArray, attribute, texture, uv, mix, smoothstep, step, fract, abs, max, pow, exp, dot, length, varying,
  positionGeometry, positionWorld, normalWorld, cameraPosition, cameraWorldMatrix } from '../../vendor/three.tsl.js';
import * as A from '../../gfx/assets.js';

const heat = k => mix(mix(vec3(0.6, 0.06, 0.0), vec3(1.0, 0.4, 0.08), smoothstep(0.0, 0.5, k)), vec3(1.0, 0.72, 0.4), smoothstep(0.45, 1.0, k));

// Joins copies of a geometry, each tagged with a vec4.
function merge(parts) {
  let nv = 0, ni = 0; for (const p of parts) { nv += p.g.attributes.position.count; ni += p.g.index.count; }
  const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), U = new Float32Array(nv * 2), D = new Float32Array(nv * 4), I = new Uint32Array(ni);
  let v = 0, i = 0;
  for (const { g, d } of parts) {
    const n = g.attributes.position.count;
    P.set(g.attributes.position.array, v * 3); N.set(g.attributes.normal.array, v * 3); U.set(g.attributes.uv.array, v * 2);
    for (let k = 0; k < n; k++) D.set(d, (v + k) * 4);
    for (let k = 0; k < g.index.count; k++) I[i + k] = g.index.array[k] + v;
    v += n; i += g.index.count; g.dispose();
  }
  const o = new THREE.BufferGeometry();
  o.setAttribute('position', new THREE.BufferAttribute(P, 3)); o.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  o.setAttribute('uv', new THREE.BufferAttribute(U, 2)); o.setAttribute('tag4', new THREE.BufferAttribute(D, 4)); o.setIndex(new THREE.BufferAttribute(I, 1));
  return o;
}
const lathe = (pts, n) => new THREE.LatheGeometry(new THREE.SplineCurve(pts.map(p => new THREE.Vector2(...p))).getPoints(pts.length * 3).map(p => new THREE.Vector2(Math.max(0, p.x), p.y)), n);

export default async function hook(engine, set) {
  const X = set.meta.extra || {}, S = set.layout.sockets;
  if (!X.anchors || !S) return {};
  const K = X.bulbScale || 1, n = S.length, lvl = engine.q.level;
  const state = Array.from({ length: n }, () => new THREE.Vector4());   // x heat, y present, z pulse
  const U = uniformArray(state, 'vec4'), time = uniform(0), total = uniform(0), beat = uniform(0);
  const tag = attribute('tag4', 'vec4'), st = i => U.element(int(i.add(0.5)));
  const add = (g, m, order = 0) => { const o = new THREE.Mesh(g, m); o.renderOrder = order; o.frustumCulled = false; set.root.add(o); return o; };
  const glowMat = () => new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide, forceSinglePass: true });
  const at = (g, i, k = K) => g.scale(k, k, k).translate(...S[i]);

  // ---- bulbs in the sockets
  const seg = lvl > 1 ? 20 : 12, caps = [], glass = [], fil = [], halos = [];
  S.forEach((p, i) => {
    caps.push({ g: at(new THREE.CylinderGeometry(0.06, 0.05, 0.12, seg).translate(0, -0.18, 0), i), d: [i, 0, 0, 0] });
    glass.push({ g: at(lathe([[0.054, -0.125], [0.06, -0.08], [0.1, 0.0], [0.14, 0.09], [0.13, 0.17], [0.08, 0.23], [0, 0.252]], seg), i), d: [i, ...p] });
    const pts = []; for (let k = 0; k <= 8; k++) { const a = k / 8 * 5.4; pts.push(new THREE.Vector3(Math.sin(a) * 0.058, k % 2 ? 0.125 : 0.06, Math.cos(a) * 0.058)); }
    fil.push({ g: at(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, 0.006, 4), i), d: [i, 0, 0, 0] });
    halos.push({ g: new THREE.PlaneGeometry(1, 1), d: [i, p[0], p[1] + 0.09 * K, p[2]] });
  });
  const capM = new THREE.MeshBasicNodeMaterial();
  capM.colorNode = vec3(0.5, 0.33, 0.12).mul(normalWorld.y.mul(0.3).add(dot(normalWorld, vec3(-0.6, 0.3, 0.74)).max(0)).add(0.15)).mul(0.5).add(heat(varying(st(tag.x).x)).mul(varying(st(tag.x).x)).mul(0.5));
  capM.positionNode = mix(vec3(0, -100, 0), positionGeometry, step(0.5, st(tag.x).y));
  add(merge(caps), capM);

  const fm = new THREE.MeshBasicNodeMaterial();
  { const k = varying(st(tag.x).x); fm.colorNode = vec3(0.03).add(heat(k).mul(k.mul(k)).mul(10)); fm.positionNode = mix(vec3(0, -100, 0), positionGeometry, step(0.5, st(tag.x).y)); }
  add(merge(fil), fm);

  const gm = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, fog: false });
  gm.positionNode = mix(vec3(0, -100, 0), positionGeometry, step(0.5, st(tag.x).y));
  gm.colorNode = Fn(() => {
    const k = varying(st(tag.x).x), c = varying(tag.yzw), V = cameraPosition.sub(positionWorld).normalize(), N = normalWorld.normalize();
    const f = abs(dot(N, V)), rim = pow(f.oneMinus(), 3), d = length(positionWorld.sub(c.add(vec3(0, 0.09 * K, 0)))).div(K);
    const inner = pow(f, 2).mul(smoothstep(0.32, 0.08, d));
    const spec = pow(max(dot(N, vec3(-0.5, 0.7, 0.5).normalize()), 0), 40).mul(0.6);
    const col = vec3(0.25, 0.3, 0.4).mul(rim.mul(0.5).add(spec)).add(heat(k).mul(k.mul(k)).mul(inner.mul(1.6).add(rim.mul(1.2)).add(0.12)));
    return vec4(col, rim.mul(0.4).add(0.06).add(inner.mul(k).mul(0.3)).clamp(0, 1));
  })();
  add(merge(glass), gm, 3);

  const hm = glowMat();
  {
    const s4 = st(tag.x), k = s4.x.mul(s4.y).add(s4.z.mul(0.6)), size = k.mul(2.2).add(1.2).mul(K * 0.5);
    const right = cameraWorldMatrix.mul(vec4(1, 0, 0, 0)).xyz, up = cameraWorldMatrix.mul(vec4(0, 1, 0, 0)).xyz;
    const toCam = cameraPosition.sub(tag.yzw).normalize();
    hm.positionNode = tag.yzw.add(toCam.mul(0.2 * K)).add(right.mul(positionGeometry.x).add(up.mul(positionGeometry.y)).mul(size));
    const r = length(uv().sub(0.5)).mul(2), g = exp(r.mul(r).mul(-7)).sub(0.001).max(0).mul(smoothstep(1, 0.7, r));
    const kk = varying(k); hm.colorNode = vec4(heat(kk.min(1)).mul(g).mul(kk).mul(0.55), 1);
  }
  add(merge(halos), hm, 4);

  // ---- current along the wires
  const wires = (set.layout.wires || []).map(([a, b]) => {
    const p = new THREE.Vector3(...X.anchors[a]), q = new THREE.Vector3(...X.anchors[b]), L = p.distanceTo(q), pts = [];
    for (let k = 0; k <= 12; k++) { const t = k / 12, v = p.clone().lerp(q, t); v.y -= 0.06 * L * 4 * t * (1 - t); pts.push(v); }
    return { g: new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.05, 5), d: [a, b, L, 0] };
  });
  if (wires.length) {
    const wm = glowMat(); wm.side = THREE.FrontSide;
    wm.colorNode = Fn(() => {
      const a = varying(st(tag.x).x), b = varying(st(tag.y).x), L = varying(tag.z), u = uv().x;
      const both = a.mul(b), one = max(a, b), dir = a.greaterThan(b).select(u, u.oneMinus());
      const run = pow(fract(dir.mul(L).mul(0.35).sub(time.mul(1.2))), 6);
      const reach = smoothstep(0.6, 0.0, dir);
      const e = both.mul(run.mul(2.5).add(0.5)).add(one.sub(both).max(0).mul(reach).mul(run.mul(1.5).add(0.25))).add(0.05).add(beat.mul(0.4));
      return vec4(mix(vec3(0.5, 0.6, 0.9), vec3(1.0, 0.55, 0.2), one).mul(e), 1);
    })();
    add(merge(wires), wm, 2);
  }

  // ---- the continent
  if (X.beyond) {
    const tex = await A.texture('sets/grid/extra/continent.webp', { srgb: false, repeat: true, max: lvl > 1 ? 2048 : 1024, aniso: engine.q.aniso || 1 }).then(t => set.own(t)).catch(() => null);
    if (tex) {
      const g = new THREE.PlaneGeometry(2400, 1600, 24, 48).rotateX(-Math.PI / 2).translate(0, 0, -800), P = g.attributes.position;
      for (let i = 0; i < P.count; i++) { const d = -P.getZ(i); P.setY(i, X.beyond.y + Math.pow(Math.max(0, d - 150) / 1450, 1.6) * 420 + Math.abs(P.getX(i)) * 0.05); }
      g.translate(0, 0, X.beyond.z - 10);
      const cm = new THREE.MeshBasicNodeMaterial({ fog: false });
      cm.colorNode = Fn(() => {
        const w = positionWorld, st2 = vec2(w.x, w.z.sub(w.y.mul(1.5))).div(520), t = texture(tex, st2).toVar();
        const run = smoothstep(0.75, 1.0, fract(t.b.sub(time.mul(0.25))));
        const gain = total.mul(1.6).add(0.9).add(beat.mul(0.5));
        const far = smoothstep(1500, 500, w.z.negate());
        const c = vec3(1.0, 0.62, 0.28).mul(t.r.mul(t.r).mul(3.5).add(t.r.mul(0.6))).add(vec3(1.0, 0.7, 0.4).mul(t.g.mul(run.mul(3).add(0.7)))).mul(gain);
        const haze = vec3(0.05, 0.05, 0.08).mul(smoothstep(100, 1400, w.z.negate()));
        return c.mul(far.mul(0.8).add(0.2)).add(haze).add(vec3(0.004, 0.005, 0.01));
      })();
      add(g, cm);
      // glow over the horizon
      const sm = glowMat(), q = uv();
      sm.colorNode = vec4(mix(vec3(0.16, 0.09, 0.05), vec3(0.02, 0.04, 0.1), smoothstep(0.2, 0.8, q.y)).mul(smoothstep(1.0, 0.25, q.y)).mul(smoothstep(0.0, 0.25, q.y)).mul(total.add(0.8)), 1);
      add(new THREE.PlaneGeometry(5000, 1400).translate(0, 600, -1700), sm, -1);
    }
  }

  // ---- sockets from the props module
  const props = engine.services.props, socks = [];
  if (props?.ids?.includes('socket')) {
    await props.load(['socket']).catch(() => {});
    S.forEach((p, i) => { const s = props.create('socket', { scale: K, lod: lvl > 2 ? 1 : 2 }); s.root.position.set(...p); s.root.rotation.y = i * 2.4; socks.push(s); });
  }

  const on = new Array(n).fill(0), lights = new Array(n).fill(null), present = new Array(n).fill(1);
  present[0] = 0;
  let arcT = 2;
  const light = (i, k) => {
    if (!engine.light || lvl === 0) return;
    if (!lights[i]) { if (k < 0.02) return; lights[i] = engine.light({ pos: [S[i][0], S[i][1] + 0.3, S[i][2]], color: 0xffa850, power: 0, range: 9 }); }
    lights[i].set(k * 14);
  };
  const apply = (i, k) => { state[i].x = k; socks[i]?.set('on', k); light(i, k); };
  const sum = () => { total.value = on.reduce((a, b) => a + b, 0) / n; };
  state.forEach((s, i) => { s.y = present[i]; });

  return {
    update(dt) {
      time.value += dt; beat.value = Math.max(0, beat.value - dt * 3);
      for (let i = 0; i < n; i++) {
        const s = state[i]; s.y = present[i]; s.z = Math.max(0, s.z - dt * 2.5);
        if (s.x !== on[i]) { const k = s.x + (on[i] - s.x) * (1 - Math.exp(-dt * 7)); apply(i, Math.abs(k - on[i]) < 0.01 ? on[i] : k); }
      }
      for (const s of socks) s.update(dt);
      if (X.arcs && (arcT -= dt) < 0 && lvl > 0) {
        arcT = 2.5 + ((time.value * 7.13) % 3); const [a, b] = X.arcs[Math.floor(time.value) % X.arcs.length];
        const fx = engine.services.fx; if (fx?.names?.includes('arc')) fx.spawn('arc', { pos: new THREE.Vector3(...a), target: new THREE.Vector3(...b), duration: 0.6, scale: 2 });
      }
    },
    event(name, args = [], quiet) {
      if (name === 'lit') {
        const i = +args[0], v = args[1] === true || args[1] === 'true' || args[1] === 1 || args[1] === '1' ? 1 : 0; if (!(i in on)) return;
        on[i] = v; if (quiet) apply(i, v); else if (v) state[i].z = 1; sum();
      } else if (name === 'byron') { // the socket Byron sits in holds no other bulb
        for (let i = 0; i < n; i++) present[i] = state[i].y = i === +args[0] ? 0 : 1;
      } else if (name === 'beat') { beat.value = 1; const i = (Math.floor(time.value * 10) + (+args[0] || 0)) % n; state[i].z = 1; }
      else if (name === 'reset') { for (let i = 0; i < n; i++) { on[i] = 0; apply(i, 0); present[i] = state[i].y = i ? 1 : 0; state[i].z = 0; } sum(); }
    },
    dispose() { for (const s of socks) s.dispose(); for (const l of lights) l?.stop(); },
  };
}
