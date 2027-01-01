// Habitat 4: a sunlit reef channel with a manta cruising overhead.
import { THREE, V, mat4, sheet, merge, rbox, boxG, cylG, sphG, tube, lathe, rock, shared, tint, fbm3, canvas, ctex, once, occlusion, scaleUV } from './kit.js';
import { grassTuft } from './flora.js';
import { envBlob, envCard } from './atmos.js';
import { loft, lumpy } from './geo.js';
import { rng } from './tuning.js';

const UNDER_SKY = `precision highp float; varying vec3 vDir;
uniform vec3 uZen, uHor, uGnd, uSunCol, uSunDir; uniform float uTime, uEnv; uniform sampler2D uNoise;
void main(){
  vec3 d = normalize(vDir); float h = d.y;
  float sd = max(dot(d,uSunDir),0.);
  vec3 c = mix(uHor, uZen, pow(clamp(h,0.,1.), .8));
  c = mix(c, uGnd, smoothstep(0., -.3, h));
  c += uSunCol*(pow(sd,4.)*.35 + pow(sd,24.)*.8);
  if (h > 0.) {
    vec2 uv = d.xz/(h+.08);
    float t = uTime*.03;
    float a = texture2D(uNoise, uv*.12+vec2(t,t*.6)).r, b = texture2D(uNoise, uv*.2-vec2(t*.8,-t*.5)).g;
    float w = texture2D(uNoise, uv*.25+vec2(a,b)*.25+t).a;
    float rip = pow(1.-w, 3.)*.8 + smoothstep(.45,.7,a*b*2.)*.6;
    float win = smoothstep(.25,.95,h);
    c += uSunCol*rip*win*(.35+pow(sd,3.)*1.5);
    c += uZen*win*.4;
    // radial shafts fanning from the sun
    vec3 ax = normalize(cross(uSunDir, vec3(0.,0.,1.))); vec3 ay = cross(uSunDir, ax);
    float an = atan(dot(d,ay), dot(d,ax));
    float ray = texture2D(uNoise, vec2(an*.6, uTime*.01)).g*texture2D(uNoise, vec2(an*1.7+.3, -uTime*.013)).r;
    c += uSunCol*smoothstep(.15,.4,ray)*pow(sd,2.)*.5*(1.-uEnv);
  }
  gl_FragColor = vec4(c,1.);
}`;

const CORALS = [0xe0b060, 0xd89a50, 0xc8b070, 0xf08a70, 0xb0c060, 0xd090b0, 0xf0d090, 0xa080d0, 0xe86a50];

export function reef(K) {
  const L = K.L;
  K.light({
    dir: [0.25, 0.9, -0.4], sun: 0xd8f4ff, sunI: 3.2, span: 70, caustic: 2.2, wind: 1.4,
    hemi: [0x40b0f0, 0x183848, 0.8],
    fog: 0x1478b0, fogK: 0.8, fogD: 0.0068, fogSun: 0x30a0d0, fogP: [0.01, 0.2, 0.5, 8],
    sky: { frag: UNDER_SKY, zenith: 0x30b0f0, horizon: 0x1478b0, ground: 0x0a3c64, sun: 0xa0e8ff, sunK: 0.8, k: 0.8 },
    envCards: () => [envCard(0xc0f0ff, 3, 60, 60, 10, 80, -20), envBlob(0x806850, 0.5, 40, -70, 0, 0), envBlob(0x806850, 0.5, 40, 70, 0, 0)],
    envI: 1.0, fill: 30, fillCol: 0xfff0e0,
    look: { exp: 1.1, bloom: 0.08, thr: 1.3, shaft: [0.2, 0.45, 0.6], sat: 1.18, con: 1.1, lift: [0.0, 0.008, 0.02], gain: [0.94, 1.02, 1.08], dof: 0.7, vig: 0.45, under: 1 },
  });

  const H = (x, z) => {
    const e = Math.max(Math.abs(x), Math.abs(z) * 0.92);
    return e > 114 ? (e - 114) * (0.5 + fbm3(x * 0.02, 2, z * 0.02, 3)) * (Math.abs(x) < 40 && z < 0 ? 0.15 : 1) : 0;
  };
  const sand = K.pbr('sand', { color: 0xc8c0b4, ns: 0.8 }, { vary: 0.6, varyScale: 0.008 });
  K.ground(sand, 520, K.q.shadow ? 110 : 60, 30, { h: H, color: (x, z, c) => c.setScalar(occlusion(L, x, z)) });

  const encrust = `{ float n1 = texture2D(uNoise, vWPos.xz*.04+vWPos.y*.03).r, n2 = texture2D(uNoise, vWPos.zy*.09+vWPos.x*.05).g;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.42,.2,.22), smoothstep(.55,.65,n1)*.6);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.3,.32,.12), smoothstep(.55,.68,n2)*.5); }`;
  const rockM = K.pbr('rock', { color: 0xb0a090, ns: 1.4 }, { vary: 0.5, varyScale: 0.02, frag: encrust });
  const coralM = K.pbr('coral', { ns: 1.2 }, { vary: 0.3, varyScale: 0.03 });
  const brainM = K.pbr('brain', { ns: 1.5 }, { vary: 0.3 });

  const rocks = [0, 1, 2, 3].map(i => shared(rock(20 + i, K.q.shadow ? 4 : 3, 0.3, 0.62)));
  const small = [0, 1, 2, 3].map(i => shared(rock(30 + i, 2, 0.3, 0.62)));
  const branch = [0, 1, 2].map(i => shared(staghorn(i + 1, 2)));
  const fans = [0, 1].map(i => shared(seaFan(i)));
  const fanM = K.std({ map: fanTex(), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.7, vertexColors: true }, { wind: 1.2, trans: 0.5, fade: 6 });
  const dome = shared(lumpy(scaleUV(new THREE.SphereGeometry(1, 14, 7, 0, 6.2832, 0, 1.7), 3, 1.5), 0.08, 2, 4));
  const bigDome = shared(lumpy(scaleUV(new THREE.SphereGeometry(1, 32, 14, 0, 6.2832, 0, 1.7), 3, 1.5), 0.08, 2, 4));
  const tubes = shared(sponge());
  const col = () => new THREE.Color(K.pick(CORALS));
  const grow = (x, y, z, s, kind = (K.r() * 5) | 0) => {
    const ry = K.r() * 6.28, o = Math.max(Math.abs(x), Math.abs(z)) > 118 ? { cast: false } : undefined;
    if (kind <= 1) K.add(coralM, branch[(K.r() * 3) | 0], mat4(x, y - 0.3, z, 0, ry, 0, s / 7), col(), o);
    else if (kind === 2) K.add(brainM, dome, mat4(x, y - 0.2, z, 0, ry, 0, s * 0.45, s * 0.35, s * 0.45), col(), o);
    else if (kind === 3) K.add(coralM, tubes, mat4(x, y - 0.3, z, 0, ry, 0, s / 8), new THREE.Color(K.pick([0xd08040, 0x9060b0, 0xd8b040, 0xc05060])), o);
    else K.add(fanM, fans[(K.r() * 2) | 0], mat4(x, y - 0.3, z, 0, ry, 0, s / 7), new THREE.Color(K.pick([0xd04a50, 0x9a50c0, 0xe0a040, 0xe06a40])), { cast: false });
  };

  for (const s of L.solids) {
    const h = s.y1 - s.y0, w = s.hw * 2, d = s.hd * 2;
    switch (s.kind) {
      case 'reefRock': {
        // stacked boulders filling the collider, flat enough on top to stand on
        K.add(rockM, pillar(s.r, h, s.x), mat4(s.x, 0, s.z), 0xffffff, { ao: 0, aoH: h * 0.7 });
        for (let i = 0; i < 6; i++) { const a = i * 1.05 + s.z, y = K.rand(0.2, 0.7) * h; K.add(rockM, rocks[i % 4], mat4(s.x + Math.cos(a) * s.r * 0.72, y, s.z + Math.sin(a) * s.r * 0.72, a, a, 0, s.r * 0.42, s.r * 0.4, s.r * 0.42), 0xffffff, { ao: 0, aoH: h * 0.7 }); }
        for (let i = 0; i < 5; i++) { const a = i * 1.3 + s.z; K.add(rockM, small[i % 4], mat4(s.x + Math.cos(a) * s.r * 0.8, 1, s.z + Math.sin(a) * s.r * 0.8, 0, a, 0, s.r * 0.4, K.rand(3, 6), s.r * 0.4), 0xffffff, { ao: 0 }); }
        for (let i = 0; i < K.n(7); i++) {
          const a = K.r() * 6.28, rr = s.r * K.rand(0.72, 0.95);
          grow(s.x + Math.cos(a) * rr, h - 0.8, s.z + Math.sin(a) * rr, K.rand(5, 10));
        }
        for (let i = 0; i < K.n(12); i++) { // growths on the flanks
          const a = K.r() * 6.28, y = K.rand(3, h - 4);
          K.add(i % 2 ? brainM : coralM, dome, mat4(s.x + Math.cos(a) * s.r * 0.95, y, s.z + Math.sin(a) * s.r * 0.95, 1.2, -a + 1.5708, 0, 2.5, 1.8, 2.5), col());
        }
        break;
      }
      case 'arch': {
        const g = tube([[-s.hw - 4, s.y0 + 2, s.z], [-10, s.y0 + 4.5, s.z + 1], [10, s.y0 + 4.5, s.z - 1], [s.hw + 4, s.y0 + 2, s.z]], t => 6.5 + Math.abs(t - 0.5) * 6, 20, 14, { uvs: 16 });
        const p = g.attributes.position;
        for (let i = 0; i < p.count; i++) { const y = p.getY(i) - (s.y0 + 4); p.setY(i, s.y0 + 3.6 + y * 0.62); p.setZ(i, s.z + (p.getZ(i) - s.z) * 1.25); }
        g.computeVertexNormals(); lumpy(g, 1.6, 0.15, 3);
        K.add(rockM, g);
        for (let i = 0; i < K.n(10); i++) { const x = K.rand(-22, 22); if (Math.abs(x) < 6) continue; grow(x, s.y1 - 1, s.z + (i % 2 ? 5 : -5), K.rand(5, 9)); }
        break;
      }
      case 'table': K.add(coralM, lathe([[s.r * 1.8, 0], [s.r, 2], [s.r * 0.8, h * 0.7], [s.r * 1.6, h + 0.5]], 12, 6), mat4(s.x, 0, s.z), 0xb89878, { ao: 0 }); break;
      case 'tableTop': {
        const g = sheet(8, 48, (u, v, p) => { const a = v * 6.2832, e = 1 + 0.08 * Math.sin(a * 5 + s.x) + 0.04 * Math.sin(a * 13); p.set(Math.cos(a) * s.r * u * e, s.y1 - 0.3 + u * u * 0.8 + Math.sin(a * 7) * 0.3 * u, Math.sin(a) * s.r * u * e); },
          { flip: true, color: (u, v, c) => c.setRGB(0.55 + u * 0.5, 0.5 + u * 0.5, 0.4 + u * 0.6) });
        const under = sheet(4, 48, (u, v, p) => { const a = v * 6.2832, e = 1 + 0.08 * Math.sin(a * 5 + s.x) + 0.04 * Math.sin(a * 13); p.set(Math.cos(a) * s.r * u * e, s.y0 - 0.5 + (s.y1 + 0.5 - s.y0 + 0.5) * u ** 1.5 + Math.sin(a * 7) * 0.3 * u, Math.sin(a) * s.r * u * e); }, { color: (u, v, c) => c.setScalar(0.4 + u * 0.4) });
        for (const q of [g, under]) { scaleUV(q, 2, 8); K.add(coralM, q, mat4(s.x, 0, s.z), s.r > 12 ? 0xc8b088 : 0xa8b8d0); }
        break;
      }
      case 'brain': K.add(brainM, bigDome, mat4(s.x, 0, s.z, 0, s.x, 0, s.r * 1.05, h * 1.08, s.r * 1.05), [0xc8b060, 0x98b070, 0xd09878][Math.abs(s.x | 0) % 3], { ao: 0, aoH: h }); break;
      case 'chest': {
        const wood = K.pbr('wood', { color: 0x9a8070 }, { frag: encrust, key: 'chest' });
        const band = K.pbr('metal', { color: 0x8a7a50, rough: 1.4 });
        K.add(wood, rbox(w, h, d, 0.6), mat4(s.x, h / 2, s.z), 0xffffff, { uv: 16, ao: 0 });
        for (const o of [-7, 0, 7]) K.add(band, rbox(1.4, h + 0.3, d + 0.4, 0.2, 1), mat4(s.x + o, h / 2, s.z));
        K.add(band, boxG(w + 0.3, 1, d + 0.3), mat4(s.x, h * 0.65, s.z));
        K.add(band, rbox(3, 3.5, 1, 0.3), mat4(s.x, h * 0.6, s.z - s.hd - 0.3));
        const coin = K.pbr('metal', { color: 0xffc850, rough: 0.7 });
        for (let i = 0; i < 40; i++) K.add(coin, cylG(1, 1, 0.25, 10), mat4(s.x + K.rand(-14, 8), 0.15 + K.rand(0, 0.3), s.z - s.hd - K.rand(1, 10), K.rand(-0.2, 0.2), 0, K.rand(-0.2, 0.2)), 0xffffff, { cast: false });
        grow(s.x + 6, h, s.z + 3, 7, 0);
        break;
      }
      case 'amphora': {
        const clay = K.pbr('clay', { color: 0xd0b0a0 }, { frag: encrust, key: 'amph' });
        K.add(clay, lathe([[1.5, 0], [3, 1], [5.5, 5], [6.2, 8], [5.5, 11], [2.6, 12.8], [2.4, 13.6], [3.2, 14], [2.2, 14], [2, 12], [0, 12]], 24, 8), mat4(s.x, 0, s.z), 0xffffff, { ao: 0 });
        for (const k of [-1, 1]) K.add(clay, tube([[s.x + k * 2.4, 13, s.z], [s.x + k * 5.5, 14, s.z], [s.x + k * 5.6, 10.5, s.z]], 0.6, 8, 6));
        break;
      }
      case 'ledge': {
        K.add(rockM, lumpy(new THREE.BoxGeometry(w + 20, h + 2, d, 10, 4, 16).translate(10, h / 2 - 1.2, 0), 1.2, 0.12, 8), mat4(s.x, 0, s.z), 0xffffff, { uv: 20, ao: 0, aoH: 6 });
        for (let i = 0; i < 8; i++) K.add(rockM, small[i % 4], mat4(s.x - s.hw + 1, 2, s.z - s.hd + (i / 7) * d, 0, i, 0, 4, 5, 5), 0xffffff, { ao: 0 });
        for (let i = 0; i < K.n(10); i++) grow(s.x + K.rand(4, 14), h - 0.5, s.z + K.rand(-s.hd, s.hd), K.rand(7, 13));
        break;
      }
      case 'clam': {
        const shellG = (up) => sheet(8, 40, (u, v, p) => { const a = (v - 0.5) * 3.6, rib = Math.sin(v * 3.14159 * 14); const r = s.r * 1.15 * u * (1 + rib * 0.03); p.set(Math.sin(a) * r, up * (Math.sin(u * 2.6) * 2.2 + rib * 0.35 * u), Math.cos(a) * r - s.r * 0.5); }, { flip: up < 0, color: (u, v, c) => c.setScalar(0.7 + 0.3 * Math.sin(v * 44)) });
        K.add(coralM, shellG(-1), mat4(s.x, 2.4, s.z), 0xd8d0c0);
        K.add(coralM, shellG(1), mat4(s.x, 2.6, s.z - 1, -0.12, 0, 0), 0xd8d0c0);
        K.add(K.std({ color: 0x2060c0, roughness: 0.3, emissive: 0x1040a0, emissiveIntensity: 0.8 }), sphG(1, 20, 10), mat4(s.x, 2.5, s.z + 0.5, 0, 0, 0, s.r * 0.95, 1.3, s.r * 0.7));
        break;
      }
    }
  }

  // ---------------------------------------------------------------- kelp cover and seagrass
  const kelpM = K.std({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.5 }, { wind: 3.5, trans: 0.35, push: 7, soft: true, fade: 5, cut: true });
  const kelp = [0, 1, 2].map(i => shared(kelpStrand(i)));
  for (const q of L.cover) for (let i = 0; i < K.n(16); i++) {
    const a = K.r() * 6.28, r = Math.sqrt(K.r()) * q.rx;
    K.add(kelpM, kelp[i % 3], mat4(q.x + Math.cos(a) * r, -0.5, q.z + Math.sin(a) * r, 0, K.r() * 6.28, 0, 1, K.rand(0.6, 1.3), 1));
  }
  for (let i = 0; i < K.n(40); i++) { const a = K.r() * 6.28, r = K.rand(125, 170), x = Math.cos(a) * r, z = Math.sin(a) * r; if (Math.abs(x) < 40 && z < 0) continue; K.add(kelpM, kelp[i % 3], mat4(x, H(x, z) - 1, z, 0, i, 0, 1.6, K.rand(1.5, 3), 1.6), 0xffffff, { cast: false }); }
  const grassM = K.std({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.6 }, { wind: 1.0, trans: 0.4, push: 5 });
  K.scatter(grassTuft(8, 5, 10, [0.12, 0.3, 0.12]), grassM, K.n(260), () => {
    const x = K.rand(-115, 115), z = K.rand(-115, 115);
    if (!K.free(x, z, 1) || fbm3(x * 0.04, 5, z * 0.04, 2) < 0.52) return null;
    return { m: mat4(x, 0, z, 0, K.r() * 6, 0, K.rand(0.6, 1.4)) };
  }, { cast: false });
  // shells, pebbles, starfish, small coral heads
  K.scatter(rock(3, 1, 0.3), K.std({ color: 0xffffff, roughness: 0.8 }), K.n(200), () => {
    const x = K.rand(-110, 110), z = K.rand(-110, 110); if (!K.free(x, z, 0)) return null;
    const s = K.rand(0.2, 0.8); return { m: mat4(x, 0.1, z, 0, K.r() * 6, 0, s, s * 0.5, s), c: new THREE.Color(K.pick([0xe8e0d0, 0xa89888, 0xd8b0a0, 0x807870])) };
  }, { cast: false });
  const star = sheet(3, 40, (u, v, p) => { const a = v * 6.2832, k = Math.pow(Math.abs(Math.cos(a * 2.5)), 3); const r = (0.7 + k * 1.8) * u; p.set(Math.cos(a) * r, (1 - u * u) * 0.6, Math.sin(a) * r); }, { flip: true });
  K.scatter(star, K.std({ color: 0xffffff, roughness: 0.7 }), 18, () => { const x = K.rand(-100, 100), z = K.rand(-100, 100); return K.free(x, z, 3) ? { m: mat4(x, 0.05, z, 0, K.r() * 6, 0, K.rand(0.7, 1.3)), c: new THREE.Color(K.pick([0xc05830, 0x40609a, 0xa04858, 0xc08a40])) } : null; }, { cast: false });
  for (let i = 0; i < K.n(70); i++) {
    const x = K.rand(-112, 112), z = K.rand(-112, 112);
    if (!K.free(x, z, 6) || L.feasts.some(f => Math.hypot(f.x - x, f.z - z) < 10) || L.drops.some(f => Math.hypot(f.x - x, f.z - z) < 8)) continue;
    if (Math.abs(x) < 14 && z > 30) continue;
    grow(x, 0, z, K.rand(2.5, 5), [0, 2, 3, 1][i % 4]);
  }

  // ---------------------------------------------------------------- reef walls
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * 6.283 + K.rand(-0.05, 0.05), r = K.rand(140, 200);
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.abs(x) < 50 && z < -100) continue;
    const s = K.rand(18, 38), y = H(x, z);
    const tall = s * K.rand(0.8, 1.8);
    K.add(rockM, rocks[i % 4], mat4(x, y + tall * 0.2, z, 0, i * 2, 0, s, tall, s), 0xd0c8c0, { cast: false, ao: y - 5, aoH: tall });
    for (let j = 0; j < K.n(4); j++) {
      const b = a + Math.PI + K.rand(-1.2, 1.2), up = K.rand(0.2, 0.75);
      grow(x + Math.cos(b) * s * (1 - up * 0.6), y + tall * (0.2 + up * 0.8), z + Math.sin(b) * s * (1 - up * 0.6), K.rand(10, 20));
    }
  }
  // inner rubble line marking the edge
  for (let i = 0; i < 70; i++) {
    const t = (i / 70) * 4, side = t | 0, u = ((t % 1) * 2 - 1) * 120, o = 120 + K.rand(0, 8);
    const [x, z] = [[u, -o], [o, u], [u, o], [-o, u]][side];
    if (side === 0 && Math.abs(u) < 22) continue;
    const s = K.rand(5, 11);
    K.add(rockM, small[i % 4], mat4(x, 1, z, 0, i, 0, s, s * 0.8, s), 0xffffff, { ao: 0 });
    if (i % 2) grow(x, s * 0.5, z, K.rand(7, 12));
  }
  // the way out: a second, grander arch
  for (const k of [-1, 1]) K.add(rockM, rocks[k + 1], mat4(k * 34, 20, -140, 0, k, 0, 16, 40, 16), 0xffffff, { ao: 0, aoH: 30 });
  K.add(rockM, rocks[3], mat4(0, 52, -140, 0, 0, 0, 46, 12, 14));
  for (let i = 0; i < 10; i++) grow(K.rand(-36, 36), 58, -140 + K.rand(-6, 6), K.rand(10, 16));
  K.sprite(0x80e0ff, 1.0, 120, 0, 25, -200, 0.5);

  // ---------------------------------------------------------------- life
  manta(K);
  school(K, K.n(160), 0xb8d8f0, 0.9, [0, 45, -60], 70, 0.12);
  school(K, K.n(90), 0xc0d0e8, 0.7, [-40, 30, 30], 50, -0.16);
  school(K, K.n(26), 0xffc020, 1.5, [50, 14, 10], 22, 0.3);
  school(K, K.n(22), 0xff7030, 1.3, [-60, 12, -20], 20, -0.35);
  school(K, K.n(18), 0x4080ff, 1.4, [10, 16, -70], 18, 0.4);

  const beams = [];
  for (let i = 0; i < 22; i++) beams.push([K.rand(-130, 130), 0, K.rand(-140, 120), K.rand(5, 16), 170]);
  K.beams(beams, 0x90e0ff, 0.16);
  K.motes(K.n(600), { color: 0xc0f0ff, k: 1.2, size: 0.14, box: 70, opacity: 0.5, drift: [0.8, -0.2, 0.4] });
  K.puffs([[-60, 0, 60], [70, 10, 20], [-30, 0, -70], [30, 0, 70], [0, 0, 96]], { per: K.n(18), color: 0xd0f8ff, k: 1.2, size: 0.9, grow: 1.6, rise: 90, spread: 2, life: 7, opacity: 0.7, ring: true, wobble: 1.5 });
  K.nestStyle = { glow: 0xffc070, mound: 0x8a7860 };
}

// A knobbly column that honours a cylindrical collider.
function pillar(r, h, seed) {
  const g = sheet(16, 32, (u, v, p) => {
    const a = v * 6.2832;
    let rr, y;
    if (u < 0.8) { const t = u / 0.8; y = t * (h - 1); rr = r * (1.12 - t * 0.14 - 0.08 * Math.sin(t * 3.14)) + (fbm3(Math.cos(a) * 1.3 + seed, (t * h) / 9, Math.sin(a) * 1.3, 3) - 0.5) * r * 0.7 * (1 - t * 0.6); }
    else { const t = (u - 0.8) / 0.2; y = h - 1 + Math.sin(t * 1.57) * 1; rr = Math.max(0, r * 0.95 * (1 - t)); }
    p.set(Math.cos(a) * rr, y, Math.sin(a) * rr);
  }, { closeV: true });
  return scaleUV(g, (h / 14), Math.round((r * 6.28) / 14) || 1);
}

function staghorn(seed, depth) {
  const r = rng(seed * 31), list = [];
  const grow = (p, d, len, rad, k) => {
    const e = p.clone().addScaledVector(d, len), m = p.clone().lerp(e, 0.5).add(V((r() - 0.5) * len * 0.3, 0, (r() - 0.5) * len * 0.3));
    const tipK = 1 - k / (depth + 1);
    list.push(tube([p, m, e], t => rad * (1 - t * 0.35) * (k === 0 && t > 0.85 ? Math.max(0.2, (1 - t) / 0.15) : 1), 3, 5, { color: (t, c) => { const q = tipK + t / (depth + 1); c.setRGB(0.5 + q * 0.6, 0.5 + q * 0.6, 0.5 + q * 0.75); } }));
    if (k > 0) for (let i = 0; i < (k === depth ? 5 : 3); i++) {
      const nd = d.clone().add(V((r() - 0.5) * 1.5, 0.35 + r() * 0.3, (r() - 0.5) * 1.5)).normalize();
      grow(i === 0 || k === depth ? e : m.clone().lerp(e, r()), nd, len * 0.8, rad * 0.72, k - 1);
    }
  };
  grow(V(0, 0, 0), V(0, 1, 0), 3, 0.8, depth);
  return merge(list);
}
function sponge() {
  const r = rng(5), list = [];
  for (let i = 0; i < 6; i++) {
    const a = i * 2.4, d = i ? 1.6 : 0, h = 4 + r() * 5, rad = 0.8 + r() * 0.5;
    const g = tint(lathe([[rad * 0.8, 0], [rad, h * 0.5], [rad * 1.15, h], [rad * 0.85, h], [rad * 0.7, h - 2]], 10), (x, y, z, nx, ny, nz, c) => c.setScalar(nx * x + nz * z < -0.01 ? 0.25 : 0.5 + (y / h) * 0.6));
    list.push(g.applyMatrix4(mat4(Math.cos(a) * d, 0, Math.sin(a) * d, Math.sin(a) * 0.2 * (i ? 1 : 0), 0, -Math.cos(a) * 0.2 * (i ? 1 : 0))));
  }
  return merge(list);
}
const fanTex = () => once('fanTex', () => {
  const [c, g] = canvas(256), r = rng(12);
  g.strokeStyle = '#fff'; g.lineCap = 'round';
  const br = (x, y, a, len, w, k) => {
    const x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len;
    g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke();
    if (k > 0) { br(x2, y2, a - 0.15 - r() * 0.3, len * 0.82, w * 0.8, k - 1); br(x2, y2, a + 0.15 + r() * 0.3, len * 0.82, w * 0.8, k - 1); if (r() < 0.5) { g.lineWidth = 1.5; g.beginPath(); g.moveTo(x2, y2); g.lineTo(x2 + (r() - 0.5) * 30, y2 + (r() - 0.5) * 20); g.stroke(); } }
  };
  br(128, 256, -1.57, 40, 7, 7); br(128, 250, -2.2, 34, 5, 6); br(128, 250, -0.95, 34, 5, 6);
  return ctex(c);
});
function seaFan(i) {
  const g = sheet(4, 4, (u, v, p) => p.set((u - 0.5) * 12, v * 12, Math.sin(u * 3 + i) * 1.2 * v), { color: (u, v, c) => c.setScalar(0.6 + v * 0.5) });
  return g;
}
function kelpStrand(seed) {
  const r = rng(seed + 70), list = [], H = 26;
  const sway = t => Math.sin(t * 5 + seed) * 1.5;
  const set = g => { const uv = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5, Math.min(1, p.getY(i) / H)); return g; };
  list.push(set(tube([[0, 0, 0], [sway(0.33), H * 0.33, 0], [sway(0.66), H * 0.66, 0], [sway(1), H, 0]], 0.18, 8, 3, { color: (t, c) => c.setRGB(0.2, 0.18, 0.05) })));
  for (let i = 0; i < 12; i++) {
    const t = 0.12 + (i / 12) * 0.88, len = 7 + r() * 4, k = 0.7 + r() * 0.5;
    const g = sheet(5, 1, (u, v, p) => p.set((v - 0.5) * 2.4 * Math.sin(Math.PI * Math.min(1, u * 0.95 + 0.05)), u * len * 0.8, u * len * 0.6 + Math.sin(u * 9) * 0.2), { color: (u, v, c) => c.setRGB((0.16 + u * 0.16) * k, (0.17 + u * 0.12) * k, 0.04) });
    g.applyMatrix4(mat4(sway(t), t * H, 0, 0, i * 2.4, 0));
    list.push(set(g));
  }
  return merge(list);
}

// ---------------------------------------------------------------- manta
function manta(K) {
  const tex = once('mantaTex', () => {
    // left half: back, right half: belly. x across span (0 centre), y nose->tail
    const [c, g] = canvas(512, 256), r = rng(3);
    g.fillStyle = '#1c2630'; g.fillRect(0, 0, 256, 256);
    g.fillStyle = '#c8d0d4'; g.filter = 'blur(6px)'; g.beginPath(); g.moveTo(30, 50); g.quadraticCurveTo(120, 50, 150, 110); g.quadraticCurveTo(90, 100, 40, 120); g.fill(); g.filter = 'none';
    const gr = g.createLinearGradient(256, 0, 512, 0); gr.addColorStop(0, '#eef0ee'); gr.addColorStop(0.7, '#dfe4e6'); gr.addColorStop(1, '#59636c');
    g.fillStyle = gr; g.fillRect(256, 0, 256, 256);
    const tg = g.createLinearGradient(0, 190, 0, 256); tg.addColorStop(0, 'rgba(60,70,80,0)'); tg.addColorStop(1, 'rgba(60,70,80,0.8)'); g.fillStyle = tg; g.fillRect(256, 190, 256, 66);
    g.strokeStyle = '#4a545c'; g.lineWidth = 4; for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(256 + 22, 70 + i * 13); g.lineTo(256 + 52 - i * 2, 76 + i * 13); g.stroke(); }
    g.fillStyle = '#2a3036'; for (let i = 0; i < 26; i++) { g.beginPath(); g.ellipse(262 + r() * 90, 130 + r() * 80, 2 + r() * 5, 2 + r() * 4, r() * 3, 0, 7); g.fill(); }
    const t = ctex(c); t.flipY = false; return t;
  });
  const span = 46;
  const half = (s, top) => {
    const g = sheet(20, 12, (u, v, p) => {
      const x = u * span;
      const lead = 15 - 24 * u ** 1.5 + 5 * Math.sin(u * 3.14), chord = (u < 0.12 ? 30 : 30 * (1 - (u - 0.12) / 0.88) ** 1.1) + 1.2 - 5 * Math.sin(Math.PI * u) * u;
      const z = lead - v * chord;
      const th = (Math.sin(Math.PI * Math.min(1, v * 1.1 + 0.02)) ** 0.8) * (5.5 * (1 - u) ** 2.2 + 0.3);
      p.set(s * x, (top ? th : -th * 0.6) + u * u * 4, z);
    }, { flip: (s > 0) !== top });
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (top ? 0.02 : 0.52) + uv.getX(i) * 0.46, 0.02 + uv.getY(i) * 0.96);
    return g;
  };
  const parts = [half(1, true), half(-1, true), half(1, false), half(-1, false)];
  const fixUV = (g, u, v) => { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, u, v); return g; };
  parts.push(fixUV(tube([[0, 0, -14], [0, 0.5, -30], [0, 0, -48]], t => 0.9 * (1 - t) + 0.1, 8, 5), 0.3, 0.9));
  for (const s of [-1, 1]) parts.push(fixUV(tube([[s * 6, 0, 14], [s * 6.5, -1, 19], [s * 5.5, -2.5, 23]], t => 1.6 - t * 0.8, 6, 6), 0.3, 0.9));
  const geo = merge(parts);
  const flap = `{ float sx = abs(transformed.x)/${span}.; float ph = uTime*1.5 - sx*1.6 + transformed.z*.02;
    transformed.y += sin(ph)*sx*sx*11.; }`;
  const m = K.std({ map: tex, roughness: 0.45, side: THREE.DoubleSide }, { key: 'manta', vert: flap, emit: 'totalEmissiveRadiance += diffuseColor.rgb*vec3(.10,.16,.2);' });
  const mesh = new THREE.Mesh(geo, m); mesh.castShadow = true; mesh.frustumCulled = false;
  const dm = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  dm.onBeforeCompile = sh => { sh.uniforms.uTime = { get value() { return mesh.userData.t; } }; sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + flap); };
  mesh.customDepthMaterial = K.track(dm);
  const g = new THREE.Group(); g.add(mesh); g.rotation.order = 'YXZ'; K.scene.add(g);
  K.manta = g;
  const at = (t, o) => o.set(Math.sin(t) * 70, 50 + Math.sin(t * 2) * 6, Math.sin(t * 2) * 40 - 40);
  const a = V(), b = V();
  K.onUpdate((dt, t) => {
    mesh.userData.t = t;
    if (K.mantaPose) { K.mantaPose(g, t); return; }
    const u = t * 0.07 + 0.6; at(u, a); at(u + 0.01, b);
    g.position.copy(a); g.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
    g.rotation.z = Math.cos(u) * 0.3; g.rotation.x = -(b.y - a.y) * 0.5;
    mesh.position.y = -Math.sin(t * 1.5) * 1.5;
  });
}

function school(K, n, color, size, c, R, speed) {
  const body = loft(6, 6, t => { const k = Math.sin(Math.PI * (0.08 + t * 0.92)) ** 0.8; return { z: -1 + t * 2.2, w: 0.22 * k + 0.02, h: 0.5 * k + 0.03, y: 0 }; }, { color: (u, v, col) => col.setScalar(0.55 + 0.6 * Math.abs(Math.cos(v * 3.14159)) ) });
  const tail = sheet(1, 1, (u, v, p) => p.set(0, (v - 0.5) * (0.2 + u * 0.9), -0.9 - u * 0.7));
  const g = merge([body, tail]);
  const seeds = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) seeds.set([K.r(), K.r(), K.r(), K.r()], i * 4);
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
  const m = K.std({ color, vertexColors: true, roughness: 0.3, metalness: 0.5, side: THREE.DoubleSide }, {
    key: 'fish' + c.join() + speed, vhead: 'attribute vec4 aSeed;',
    vert: `{
      transformed.x += sin(uTime*12. + aSeed.x*40. + transformed.z*2.)*.18*(1.-smoothstep(-1.5,1.,transformed.z));
      transformed *= ${(size).toFixed(2)}*(.7+.6*aSeed.w);
      float t = uTime*${speed.toFixed(3)} + aSeed.x*.9;
      float R = ${R.toFixed(1)}*(.75+.5*aSeed.y);
      vec3 ctr = vec3(${c.map(v => v.toFixed(1)).join(',')});
      vec3 p = ctr + vec3(cos(t)*R, (aSeed.z-.5)*R*.35 + sin(t*3.+aSeed.y*6.)*2., sin(t)*R*.7);
      vec2 fw = normalize(vec2(-sin(t), cos(t)*.7))*sign(${speed.toFixed(3)});
      transformed = p + vec3(fw.y*transformed.x + fw.x*transformed.z, transformed.y, -fw.x*transformed.x + fw.y*transformed.z);
      vNormal = normalize(mat3(viewMatrix)*vec3(fw.y*normal.x + fw.x*normal.z, normal.y, -fw.x*normal.x + fw.y*normal.z));
    }`,
    emit: 'totalEmissiveRadiance += diffuseColor.rgb*.12;',
  });
  const im = new THREE.InstancedMesh(g, m, n); im.frustumCulled = false; K.scene.add(im);
}
