// Common runtime for finale sets built with tests/the-matrix/finale/art/arch.py.
// Node conventions: prop_<id> (extras swing/hinge/slide), show_<key> / hide_<key> follow per-beat state.
import * as THREE from '../../../vendor/three.module.min.js';
import { effects } from './fx.js';
import { beams } from './beams.js';
import { load, bare, bareEnv, light, lightPool, halos, fin, envMap } from './kit.js';
import { trimOf } from './operator.js';
const NONE = {};

const J = (v, d) => { if (v === undefined) return d; try { return typeof v === 'string' ? JSON.parse(v) : v; } catch { return d; } };

// Gradient sky with soft cloud, used when the renderer brings none of its own.
export function sky(o = {}) {
  const m = new THREE.ShaderMaterial({
    uniforms: { top: { value: new THREE.Color(o.top ?? 0x6a8494) }, hor: { value: new THREE.Color(o.hor ?? 0xc4ccc4) }, low: { value: new THREE.Color(o.low ?? 0x6a6c68) },
      sun: { value: new THREE.Vector3(...(o.sun || [0.4, 0.5, 0.3])).normalize() }, sunC: { value: new THREE.Color(o.sunC ?? 0xfff0d8) }, cloud: { value: o.cloud ?? 0.5 }, k: { value: o.k ?? 1 } },
    vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
    fragmentShader: `uniform vec3 top,hor,low,sun,sunC; uniform float cloud,k; varying vec3 vD;
      float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      float fb(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*n(p); p=p*2.03+7.1; a*=.5; } return s; }
      void main(){ vec3 d=normalize(vD); float y=d.y; vec3 c=mix(hor,top,pow(clamp(y,0.,1.),.55)); c=mix(c,low,smoothstep(0.,-.15,y));
        float s=max(dot(d,sun),0.); c+=sunC*(pow(s,8.)*.25+pow(s,400.)*2.);
        if(y>0.){ vec2 uv=d.xz/(y+.12)*1.6; float f=smoothstep(.45,.8,fb(uv))*cloud*smoothstep(0.,.2,y); c=mix(c,mix(hor,vec3(1.),.35)*(0.8+.4*s),f*.8); }
        gl_FragColor=vec4(c*k,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide, depthWrite: false, fog: false,
  });
  const s = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), m); s.frustumCulled = false; s.renderOrder = -10; s.userData.noAO = true; return s;
}

// o: { env, sky, lights(filter/map), pool, halo, glowK }
export async function stage(ctx, name, o = {}) {
  const { V, R, root, q } = ctx;
  const isBare = bare(R);
  const M = await load(R, name, o.load); root.add(M.root);
  const env = o.env ? bareEnv(ctx, o.env) : null;
  if (isBare && o.sky) root.add(sky(o.sky));
  if (isBare) root.traverse(n => { const m = n.material; if (m?.metalnessMap && /rust|plate|shutter|corr|fac/.test(m.name)) { m.envMap = envMap(R); m.envMapIntensity = 0.5; } });

  // lights
  let src = [...M.lights, ...(o.extra || [])].map(l => ({ ...l }));
  if (o.lights) src = src.map(o.lights).filter(Boolean);
  let pool = null; const fixed = [];
  if (src.length) {
    if (isBare) {
      const spots = src.filter(s => s.type === 'spot'), pts = src.filter(s => s.type !== 'spot');
      for (const s of spots) fixed.push({ l: light(ctx, s), s });
      if (pts.length) pool = lightPool(ctx, pts, o.pool ?? 7);
    } else {
      const cap = o.cap ?? 64;
      const keep = src.length > cap ? src.slice().sort((a, b) => (b.pri || 0) - (a.pri || 0) || b.intensity - a.intensity).slice(0, cap) : src;
      for (const s of keep) { const { tag, pri, halo, hy, ...d } = s; if (pri) d.priority = pri; const l = light(ctx, { type: 'point', ...d }); if (l) fixed.push({ l: l.light || l, s, base: (l.light || l).intensity }); }
    }
  }
  let halo = null;
  if (o.halo !== false && src.length) {
    const c = new THREE.Color();
    const list = src.filter(s => s.halo !== 0).map(s => { c.set(s.color); const k = (o.halo ?? 0.25) * (isBare ? 1 : 0.5); return [s.pos[0], s.pos[1] + (s.hy ?? 0.25), s.pos[2], s.halo || 2.2, [c.r * k, c.g * k, c.b * k]]; });
    if (list.length) { halo = halos(list, { kind: 'soft' }); root.add(halo); }
  }

  // toggles and props
  const toggles = [], props = {}, live = [];
  const nodes = []; M.root.traverse(n => { if (/^(prop|show|hide)_/.test(n.name) && !/^(prop|show|hide)_/.test(n.parent?.name || '')) nodes.push(n); });
  for (const n of nodes) {
    const [kind, ...rest] = n.name.split('_'), key = rest.join('_');
    if (kind !== 'prop') { toggles.push({ n, key, inv: kind === 'hide' }); n.visible = kind === 'hide'; continue; }
    const u = n.userData, g = new THREE.Group(); g.name = 'p:' + key;
    const piv = new THREE.Group(); g.add(piv); n.removeFromParent(); n.name = 'm:' + key; piv.add(n);
    if (u.swing) { const h = J(u.hinge, [0, 0, 0]); piv.position.fromArray(h); n.position.set(-h[0], -h[1], -h[2]); }
    g.userData.rig = { piv, swing: u.swing || 0, slide: J(u.slide, null), axis: u.axis || 'y' };
    root.add(g); props[key] = g;
  }
  const S = {
    ctx, M, env, isBare, src, pool, fixed, halo, props, toggles, live, t: 0, F: null, dim: 1,
    add(ob) { root.add(ob); if (ob.userData.update) live.push(ob); return ob; },
    glow(key, k) { const m = M.glow[key]; if (m) m.emissiveIntensity = (m.userData.k ?? 3) * k; },
    // scale lights carrying a tag (or all)
    dimLights(tag, k) { for (const s of src) if (!tag || s.tag === tag) s.k = k; S.dirty = true; },
    apply() {
      if (pool) pool.update(0);
      const D = S.cueDim;
      for (const f of fixed) if (f.l && 'intensity' in f.l) {
        const d = D == null ? 1 : typeof D === 'number' ? D : D[f.s.tag] ?? D['*'] ?? 1;
        f.l.intensity = (f.base ?? f.s.intensity) * (f.s.k ?? 1) * d;
      }
    },
    // per-shot values given as `state` to shot() or cover()
    cue: NONE, cueDim: null,
  };
  const fx = effects(ctx); S.fx = fx;
  S.beams = beams(ctx);
  S.view = (x = {}) => ({
    props, noPlaceholders: true, cache: true, S,
    resume(g) { S.F = undefined; S.dirty = true; x.resume?.(g); },
    onProp(pr, obj) {
      const r = obj.userData.rig;
      if (r) { if (r.swing) r.piv.rotation[r.axis] = r.swing * pr.state; if (r.slide) r.piv.position.set(r.slide[0] * pr.state, r.slide[1] * pr.state, r.slide[2] * pr.state); }
      x.onProp?.(pr, obj);
    },
    onBreak: x.onBreak, onRestore: x.onRestore, onFx: x.onFx, hooks: x.hooks || {}, prop: x.prop, held: x.held,
    update(dt, rdt, g) {
      S.t += dt; const F = fin(g);
      if (F !== S.F) { S.F = F; S.dirty = true; x.reset?.(F, g); }
      const X = trimOf(g), D = X?.dim ?? F.lampK ?? null;
      S.cue = X?.state || NONE;
      if (D !== S.cueDim) { S.cueDim = D; S.dirty = true; }
      for (const t of toggles) t.n.visible = !!(S.cue[t.key] ?? F[t.key]) !== t.inv;
      for (const ob of live) ob.userData.update(dt);
      x.update?.(dt, rdt, g, F);
      fx.update(dt, rdt, g, F);
      S.beams.update(rdt || dt);
      if (S.dirty) { S.dirty = false; S.apply(); } else pool?.update(dt);
      env?.update();
    },
    dispose() { fx.dispose(); S.beams.dispose(); x.dispose?.(); env?.dispose(); M.dispose(); },
  });
  return S;
}
