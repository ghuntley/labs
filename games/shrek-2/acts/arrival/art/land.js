// Terrain, water, distant ranges and sky dressing.
import * as THREE from '../../../vendor/three.module.min.js';
import { tex, shared, realGfx, FAM, shade } from './mat.js';
import { fbm, clamp, smooth } from '../../../core/math.js';

const C = c => new THREE.Color(c);
const libId = s => FAM[s]?.[0] || s;

// Layered terrain through the renderer.
// layers: [{ set, color, scale }] up to 3, painted by splat(x, z, y, ny) -> [w1, w2, shade?]; or `gfx` layers passed straight through.
// bounds [x0,z0,x1,z1]; `focus` is the dense rectangle, the rest of `bounds` is filled more coarsely.
export async function terrain(S, o) {
  const { bounds: [x0, z0, x1, z1], height, layers = [], splat = () => [0, 0] } = o;
  const F = o.focus || o.bounds, ext = o.extend ?? (o.focus ? Math.max(F[0] - x0, F[1] - z0, x1 - F[2], z1 - F[3]) : 0);
  const lay = o.gfx || layers.map((l, i) => ({ material: libId(l.set), ...(l.color ? { tint: C(l.color).multiplyScalar(o.gain ?? 0.62) } : {}), scale: (l.scale || 4) / 4, ...(l.rough ? { rough: l.rough } : {}),
    ...(i ? { mask: (x, z, y, s) => { const w = splat(x, z, y, Math.cos((s || 0) * Math.PI / 180))[i - 1] || 0; return smooth((w - 0.25) / 0.5); } } : {}), ...(l.more || {}) }));
  if (realGfx()) {
    const W = F[2] - F[0], D = F[3] - F[1], cell = o.cell || Math.max(W, D) / (o.res || 128), k = [0.5, 0.7, 0.85, 1, 1.2][S.level] ?? 1, lim = 256 / Math.max(W, D);
    const per = Math.min(k / cell, lim);
    const m = S.R.terrain({ bounds: F, height, layers: lay, res: [Math.max(4, Math.round(W * per)), Math.max(4, Math.round(D * per))], extend: ext, outer: (x, z) => height(x, z),
      colorAt: o.colorAt || (o.splat ? (x, z, y) => Math.min(2, splat(x, z, y, 1)[2] ?? 1) : undefined), holes: o.hole, castShadow: !!o.shadow, splatRes: o.splatRes || Math.max(0.35, cell * 0.6), ...(o.more || {}) });
    return S.add(m);
  }
  // stand-in: vertex-coloured ground
  const W = x1 - x0, D = z1 - z0, n = 96, g = new THREE.PlaneGeometry(W, D, n, n).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, 0, (z0 + z1) / 2), P = g.attributes.position, col = [];
  const cs = lay.map(l => C(l.tint || '#6a7a4a')), t = new THREE.Color();
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), y = height(x, z), w = splat(x, z, y, 1); P.setY(i, y); t.copy(cs[0] || C('#6a7a4a')); if (cs[1]) t.lerp(cs[1], clamp(w[0] || 0)); if (cs[2]) t.lerp(cs[2], clamp(w[1] || 0)); col.push(t.r, t.g, t.b); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 })); m.receiveShadow = true; m.userData.own = true; S.onDispose(() => m.material.dispose());
  return S.add(m);
}

// A ribbon laid over the ground along points [[x,z],...].
export function ribbon(points, width, height, o = {}) {
  const P = [], U = [], I = [], lift = o.lift ?? 0.03; let acc = 0; const across = o.across || 4;
  for (let i = 0; i < points.length; i++) {
    const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)], p = points[i]; let dx = b[0] - a[0], dz = b[1] - a[1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    if (i) acc += Math.hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1]);
    const w = typeof width === 'function' ? width(i / (points.length - 1)) : width;
    for (let j = 0; j <= across; j++) { const s = (j / across - 0.5) * w, x = p[0] - dz * s, z = p[1] + dx * s; P.push(x, height(x, z) + lift, z); U.push(s / (o.tile || 3), acc / (o.tile || 3)); }
    if (i) for (let j = 0; j < across; j++) { const q = (i - 1) * (across + 1) + j, r = q + across + 1; I.push(q, q + 1, r, q + 1, r + 1, r); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
  if (g.attributes.normal.getY(0) < 0) { g.setIndex(I.reverse()); g.computeVertexNormals(); }
  return g;
}


// ---------------------------------------------------------------- water
const WATER = { sea: '#1d6f8f', lake: '#23485a', pond: '#234030', swamp: '#2e3a1c', river: '#2a5a66', lava: '#ff4a10', moat: '#1e3a40', fountain: '#3a8aa8', mud: '#3a2a18', potion: '#40e080' };
// o: { kind, pos, size | radius | path+width, height (ground), color, shallow, ... } as R.water takes them.
export async function water(S, o) {
  const kind = o.kind || 'lake';
  if (realGfx()) { const { height, extra, ...d } = o; return S.add(S.R.water({ ...d, kind, ...(height ? { ground: height } : {}), ...(extra || {}) })); }
  const [w, d] = o.size || [100, 100], g = o.radius ? new THREE.CircleGeometry(o.radius, 32).rotateX(-Math.PI / 2) : new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: o.color || WATER[kind] || WATER.lake, roughness: 0.15, emissive: kind === 'lava' ? 0xff4000 : 0 }));
  m.position.fromArray(o.pos || [0, 0, 0]); m.userData.own = true; S.onDispose(() => m.material.dispose()); return S.add(m);
}

// Falling sheet of water. pos is the centre of its foot.
export async function waterfall(S, { pos, w, h, yaw = 0, color = '#dfeef5', lean = 0.12 }) {
  const noise = await tex('noise'), g = new THREE.PlaneGeometry(w, h, 8, 16), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) { const v = 0.5 - P.getY(i) / h; P.setZ(i, Math.sqrt(v) * h * lean + Math.sin(P.getX(i)) * 0.3); }
  const G = S.R.uniforms;
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), tN: { value: noise }, uT: shared.time, c: { value: C(color) }, sz: { value: new THREE.Vector2(w, h) },
      amb: G?.s2Ambient || { value: C(0.6) }, sun: G?.s2SunColor || { value: C(2) } },
    vertexShader: 'varying vec2 vU;\n#include <fog_pars_vertex>\nvoid main(){vU=uv;vec4 mvPosition=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mvPosition;\n#include <fog_vertex>\n}',
    fragmentShader: 'uniform sampler2D tN;uniform float uT;uniform vec3 c,amb,sun;uniform vec2 sz;varying vec2 vU;\n#include <fog_pars_fragment>\nvoid main(){vec2 p=vU*sz;float a=texture2D(tN,vec2(p.x*0.05,p.y*0.012+uT*0.25)).r;float b=texture2D(tN,vec2(p.x*0.13,p.y*0.03+uT*0.5)).g;float e=smoothstep(0.,0.15,vU.x+(a-0.5)*0.1)*smoothstep(1.,0.85,vU.x+(b-0.5)*0.1);float al=clamp((a+b)*0.9-0.25+(1.-vU.y)*0.3,0.,1.)*e*smoothstep(0.,0.08,vU.y);gl_FragColor=vec4(c*(0.7+0.5*b)*(amb*1.3+sun*0.22),al*0.92);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n#include <fog_fragment>\n}' });
  const mesh = new THREE.Mesh(g, m); mesh.position.set(pos[0], pos[1] + h / 2, pos[2]); mesh.rotation.y = yaw; mesh.userData.own = true; S.onDispose(() => m.dispose());
  return S.add(mesh);
}

// ---------------------------------------------------------------- distant mountains
// A ring of ridged peaks around the scene.
export function range(S, o = {}) {
  const { r = 600, depth = 250, h = 160, y = -10, center = [0, 0], color = '#5a6a80', snow = null, snowAt = 0.55, seed = 3, a0 = 0, a1 = Math.PI * 2, sharp = 1.6, base = null, freq = 3 } = o;
  const na = Math.round(160 * (a1 - a0) / 6.283 * (S.level ? 1 : 0.5)) + 8, nr = 16, P = [], Cc = [], I = [];
  const c0 = C(color), c1 = C(snow || color), cb = C(base || color), t = new THREE.Color();
  for (let j = 0; j <= nr; j++) for (let i = 0; i <= na; i++) {
    const a = a0 + ((a1 - a0) * i) / na, v = j / nr, rr = r + v * depth, x = Math.cos(a), z = Math.sin(a);
    const prof = Math.sin(v * Math.PI) ** 0.8, edge = a1 - a0 < 6.28 ? smooth(Math.min(i, na - i) / (na * 0.15)) : 1;
    let n = fbm(x * freq + v * 1.5 + 10, z * freq + v + 10, 5, seed); n = Math.pow(clamp((n - 0.25) * 1.9), sharp);
    const ridge = 1 - Math.abs(fbm(x * freq * 3 + v * 3, z * freq * 3, 3, seed + 9) * 2 - 1);
    const hh = h * prof * edge * (0.12 + n * 1.1 + ridge * ridge * 0.6 * (0.3 + n));
    P.push(center[0] + x * rr, y + hh - (j === 0 ? 20 : 0), center[1] + z * rr);
    const k = hh / h; t.copy(cb).lerp(c0, smooth(k * 3)); t.multiplyScalar(0.75 + 0.4 * ridge); if (snow) t.lerp(c1, smooth((k - snowAt + (ridge - 0.6) * 0.8) * 5)); Cc.push(t.r, t.g, t.b);
    if (i < na && j < nr) { const q = j * (na + 1) + i, s = q + na + 1; I.push(q, q + 1, s, q + 1, s + 1, s); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(Cc, 3)); g.setIndex(I); g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: !!o.flat, side: THREE.DoubleSide, fog: o.fog ?? true, emissive: o.emissive || 0x000000 });
  shade(m, { lite: true, rim: 0.3 });
  const mesh = new THREE.Mesh(g, m); mesh.userData.own = true; S.onDispose(() => m.dispose()); return S.add(mesh);
}

// ---------------------------------------------------------------- sky fallback
// Only used while the renderer has no sky of its own.
const SKIES = {
  day: ['#2f6fc0', '#bcd8f0', '#fff4e0', 0.5], morning: ['#4a80c8', '#e8dcc8', '#fff0d8', 0.4], golden: ['#4a78b8', '#f0c890', '#ffd8a0', 0.5], city: ['#3f78c4', '#e8d8c0', '#fff0dc', 0.45],
  sunset: ['#3a4a88', '#f0a060', '#ffb080', 0.5], dusk: ['#1c2850', '#8a6a90', '#8070a0', 0.4], night: ['#060c20', '#1c2c50', '#303c60', 0.3], moonlit: ['#081430', '#2a4070', '#40507a', 0.35], city_night: ['#081028', '#28385e', '#38446a', 0.3],
  swamp: ['#5a7a70', '#c8c090', '#e0d8b0', 0.4], forest: ['#4a7a90', '#a8c8c0', '#e0f0f0', 0.4], beach: ['#1a60c8', '#a8d8f8', '#ffffff', 0.45], desert: ['#c86a30', '#ffc070', '#ffd0a0', 0.2],
  snow: ['#7a8aa8', '#c8d0e0', '#e0e4f0', 0.8], storm: ['#2a2c3a', '#55586a', '#40424e', 1], overcast: ['#8090a0', '#c0c8d0', '#d0d4dc', 0.9], rain: ['#50586a', '#80889a', '#707888', 1], lava: ['#2a2440', '#7a5068', '#5a4058', 0.6],
};
export async function sky(S, id = S.def.lighting, o = {}) {
  if (realGfx() && !o.force) return null;
  const noise = await tex('noise'), R = S.R;
  const U = { top: { value: C(0) }, hor: { value: C(0) }, cl: { value: C(0) }, cov: { value: 0.5 }, sun: { value: new THREE.Vector3(0.5, 0.5, 0.3).normalize() }, tN: { value: noise }, uT: shared.time, stars: { value: 0 }, sunC: { value: C('#fff0d0') } };
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: U,
    vertexShader: 'varying vec3 vD; void main(){vD=position; vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position=p.xyww;}',
    fragmentShader: `uniform vec3 top,hor,cl,sun,sunC; uniform float cov,uT,stars; uniform sampler2D tN; varying vec3 vD;
    float h21(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
    void main(){vec3 d=normalize(vD); float y=max(d.y,0.); vec3 c=mix(hor,top,pow(y,0.55)); float s=max(dot(d,sun),0.);
    c+=sunC*(pow(s,8.)*0.25+smoothstep(0.9993,0.9996,s)*3.)*(1.-stars*0.7);
    if(stars>0.){vec2 g=floor(d.xz/(d.y+0.3)*300.); c+=vec3(step(0.997,h21(g)))*stars*smoothstep(0.05,0.3,y);}
    vec2 uv=d.xz/(d.y+0.12)*0.35+uT*0.002; float n=texture2D(tN,uv).r*0.65+texture2D(tN,uv*3.1).g*0.35; float k=smoothstep(1.-cov*0.75,1.-cov*0.75+0.3,n)*smoothstep(0.0,0.15,d.y);
    c=mix(c,cl*(0.75+0.35*n)+sunC*pow(s,4.)*0.3,k*0.9); if(d.y<0.)c=hor; gl_FragColor=vec4(c,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }` });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1000, 32, 16), m); mesh.frustumCulled = false; mesh.renderOrder = -10; mesh.userData.own = true;
  let cur = null;
  const set = id => {
    cur = id; const k = o.preset || SKIES[id] || SKIES.day; U.top.value.set(k[0]); U.hor.value.set(k[1]); U.cl.value.set(k[2]); U.cov.value = k[3]; U.stars.value = /night|moon|dusk/.test(id) ? 1 : 0;
    if (R.scene.fog) { R.scene.fog.color.set(o.fog || k[1]); if (o.density !== undefined && 'density' in R.scene.fog) R.scene.fog.density = o.density; }
    if (o.sun && R.sun) { if (o.sun.color) R.sun.color.set(o.sun.color); if (o.sun.intensity !== undefined) R.sun.intensity = o.sun.intensity; }
  };
  if (S.def.env?.sun?.dir) U.sun.value.fromArray(S.def.env.sun.dir).normalize();
  set(id);
  mesh.onBeforeRender = (r, sc, cam) => { mesh.position.copy(cam.position); mesh.updateMatrixWorld(); };
  S.tick((dt, t, g) => { if (g.lighting !== cur) set(g.lighting); });
  S.onDispose(() => m.dispose());
  return S.add(mesh);
}

// A big storybook moon or sun disc.
export async function moon(S, pos, r = 40, o = {}) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  const gr = x.createRadialGradient(128, 128, 50, 128, 128, 128); gr.addColorStop(0, o.halo || 'rgba(180,200,255,0.5)'); gr.addColorStop(1, 'rgba(120,150,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 256, 256);
  x.fillStyle = o.color || '#e8eeff'; if (o.sun) { const d = x.createRadialGradient(128, 128, 10, 128, 128, 60); d.addColorStop(0, '#fffbe8'); d.addColorStop(0.75, o.color); d.addColorStop(1, '#ffb060'); x.fillStyle = d; } x.beginPath(); x.arc(128, 128, 60, 0, 7); x.fill();
  if (!o.sun) { let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647); x.save(); x.clip(); for (let i = 0; i < 26; i++) { x.fillStyle = `rgba(120,135,170,${0.1 + rnd() * 0.18})`; x.beginPath(); x.arc(70 + rnd() * 116, 70 + rnd() * 116, 4 + rnd() * 16, 0, 7); x.fill(); } x.restore(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, fog: false, depthWrite: false, transparent: true, color: new THREE.Color(1.3, 1.3, 1.3) }));
  sp.position.fromArray(pos); sp.scale.setScalar(r * 4.2); sp.renderOrder = -5; S.onDispose(() => { t.dispose(); sp.material.dispose(); });
  return S.add(sp);
}

// A soft band of distant treetops closing the horizon.
export function treeline(S, o = {}) {
  const { r = 120, h = 22, y = -2, center = [0, 0], color = '#3e5228', top = '#6a7a3a', seed = 2, a0 = 0, a1 = Math.PI * 2 } = o;
  const n = 360, P = [], Cc = [], I = [], c0 = C(color), c1 = C(top);
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n, x = Math.cos(a), z = Math.sin(a);
    const bump = Math.abs(Math.sin(a * 60 + seed)) * 0.12 + Math.abs(Math.sin(a * 23 + seed * 2)) * 0.15, hh = h * (0.6 + 0.6 * fbm(x * 4 + 9, z * 4 + 9, 3, seed) + bump) * (o.mask ? o.mask(a) : 1);
    const px = center[0] + x * r, pz = center[1] + z * r; P.push(px, y - 10, pz, px, y + hh * 0.6, pz, px + x * 4, y + hh, pz + z * 4);
    const m = c0.clone().lerp(c1, 0.5); Cc.push(c0.r * 0.6, c0.g * 0.6, c0.b * 0.6, m.r, m.g, m.b, c1.r, c1.g, c1.b);
    if (i < n) { const q = i * 3; I.push(q, q + 3, q + 1, q + 1, q + 3, q + 4, q + 1, q + 4, q + 2, q + 2, q + 4, q + 5); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(Cc, 3)); g.setIndex(I); g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide, emissive: C(color).multiplyScalar(o.glow ?? (realGfx() ? 0.1 : 0.35)) }); shade(m, { lite: true });
  const mesh = new THREE.Mesh(g, m); mesh.userData.own = true; S.onDispose(() => m.dispose()); return S.add(mesh);
}
