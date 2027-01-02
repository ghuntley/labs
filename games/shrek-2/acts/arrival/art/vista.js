// The kingdom seen from palace windows and balconies: sky, hills, a carpet of roofs and trees.
import * as THREE from '../../../vendor/three.module.min.js';
import { range, moon } from './land.js';
import { Geo } from './geo.js';
import { halos } from './dress.js';
import { realGfx, extend } from './mat.js';
import { fbm, rng } from '../../../core/math.js';

const MOODS = {
  day: { sky: 'day', hill: '#6a8a5a', far: '#7a90b0', ground: '#5a7a3a', wall: '#e8dcc8', roof: '#b0603a', tree: '#4a6a30', lit: 0 },
  morning: { sky: 'morning', hill: '#7a9068', far: '#90a0c0', ground: '#6a8a44', wall: '#f0e0c8', roof: '#b86a40', tree: '#5a7a38', lit: 0 },
  dusk: { sky: 'dusk', hill: '#2a3450', far: '#3a4068', ground: '#1e2a30', wall: '#6a6a88', roof: '#4a3a50', tree: '#1a2a2a', lit: 0.5 },
  night: { sky: 'moonlit', hill: '#1a2640', far: '#24345a', ground: '#141e2a', wall: '#4a5474', roof: '#2e3450', tree: '#101c24', lit: 0.6 },
  storm: { sky: 'storm', hill: '#2a3038', far: '#3a404c', ground: '#20282a', wall: '#5a5e68', roof: '#3a3a44', tree: '#1a2222', lit: 0.3 },
};

// A backdrop dome that works inside interior lighting, where the renderer may draw no sky.
export function dome(S, mood, o = {}) {
  const P = { day: ['#3a78c8', '#cfe0f0'], morning: ['#5a90d0', '#f4e4cc'], dusk: ['#16204a', '#7a6a9a'], night: ['#070e26', '#26386a'], storm: ['#262a36', '#555a68'], golden: ['#4a78b8', '#f4cc98'] }[mood] || ['#3a78c8', '#cfe0f0'];
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { top: { value: new THREE.Color(o.top || P[0]) }, hor: { value: new THREE.Color(o.hor || P[1]) }, stars: { value: mood === 'night' || mood === 'dusk' ? 1 : 0 } },
    vertexShader: 'varying vec3 vD; void main(){vD=position; vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position=p.xyww;}',
    fragmentShader: `uniform vec3 top,hor; uniform float stars; varying vec3 vD;
    float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
    void main(){vec3 d=normalize(vD); float y=max(d.y,0.); vec3 c=mix(hor,top,pow(y,0.5));
      vec2 uv=d.xz/(d.y+0.15)*1.6; float cl=n(uv)*0.5+n(uv*2.3)*0.3+n(uv*5.1)*0.2; cl=smoothstep(0.5,0.8,cl)*smoothstep(0.,0.2,y);
      if(stars>0.){vec2 g=floor(vec2(atan(d.z,d.x),d.y)*220.); c+=vec3(step(0.996,h(g)))*smoothstep(0.05,0.4,y)*(1.-cl);}
      c=mix(c,mix(hor,vec3(1.),0.5-stars*0.45),cl*0.6);
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), m); mesh.frustumCulled = false; mesh.renderOrder = -10; mesh.userData.own = true;
  mesh.onBeforeRender = (r, s, cam) => { mesh.position.copy(cam.position); mesh.updateMatrixWorld(); };
  S.onDispose(() => m.dispose()); return S.add(mesh);
}

// o: { mood, y (ground level), dir (yaw the view faces), spread, moon:[x,y,z,r] }
export async function vista(S, o = {}) {
  const mood = o.mood || 'day', real = realGfx(), M = MOODS[real ? 'day' : mood] || MOODS.day, lit = (MOODS[mood] || MOODS.day).lit, y0 = o.y ?? -30, dir = o.dir ?? Math.PI, spread = o.spread ?? 1.6, r = rng(o.seed || 11);
  if (!real) dome(S, mood, o);
  const dim = mood === 'night' || mood === 'dusk' || mood === 'storm', dark = dim && !real;
  const H = (x, z) => { const d = Math.hypot(x, z); return y0 + Math.max(0, d - 260) * 0.12 * fbm(x / 200 + 5, z / 200, 3, 4) + 4 * fbm(x / 60, z / 60, 2, 8); };
  // Self-lit-ish backdrop so it reads regardless of interior lights.
  const G = new Geo(), glow = [];
  const ang = Math.atan2(Math.cos(dir), Math.sin(dir)); // to standard angle
  const ground = new THREE.RingGeometry(20, 900, 48, 12).rotateX(-Math.PI / 2), P = ground.attributes.position;
  for (let i = 0; i < P.count; i++) P.setY(i, H(P.getX(i), P.getZ(i)));
  ground.computeVertexNormals();
  const count = S.n(o.count || 260, 60), walls = [M.wall, '#d8c0a8', '#c8c8d8', '#e0c8b0'], roofs = [M.roof, '#8a5040', '#5a6080'];
  const tint = c => (dark ? new THREE.Color(c).lerp(new THREE.Color(M.wall), 0.8) : new THREE.Color(c));
  for (let i = 0; i < count; i++) {
    const a = ang + r.range(-spread, spread), d = r.range(o.near || 70, 420), x = Math.cos(a) * d, z = Math.sin(a) * d, y = H(x, z) - 1, w = r.range(6, 14), h = r.range(5, 14), dd = r.range(6, 12);
    G.push(x, y, z, r() * 3);
    G.m('paint', tint(r.pick(walls))).box(0, 0, 0, w, h, dd);
    G.m('paint', dark ? M.roof : r.pick(roofs)).add(new THREE.ConeGeometry(Math.max(w, dd) * 0.75, h * 0.5, 4).rotateY(Math.PI / 4).scale(w / Math.max(w, dd), 1, dd / Math.max(w, dd)).translate(0, h + h * 0.25, 0));
    if (r() < 0.08) { G.m('paint', tint(M.wall)).cyl(w / 2, 0, 0, 2.5, h * 1.8, 2.5, 8); G.m('paint', dark ? M.roof : '#5a6080').cyl(w / 2, h * 1.8, 0, 3, 8, 0, 8); }
    G.pop();
    if (lit && r() < lit) glow.push([x, y + h * 0.6, z, 2.5 + d * 0.012, r() < 0.8 ? '#ffb860' : '#ffe0a0']);
  }
  for (let i = 0; i < count * 1.2; i++) {
    const a = ang + r.range(-spread, spread), d = r.range((o.near || 70) * 0.7, 500), x = Math.cos(a) * d, z = Math.sin(a) * d, y = H(x, z), s = r.range(3, 7);
    G.m('paint', new THREE.Color(M.tree).multiplyScalar(r.range(0.7, 1.3)));
    if (r() < 0.4) G.add(new THREE.ConeGeometry(s * 0.4, s * 3, 6).translate(x, y + s * 1.4, z)); else G.add(new THREE.IcosahedronGeometry(s, 1).translate(x, y + s * 0.8, z));
  }
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true });
  const gm = new THREE.MeshStandardMaterial({ color: M.ground, roughness: 1 });
  // Give the backdrop its own fill so interior exposure doesn't black it out.
  const fill = (o.fill ?? (dim ? 0.12 : 0.3)) / (o.dim || 1);
  for (const mm of [mat, gm]) extend(mm, { emit: `totalEmissiveRadiance += diffuseColor.rgb * ${fill.toFixed(2)}${dim ? ' * vec3(0.5, 0.65, 1.2)' : ''};` });
  if (o.dim) { mat.color.setScalar(o.dim); gm.color.multiplyScalar(o.dim); }
  const grp = new THREE.Group();
  for (const { geo } of G.geos()) { const m = new THREE.Mesh(geo, mat); m.userData.own = true; grp.add(m); }
  const gmesh = new THREE.Mesh(ground, gm); gmesh.userData.own = true; grp.add(gmesh); S.add(grp);
  S.onDispose(() => { mat.dispose(); gm.dispose(); });
  const rg = range(S, { r: 650, depth: 250, h: o.hills || 100, y: y0, color: o.dim ? '#1c2644' : M.far, base: o.dim ? '#141c34' : M.hill, a0: ang - spread - 0.3, a1: ang + spread + 0.3, seed: 5, sharp: 1 });
  rg.material.emissive = new THREE.Color(dim ? '#101830' : M.far).multiplyScalar(dim ? 1 : 0.35);
  if (glow.length) halos(S, glow, { k: 0.7, flicker: 0.05 });
  if (o.moon && !real) await moon(S, o.moon.slice(0, 3), o.moon[3] || 40);
  return grp;
}

// Relight geometry that stands outside an interior, so the room's warm key doesn't reach it.
// o: { sky, ground, key, dir, keep } colours in linear multiples; keep is the share of room light left.
export function outdoors(S, obj, o = {}) {
  if (!realGfx() || !obj) return obj;
  const c = (v, k = 1) => ({ value: new THREE.Color(v).multiplyScalar(k) });
  const U = { oSky: c(o.sky || '#6078c0', o.k ?? 0.3), oGround: c(o.ground || '#202030', o.k ?? 0.3), oKey: c(o.key || '#90a8ff', o.keyK ?? 0.3), oDir: { value: new THREE.Vector3(...(o.dir || [0.4, 0.6, 0.7])).normalize() }, oKeep: { value: o.keep ?? 0.15 }, oMix: { value: 0 } };
  const made = new Map();
  obj.traverse(m => {
    if (!m.isMesh || ['glow', 'ember', 'lamp', 'pane', 'glass'].includes(m.userData.fam)) return;
    let n = made.get(m.material);
    if (!n) {
      n = S.R.clone(m.material); made.set(m.material, n);
      extend(n, { fpars: 'uniform vec3 oSky, oGround, oKey, oDir; uniform float oKeep, oMix;', out: `{ vec3 wn = inverseTransformDirection(normal, viewMatrix);
        vec3 L = mix(oGround, oSky, wn.y * .5 + .5) + oKey * max(dot(wn, oDir), 0.);
        outgoingLight = mix(outgoingLight * oKeep + diffuseColor.rgb * L, outgoingLight, oMix); }` }, U);
      S.onDispose(() => n.dispose());
    }
    m.material = n; m.castShadow = false;
  });
  // Hand the geometry back to the scene's own light, for scenes that step outside.
  obj.userData.relight = (on, dt = 1) => { U.oMix.value += ((on ? 0 : 1) - U.oMix.value) * Math.min(1, dt * 4); };
  return obj;
}
