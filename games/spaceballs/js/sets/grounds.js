// The temple grounds and castle of Druidia.
import { bank, built } from './stage.js';
import { ink, text, fill, ringc, crown, scuff } from './art.js';
import { THREE } from './stage.js';
import { card, drift } from './fx.js';
import { addFx } from './common.js';
import { tier } from '../fleet/surf.js';
import { LAND, hills } from './data/grounds.js';

export const art = {
  board: ink(['GRAND INTERSTELLAR TEMPLE', 'OF THE DRUIDS (SLIGHTLY REFORMED)'], '#d8b868', { f: 'serif', px: 768 }),
  launch: ink('THIS WAY UP', '#e8e8e0', { f: 'wide', px: 512, worn: true }),
  rampl: ink('ROYAL GETAWAY RAMP · STAND CLEAR', '#2a2c30', { f: 'wide', px: 768 }),
  padl: { px: 512, draw(c, w, h) { c.globalAlpha = 0.8; ringc(c, w / 2, h / 2, w * 0.46, '#f0ece0', w * 0.02); ringc(c, w / 2, h / 2, w * 0.4, '#d8b050', w * 0.01); crown(c, w / 2, h * 0.45, w * 0.2, '#f0ece0'); text(c, 'ROYAL PARKING', w * 0.25, h * 0.66, w * 0.5, h * 0.08, { f: 'wide', fill: '#f0ece0', size: 1 }); scuff(c, w, h, 120, 4, 0.6); } },
};

function board(c, w, h, mode) {
  fill(c, w, h, '#17191d');
  c.fillStyle = 'rgba(255,255,255,.035)'; for (let y = 0; y < h; y += h / 40) c.fillRect(0, y, w, h / 80);
  const tag = (s, x, y, tw, rot = 0) => { c.save(); c.translate(x, y); c.rotate(rot); c.fillStyle = '#c8a860'; c.fillRect(-tw / 2 - 4, -h * 0.055 - 4, tw + 8, h * 0.11 + 8); c.fillStyle = '#d8dce0'; c.fillRect(-tw / 2, -h * 0.055, tw, h * 0.11); text(c, s, -tw / 2 + 8, -h * 0.045, tw - 16, h * 0.09, { f: 'serif', fill: '#1a1a1a', size: 1 }); c.restore(); };
  const gold = '#d8b868';
  if (mode === 'palace') {
    tag('NOTICE', w / 2, h * 0.16, w * 0.24);
    text(c, ['THE ROYAL WEDDING', 'IS POSTPONED', 'PENDING A PRINCESS'], w * 0.1, h * 0.3, w * 0.8, h * 0.4, { f: 'serif', fill: gold, size: 0.85, lead: 1.4 });
    text(c, 'Bingo continues as scheduled', w * 0.2, h * 0.8, w * 0.6, h * 0.08, { f: 'serif', fill: '#a89878', size: 1 });
    return;
  }
  tag('TODAY', w / 2, h * 0.13, w * 0.2);
  text(c, ['THE ROYAL WEDDING OF', 'PRINCESS VESPA', '& PRINCE VALIUM'], w * 0.04, h * 0.23, w * 0.92, h * 0.42, { f: 'serif', fill: '#e8c878', size: 1, lead: 1.35, weight: 'bold' });
  if (mode === 'again') { tag('TAKE TWO', w / 2, h * 0.72, w * 0.3); text(c, 'Same guests. Same cake. Shorter vows.', w * 0.15, h * 0.84, w * 0.7, h * 0.08, { f: 'serif', fill: '#a89878', size: 1 }); }
  else tag('BINGO TOMORROW NIGHT', w * 0.56, h * 0.8, w * 0.5, -0.1);
}

// All fountain jets in one mesh.
function fountains(jets) {
  const P = [], UV = [], I = []; let o = 0;
  jets.forEach(([x, y, z, h], j) => {
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI / 4 + j, dx = Math.cos(a), dz = Math.sin(a), w0 = 0.12 + h * 0.02, w1 = 0.5 + h * 0.16;
      for (let i = 0; i <= 6; i++) { const t = i / 6, w = w0 + (w1 - w0) * t * t; P.push(x - dx * w, y + h * t, z - dz * w, x + dx * w, y + h * t, z + dz * w); UV.push(0, t + j * 3, 1, t + j * 3); }
      for (let i = 0; i < 6; i++) { const b = o + i * 2; I.push(b, b + 1, b + 3, b, b + 3, b + 2); }
      o += 14;
    }
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I); g.computeVertexNormals();
  return card(1, 1, `float j = floor(vUv.y / 3. + .001); float t = vUv.y - j * 3.; float x = abs(vUv.x - .5) * 2.;
    float n = fb(vec2(vUv.x * 5. + j * 7., t * 6. - sTime * 3.5)); float n2 = vn(vec2(vUv.x * 18. + j, t * 14. - sTime * 6.));
    float core = smoothstep(1., .1, x + (n - .5) * .8);
    float a = core * (.55 + .6 * n) * (.7 + .5 * n2) * 1.2 * smoothstep(1., .7, t + (n - .5) * .3) * step(t, uA.x);
    o = vec4(uC * (.85 + .3 * n2), clamp(a, 0., .9));`, { geo: g, add: false, color: 0xe8f0f4 });
}

const paved = (x, z) => {
  if (Math.abs(x) < 4.2 || Math.abs(z) < 2.2 || (z > LAND.front - 9 && Math.abs(x) < 25) || (x > 3 && x < 17 && z > -17 && z < 0)) return true;
  if (Math.hypot(x - LAND.pad[0], z - LAND.pad[1]) < LAND.pad[2] + 1.5 || (Math.abs(z - LAND.pad[1]) < 2.2 && x < 0 && x > LAND.pad[0])) return true;
  return LAND.pools.some(([px, pz, w, d]) => Math.abs(x - px) < w / 2 + 2.8 && Math.abs(z - pz) < d / 2 + 2.8);
};

export default async (B, def) => {
  const ground = B.terrain({ height: hills, cx: 0, cz: 20, inner: 160, size: 3600, n: 220, a: 'grass', b: 'grass', rock: 'cliff', tintA: [0.55, 0.95, 0.45], tintB: [0.45, 0.8, 0.4], snow: 420, slope: 0.7, mask: (x, z) => (Math.hypot(x, z - 10) < 60 ? 0.1 : 0.5) });
  for (const [x, z, w, d] of LAND.pools) B.water({ x, z, w, d, y: 0.36, wave: 0, chop: 0.25, color: 0x1a5a60, shallow: 0x3a9a98 });
  B.grass({ cx: 0, cz: -5, span: 110, spanZ: 100, tall: 0.22, density: 0.6, color: 0x3e6a20, tip: 0x8aa848, radius: 26, mask: (x, z) => (paved(x, z) || z > LAND.front ? 0 : 1) });
  await ground;
  return view(B, def);
};

const view = built('grounds', { art, surf: { grime: 0.6, dust: 0.1, low: 0.4, dao: 0.4 }, decalAmb: 0.1, atlas: 1024 }, (S, B, def) => {
  const st = bank({ tilt: 1, jets: 1, petals: 1.5 });
  const mode = def.palace ? 'palace' : def.again ? 'again' : 'first';
  const sb = S.live('sign', (c, w, h) => board(c, w, h, mode), { px: 1024, glow: 0.9 });
  S.show('wedding', !def.palace);
  const jets = addFx(S, fountains(S.meta.jets || []));
  const T = tier();
  const petals = T.maps ? addFx(S, drift(T.detail ? 300 : 100, [-12, 0, 0, 12, 10, 30], { colors: [0xffffff, 0xf8b0c0, 0xf08098], size: 0.06, fall: 0.8, sway: 1.2 })) : null;
  return {
    reset() { st.reset(); },
    update(dt, g) {
      const fx = S.st(g, 'fx'), take = S.st(g, 'sign').take;
      st.step({ tilt: S.st(g, 'ramp').tilt, jets: fx.fountains ?? 1, petals: fx.petals || 0 }, dt);
      // the cradle lifts a metre about its middle and tips its nose (toward -z) up
      S.move('ramp', 0, st.tilt, 0); S.P.ramp.rotation.x = st.tilt * 0.35;
      S.move('lift', 0, st.tilt * 0.95, 0); S.show('lift', st.tilt > 0.02);
      S.chan[5] = 0.2 + st.tilt;
      jets.visible = st.jets > 0.02; jets.userData.u.uA.value.x = st.jets * 1.01;
      if (petals) { petals.visible = st.petals > 0.02; petals.userData.u.uA.value.x = st.petals; }
      const m = take >= 2 ? 'again' : take >= 1 ? 'first' : mode;
      sb.set(m, (c, w, h) => board(c, w, h, m));
    },
  };
});
