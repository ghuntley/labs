// The dunes on the moon of Vega.
import { THREE, ON, bank, seg, built, emitting, shown } from './stage.js';
import { sign, ink, text, ringc, disc, star } from './art.js';
import { dunes } from './sand.js';
import { flame, free, card } from './fx.js';
import { tier } from '../fleet/surf.js';
import { DUNES, TRAIL } from './data/desert.js';

const sigil = flip => ({ px: 192, draw(c, w, h) {
  c.translate(flip ? 0 : w, h / 2); c.scale(1.6, 1.6); const col = 'rgba(90,70,40,.85)';
  ringc(c, 0, 0, h * 0.28, col, 6); ringc(c, 0, 0, h * 0.22, col, 2); c.fillStyle = col; star(c, 0, 0, h * 0.2, 8, 0.5); c.fill(); disc(c, 0, 0, h * 0.07, '#b8ab98');
  text(c, 'Y', -h * 0.06, -h * 0.06, h * 0.12, h * 0.12, { f: 'serif', fill: col, size: 1.2 });
} });
export const art = {
  sigilL: sigil(true), sigilR: sigil(false),
  nosol: ink(['NO', 'SOLICITORS'], '#5a4630', { f: 'serif', px: 192, worn: true }),
  mat: ink(['WIPE YOUR', 'FEET'], '#5a4630', { f: 'serif', px: 192, worn: true }),
  lost: sign(['IF FOUND', 'RETURN TO ORBIT'], { bg: '#e8dcc0', fg: '#6a4028', px: 192, worn: true }),
};

// Sheets of blown sand drifting around the camera.
function spindrift(k) {
  const g = new THREE.Group(), list = [];
  for (let i = 0; i < 3; i++) {
    const geo = new THREE.PlaneGeometry(90, 90); geo.rotateX(-Math.PI / 2);
    const c = card(1, 1, `vec2 p = vP.xz + uA.zw; vec2 wd = normalize(vec2(.8, -.6)); vec2 q = vec2(dot(p, wd), dot(p, vec2(-wd.y, wd.x)));
      float n = fb(vec2(q.x * .06 - sTime * (.5 + uA.y * .2), q.y * .35 + uA.y * 7.));
      float e = smoothstep(.5, .15, length(vUv - .5)) * smoothstep(.02, .12, length(vUv - .5));
      o = vec4(uC, smoothstep(.45, .8, n) * e * uA.x);`, { geo, add: false, color: 0xd8b088, a: [k, i, 0, 0] });
    c.userData.h = 0.4 + i * 0.7; g.add(c); list.push(c);
  }
  g.userData.list = list; return g;
}

// direct, ambient, saturation and a tint on the light the sand returns
const MOODS = {
  day: [1.05, 0.9, 1.1, 1.02, 1, 0.96], harsh: [0.66, 0.75, 1.15, 1, 1, 0.94],
  night: [1.5, 1.0, 0.45, 1.2, 1.15, 0.62], camp: [0.9, 0.7, 0.5, 0.95, 1.15, 0.8],
};
const seg2 = (L, x, z) => { let best = 1e9; for (let i = 0; i < L.length - 1; i++) { const [ax, az] = L[i], dx = L[i + 1][0] - ax, dz = L[i + 1][1] - az, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t)); } return best; };
const ease = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
// Where feet have churned the sand.
function trod(x, z) {
  const d = k => Math.hypot(x - DUNES[k][0], z - DUNES[k][1]);
  return Math.max(ease(9, 3, d('camp')) * 0.9, ease(12, 5, d('landing')) * 0.9, ease(9, 3, d('temple')) * 0.9, ease(8, 3, d('lure')) * 0.75, ease(3, 0.8, seg2(TRAIL, x, z)) * 0.7, ease(30, 12, d('field')) * 0.65);
}

export default async (B, def) => {
  const [lx, lz] = DUNES.landing;
  const ground = await dunes(B, def.terrain, {
    cx: 0, cz: 30, inner: 125, innerZ: 130, size: 1600, n: 280, share: 0.6, spread: 2, a: 0xc8a484, b: 0xbc9878, key: 'vega', trod,
    uniforms: { uWreck: { value: 1 } }, head: 'uniform float uWreck;',
    extra: `{
      // the ploughed furrow behind the crash site
      vec2 q = tP.xz - vec2(${lx.toFixed(1)}, ${lz.toFixed(1)});
      float fur = smoothstep(-75., -40., q.x) * smoothstep(2., -6., q.x) * smoothstep(4., 1.5, abs(q.y) + (n2 - .5) * 2.) * uWreck;
      col = mix(col, col * vec3(.72, .68, .66), fur * .6);
      float ruts = smoothstep(.6, .1, abs(abs(q.y) - 1.1)) * fur; col *= 1. - ruts * .2; bump.z += sign(q.y) * (abs(q.y) - 1.1) * ruts * .8;
      trod = max(trod, fur);
      col *= 1. - smoothstep(1.4, .4, length(tP.xz)) * .3;
    }`,
  });
  return view(B, def, ground);
};

const view = (B, def, ground) => built('desert', { art, gain: 1.2, surf: { grime: 0.8, dust: 0.8, dustC: 0xb89a80, low: 0, dao: 0.5 }, decalAmb: 0.05, atlas: 1024, instShadow: true }, S => {
  const P = S.P, st = bank({ open: 1.2, found: 1.2, fire: 0.6, wind: 1 });
  for (const n of ['mound', 'drift']) if (P[n].userData.mesh) P[n].userData.mesh.material = ground.material;
  const axis = new THREE.Vector3(...S.meta.hatchAxis).normalize();
  const fl = [flame(0.7, 0.95, 1.8), flame(0.5, 0.7, 1.3)]; fl[1].position.set(0.12, 0.05, 0.1); fl[1].userData.u.uA.value.y = 4;
  fl.forEach(f => { f.position.y += 0.08; P.fire.add(f); S.own(free(f)); });
  const lamp = B.light(0, 0.9, 0.3, 0xffa060, 0, 9, true, { name: 'fire', haze: 0.15 });
  const sand = ground.userData.sand, U = sand.u;
  const T = tier(), drift = T.detail ? spindrift(0.2) : null;
  if (drift) { B.root.add(drift); drift.userData.list.forEach(c => S.own(free(c))); }
  const base = def.variant === 'harsh' ? 0.32 : def.variant === 'night' ? 0.08 : 0.16;
  return {
    reset() { st.reset(); sand.clear(); },
    dispose() { sand.dispose(); },
    update(dt, g) {
      const h = S.st(g, 'hatch'), fx = S.st(g, 'fx'), mine = shown(g, 'fire');
      st.step({ open: h.open, found: Math.max(h.found || 0, h.open ? 1 : 0), fire: mine ? (S.st(g, 'fire').on ?? 1) : 0, wind: fx.wind ?? 1 }, dt);
      P.hatchL.quaternion.setFromAxisAngle(axis, st.open * 1.9); P.hatchR.quaternion.setFromAxisAngle(axis, -st.open * 1.9);
      P.drift.visible = st.found < 0.98; P.drift.scale.y = Math.max(0.02, 1 - st.found); S.move('drift', 0, -st.found * 0.3);
      // a shot staged behind the door would sit inside the dune: fold it away while the lens is in there
      const cam = B.R.cam.position, dx = cam.x - DUNES.temple[0], dz = cam.z - (DUNES.temple[1] + 2.2);
      const inside = Math.abs(dx) < 9 && dz > -1.5 && dz < 14 && cam.y < 5;
      S.show('mound', !inside); S.show('body', !inside || Math.hypot(cam.x - DUNES.temple[0], cam.z - DUNES.temple[1]) > 20);
      if (inside) P.drift.visible = false;
      S.show('hatchL', st.found > 0.05 && !inside); S.show('hatchR', st.found > 0.05 && !inside);
      S.chan[3] = st.open; S.dim(l => l.ch === 3, st.open);
      S.show('fire', mine); S.chan[5] = st.fire;
      fl.forEach((f, i) => { f.visible = st.fire > 0.02; f.scale.setScalar(0.3 + 0.7 * st.fire); });
      const em = emitting(g, 'fire'), flick = ON.flicker ? 0.85 + 0.1 * Math.sin(S.t * 11) + 0.05 * Math.sin(S.t * 23) : 0.9;
      const night = (B.V.look?.stars || 0) > 1, harsh = B.V.look?.id === 'desertHarsh';
      // the renderer's night balance already holds lamps and fire glow back
      const trim = B.V.R?.trim || {};
      lamp.i = st.fire * (night ? 2.2 / Math.max(0.25, trim.k?.lampK ?? 1) : 4);
      sand.update(g);
      // by night the sand sinks back so that faces and firelight carry the frame
      const M = night ? (mine ? MOODS.camp : MOODS.night) : harsh ? MOODS.harsh : MOODS.day;
      U.uMood.value.set(M[0], M[1], M[2], U.uMood.value.w); U.uGrade.value.set(M[3], M[4], M[5]);
      if (night) U.uHaze.value.set(0.004, 0.01, 0.022, 0.5); else U.uHaze.value.w = 0;
      S.U.uDirK.value.x = night ? (mine ? 0.7 : 1) : 1; S.U.uShape.value.y = night ? (mine ? 0.6 : 0.9) : 1; S.U.uShape.value.z = night ? 0.5 : 1;
      if (st.fire > 0.02) U.uFire.value.set(0, 0.8, 0, st.fire * flick); else if (em) U.uFire.value.set(em.x, em.y + 0.7, em.z, (em.k ?? 1) * flick * (trim.fire !== undefined ? 0.25 : 0.7)); else U.uFire.value.w = 0;
      const wreck = (fx.wreck ?? 1) > 0; S.show('wreck', wreck); U.uWreck.value = wreck ? 1 : 0;
      U.uTK.value.w = st.wind;
      if (drift) {
        const c = B.R.cam.position, y = B.ground(c.x, c.z);
        for (const d of drift.userData.list) { d.position.set(c.x, y + d.userData.h, c.z); const u = d.userData.u; u.uA.value.x = base * st.wind * seg(40 - (c.y - y), 0, 30); u.uA.value.z = c.x; u.uA.value.w = c.z; u.uC.value.set(night ? 0x10141c : 0xc8aa90); }
      }
    },
  };
})(B, def);
