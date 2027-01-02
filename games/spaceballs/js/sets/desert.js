// The dunes on the moon of Vega.
import { THREE, ON, bank, seg, built, emitting, shown } from './stage.js';
import { sign, ink, text, ringc, disc, star } from './art.js';
import { terrain } from './terrain.js';
import { flame, free, card } from './fx.js';
import { tier } from '../fleet/surf.js';
import { DUNES } from './data/desert.js';

const sigil = flip => ({ px: 192, draw(c, w, h) {
  c.translate(flip ? 0 : w, h / 2); c.scale(1.6, 1.6); const col = 'rgba(90,70,40,.85)';
  ringc(c, 0, 0, h * 0.28, col, 6); ringc(c, 0, 0, h * 0.22, col, 2); c.fillStyle = col; star(c, 0, 0, h * 0.2, 8, 0.5); c.fill(); disc(c, 0, 0, h * 0.07, '#b8ab98');
  text(c, 'Y', -h * 0.06, -h * 0.06, h * 0.12, h * 0.12, { f: 'serif', fill: col, size: 1.2 });
} });
export const art = {
  sigilL: sigil(true), sigilR: sigil(false),
  nosol: ink(['NO', 'SOLICITORS'], '#5a4630', { f: 'serif', px: 192, worn: true }),
  mat: ink(['WIPE YOUR', 'FEET'], '#5a4630', { f: 'serif', px: 192, worn: true }),
  post1: ink('WATER: 900 MI', '#f0e0c0', { px: 256, worn: true }), post2: ink('MORE SAND', '#f0e0c0', { px: 256, worn: true }),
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

export default async (B, def) => {
  const [lx, lz] = DUNES.landing;
  const ground = await terrain(B, def.terrain, {
    kind: 'sand', cx: 0, cz: 30, inner: 125, innerZ: 130, size: 1800, n: 260, a: 0xc8a078, b: 0xba8e66, rock: 0x9a7454, key: 'vega',
    uniforms: { uWreck: { value: 1 } }, head: 'uniform float uWreck;',
    extra: `{
      // scorched furrow behind the crash site and trampled sand around the camp
      vec2 q = tP.xz - vec2(${lx.toFixed(1)}, ${lz.toFixed(1)});
      float fur = smoothstep(-75., -40., q.x) * smoothstep(2., -6., q.x) * smoothstep(3.2, 1., abs(q.y) + (n2 - .5) * 2.);
      col = mix(col, col * vec3(.55, .5, .48), fur * .6 * uWreck);
      float ruts = smoothstep(.5, .1, abs(abs(q.y) - 1.1)) * fur; col *= 1. - ruts * .25 * uWreck; bump *= 1. - fur;
      float camp = smoothstep(9., 3., length(tP.xz) + (n2 - .5) * 4.); bump *= 1. - camp * .7; col *= 1. - camp * .06;
      col *= 1. - smoothstep(1.6, .4, length(tP.xz)) * .35;
    }`,
  });
  return view(B, def, ground);
};

const view = (B, def, ground) => built('desert', { art, gain: 1.2, surf: { grime: 0.8, dust: 0.8, dustC: 0xc49a6c, low: 0, dao: 0.5 }, decalAmb: 0.05, atlas: 1024, instShadow: true }, S => {
  const P = S.P, st = bank({ open: 1.2, found: 1.2, fire: 0.6, wind: 1 });
  for (const n of ['mound', 'drift']) if (P[n].userData.mesh) P[n].userData.mesh.material = ground.material;
  const axis = new THREE.Vector3(...S.meta.hatchAxis).normalize();
  const fl = [flame(0.9, 1.3, 2.2), flame(0.6, 0.9, 1.6)]; fl[1].position.set(0.12, 0.05, 0.1); fl[1].userData.u.uA.value.y = 4;
  fl.forEach(f => { f.position.y += 0.08; P.fire.add(f); S.own(free(f)); });
  const lamp = B.light(0, 1.2, 0, 0xff8a3a, 0, 16, true);
  const T = tier(), drift = T.detail ? spindrift(0.2) : null;
  if (drift) { B.root.add(drift); drift.userData.list.forEach(c => S.own(free(c))); }
  const base = def.variant === 'harsh' ? 0.32 : def.variant === 'night' ? 0.08 : 0.16;
  return {
    reset() { st.reset(); },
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
      lamp.i = st.fire * 10;
      const U = ground.material.userData.u;
      if (st.fire > 0.02) U.uFire.value.set(0, 0.8, 0, st.fire * flick); else if (em) U.uFire.value.set(em.x, em.y + 0.7, em.z, (em.k ?? 1) * flick * 0.7); else U.uFire.value.w = 0;
      const wreck = (fx.wreck ?? 1) > 0; S.show('wreck', wreck); U.uWreck.value = wreck ? 1 : 0;
      U.uTK.value.w = st.wind;
      if (drift) {
        const c = B.R.cam.position, y = B.ground(c.x, c.z), night = (B.V.look?.stars || 0) > 1;
        for (const d of drift.userData.list) { d.position.set(c.x, y + d.userData.h, c.z); const u = d.userData.u; u.uA.value.x = base * st.wind * seg(40 - (c.y - y), 0, 30); u.uA.value.z = c.x; u.uA.value.w = c.z; u.uC.value.set(night ? 0x303848 : 0xd8b088); }
      }
    },
  };
})(B, def);
