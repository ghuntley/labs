// Byron the bulb: character through filament heat, flicker and the spring of his body.
import * as THREE from '../../gfx/three.js';
import { uniform, vec3, vec4, float, mix, smoothstep, uv, sin, fract, positionGeometry, varying, length, abs, dot, normalView, positionViewDirection, pow } from '../../vendor/three.tsl.js';
import { PT } from '../tuning.js';
import { clamp, damp, num, Spring, noise1 } from '../util.js';
import { glowSprite, dynLight, addFx } from '../mat.js';

// Approximate colour of a tungsten filament from dull red to warm white.
const heat = k => mix(mix(vec3(0.5, 0.04, 0.0), vec3(1.0, 0.36, 0.06), smoothstep(0.0, 0.5, k)), vec3(1.0, 0.72, 0.38), smoothstep(0.45, 1.1, k));

export default {
  own: true, lightY: 0, lodK: 4, jump: 3,
  scale: (engine, o) => (o.scale == null && engine.set?.id === 'grid' ? (engine.set.meta?.extra?.bulbScale || PT.bulbGridScale) : 1),
  pre(p) { p.U = { k: uniform(0), talk: uniform(0), time: uniform(0) }; },
  make: {
    fil({ own }) {
      const U = own.U, m = new THREE.MeshBasicNodeMaterial(); m.userData.noShadow = true;
      const u = uv().x, seg = abs(fract(u.mul(8)).sub(0.5)).mul(2);           // cooler at the supports
      const coil = sin(u.mul(900)).mul(0.5).add(0.5);
      const run = sin(u.mul(12).sub(U.time.mul(14))).mul(0.5).add(0.5).mul(U.talk);
      const k = U.k.mul(float(1).sub(seg.mul(seg).mul(0.35))).add(run.mul(0.25));
      m.colorNode = vec4(vec3(0.03, 0.028, 0.026).add(heat(k).mul(k.mul(k)).mul(PT.bulbGlow).mul(coil.mul(0.3).add(0.85))), 1);
      return m;
    },
  },
  mat: {
    body(s, { own }) { // the cap and wires catch the filament's light
      const P = varying(positionGeometry), near = float(1).sub(smoothstep(0.05, 0.4, length(P.sub(vec3(0, 0.09, 0)))));
      s.emit = heat(own.U.k).mul(s.col).mul(near.mul(near)).mul(own.U.k).mul(2.5);
    },
    glass(s, { own }) {
      const U = own.U, P = varying(positionGeometry), facing = abs(dot(normalView, positionViewDirection));
      const d = length(P.sub(vec3(0, 0.09, 0)));
      const inner = pow(facing, 2.5).mul(float(1).sub(smoothstep(0.1, 0.3, d)));
      const soot = smoothstep(0.17, 0.25, P.y).mul(0.25);                     // an old lamp darkens at the crown
      s.alpha = mix(float(0.06), float(0.6), s.f).add(soot).add(inner.mul(U.k).mul(0.25)).clamp(0, 1);
      s.col = vec3(0.01);
      s.emit = heat(U.k).mul(U.k.mul(U.k)).mul(inner.mul(0.7).add(s.f.mul(0.9)).add(0.05));
      s.m.side = THREE.FrontSide; s.m.userData.order = 3;
    },
    stem(s, { own }) {
      const U = own.U; s.alpha = mix(float(0.08), float(0.5), s.f); s.col = vec3(0.02);
      s.emit = heat(U.k).mul(U.k).mul(s.f.mul(1.5).add(0.15));
    },
  },
  init(p) {
    const U = p.U, lamp = p.parts.lamp, core = p.parts.core;
    p.body.updateMatrixWorld(true); lamp.attach(core);
    for (const m of p.meshes) if (m.name === 'glass') m.renderOrder = 3; else if (m.name === 'stem') m.renderOrder = 2;
    let glow = 1, k = p.opts.glow ?? 0, talk = 0, talkT = 0, env = 0, flick = 0, nextF = 1 + p.R() * 2, dip = 0;
    if (p.opts.glow != null) glow = p.opts.glow;
    const halo = addFx(p, glowSprite(0xffa850, 0.9, 0), core), wide = addFx(p, glowSprite(0xff9030, 2.6, 0), core);
    const L = dynLight(p, 0xffa850, 8 * p.scale);
    const sq = new Spring(PT.bulbSpringHz, PT.bulbSpringDamp), lx = new Spring(2.2, 0.35), lz = new Spring(2.2, 0.35);
    const col = new THREE.Color(); let wasMoving = false;
    return {
      set(key, v) { if (key === 'glow') glow = clamp(num(v)); else if (key === 'talk') talkT = clamp(num(v)); },
      play(c) { if (c === 'off') glow = 0; else if (c === 'on' || c === 'idle') glow = 1; else if (c === 'flicker') flick = 1; },
      update(dt) {
        const t = p.t, cf = p.engine.comfort?.flash ?? 1, mo = 0.3 + 0.7 * (p.engine.comfort?.motion ?? 1);
        talk = damp(talk, talkT, talkT > talk ? PT.bulbTalkK : PT.bulbTalkK * 0.5, dt); env = damp(env, talkT > 0.01 ? 1 : 0, 6, dt);
        // an occasional nervous flutter, never faster than three dips a second
        if ((nextF -= dt) < 0) { flick = 0.5 + p.R() * 0.5; nextF = (0.6 + p.R() * 2.5) / PT.bulbFlickerPerS; }
        flick = Math.max(0, flick - dt * 1.6);
        const gate = Math.sin(t * 2.8 * 6.283) > 0.2 ? 1 : 0; dip = damp(dip, gate * Math.min(1, flick * 2), 30, dt);
        const hum = 1 + noise1(t * 9, 1) * 0.03;
        const want = glow * hum * (1 - dip * PT.bulbFlickerDepth * cf) * (1 - env * 0.35 + talk * 0.6 * (0.5 + 0.5 * cf));
        k = damp(k, want, want > k ? PT.bulbWarmK * (1 + env * 2) : PT.bulbWarmK * 0.7 * (1 + env * 2), dt);
        U.k.value = k; U.talk.value = env; U.time.value = t;
        col.setRGB(1, 0.35 + 0.3 * clamp(k), 0.08 + 0.2 * clamp(k));
        halo.set(k * k * 0.3, col); wide.set(k * k * 0.06, col); L.set(k * PT.bulbLight * p.scale, core);
        // body language
        const sp = p.speed / p.scale, moving = sp > 1.5;
        if (wasMoving && !moving) sq.kick(-2.2); if (!wasMoving && moving) sq.kick(1.5); wasMoving = moving;
        const s = sq.step(talk * PT.bulbTalkStretch + clamp(sp * 0.004, 0, 0.08), dt) * mo;
        lamp.scale.set(1 - s * 0.5, 1 + s, 1 - s * 0.5);
        const idle = Math.sin(t * PT.bulbBobHz * 6.283);
        lamp.position.y = lamp.userData.rest.y + (idle * PT.bulbBobM + talk * 0.01) * mo;
        lamp.rotation.z = (lz.step(clamp(p.vel.x / p.scale * PT.bulbLeanK, -0.5, 0.5), dt) + Math.sin(t * 1.3) * 0.03 + noise1(t * 3, 5) * 0.12 * env) * mo;
        lamp.rotation.x = (lx.step(clamp(-p.vel.z / p.scale * PT.bulbLeanK, -0.5, 0.5), dt) + talk * 0.1 - env * 0.04) * mo;
        lamp.rotation.y = Math.sin(t * 0.5) * 0.4 + noise1(t * 1.5, 7) * 0.5 * env;
      },
      dispose() { L.stop(); },
    };
  },
};
