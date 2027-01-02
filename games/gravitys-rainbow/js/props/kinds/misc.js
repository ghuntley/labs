// Behaviour of the remaining props.
import * as THREE from '../../gfx/three.js';
import { vec3, sin, positionGeometry, positionLocal } from '../../vendor/three.tsl.js';
import { PT } from '../tuning.js';
import { clamp, damp, num, smooth, Spring, noise1 } from '../util.js';
import { glowSprite, dynLight, addFx, inst } from '../mat.js';

const motion = p => 0.3 + 0.7 * (p.engine.comfort?.motion ?? 1);
const flashK = p => p.engine.comfort?.flash ?? 1;

// ------------------------------------------------------------------ crab
const crab = {
  reach: 1.5, lodK: 2,
  init(p) {
    const B = p.parts, legs = [];
    for (const [s, nm] of [[1, 'L'], [-1, 'R']]) for (let i = 0; i < 4; i++) legs.push({ a: B[`leg${nm}${i}`], b: B[`leg${nm}${i}b`], s, i, ph: i * 1.7 + (s > 0 ? 0 : 2.1) });
    const sw = new Spring(PT.crabSwingHz, PT.crabSwingDamp), sw2 = new Spring(PT.crabSwingHz * 1.2, PT.crabSwingDamp), spin = new Spring(0.6, 0.2);
    const held = p.opts.held ?? true; let burst = 0, next = 0.5, act = 0.5; const v = new THREE.Vector3(), qi = new THREE.Quaternion();
    return {
      update(dt) {
        const t = p.t + p.seed;
        if ((next -= dt) < 0) { burst = burst > 0.5 ? 0.15 : 1; next = burst > 0.5 ? 0.8 + p.R() * 1.5 : 0.4 + p.R() * 1.2; }
        act = damp(act, Math.max(burst, clamp(p.speed * 0.5)), 6, dt);
        const f = t * PT.crabKickHz * (0.5 + act * 0.6) * 2;
        for (const l of legs) {
          const w = Math.sin(f + l.ph), amp = 0.12 + act * 0.3;
          l.a.rotation.set(0, Math.cos(f + l.ph) * amp * 0.7, l.s * (w * amp - (held ? 0.25 : 0)));
          l.b.rotation.z = l.s * (Math.sin(f + l.ph - 1) * amp - 0.2);
        }
        for (const [s, nm, o] of [[1, 'L', 0], [-1, 'R', 2]]) {
          const w = Math.sin(t * 3.1 + o), snap = Math.max(0, Math.sin(t * (5 + act * 6) + o));
          B['arm' + nm].rotation.set(-0.25 * act + w * 0.15, s * (0.25 + 0.25 * w * (0.4 + act)), 0);
          B['claw' + nm].rotation.y = -s * (0.2 + 0.3 * Math.sin(t * 2.3 + o));
          B['fing' + nm].rotation.z = -s * snap * 0.45;
        }
        if (held) {
          // dangles from the string, shell turned toward whoever holds it
          qi.copy(p.root.quaternion).invert(); v.copy(p.vel).applyQuaternion(qi);
          const sh = B.shell; sh.rotation.order = 'YXZ';
          sh.rotation.x = 0.95 + sw.step(clamp(v.z * 0.12, -0.6, 0.6), dt) * motion(p) + Math.sin(f * 0.5) * 0.04 * act;
          sh.rotation.z = sw2.step(clamp(-v.x * 0.12, -0.6, 0.6), dt) * motion(p);
          sh.rotation.y = spin.step(Math.sin(t * 0.7) * 0.5, dt) + noise1(t * 2, 3) * 0.15 * act;
        }
      },
    };
  },
};

// ------------------------------------------------------------------ cart
const cart = {
  lightY: 0.8, lodK: 2,
  init(p) {
    const B = p.parts; let roll = 0, speed = null, last = null; const lean = new Spring(3, 0.4);
    const lamp = B.lamp ? addFx(p, glowSprite(0xffb060, 0.7, 0.5), B.lamp) : null;
    const L = dynLight(p, 0xffb060, 16);
    return {
      set(k, v) { if (k === 'speed') speed = num(v); },
      update(dt) {
        // the ride scrolls the tunnel past a cart that stays put
        const set = p.engine.set; let v = speed ?? p.speed;
        if (speed == null && set?.scroll) { v = p.v ?? PT.cartIdleMps; const z = set.scrolled ?? set.root?.position.z ?? 0; if (last != null && dt > 0) { let d = z - last; if (d < -1) d += set.layout?.ride?.tile || 60; if (d >= 0 && d < 5) v = d / dt; } if (dt > 0) last = z; }
        p.v = damp(p.v ?? v, v, 5, dt); roll += p.v * dt / (p.man.wheelR || 0.2);
        for (let i = 0; i < 4; i++) if (B['wheel' + i]) B['wheel' + i].rotation.x = roll;
        const k = clamp(p.v / 20) * motion(p), t = p.t * PT.cartRattleHz;
        B.root.position.y = (Math.abs(noise1(t, 1)) * PT.cartRattleM + (Math.sin(roll * 0.05) > 0.97 ? 0.006 : 0)) * k;
        B.root.rotation.z = lean.step(clamp(p.vel.x * PT.cartLeanK, -0.06, 0.06), dt) * motion(p) + noise1(t * 0.7, 2) * 0.004 * k;
        B.root.rotation.x = noise1(t * 0.5, 3) * 0.003 * k;
        if (B.lever) B.lever.rotation.x = noise1(t, 4) * 0.02 * k;
        const g = 0.9 + 0.1 * noise1(p.t * 7, 5); p.u.glow = g; lamp?.set(0.45 * g); if (B.lamp) L.set(25 * g, B.lamp);
      },
      dispose() { L.stop(); },
    };
  },
};

// ------------------------------------------------------------------ inspector
const inspector = {
  lightY: 0, lodK: 4, jump: 3,
  scale: (engine, o) => (o.scale == null && engine.set?.id === 'grid' ? (engine.set.meta?.extra?.bulbScale || PT.bulbGridScale) : 1),
  init(p) {
    const B = p.parts, needle = new Spring(PT.inspNeedleHz, 0.25), tilt = new Spring(2.5, 0.4); let hunt = 0, jaw = 0, spinV = 2;
    const eye = addFx(p, glowSprite(0xff3018, 0.7, 0.3), B.eye), beacon = addFx(p, glowSprite(0xff2010, 0.8, 0.5), B.beacon);
    const L = dynLight(p, 0xff2a14, 6 * p.scale);
    const jaws = [0, 1, 2].map(i => { const b = B['jaw' + i], a = i * Math.PI * 2 / 3; return { b, ax: new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)) }; });
    return {
      set(k, v) { if (k === 'alert' || k === 'on') hunt = clamp(num(v)); },
      update(dt) {
        const t = p.t, sp = p.speed / p.scale; p.h = damp(p.h || 0, Math.max(hunt, sp > 1 ? 1 : 0), sp > 1 ? 10 : 1.5, dt);
        const h = p.h;
        B.needle.rotation.z = -needle.step(0.6 + h * 1.3 + noise1(t * 6, 1) * 0.25 + Math.sin(t * 40) * 0.02, dt);
        spinV = damp(spinV, 1.5 + h * PT.inspSpinRadS, 4, dt); B.chuck.rotation.y += spinV * dt;
        jaw = damp(jaw, 0.5 + 0.5 * Math.sin(t * (3 + h * 6)), PT.inspJawK, dt);
        for (const j of jaws) j.b.quaternion.setFromAxisAngle(j.ax, -(0.1 + jaw * 0.45));
        const blink = 0.5 + 0.5 * Math.sin(t * PT.inspBlinkHz * 6.283 * (1 + h * 0.8)), b = 0.4 + 0.6 * blink * (0.3 + 0.7 * flashK(p));
        p.u.glow = 0.7 + 0.5 * b + h * 0.5; eye.set(0.18 + h * 0.3); beacon.set(b * 0.8); L.set((2 + 4 * b) * p.scale, B.eye);
        B.root.position.y = Math.sin(t * 2.2) * 0.02 * motion(p);
        B.root.rotation.x = tilt.step(h * 0.18, dt) + 0.05;
        B.root.rotation.z = Math.sin(t * 31) * 0.008 * (0.5 + h) * motion(p);
      },
      dispose() { L.stop(); },
    };
  },
};

// ------------------------------------------------------------------ node
const node = {
  reach: 1.6, lightY: 0.6,
  init(p) {
    const B = p.parts; let on = 0, target = 0, rise = 0, first = true; const mast = new Spring(1.6, 0.45), pop = new Spring(4, 0.3);
    p.body.updateMatrixWorld(true); B.mast.attach(B.tip);
    const tip = addFx(p, glowSprite(0xffa040, 0.7, 0), B.tip), valves = addFx(p, glowSprite(0xff8030, 0.6, 0)); valves.position.set(0, 0.68, -0.05);
    const L = dynLight(p, 0xffa040, 6);
    return {
      set(k, v) { if (k === 'on') { const n = clamp(num(v)); if (n >= 1 && target < 1 && !first) pop.kick(1.2); target = n; } },
      update(dt) {
        const t = p.t + p.seed * 3.1, live = target >= 0.99 ? 1 : 0;
        if (first) { on = target; rise = live; mast.reset(live); first = false; }
        on = damp(on, target, PT.nodeOnK, dt); rise = clamp(rise + (live ? 1 : -1) * dt / PT.nodeMastS);
        const r = mast.step(smooth(rise), dt);
        B.mast.position.y = B.mast.userData.rest.y - (1 - r) * 0.2;
        const warm = on * on, pulse = 0.75 + 0.25 * Math.sin(t * PT.nodePulseHz * 6.283);
        const sput = target > 0 && !live ? 0.6 + 0.4 * noise1(t * 12, 2) * flashK(p) : 1;
        p.u.glow = 0.04 + warm * (live ? pulse : sput);
        tip.set(live ? warm * pulse * 0.9 : warm * 0.3 * sput); valves.set(warm * 0.35 * sput); L.set(warm * 5 * pulse, B.tip);
        B.tune.rotation.y = -2 + on * 3.2 + (live ? Math.sin(t * 0.8) * 0.05 : noise1(t * 3, 4) * 0.6 * (target > 0 ? 1 : 0));
        B.key.rotation.x = (live || target > 0) && noise1(t * 9, 6) > 0.1 ? 0.12 : 0;
        const s = pop.step(0, dt) * 0.05 * motion(p); B.root.scale.set(1 + s, 1 - s, 1 + s);
      },
      dispose() { L.stop(); },
    };
  },
};

// ------------------------------------------------------------------ socket
const socket = {
  lightY: 0,
  init(p) { let on = 0, k = 0; p.u.glow = 0; return { set(key, v) { if (key === 'on' || key === 'glow' || key === 'lit') on = clamp(num(v === true ? 1 : v)); }, update(dt) { k = damp(k, on, 6, dt); p.u.glow = k; } }; },
};

// ------------------------------------------------------------------ obstacles carry a lamp so they read down a dark tunnel
const lamped = (color, size) => ({
  lodK: 1.5, jump: 20,
  init(p) {
    const ls = Object.keys(p.man.marks || {}).filter(k => k.startsWith('lamp')).map(k => addFx(p, glowSprite(color, size, 0.6), p.parts[k]));
    return { update() { const g = 0.8 + 0.2 * Math.sin(p.t * 5 + p.seed) * flashK(p); p.u.glow = g; for (const l of ls) l.set(0.55 * g); } };
  },
});

// ------------------------------------------------------------------ small moving things
const pie = {
  lodK: 3, jump: 5,
  init(p) {
    const w = new Spring(PT.pieWobbleHz * 0.5, 0.2).kick(3);
    return { update(dt) { const s = w.step(Math.sin(p.t * 20) * 0.03, dt); p.body.scale.set(p.scale * (1 + s), p.scale * (1 - s * 1.5), p.scale * (1 + s)); p.body.rotation.y += dt * 5; } };
  },
};
const splat = {
  init(p) {
    return { update() { const k = clamp(p.t / PT.splatGrowS), e = 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2; p.body.scale.set(p.scale * (0.3 + 0.7 * e), p.scale * (1.8 - 0.8 * k), p.scale * (0.3 + 0.7 * e)); } };
  },
};
const paper = {
  lodK: 3, jump: 20,
  mat: {
    body(s) {
      const t = inst('t'), ph = inst('ph'), P = positionGeometry;
      const w = sin(t.mul(PT.paperFlutterHz * 6.283).add(ph).add(P.y.mul(14)).add(P.x.mul(6))).mul(PT.paperFlutterM).mul(P.y.abs().mul(5).add(0.3));
      s.m.positionNode = positionLocal.add(vec3(0, 0, w));
      s.emit = s.col.mul(0.22);   // stays findable in a dark tunnel
    },
  },
  init(p) { p.u.ph = p.R() * 6.28; p.u.t = 0; return { update() { p.u.t = p.t; p.body.position.y = Math.sin(p.t * 2 + p.u.ph) * 0.05; p.body.rotation.z = Math.sin(p.t * 1.7 + p.u.ph) * 0.2; p.body.rotation.x = -0.25 + Math.sin(p.t * 2.3) * 0.1; } }; },
};
const projector = {
  init(p) {
    let run = 1; const B = p.parts, g = addFx(p, glowSprite(0xfff0d8, 0.5, 0.5), B.lens);
    return { set(k, v) { if (k === 'on') run = clamp(num(v)); }, play(c) { run = c === 'stop' || c === 'off' ? 0 : 1; },
      update(dt) { for (const r of ['reel0', 'reel1', 'knob']) if (B[r]) B[r].rotation.x += dt * PT.projectorRadS * (r === 'knob' ? 2 : 0.4) * run; const f = run * (0.85 + 0.15 * noise1(p.t * 24, 1) * flashK(p)); p.u.glow = f; g.set(f * 0.5); } };
  },
};
const phone = {
  init(p) {
    let ring = 0; const h = p.parts.handset;
    return { set(k, v) { if (k === 'ring') ring = clamp(num(v)); }, play(c) { ring = c === 'ring' ? 1 : 0; },
      update() { const on = ring * ((p.t % 3) < 0.4 || ((p.t % 3) > 0.6 && (p.t % 3) < 1.0) ? 1 : 0), s = Math.sin(p.t * PT.ringHz * 6.283) * on; h.position.y = h.userData.rest.y + Math.abs(s) * 0.004; h.rotation.z = s * 0.03; } };
  },
};
const debris = { jump: 10, init(p) { p.body.rotation.set(p.R() * 6, p.R() * 6, p.R() * 6); return { update(dt) { if (p.speed > 1) { p.body.rotation.z += dt * 2.3; p.body.rotation.y += dt * 1.1; } } }; } };
const rocket = { lodK: 4, mat: { body(s) { s.m.userData.noShadow = true; } } };

export const MISC = { crab, cart, inspector, node, socket, buffer: lamped(0xff3018, 1.6), beam: lamped(0xffa040, 1.8), crates: { lodK: 1.5, jump: 20 }, pie, splat, paper, projector, phone, debris, rocket };
