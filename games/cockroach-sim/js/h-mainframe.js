// Habitat 3: the inside of a great machine. Iridescent dies, copper
// interconnect and fin arrays under hard macro light.
import { THREE, V, mat4, sheet, merge, rbox, boxG, cylG, sphG, tube, lathe, canvas, ctex, once, occlusion, scaleUV } from './kit.js';
import { envCard, envBlob } from './atmos.js';
import { rng } from './tuning.js';

// One tile of wafer: 4x4 dies packed with functional blocks.
// R = block hue, G = brightness/structure, B = fine grating mask.
const waferTex = () => once('wafer', () => {
  const S = 1024, [c, g] = canvas(S), r = rng(808);
  g.fillStyle = 'rgb(0,10,0)'; g.fillRect(0, 0, S, S);
  const D = S / 4;
  const block = (x, y, w, h, depth, hue) => {
    if (depth > 0 && (w > 14 || h > 14) && r() < 0.95) {
      const k = 0.3 + r() * 0.4, nh = r() < (depth > 5 ? 0.7 : 0.12) ? r() : hue + (r() - 0.5) * 0.06;
      if (w > h) { const a = Math.round(w * k); block(x, y, a, h, depth - 1, hue); block(x + a, y, w - a, h, depth - 1, nh); }
      else { const a = Math.round(h * k); block(x, y, w, a, depth - 1, hue); block(x, y + a, w, h - a, depth - 1, nh); }
      return;
    }
    const kind = r(), br = 90 + r() * 150, H = Math.round((((hue % 1) + 1) % 1) * 255), grat = kind < 0.6 ? 120 + r() * 135 : 30;
    g.fillStyle = `rgb(${H},${br | 0},${grat | 0})`; g.fillRect(x + 0.5, y + 0.5, w - 1, h - 1);
    g.fillStyle = `rgb(${H},${(br * 0.55) | 0},${grat | 0})`;
    if (kind < 0.3) for (let i = x + 3; i < x + w - 2; i += 3) g.fillRect(i, y + 2, 1, h - 4);
    else if (kind < 0.6) for (let j = y + 3; j < y + h - 2; j += 3) g.fillRect(x + 2, j, w - 4, 1);
    else if (kind < 0.85) for (let i = 0; i < (w * h) / 30; i++) g.fillRect(x + 2 + r() * (w - 6), y + 2 + r() * (h - 6), 2 + r() * 4, 2 + r() * 3);
    else { g.fillStyle = `rgb(${(H + 60) % 255},${Math.min(255, br * 1.3) | 0},255)`; g.fillRect(x + w * 0.25, y + h * 0.25, w * 0.5, h * 0.5); }
  };
  // identical dies, like a real wafer, with a mirrored neighbour
  const [dc, dg] = canvas(D);
  block(5, 5, D - 10, D - 10, 9, 0.3); dg.drawImage(c, 0, 0);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    if (i + j === 0) continue;
    g.save(); g.translate(i * D + (i % 2 ? D : 0), j * D + (j % 2 ? D : 0)); g.scale(i % 2 ? -1 : 1, j % 2 ? -1 : 1); g.drawImage(dc, 0, 0); g.restore();
  }
  return ctex(c, false, true);
});

const SPEC = `vec3 spec(float h){ return clamp(abs(mod(h*6.+vec3(0.,4.,2.),6.)-3.)-1.,0.,1.); }`;

function chipTex(key, text, sub) {
  return once('chip' + key, () => {
    const [c, g] = canvas(512); const r = rng(key.length * 7);
    g.fillStyle = '#1b1c20'; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(255,255,255,${r() * 0.04})`; g.fillRect(r() * 512, r() * 512, 2, 2); }
    g.fillStyle = '#8c8f96'; g.textAlign = 'center'; g.font = 'bold 64px monospace'; g.fillText(text, 256, 230);
    g.font = '34px monospace'; g.fillText(sub, 256, 290); g.fillText('2701  K' + (key.length * 137), 256, 340);
    g.beginPath(); g.arc(70, 70, 22, 0, 7); g.fillStyle = '#0c0c0e'; g.fill(); g.strokeStyle = '#3a3c42'; g.lineWidth = 3; g.stroke();
    return ctex(c);
  });
}

export function mainframe(K) {
  const L = K.L;
  K.light({
    dir: [0.55, 0.75, -0.45], sun: 0xfff0e4, sunI: 3.4, span: 70,
    hemi: [0x8090c8, 0x30201c, 0.6],
    fog: 0x0c0e18, fogK: 1, fogD: 0.0032, fogSun: 0x403050, fogP: [0.02, 0.1, 0.6, 50],
    sky: { zenith: 0x1a2038, horizon: 0x0a0c14, ground: 0x050506, sun: 0xffe0d0, sunK: 0.3, k: 1, glow: 0.5, sunSize: 0.00001 },
    envCards: () => [envCard(0xffffff, 5, 50, 20, 30, 70, -30), envCard(0xffc0a0, 3, 60, 12, -60, 40, 20), envCard(0x6080ff, 3, 80, 30, 0, 30, -80), envCard(0xff8060, 1.5, 40, 40, 70, 20, 40), envCard(0xc0d0ff, 2, 60, 10, 0, 60, 60), envBlob(0x202838, 1, 30, -50, 10, -50)],
    envI: 1.1, fill: 40, fillCol: 0xffe8e0,
    look: { exp: 1.3, bloom: 0.1, thr: 1.2, shaft: [0, 0, 0], sat: 1.12, con: 1.08, lift: [0.004, 0.004, 0.012], gain: [1.02, 0.99, 1.0], dof: 1.25, vig: 0.5 },
  });

  // ---------------------------------------------------------------- wafer floor
  const laneCode = 'float ln = 0.;' + L.lanes.map(l => `{ float e = abs(vWPos.${l.axis === 'z' ? 'x' : 'z'} - (${l.at.toFixed(1)})); ln = max(ln, 1.-smoothstep(${(l.width / 2 - 0.5).toFixed(1)}, ${(l.width / 2).toFixed(1)}, e)); }`).join('');
  const floor = K.std({ map: waferTex(), roughness: 0.3, metalness: 0.6 }, {
    key: 'wafer', fhead: SPEC + 'vec3 wEm; float wS; float wL;',
    map: `{
      vec3 w = diffuseColor.rgb; wS = w.g;
      vec3 V = normalize(cameraPosition - vWPos);
      float big = texture2D(uNoise, vWPos.xz*.0035).r;
      float hue = w.r*.7 + big*1.2 + dot(V, normalize(vec3(.6,.5,.4)))*1.1 + vWPos.x*.0015;
      vec3 irid = mix(vec3(.62,.6,.62), spec(hue), ${K.q.shadow ? '.62' : '.45'});
      ${laneCode} wL = ln;
      vec3 col = irid*(.05 + wS*.55);
      // surge lanes: dark channels with copper rails
      vec2 gq = vWPos.xz;
      float rail = step(.6, fract((gq.x+gq.y)*.25));
      col = mix(col, vec3(.05,.05,.07) + vec3(.5,.25,.12)*rail*.25, ln);
      diffuseColor.rgb = col;
      float pulse = smoothstep(.92, 1., sin(length(vWPos.xz)*.08 - uTime*2. + w.r*20.)*.5+.5);
      wEm = irid*wS*(.03 + .35*pulse*step(.5,w.b))*(1.-ln);
      wEm += vec3(.1,.5,1.)*ln*(.04 + .25*smoothstep(.8,1.,sin((gq.x-gq.y)*.15+uTime*4.)*.5+.5)*rail);
    }`,
    rough: 'roughnessFactor = mix(.42, .2, wS);', metal: 'metalnessFactor = .35 + .5*wS;',
    emit: 'totalEmissiveRadiance += wEm;',
  });
  K.ground(floor, 640, K.q.shadow ? 110 : 50, 64, { color: (x, z, c) => c.setScalar(occlusion(L, x, z)) });

  // ---------------------------------------------------------------- materials
  const copper = K.pbr('metal', { color: 0xe8a080, rough: 0.9 });
  const alu = K.pbr('metal', { color: 0xc8ccd4, rough: 1.0 });
  const gold = K.pbr('metal', { color: 0xf0c060, rough: 0.8 });
  const dark = K.vc('dark', { roughness: 0.45 });
  const gloss = K.vc('gloss', { roughness: 0.25, metalness: 0.2 });
  const pcb = K.std({ color: 0x0f2a22, roughness: 0.4 });
  const led = K.glow(0xffffff, 4, { vertexColors: true });
  const dieM = K.std({ map: waferTex(), roughness: 0.2, metalness: 0.7 }, { key: 'die', fhead: SPEC + 'vec3 dEm;',
    map: `{ vec3 w = diffuseColor.rgb; vec3 V = normalize(cameraPosition - vWPos); vec3 ir = mix(vec3(.8), spec(w.r*.8 + V.x*.8 + V.z*.6 + uTime*.02), .8); diffuseColor.rgb = ir*(.15+w.g); dEm = ir*w.g*.25; }`,
    emit: 'totalEmissiveRadiance += dEm;' });

  const top = (mat, w, d, x, y, z, rep = 0) => { const g = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2); if (rep) scaleUV(g, w / rep, d / rep); return K.mesh(g, mat, x, y, z, false); };
  const chipNames = [['BLATTA-9', 'SIX CORE'], ['PERI-64', 'LPDDR'], ['SCUTTLE', 'NPU 2701'], ['MOLT X', 'BIOS']];
  let ci = 0;
  const pins = (s, step = 2) => {
    const y = s.y0 + 0.6;
    for (let x = -s.hw + 1.5; x < s.hw - 1; x += step) for (const k of [-1, 1]) K.add(alu, boxG(0.8, 0.5, 2.2), mat4(s.x + x, y, s.z + k * (s.hd + 0.8), k * 0.4, 0, 0), 0xffffff, { cast: false });
    for (let z = -s.hd + 1.5; z < s.hd - 1; z += step) for (const k of [-1, 1]) K.add(alu, boxG(2.2, 0.5, 0.8), mat4(s.x + k * (s.hw + 0.8), y, s.z + z, 0, 0, -k * 0.4), 0xffffff, { cast: false });
  };

  for (const s of L.solids) {
    const h = s.y1 - s.y0, w = s.hw * 2, d = s.hd * 2, y0 = s.y0, cy = y0 + h / 2;
    switch (s.kind) {
      case 'socket':
        K.add(dark, rbox(w, h, d, 0.5), mat4(s.x, cy, s.z), 0x2a2c32, { ao: 0, aoH: 3 });
        for (const k of [-1, 1]) { K.add(alu, rbox(w - 4, 0.6, 4, 0.25, 1), mat4(s.x, s.y1, s.z + k * (s.hd - 3))); K.add(alu, rbox(4, 0.6, w - 12, 0.25, 1), mat4(s.x + k * (s.hw - 3), s.y1, s.z)); }
        K.add(alu, tube([[s.x + s.hw + 1, 1.5, s.z - 24], [s.x + s.hw + 1.5, 2, s.z + 20], [s.x + s.hw + 5, 2.5, s.z + 26]], 0.7, 12, 6));
        for (let i = 0; i < 4; i++) K.add(alu, cylG(2, 2, 1.5, 12), mat4(s.x + (i % 2 ? 25 : -25), s.y1 + 0.5, s.z + (i < 2 ? 25 : -25)));
        break;
      case 'cpu':
        K.add(pcb, rbox(w, 1.4, d, 0.3), mat4(s.x, y0 + 0.7, s.z));
        K.add(dark, rbox(w - 8, h - 1.4, d - 8, 0.3), mat4(s.x, y0 + 1.4 + (h - 1.4) / 2, s.z), 0x15161a);
        top(dieM, w - 9, d - 9, s.x, s.y1 + 0.03, s.z, 62);
        for (let i = 0; i < 16; i++) for (const k of [-1, 1]) { K.add(gold, boxG(1, 0.6, 1.8), mat4(s.x - 15 + i * 2, y0 + 1.7, s.z + k * 18), 0xffffff, { cast: false }); K.add(gold, boxG(1.8, 0.6, 1), mat4(s.x + k * 18, y0 + 1.7, s.z - 15 + i * 2), 0xffffff, { cast: false }); }
        break;
      case 'ram': {
        K.add(dark, rbox(w + 2, 4, d + 6, 0.4), mat4(s.x, 2, s.z), 0x1c1d22, { ao: 0 });
        K.add(pcb, boxG(1.2, h, d), mat4(s.x, cy, s.z));
        // heat spreader fins, echoing the fin arrays
        const col = [0x30343c, 0x8a1c24, 0x30343c][Math.round(s.x / 12) % 3];
        for (const k of [-1, 1]) {
          K.add(alu, rbox(1.3, h - 6, d - 1, 0.4, 1), mat4(s.x + k * 1.3, cy + 2, s.z), new THREE.Color(col).multiplyScalar(2.2), { uv: 20 });
          for (let i = 0; i < 6; i++) K.add(dark, boxG(0.3, 1, d * 0.5), mat4(s.x + k * 2, 9 + i * 1.8, s.z - d * 0.15 + i, 0.0, 0, 0), 0x111111, { cast: false });
        }
        const n = Math.floor(d / 5);
        for (let i = 0; i < n; i++) K.add(led, boxG(w - 0.6, 1.2, 4.6), mat4(s.x, s.y1 - 0.5, s.z - s.hd + (i + 0.5) * (d / n)), new THREE.Color().setHSL((i / n) * 0.5 + s.x * 0.01 + 0.5 - (s.z > 0 ? 0.5 : 0), 0.9, 0.35).multiplyScalar(0.6), { cast: false });
        for (const k of [-1, 1]) K.add(dark, rbox(w + 1, 8, 2.5, 0.4, 1), mat4(s.x, 5, s.z + k * (s.hd + 1.5)), 0xd8d8d8);
        break;
      }
      case 'cap': {
        const col = [0x1c2c6a, 0x202024, 0x5a1c2a][Math.abs(s.x | 0) % 3];
        K.add(gloss, lathe([[0, 0], [s.r * 0.9, 0], [s.r, 1], [s.r, 2.5], [s.r * 0.95, 3], [s.r, 3.5], [s.r, h - 1], [s.r * 0.93, h]], 32), mat4(s.x, 0, s.z), col, { ao: 0, aoH: 8 });
        K.add(gloss, new THREE.CylinderGeometry(s.r + 0.04, s.r + 0.04, h - 5, 8, 1, true, s.x, 0.7), mat4(s.x, h / 2 + 1, s.z), 0x6a6e7a);
        K.add(alu, new THREE.CircleGeometry(s.r * 0.93, 32).rotateX(-Math.PI / 2), mat4(s.x, h, s.z));
        for (let i = 0; i < 3; i++) K.add(dark, boxG(s.r * 1.3, 0.06, 0.3), mat4(s.x, h + 0.02, s.z, 0, i * 1.047, 0), 0x333333, { cast: false });
        break;
      }
      case 'choke': case 'vrm':
        K.add(dark, rbox(w, h, d, 1.2), mat4(s.x, cy, s.z), 0x3a3c42, { ao: 0, aoH: 6 });
        K.add(copper, new THREE.TorusGeometry(s.hw * 0.55, 0.5, 6, 24).rotateX(Math.PI / 2), mat4(s.x, s.y1, s.z, 0, 0, 0, 1, 0.3, 1), 0xffffff, { cast: false });
        for (const k of [-1, 1]) K.add(alu, boxG(w * 0.6, 1.5, 1), mat4(s.x, 0.75, s.z + k * s.hd));
        break;
      case 'chip': {
        K.add(dark, rbox(w, h - 0.4, d, 0.35), mat4(s.x, cy + 0.2, s.z), 0x1b1c20);
        const [a, b] = chipNames[ci++ % 4];
        if (ci === 3) top(dieM, w - 3, d - 3, s.x, s.y1 + 0.03, s.z, 48);
        else top(K.std({ map: chipTex(a, a, b), roughness: 0.55 }), w - 0.8, d - 0.8, s.x, s.y1 + 0.03, s.z);
        pins(s);
        break;
      }
      case 'busbar': {
        // a bundle of parallel copper interconnects
        const n = 3;
        for (let i = 0; i < n; i++) K.add(copper, rbox(w, h, d / n - 0.5, 0.6), mat4(s.x, cy, s.z - s.hd + (i + 0.5) * (d / n)), 0xffffff, { uv: 30 });
        for (let x = -s.hw + 6; x < s.hw; x += 12) K.add(dark, boxG(1.5, h + 0.3, d + 0.3), mat4(s.x + x, cy, s.z), 0x18181c);
        break;
      }
      case 'busPost':
        K.add(copper, rbox(w, h, d, 0.6), mat4(s.x, cy, s.z), 0xffffff, { uv: 20, ao: 0 });
        K.add(dark, rbox(w + 2, 2, d + 2, 0.4), mat4(s.x, 1, s.z), 0x222226);
        K.add(alu, cylG(1.6, 1.6, 1, 6), mat4(s.x, s.y1 + 3.4, s.z));
        break;
      case 'slot':
        K.add(dark, rbox(w, h, d, 0.5), mat4(s.x, cy, s.z), 0x24262c, { ao: 0 });
        K.add(alu, boxG(w + 0.4, h * 0.6, d + 0.4), mat4(s.x, cy - 0.5, s.z), 0xaaaaaa);
        K.add(dark, boxG(w - 4, 0.1, 1.6), mat4(s.x, s.y1 + 0.02, s.z), 0x000000, { cast: false });
        for (let i = 0; i < 40; i++) K.add(gold, boxG(0.6, 0.14, 1.2), mat4(s.x - s.hw + 3 + i * ((w - 6) / 40), s.y1 + 0.04, s.z), 0xffffff, { cast: false });
        break;
      case 'cell': {
        K.add(dark, cylG(s.r + 1, s.r + 1.2, 1.6, 32), mat4(s.x, 0.8, s.z), 0x18181a);
        K.add(alu, lathe([[s.r, 0], [s.r, h - 0.4], [s.r - 0.5, h], [0, h]], 40), mat4(s.x, 0, s.z));
        const t = once('cellT', () => { const [c, g] = canvas(256); g.fillStyle = 'rgba(40,40,45,0.8)'; g.textAlign = 'center'; g.font = 'bold 80px sans-serif'; g.fillText('+', 128, 100); g.font = 'bold 36px sans-serif'; g.fillText('CR2032', 128, 160); g.font = '28px sans-serif'; g.fillText('3V LITHIUM', 128, 200); return ctex(c); });
        top(K.std({ map: t, transparent: true, depthWrite: false, roughness: 0.6 }), s.r * 1.8, s.r * 1.8, s.x, h + 0.03, s.z);
        break;
      }
      case 'port':
        K.add(alu, rbox(w, h, d, 0.8), mat4(s.x, cy, s.z), 0xffffff, { uv: 20, ao: 0 });
        for (const y of [4.5, 11]) { K.add(dark, boxG(0.4, 4.5, d - 10), mat4(s.x + s.hw, y, s.z), 0x050505); K.add(gloss, boxG(0.6, 1.4, d - 13), mat4(s.x + s.hw + 0.05, y + 0.6, s.z), 0x2060d0); }
        break;
      case 'fins':
        for (let x = -s.hw; x <= s.hw; x += 3) K.add(alu, boxG(0.8, h, d), mat4(s.x + x, cy, s.z), 0xffffff, { ao: 0, aoH: 20 });
        for (const y of [8, 16, 24]) K.add(copper, cylG(1.8, 1.8, w + 8, 12).rotateZ(Math.PI / 2), mat4(s.x, y, s.z));
        K.add(led, boxG(w, 0.8, 0.8), mat4(s.x, h + 0.5, s.z + s.hd), 0x3080ff, { cast: false });
        break;
    }
  }

  // ---------------------------------------------------------------- cover: cable looms
  const cableCols = [0x15151a, 0x2a2c34, 0x15151a, 0x6a1c1c, 0x2a2c34, 0x1c2c5a];
  L.cover.forEach((q, qi) => {
    const a = qi * 1.3, dx = Math.cos(a), dz = Math.sin(a);
    for (let i = 0; i < 7; i++) {
      const o = (i - 3) * 1.7, R = q.rx + 4, hgt = 6 + (i % 3) * 1.2 + 1.5;
      const P = (t, y, oo = o) => [q.x + dx * t - dz * oo, y, q.z + dz * t + dx * oo];
      K.add(gloss, tube([P(-R - 8, 0.8, o * 1.6), P(-R, 1.5), P(-R * 0.4, hgt), P(R * 0.4, hgt), P(R, 1.5), P(R + 8, 0.8, o * 1.6)], 0.85, 24, 7), null, cableCols[(i + qi) % 6]);
    }
  });

  // ---------------------------------------------------------------- surface-mount scatter
  const smd = merge([boxG(2, 1, 1.2).translate(0, 0.5, 0)]);
  const smdSpots = [];
  for (let c = 0; c < 60; c++) {
    const cx = K.rand(-120, 120), cz = K.rand(-120, 120), rot = K.r() < 0.5 ? 0 : Math.PI / 2, n = 3 + ((K.r() * 6) | 0);
    for (let i = 0; i < n; i++) { const x = cx + (rot ? 0 : i * 2.6), z = cz + (rot ? i * 2.6 : 0); if (K.free(x, z, 3) && !L.lanes.some(l => Math.abs((l.axis === 'z' ? x : z) - l.at) < l.width)) smdSpots.push([x, z, rot + Math.PI / 2]); }
  }
  K.scatter(smd, K.std({ color: 0xffffff, roughness: 0.4, metalness: 0.3 }), smdSpots.length, i => ({ m: mat4(smdSpots[i][0], 0, smdSpots[i][1], 0, smdSpots[i][2], 0, 0.8), c: new THREE.Color([0x8a6a48, 0x202024, 0xa0a0a8][(i >> 3) % 3]) }), { cast: false });
  // status LEDs
  const leds = [];
  for (let i = 0; i < 40; i++) { const x = K.rand(-115, 115), z = K.rand(-115, 115); if (K.free(x, z, 3)) leds.push([x, z]); }
  K.scatter(boxG(1.2, 0.6, 0.8).translate(0, 0.3, 0), K.glow(0xffffff, 3), leds.length, i => ({ m: mat4(leds[i][0], 0, leds[i][1]), c: new THREE.Color([0x30ff80, 0x3090ff, 0xff4020, 0xffb020][i % 4]) }), { cast: false, recv: false });

  // ---------------------------------------------------------------- surroundings
  // Fin arrays: ranks of pale fins crossed by dark gate lines.
  const finM = K.std({ color: 0xd8d0d8, roughness: 0.35, metalness: 0.3 });
  const finG = (() => { const g = new THREE.CylinderGeometry(0.5, 1, 1, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 5).translate(0, 0.5, 0); return g; })();
  const fields = [[-175, 20, 0], [180, -10, 0], [-150, 170, 1], [150, 175, 1], [-170, -170, 1], [175, -165, 1]];
  const fins = [];
  for (const [fx, fz] of fields) {
    const nx = K.q.shadow ? 12 : 7, nz = K.q.shadow ? 9 : 6;
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) fins.push([fx + (i - nx / 2) * 7, fz + (j - nz / 2) * 12]);
    for (let j = 0; j < nz; j++) K.add(dark, boxG(nx * 7 + 4, 5, 3), mat4(fx - 3.5, 4, fz + (j - nz / 2) * 12), 0x2a2c36, { cast: false });
    K.add(dark, boxG(nx * 7 + 10, 1, nz * 12 + 6), mat4(fx - 3.5, 0.5, fz - 6), 0x15161c, { cast: false });
  }
  K.scatter(finG, finM, fins.length, i => ({ m: mat4(fins[i][0], 0, fins[i][1], 0, 0, 0, 2.6, 11, 2.2) }), { cast: false });

  // Stacked copper interconnect overhead and along the flanks.
  for (let layer = 0; layer < 3; layer++) {
    const y = 95 + layer * 26;
    for (let i = -6; i <= 6; i++) {
      if ((i + layer) % 3 === 0) continue;
      const len = K.rand(150, 420), off = K.rand(-120, 120), th = 5 + layer * 3;
      const g = rbox(layer % 2 ? len : th, th, layer % 2 ? th : len, 1.5, 1);
      K.add(copper, g, mat4(layer % 2 ? off : i * 34, y, layer % 2 ? i * 34 : off), 0xffffff, { cast: false, uv: 60 });
      if (layer < 2 && K.r() < 0.6) K.add(copper, boxG(th, 26, th), mat4(layer % 2 ? off : i * 34, y + 13, layer % 2 ? i * 34 : off), 0xffffff, { cast: false });
    }
  }
  // giant capacitors and towers at the rim
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * 6.283 + 0.2, R = K.rand(230, 290), x = Math.cos(a) * R, z = Math.sin(a) * R;
    if (z < -150 && Math.abs(x) < 160) continue;
    const r = K.rand(14, 26), h = K.rand(60, 150);
    K.add(gloss, lathe([[r, 0], [r, h - 4], [r - 3, h], [0, h]], 24), mat4(x, 0, z), [0x1a2450, 0x1c1c22, 0x40182a][i % 3], { cast: false, ao: 0, aoH: 60 });
    K.add(led, new THREE.TorusGeometry(r + 0.3, 0.6, 4, 32).rotateX(Math.PI / 2), mat4(x, h * 0.8, z), [0x2060ff, 0xff5030, 0x20c0a0][i % 3], { cast: false });
  }
  // cooling fans on the side walls
  for (const [x, z, ry] of [[-260, -60, Math.PI / 2], [265, 60, -Math.PI / 2], [0, 270, Math.PI]]) fan(K, x, 75, z, ry, 70);

  lattice(K);
  K.motes(K.n(300), { color: 0xa0c0ff, k: 2, size: 0.12, box: 70, opacity: 0.5 });
  K.nestStyle = { glow: 0xffb050, mound: 0x3a3030 };
}

function fan(K, x, y, z, ry, R) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; K.scene.add(g);
  const frame = new THREE.Mesh(new THREE.TorusGeometry(R, 5, 8, 48), K.std({ color: 0x18181c, roughness: 0.5 })); g.add(frame);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(R - 5, 1.2, 6, 64), K.glow(0x4080ff, 3)); ring.position.z = 3; g.add(ring);
  const parts = [cylG(R * 0.28, R * 0.28, 10, 24).rotateX(Math.PI / 2)];
  for (let i = 0; i < 9; i++) parts.push(sheet(6, 3, (u, v, p) => { const r = R * (0.25 + u * 0.68), a = (v - 0.5) * 0.6 + u * 0.5; p.set(Math.cos(a) * r, Math.sin(a) * r, (v - 0.5) * 10); }).rotateZ((i / 9) * 6.283));
  const rotor = new THREE.Mesh(merge(parts), K.std({ color: 0x2a2c34, roughness: 0.4, side: THREE.DoubleSide })); g.add(rotor);
  const back = new THREE.Mesh(new THREE.CircleGeometry(R, 32), K.glow(0x18306a, 1.2)); back.position.z = -8; g.add(back);
  K.onUpdate((dt, t) => { rotor.rotation.z = t * 2.2; });
}

// A ball-and-stick crystal lattice hanging beyond the exit.
function lattice(K) {
  const atoms = [], bonds = [];
  const s = 9, cols = K.q.shadow ? 22 : 14, rows = K.q.shadow ? 9 : 6, z0 = -300;
  const hexW = s * Math.sqrt(3);
  const P = (i, j, k) => V((i - cols / 2) * hexW + (j % 2) * hexW * 0.5 + (k ? hexW / 2 : 0), 10 + j * s * 1.5 + (k ? s * 0.5 : 0), z0 + Math.sin(i * 0.3) * 12);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const a = P(i, j, 0), b = P(i, j, 1);
    atoms.push([a, 0, 2.6], [b, 0, 2.6]);
    bonds.push([a, b]);
    if (j % 2 === 0) { if (i + 1 < cols) bonds.push([b, P(i + 1, j, 0)]); if (j + 1 < rows) bonds.push([b, P(i, j + 1, 0)]); }
    else { if (i + 1 < cols) bonds.push([b, P(i + 1, j, 0)]); if (j + 1 < rows && i + 1 < cols) bonds.push([b, P(i + 1, j + 1, 0)]); }
    if (j === rows - 1) for (let k = 1; k < 5; k++) {
      const q = b.clone().add(V(0, k * 11, (k % 2) * 6 - 3)); atoms.push([q, k === 4 ? 2 : 1, k === 4 ? 4.5 : 2.6]);
      if (k < 4) atoms.push([q.clone().add(V(hexW / 2, 5, 4)), 3, 2.2]);
    }
    if (K.r() < 0.03) atoms.push([a.clone().add(V(0, 0, 3)), 4, 3.4]);
  }
  const pal = [0x7a8cff, 0xff4a3a, 0x50e0c8, 0x8090ff, 0xffb040];
  const m = K.std({ color: 0xffffff, roughness: 0.3, metalness: 0.1, fog: false }, { key: 'atom', emit: 'totalEmissiveRadiance += diffuseColor.rgb*.12;' });
  K.scatter(sphG(1, 12, 8), m, atoms.length, i => ({ m: mat4(atoms[i][0].x, atoms[i][0].y, atoms[i][0].z, 0, 0, 0, atoms[i][2]), c: new THREE.Color(pal[atoms[i][1]]).multiplyScalar(0.6) }), { cast: false, recv: false });
  const up = V(0, 1, 0), q = new THREE.Quaternion();
  K.scatter(cylG(0.8, 0.8, 1, 6, true), m, bonds.length, i => {
    const [a, b] = bonds[i], d = V().subVectors(b, a), len = d.length();
    q.setFromUnitVectors(up, d.normalize());
    return { m: new THREE.Matrix4().compose(V().addVectors(a, b).multiplyScalar(0.5), q, V(1, len, 1)), c: new THREE.Color(0x3a4488) };
  }, { cast: false, recv: false });
}
