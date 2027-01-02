// Water: layered travelling waves, colour and clarity by depth, refraction, shore foam and reflections.
import * as THREE from './three.js';
import { Fn, float, vec2, vec3, vec4, texture, uniform, max, min, mix, dot, length, abs, pow, exp, sin, normalize, reflect, select, smoothstep,
  positionWorld, positionView, positionLocal, positionPrevious, positionGeometry, normalWorldGeometry, cameraPosition, cameraViewMatrix, cameraNear, cameraFar, screenUV,
  viewportSharedTexture, viewportDepthTexture, perspectiveDepthToViewZ } from '../vendor/three.tsl.js';
import { INV_PI, num, rgb, ggx, lum } from './common.js';
import { gNormal, gSpec, gAux, gOut } from './gbuffer.js';
import { SurfaceMaterial, bakedLight, sunVisibility, ripples, toView } from './materials.js';

const pick = (o, ...ks) => { for (const k of ks) if (o[k] !== undefined) return o[k]; };

// Reads the loosely specified `water` block of a set together with the material's own keys.
export function waterParams(d, w = {}) {
  const o = { ...w, ...Object.fromEntries(Object.entries(d).filter(([k]) => !['color', 'name', 'kind', 'rough', 'metal', 'avg'].includes(k))) };
  const base = rgb(pick(w, 'color', 'colour', 'tint'), (d.color || [0.1, 0.3, 0.35]).slice(0, 3));
  const grey = Math.abs(base[0] - base[2]) < 0.02 && base[0] > 0.6; // an unset default colour
  const b = grey ? [0.05, 0.16, 0.18] : base;
  const deep = rgb(pick(o, 'deep', 'deepColor', 'abyss'), b.map(v => v * 0.35));
  const shallow = rgb(pick(o, 'shallow', 'shallowColor'), b.map((v, i) => Math.min(1, v * [1.6, 2.2, 2.0][i] + 0.04)));
  let flow = pick(o, 'flow', 'scroll', 'dir', 'direction'); if (typeof flow === 'number') flow = [flow, 0]; if (flow && !Array.isArray(flow)) flow = [flow.x || 0, flow.y ?? flow.z ?? 0];
  return {
    deep, shallow, clarity: Math.max(0.05, num(pick(o, 'clarity', 'visibility', 'see'), 2.5)),
    waves: num(pick(o, 'waves', 'wave', 'amplitude', 'amp', 'choppy', 'strength'), 0.5), scale: Math.max(0.05, num(pick(o, 'waveScale', 'scale', 'wavelength'), 1)),
    foam: num(pick(o, 'foam', 'surf'), 0.5), flow: flow ? [+flow[0] || 0, +flow[1] || 0] : [0, 0], speed: num(o.speed, 1),
    swell: num(pick(o, 'swell', 'displace'), 0), rain: num(o.rain, 0), opacity: num(o.opacity, 1), refl: num(o.refl, 1), caustic: num(o.caustic, 0.5),
    rough: num(w.rough ?? (d.rough !== undefined && d.rough !== 0.7 && d.rough !== 1 ? d.rough : undefined), 0.06),
  };
}

export function waterSurface(d, maps, ctx) {
  const W = ctx.W, G = W.G, q = W.q, T = G.tex, mode = ctx.mode || 'pr', lite = q.level === 0;
  const p = waterParams(d, W.water || {});
  const v3 = a => uniform(new THREE.Vector3(...a));
  const deep = v3(p.deep), shallow = v3(p.shallow), flow = vec2(...p.flow);
  const see = !lite;
  const prog = { key: `${W.uid}:water${W.progs.size}`, F: { kind: 'water' }, gbuf: W.gbuf };
  W.progs.set(prog.key, prog);
  const swell = p.swell * (lite ? 0 : 1);
  if (swell > 0) prog.position = Fn(() => {
    const x = positionGeometry.x, z = positionGeometry.z, t = G.time.mul(p.speed), k = 1 / p.scale;
    const h = sin(x.mul(0.35 * k).add(z.mul(0.8 * k)).add(t.mul(1.3))).add(sin(x.mul(-0.6 * k).add(z.mul(0.5 * k)).add(t.mul(1.7))).mul(0.6)).add(sin(x.mul(1.3 * k).add(z.mul(1.1 * k)).sub(t.mul(2.3))).mul(0.25)).mul(swell * 0.5);
    positionPrevious.y.addAssign(h);
    return positionLocal.add(vec3(0, h, 0));
  })();

  prog.shade = () => {
      const P = positionWorld.toVar(), toEye = cameraPosition.sub(P), dist = max(length(toEye), 1e-4).toVar(), V = toEye.div(dist).toVar();
      const Ng = normalWorldGeometry, flat = abs(Ng.y).greaterThan(0.5);
      const N0 = select(dot(Ng, V).lessThan(0), Ng.negate(), Ng).toVar();
      const L = bakedLight(W, mode === 'inst' ? 'inst' : W.probes && mode !== 'vl' && mode !== 'lm' ? 'pr' : mode, P, vec3(0, 1, 0), N0, true);
      const t = G.time.mul(p.speed);

      if (lite) {
        const E = L.E.add(W.hasSun ? G.sunCol.mul(G.sunDir.y.max(0)).mul(L.sun) : vec3(0));
        const fr = pow(max(dot(N0, V), 0).oneMinus(), 5).mul(0.98).add(0.02);
        const c = mix(deep.mul(E).mul(INV_PI * 1.5), W.skyAvg, fr).toVar();
        if (G.fog.on) c.assign(G.fog.apply(c, P));
        gOut.assign(vec4(c, 1)); return;
      }

      // waves: three scales drifting across each other
      const xz = select(flat, P.xz, vec2(P.x.add(P.z), P.y)).toVar();
      const s = 1 / p.scale, drift = flow.mul(t).negate();
      const w1 = texture(T.waves, xz.add(drift).mul(0.045 * s).add(t.mul(vec2(0.011, 0.007)))).toVar();
      const r2 = vec2(xz.x.mul(0.8).sub(xz.y.mul(0.6)), xz.x.mul(0.6).add(xz.y.mul(0.8)));
      const w2 = texture(T.waves, r2.add(drift).mul(0.13 * s).add(t.mul(vec2(-0.017, 0.021)))).toVar();
      const near = dist.smoothstep(15, 90).oneMinus();
      const slope = w1.xy.sub(0.5).mul(1.0).add(w2.xy.sub(0.5).mul(0.8)).toVar();
      if (q.level >= 2) slope.addAssign(texture(T.waves, xz.add(drift.mul(1.3)).mul(0.41 * s).add(t.mul(vec2(0.03, -0.043)))).xy.sub(0.5).mul(near.mul(0.6)));
      const big = texture(T.noise, xz.mul(0.004 * s).add(t.mul(0.002))).r;
      slope.mulAssign(mix(float(1), float(0.35), dist.smoothstep(40, 500)).mul(big.mul(0.8).add(0.6)).mul(p.waves * 1.1));
      if (p.rain > 0) slope.addAssign(ripples(xz, G.time).mul(near.mul(0.5 * p.rain)));
      const N = normalize(select(flat, vec3(slope.x, 1, slope.y).mul(vec3(1, N0.y.sign(), 1)), N0.add(vec3(slope.x, slope.y, slope.x).mul(0.5)))).toVar();
      N.assign(normalize(N.add(V.mul(max(float(0.03).sub(dot(N, V)), 0)))));
      const nv = max(dot(N, V), 1e-3).toVar();
      const rough = mix(float(p.rough), float(Math.max(p.rough, 0.16)), dist.smoothstep(30, 400)).toVar();
      const F = pow(nv.oneMinus(), 5).mul(0.98).add(0.02).toVar();

      const vis = sunVisibility(W, 'pr', P, vec3(0, 1, 0), L.sun).toVar();
      const sunC = G.sunCol.mul(vis);
      const E = L.E.add(W.hasSun ? sunC.mul(G.sunDir.y.max(0)) : vec3(0)).toVar();

      // thickness of water along the view ray
      const thick = float(p.clarity * 4).toVar(), vert = float(p.clarity * 2).toVar();
      const behind = vec3(0).toVar();
      if (see) {
        const z0 = positionView.z.negate();
        const zAt = c => perspectiveDepthToViewZ(viewportDepthTexture(c).r, cameraNear, cameraFar).negate();
        const zb = zAt(screenUV).toVar(), k = dist.div(max(z0, 1e-3));
        thick.assign(max(zb.sub(z0), 0).mul(k));
        const off = cameraViewMatrix.mul(vec4(slope.x, 0, slope.y, 0)).xy.mul(vec2(0.12, -0.12)).mul(thick.div(dist.add(1)).min(0.5).mul(2)).mul(thick.min(1));
        const c2 = screenUV.add(off).clamp(0.001, 0.999).toVar(), z2 = zAt(c2).toVar();
        const ok = z2.greaterThan(z0);
        const cuv = select(ok, c2, screenUV);
        thick.assign(min(max(select(ok, z2, zb).sub(z0), 0).mul(k), 400));
        vert.assign(thick.mul(max(abs(V.y), 0.05)));
        behind.assign(viewportSharedTexture(cuv).rgb);
        if (p.caustic > 0 && W.hasSun) {
          const cp = P.sub(V.mul(thick)).xz.mul(0.35);
          const a = texture(T.detail, cp.add(t.mul(vec2(0.03, 0.02)))).level(1).g, b = texture(T.detail, cp.mul(1.3).sub(t.mul(vec2(0.025, 0.035)))).level(1).g;
          behind.mulAssign(min(a, b).smoothstep(0.35, 0.8).mul(vis).mul(p.caustic * 1.5).mul(exp(vert.mul(-0.4))).mul(vert.smoothstep(0, 0.3)).add(1));
        }
      }
      // absorption: red goes first
      const ext = vec3(1).sub(shallow.div(max(max(shallow.x, shallow.y), max(shallow.z, 1e-3))).mul(0.75)).mul(2.2 / p.clarity);
      const Tr = exp(ext.mul(thick).negate()).toVar();
      const bodyC = mix(shallow, deep, exp(vert.mul(-1.2 / p.clarity)).oneMinus());
      // light coming through the crests
      const crest = w1.z.sub(0.5).mul(2).max(0).mul(p.waves);
      const scatter = bodyC.mul(E).mul(INV_PI).mul(crest.mul(0.8).add(1)).add(W.hasSun ? shallow.mul(sunC).mul(pow(dot(V, G.sunDir.negate().add(N.mul(0.4)).normalize()).saturate(), 3)).mul(crest.add(0.2)).mul(0.08) : vec3(0));
      const under = (see ? behind.mul(Tr) : vec3(0)).add(scatter.mul(see ? Tr.oneMinus() : vec3(1)));

      // reflection
      const R0 = reflect(V.negate(), N), R = normalize(vec3(R0.x, select(flat, abs(R0.y).max(0.01), R0.y), R0.z)).toVar();
      let env = W.skyAvg;
      if (W.sky && W.outdoor) env = W.sky.radiance(R, false);
      else if (W.refl) { const LP = W.local ? W.local(P) : P; env = W.refl.sample(W.refl.pickNode(LP), LP, R, N0, rough).rad.mul(W.reflGain); }
      const refl = vec3(env).mul(p.refl).toVar();
      const spec = vec3(0).toVar();
      if (W.hasSun) spec.addAssign(min(ggx(N, V, G.sunDir, max(rough, 0.07), vec3(0.02)).mul(sunC), vec3(60)));
      const lit = vec3(0).toVar();
      G.lights.each(P, ({ L: l, col }) => { spec.addAssign(min(ggx(N, V, l, max(rough, 0.12), vec3(0.03)).mul(col), vec3(30))); lit.addAssign(col.mul(l.y.max(0))); });
      const col = mix(under.add(bodyC.mul(lit).mul(INV_PI * 0.5)), refl, F).add(spec).toVar();

      // foam along the shore and on steep crests
      const foamK = float(0).toVar();
      if (p.foam > 0) {
        const lace = texture(T.detail, xz.add(drift).mul(0.45 * Math.sqrt(s)).add(slope.mul(0.2))).g, lace2 = texture(T.detail, r2.mul(0.17 * Math.sqrt(s)).sub(t.mul(0.01))).g;
        const surge = sin(vert.mul(9).sub(t.mul(1.4)).add(big.mul(12))).mul(0.5).add(0.5);
        const shore = see ? vert.smoothstep(0.0, 0.5 * (0.5 + p.foam)).oneMinus() : float(0);
        const band = see ? vert.smoothstep(0.2, 1.6).oneMinus().mul(surge.smoothstep(0.6, 1)).mul(0.6) : float(0);
        const caps = w1.z.add(w2.z).mul(0.5).smoothstep(0.68, 0.85).mul(Math.max(0, p.waves - 0.5));
        const amt = max(max(shore, band), caps).mul(p.foam * 1.4);
        foamK.assign(smoothstep(0.0, 0.25, amt.sub(lace.mul(0.6).add(lace2.mul(0.4)).oneMinus().mul(0.9))).mul(dist.smoothstep(60, 200).oneMinus()));
        col.assign(mix(col, E.add(lit).mul(INV_PI * 0.8), foamK.mul(0.85)));
      }
      // soften the waterline
      if (see) col.assign(mix(viewportSharedTexture(screenUV).rgb, col, thick.smoothstep(0.0, 0.06)));
      const fogK = float(0).toVar();
      if (G.fog.on) { const f = G.fog.at(P).toVar(); fogK.assign(f.a); col.assign(mix(col, f.rgb, f.a)); }
      gOut.assign(vec4(col.clamp(0, 200), 1));
      if (W.gbuf) {
        gNormal.assign(toView(N)); gSpec.assign(vec4(vec3(F.mul(foamK.oneMinus()).mul(fogK.oneMinus()).mul(p.refl)), rough)); gAux.assign(vec4(0, lum(refl).mul(F).mul(foamK.oneMinus()).mul(fogK.oneMinus()), 0, 0));
      }
  };
  const m = new SurfaceMaterial(prog); m.name = d.name || 'water'; m.userData.desc = d;
  if (see) { m.backdropNode = vec3(0); m._late = true; W.lateSolid = true; } // queues it after the opaque scene, whose colour and depth it reads
  if (d.two) m.side = THREE.DoubleSide;
  return m;
}
