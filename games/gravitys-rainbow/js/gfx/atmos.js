// Height fog with sun inscatter, and the sky.
import { Fn, float, vec2, vec3, vec4, texture, mix, max, min, exp, pow, dot, abs, select, output, positionWorld, cameraPosition, normalWorldGeometry, atan, asin, smoothstep } from '../vendor/three.tsl.js';
import { U1, U3, U4, hg, rolloffNode } from './common.js';

export function createFog(G) {
  const F = {
    color: U3(), // in-scattered ambient
    k: U4(0, 0, 0, 1), // density, falloff per metre, base height, max opacity
    k2: U4(0, 0, 0.6, 0), // start distance, sun strength, anisotropy, sky amount
    sun: U3(), // colour of sun inscatter
    on: false,
  };
  // Optical depth along a ray of length d from height y0 rising by dy.
  F.depth = (y0, dy, d) => {
    const fall = F.k.y, h0 = y0.sub(F.k.z).max(-30), a = F.k.x.mul(exp(fall.mul(h0).negate()));
    const t = fall.mul(dy).clamp(-20, 40);
    const integ = select(abs(t).greaterThan(1e-3), exp(t.negate()).oneMinus().div(t), float(1).sub(t.mul(0.5)));
    return a.mul(integ).mul(d.sub(F.k2.x).max(0));
  };
  // The curve keeps close to the squared-exponential fog sets were first tuned against, with a little near haze.
  F.amount = x => { const tau = x.mul(x.mul(0.7).add(0.3)); return min(exp(tau.negate()).oneMinus(), F.k.w); };
  F.tint = V => {
    const c = dot(V, G.sunDir);
    return F.color.add(F.sun.mul(hg(c, F.k2.z).mul(F.k2.y)));
  };
  // -> vec4(inscatter, opacity) for a point P seen from the camera
  F.at = P => Fn(() => {
    const v = P.sub(cameraPosition), d = max(v.length(), 1e-4).toVar(), V = v.div(d).toVar();
    return vec4(F.tint(V), F.amount(F.depth(cameraPosition.y, v.y, d)));
  })();
  F.apply = (c, P = positionWorld) => { const f = F.at(P).toVar(); return mix(c, f.rgb, f.a); };
  F.node = Fn(b => {
    const m = b.material || {}, f = F.at(positionWorld).toVar();
    // glows fade into the haze instead of picking up its colour
    if (m.blending === 2) return vec4(output.rgb.mul(f.a.oneMinus()), output.a);
    if (m.blending === 4) return vec4(mix(output.rgb, vec3(1), f.a), output.a);
    return vec4(mix(output.rgb, f.rgb, f.a), output.a);
  })();
  return F;
}

// Sky dome. `img` is the equirect texture (or null for a gradient).
export function createSky(G, { img, top, horizon, bottom, gain = 1, sunDisc = 0, clouds = 0 }) {
  const S = { gain: U1(gain), tint: U3(1, 1, 1), top: U3(...(top || [0.2, 0.3, 0.5])), hor: U3(...(horizon || [0.6, 0.65, 0.7])), bot: U3(...(bottom || [0.2, 0.2, 0.2])), disc: U1(sunDisc), cloud: U1(clouds), cap: U1(6) };
  const F = G.fog;
  S.radiance = (D, raw = false) => Fn(() => {
    const c = vec3(0).toVar();
    if (img) {
      const u = atan(D.z, D.x).mul(0.5 / Math.PI).add(0.5), v = asin(D.y.clamp(-1, 1)).mul(1 / Math.PI).add(0.5);
      c.assign(texture(img, vec2(u, v)).level(0).rgb);
    } else {
      const up = D.y.max(0);
      c.assign(mix(S.hor, S.top, pow(up, 0.45)));
      c.assign(mix(c, S.bot, smoothstep(0, 0.25, D.y.negate())));
      if (clouds > 0 && G.tex) {
        const p = D.xz.div(up.add(0.08)).mul(0.12).add(G.time.mul(vec2(0.002, 0.001)));
        const n = texture(G.tex.noise, p).level(1).r.mul(0.65).add(texture(G.tex.noise, p.mul(3.1)).level(1).g.mul(0.35));
        const cl = smoothstep(S.cloud.oneMinus().mul(0.8).add(0.1), S.cloud.oneMinus().mul(0.8).add(0.45), n).mul(smoothstep(0.02, 0.25, up));
        c.assign(mix(c, S.hor.mul(1.15).add(G.sunCol.mul(0.04)), cl.mul(0.85)));
      }
    }
    c.mulAssign(S.gain.mul(S.tint));
    if (!raw) {
      // hold a glaring sky inside the range the exposure can show
      c.assign(rolloffNode(c, S.cap, 1.5));
      const sd = dot(D, G.sunDir).max(0);
      c.addAssign(G.sunCol.mul(S.disc).mul(smoothstep(0.99985, 0.99995, sd).mul(6).add(pow(sd, 900).mul(0.25)).add(pow(sd, 24).mul(0.012))));
    }
    if (F.on) {
      // haze gathers toward the horizon
      const d = float(600), f = F.amount(F.depth(cameraPosition.y, D.y.mul(d), d)).mul(F.k2.w).mul(D.y.max(0).smoothstep(0.0, 0.5).mul(0.6).oneMinus());
      c.assign(mix(c, F.tint(D), f));
    }
    return c;
  })();
  S.node = vec4(S.radiance(normalWorldGeometry), 1);
  S.dispose = () => S.node.dispose();
  return S;
}
