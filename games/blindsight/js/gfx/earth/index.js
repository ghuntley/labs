// Places on Earth.
// Owned by `earth`. See tests/blindsight/CONTRACT.md. The sets are built by tests/blindsight/earth/build.py.
import * as THREE from '../three.js';
import { addSet } from '../core/hub.js';
import { loadSet } from '../core/set.js';
import { release } from '../assets.js';
import { family, EU, T } from './surface.js';
import { BUILT } from './built.js';
import { TUNE } from './tuning.js';

let live = null;
const KEEP = new Set(['screen', 'firefall', 'aura']);

// A painted outlook on a curved sheet beyond the windows.
async function vista(v, own) {
  const map = await T(v.map, true, false);
  const g = new THREE.PlaneGeometry(v.w, v.h, 32, 1), P = g.attributes.position;
  const span = v.curve || 1.2, R = v.w / span;
  for (let i = 0; i < P.count; i++) { const a = P.getX(i) / R; P.setXYZ(i, Math.sin(a) * R, P.getY(i), R - Math.cos(a) * R); }
  g.computeBoundingSphere();
  const m = new THREE.ShaderMaterial({
    uniforms: { tMap: { value: map }, uC: { value: new THREE.Color(...v.c).multiplyScalar(v.e * TUNE.vistaGain) }, uK: { value: v.k ?? 1 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    // bright points in the picture are lifted back into HDR so that they bloom
    fragmentShader: `uniform sampler2D tMap; uniform vec3 uC; uniform float uK; varying vec2 vUv;
      void main(){ vec3 c=texture2D(tMap,vUv).rgb; float l=max(c.r,max(c.g,c.b)); c*=1.+uK*2.5*smoothstep(.35,1.,l); gl_FragColor=vec4(c*uC,1.); }`,
  });
  const o = new THREE.Mesh(g, m); o.position.fromArray(v.p); o.rotation.y = v.ry; own.push(m);
  return o;
}

// Soft glows around lamps, drawn as one mesh of camera-facing quads.
function halos(list, own) {
  const n = list.length, P = new Float32Array(n * 12), C = new Float32Array(n * 16), Q = new Float32Array(n * 8), I = [];
  list.forEach((h, i) => {
    for (let k = 0; k < 4; k++) {
      P.set(h.p, i * 12 + k * 3); C.set([h.c[0] * h.i, h.c[1] * h.i, h.c[2] * h.i, h.r], i * 16 + k * 4); Q.set([k & 1 ? 1 : -1, k & 2 ? 1 : -1], i * 8 + k * 2);
    }
    I.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('hc', new THREE.BufferAttribute(C, 4)); g.setAttribute('q', new THREE.BufferAttribute(Q, 2)); g.setIndex(I);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uK: { value: TUNE.haloGain } },
    vertexShader: `attribute vec4 hc; attribute vec2 q; varying vec2 vQ; varying vec3 vC;
      void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); float d=-mv.z; mv.xyz-=normalize(mv.xyz)*min(hc.w*.5,d*.5); mv.xy+=q*hc.w; vQ=q; vC=hc.rgb*smoothstep(.3,1.5,d); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: 'uniform float uK; varying vec2 vQ; varying vec3 vC; void main(){ float r=length(vQ); float a=pow(max(1.-r,0.),3.)+.5*pow(max(1.-r*3.,0.),2.); gl_FragColor=vec4(vC*a*uK,1.); }' });
  own.push(m);
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 8; return o;
}

async function load(L, ctx) {
  const key = `${L.id}.${L.lookName}`, [file, variant] = BUILT[key];
  const h = await loadSet(`earth/${file}.bin`, { variant });
  const D = h.data, own = [], ticks = [];
  h.dressed = D.dressed; h.hooks = {}; h.extras = [...(D.extras || [])];
  h.fx = h.variant.fx || h.pk.fx || [];
  h.keep = { items: false, extras: e => KEEP.has(e.k) };
  for (const pc of h.pieces) {
    const mode = pc.desc?.mode;
    if (mode === 'glass') { pc.mesh.renderOrder = 5; }
    if (mode === 'decal') pc.mesh.renderOrder = 2;
    if (mode === 'add') pc.mesh.renderOrder = 7;
    if (mode === 'leaf' && pc.p.cast === false) pc.mesh.castShadow = false;
  }
  for (const o of await Promise.all((D.vistas || []).map(v => vista(v, own)))) h.root.add(o);
  const glows = (D.fx || []).filter(f => f.k === 'halo');
  if (glows.length) h.root.add(halos(glows, own));
  for (const [tag, g] of Object.entries(h.tagged)) if (tag.startsWith('sway')) {
    const ph = tag.length + tag.charCodeAt(tag.length - 1);
    ticks.push((dt, t) => { const a = TUNE.swayRad * (0.3 + 0.7 * (ctx.hub.comfort.motion ?? 1)), w = t * TUNE.swayHz * 6.283; g.rotation.set(Math.sin(w + ph) * a, Math.sin(w * 0.45 + ph) * 0.35, Math.cos(w * 0.8 + ph) * a); });
  }
  if (D.life) { const { life } = await import('./life.js'); const f = await life(h, L, ctx, own); if (f) ticks.push(f); }
  const activate = () => {
    live = h; const c = ctx.hub.comfort;
    EU.uE.value.set(TUNE.emitGain * (D.emit ?? 1), D.lampK ?? 1, D.day ?? 0, TUNE.winGain * (D.win ?? 1));
    EU.uAcc.value.fromArray(D.accent || [1, 1, 1]);
    EU.uFar.value.fromArray(D.far || [0, 0, 0, 0]);
    EU.uDayC.value.fromArray(D.dayC || [1, 1, 1]);
    EU.uM.value.set(0.3 + 0.7 * (c.motion ?? 1), c.flash ?? 1, 0, 0);
  };
  activate();
  h.built = S => {
    activate(); h.S = S;
    if (D.firefall && h.bake) {
      const base = h.bake.tint.clone(), warm = new THREE.Color(1.5, 1.05, 0.75);
      ticks.push(() => { const k = (S.hooks.firefall?.k || 0) * TUNE.firefallGain; EU.uM.value.z = k; h.bake.tint.copy(base).lerp(warm, k); h.bake.setGain(1 + k * 0.4); });
    }
  };
  h.update = (dt, t) => { for (const f of ticks) f(dt, t); };
  const free = h.dispose;
  h.dispose = () => {
    if (live === h) live = null;
    free(); own.forEach(m => m.dispose());
    for (const v of D.vistas || []) release(v.map);
  };
  return h;
}

export async function install(hub, reg) {
  reg.materials.earth = family;
  addSet('earth', L => !!BUILT[`${L.id}.${L.lookName}`], load);
  return { get set() { return live; }, tune: TUNE, sets: Object.keys(BUILT) };
}
