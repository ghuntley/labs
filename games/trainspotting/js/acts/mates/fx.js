// Custom drawing for the signature moments of `mates`. Everything here runs only inside g.gfx().
import { halo } from '../../play/base.js';
import { dispose } from '../leith/kit.js';
import { veil } from '../leith/fx.js';

const NOISE = `float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }`;
const rng = seed => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// Haze hanging in a room.
export function haze(kit, color, density, max = 0.8) {
  const f = kit.view.scene.fog, set = kit.view.set;
  import('../../gfx/materials.js').then(({ fogU }) => { if (kit.view.set !== set) return; f.color.setRGB(...color); f.density = density; fogU.fogX.value.set(0, 0.02, 0, max); });
}

// A soft cone of light hanging down from its origin.
export function beam(kit, len = 6, r0 = 0.08, r1 = 1.0) {
  const { THREE } = kit, geo = new THREE.CylinderGeometry(r0, r1, len, 14, 1, true).translate(0, -len / 2, 0);
  const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uC: { value: new THREE.Color() }, uT: kit.G.uTime },
    vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv=uv; vN=normalize(normalMatrix*normal); vec4 mv=modelViewMatrix*vec4(position,1.); vV=-mv.xyz; gl_Position=projectionMatrix*mv; }',
    fragmentShader: `uniform vec3 uC; uniform float uT; varying vec2 vUv; varying vec3 vN; varying vec3 vV; ${NOISE}
      void main(){ float f=pow(abs(dot(normalize(vN),normalize(vV))),1.8); float l=pow(vUv.y,1.4)*(1.-smoothstep(.95,1.,vUv.y)); float n=.6+.8*vn(vec2(vUv.x*6., vUv.y*4.-uT*.4));
      gl_FragColor=vec4(uC*f*l*n*smoothstep(.6,3.,length(vV)),1.); }` }));
  m.renderOrder = 7; return kit.add(m);
}

// A picture painted once and hung in the world. `lit` takes the room's light; otherwise it glows by `gain`.
export function painted(kit, { x, y, z, ry = 0, w, h }, paint, { px = 1024, gain = 1, lit = false, alpha = false, seed = 5 } = {}) {
  const s = kit.screen(w, h, kit.q.mat < 2 ? Math.min(px, 1024) : px);
  if (lit) { s.mesh.material.dispose(); s.mesh.material = kit.mat({ map: s.tex, roughness: 0.9, transparent: alpha }); }
  else { s.mesh.material.color.setScalar(gain); s.mesh.material.transparent = alpha; }
  if (alpha) s.mesh.material.depthWrite = false;
  s.mesh.position.set(x, y, z); s.mesh.rotation.y = ry;
  paint(s.ctx, s.canvas.width, s.canvas.height, rng(seed)); s.tex.needsUpdate = true;
  return s;
}

// ---------------------------------------------------------------- the Volcano
// Ultraviolet lettering and a setting sun over the lounge.
function loungeWall(c, W, H, r) {
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#050a24'); g.addColorStop(0.6, '#0c1c5a'); g.addColorStop(1, '#2a5ad0');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  for (const [u, s] of [[0.3, 1], [0.78, 0.7]]) {
    const x = W * u, y = H * 1.02, R = H * 0.42 * s;
    for (let i = 0; i < 18; i++) { const a = Math.PI + (i + 0.5) / 18 * Math.PI; c.fillStyle = i % 2 ? 'rgba(255,170,60,.35)' : 'rgba(255,110,40,.25)'; c.beginPath(); c.moveTo(x, y); c.arc(x, y, R * 1.7, a - 0.06, a + 0.06); c.fill(); }
    const sg = c.createRadialGradient(x, y, 0, x, y, R); sg.addColorStop(0, '#ffd070'); sg.addColorStop(0.7, '#e07a30'); sg.addColorStop(1, 'rgba(200,80,30,0)');
    c.fillStyle = sg; c.beginPath(); c.arc(x, y, R, Math.PI, 0); c.fill();
    c.fillStyle = 'rgba(10,20,70,.8)'; for (let i = 0; i < 5; i++) c.fillRect(x - R, y - R * (0.1 + i * 0.16), R * 2, R * (0.07 - i * 0.01));
  }
  const word = (t, u, v, size, ph) => {
    c.font = `900 ${size}px "Arial Rounded MT Bold", "Arial Black", Arial, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    const ws = [...t].map(ch => c.measureText(ch).width * 0.95), tot = ws.reduce((a, b) => a + b, 0); let x = W * u - tot / 2;
    [...t].forEach((ch, i) => {
      const k = (x + ws[i] / 2) / W, y = H * v + Math.sin(k * 22 + ph) * size * 0.28, sc = 0.85 + r() * 0.35;
      c.save(); c.translate(x + ws[i] / 2, y); c.rotate(Math.cos(k * 22 + ph) * 0.18 + (r() - 0.5) * 0.2); c.scale(1, sc * 1.25);
      c.shadowColor = '#4a8aff'; c.shadowBlur = size * 0.3; c.strokeStyle = '#3a70e8'; c.lineWidth = size * 0.16; c.strokeText(ch, 0, 0);
      c.shadowBlur = 0; c.fillStyle = '#7aa8ff'; c.fillText(ch, 0, 0); c.restore(); x += ws[i];
    });
  };
  word('Volcano', 0.5, 0.36, H * 0.36, 0); word('Saturday', 0.13, 0.4, H * 0.24, 2); word('Eruption', 0.87, 0.38, H * 0.24, 4);
  c.fillStyle = 'rgba(0,0,10,.12)'; for (let i = 0; i < 2500; i++) c.fillRect(r() * W, r() * H, 1 + r() * 2, 1 + r() * 2);
}
// Broad black brushwork on ochre, behind the loners' corner.
function brushWall(c, W, H, r) {
  const g = c.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#c89a48'); g.addColorStop(1, '#8a5a24'); c.fillStyle = g; c.fillRect(0, 0, W, H);
  for (let i = 0; i < 60; i++) { c.fillStyle = `rgba(${r() < 0.5 ? '255,220,150' : '90,50,20'},.08)`; c.fillRect(r() * W, r() * H, W * 0.1, H * (0.2 + r() * 0.5)); }
  c.lineCap = 'round';
  for (let k = 0; k < 7; k++) {
    const x0 = W * (0.12 + k * 0.13), y0 = H * (0.25 + r() * 0.3), a0 = (r() - 0.5) * 2.4, bend = (r() - 0.5) * 0.12, w = H * (0.08 + r() * 0.1), dark = k % 3 !== 1;
    for (let b = 0; b < 14; b++) { // bristles of one broad stroke
      let x = x0 + Math.cos(a0 + 1.57) * (b / 13 - 0.5) * w, y = y0 + Math.sin(a0 + 1.57) * (b / 13 - 0.5) * w, a = a0; const n = 12 + r() * 10;
      c.strokeStyle = dark ? `rgba(24,16,10,${0.5 + r() * 0.4})` : `rgba(240,225,190,${0.4 + r() * 0.4})`; c.lineWidth = w / 9; c.beginPath(); c.moveTo(x, y);
      for (let i = 0; i < n; i++) { a += bend; x += Math.cos(a) * H * 0.025; y += Math.sin(a) * H * 0.025; c.lineTo(x, y); } c.stroke();
    }
  }
}

const DISCO = [['#ff3040', [1.2, 0.2, 0.25]], ['#30d060', [0.25, 1.1, 0.4]], ['#ffb030', [1.3, 0.8, 0.2]], ['#4060ff', [0.3, 0.45, 1.4]], ['#e040c0', [1.1, 0.3, 1.0]]];
const SLOW = [['#ff9040', [1.2, 0.6, 0.25]], ['#c05080', [1.0, 0.35, 0.6]]];

// The light show and murals of the `club` set. st: { k (0..1 energy), slow (0..1), key: { p, c, i } | null }.
export function disco(g, st = {}) {
  st.k ??= 1; st.slow ??= 0;
  const spb = 0.5;
  const L = [0, 1].map(i => g.light([0, 3.2, 0], DISCO[i][0], 1, 10));
  const pal = i => st.slow > 0.5 ? SLOW[i % 2] : DISCO[(Math.floor(g.time / spb / 8) + i * 2) % DISCO.length];
  g.every(() => {
    const t = g.time / spb, pulse = Math.exp(-(t % 1) * 3) * (1 - st.slow);
    L.forEach((l, i) => {
      if (st.key && (i === 0 || st.key2)) { const K = i ? st.key2 : st.key; l.p = K.p; l.c = K.c; l.i = K.i; l.r = K.r || 6; return; }
      const a = g.time * 0.7 + i * 3; l.p = [0.3 + Math.sin(a) * 2.6, 3.0, Math.cos(a * 0.8) * 2.6]; l.c = pal(i)[0]; l.i = (0.5 + pulse * 0.5) * st.k; l.r = 10;
    });
  });
  g.gfx(kit => {
    const { THREE, view } = kit, low = kit.q.mat < 2;
    haze(kit, [0.03, 0.025, 0.04], 0.035, 0.7);
    painted(kit, { x: -8.97, y: 2.25, z: 0, ry: Math.PI / 2, w: 11, h: 2 }, loungeWall, { px: 2048, gain: 0.4 });
    painted(kit, { x: 6.6, y: 2.1, z: 8.97, ry: Math.PI, w: 4.4, h: 2 }, brushWall, { px: 1024, lit: true, seed: 9 });
    painted(kit, { x: 8.97, y: 2.1, z: 6.8, ry: -Math.PI / 2, w: 4.2, h: 2 }, brushWall, { px: 1024, lit: true, seed: 21 });

    const spots = [[-3, -5], [0.3, -5], [3.6, -5], [-3, 4.5], [0.3, 4.5], [3.6, 4.5], [-4, -1.5], [4.5, 1.5], [-4, 2], [4.5, -2.5]].slice(0, low ? 6 : 10);
    const beams = spots.map(([x, z]) => { const b = beam(kit, 5.5, 0.08, 0.9); b.position.set(x, 3.95, z); return b; });

    // flecks thrown round the room by the mirror ball
    const n = low ? 90 : 240, P = new Float32Array(n * 3), R = rng(7);
    for (let i = 0; i < n; i++) { const a = R() * 6.283, e = -0.5 + R() * 0.7, d = 7 + R() * 1.5; P.set([Math.cos(a) * Math.cos(e) * d, Math.sin(e) * d * 0.5, Math.sin(a) * Math.cos(e) * d], i * 3); }
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(P, 3));
    const fm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uK: { value: 1 }, uC: { value: new THREE.Color(1, 0.9, 0.8) } },
      vertexShader: 'varying float vA; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); vA=.4+.6*fract(position.x*13.7); gl_PointSize=clamp(160./-mv.z,1.5,8.); gl_Position=projectionMatrix*mv; }',
      fragmentShader: 'uniform float uK; uniform vec3 uC; varying float vA; void main(){ float r=max(0.,1.-length(gl_PointCoord-.5)*2.); gl_FragColor=vec4(uC*r*r*vA*uK,1.); }' });
    const flecks = kit.add(new THREE.Points(pg, fm)); flecks.position.set(0.3, 3.4, -0.2); flecks.frustumCulled = false;
    const glint = halo(kit, [0.5, 0.5, 0.6], 1.6); glint.position.set(0.3, 3.55, -0.2);

    // pools of coloured light sliding over the boards
    const fl = kit.add(new THREE.Mesh(new THREE.PlaneGeometry(8.5, 9.5).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uT: kit.G.uTime, uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() }, uK: { value: 1 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform float uT, uK; uniform vec3 uA, uB; varying vec2 vUv; ${NOISE}
        void main(){ vec2 p=(vUv-.5)*9.; vec3 c=vec3(0.);
          for(int i=0;i<6;i++){ float f=float(i); vec2 o=vec2(sin(uT*.7+f*2.1)*3., cos(uT*.55+f*1.3)*3.2); float d=length(p-o);
            float dots=.55+.45*step(.5, fract(atan(p.y-o.y,p.x-o.x)*1.9+uT)); c+=mix(uA,uB,mod(f,2.))*smoothstep(1.1,.5,d)*dots; }
          gl_FragColor=vec4(c*uK,1.); }` })));
    fl.position.set(0.25, 0.02, -0.25); fl.renderOrder = 3;

    // smoke rolling low across the floor
    const sm = kit.add(new THREE.Mesh(new THREE.PlaneGeometry(11, 12).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uT: kit.G.uTime, uC: { value: new THREE.Color() } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform float uT; uniform vec3 uC; varying vec2 vUv; ${NOISE}
        void main(){ vec2 p=vUv*5.; float n=vn(p+uT*.08)*.6+vn(p*2.3-uT*.12)*.4; float e=smoothstep(.5,.25,length(vUv-.5)); gl_FragColor=vec4(uC*smoothstep(.35,.8,n)*e,1.); }` })));
    sm.position.set(0.3, 0.35, -0.2); sm.renderOrder = 4;
    const sm2 = kit.add(new THREE.Mesh(sm.geometry, sm.material)); sm2.position.set(0.3, 0.8, -0.2); sm2.rotation.y = 1.3; sm2.renderOrder = 4;

    const b0 = kit.G.uBake.value.clone(), b1 = kit.G.uBake2.value.clone();
    return {
      update() {
        const t = g.time / spb, calm = view.motion ?? 1, pulse = Math.exp(-(t % 1) * 3) * (1 - st.slow) * (0.3 + 0.7 * calm), k = st.k, sp = 1 - st.slow * 0.7;
        beams.forEach((b, i) => {
          const C = pal(i)[1], e = (0.16 + 0.22 * pulse) * k * (st.slow > 0.5 || (i + Math.floor(t / 2)) % 3 ? 1 : 0.35), T = g.time * sp;
          b.material.uniforms.uC.value.setRGB(C[0] * e, C[1] * e, C[2] * e);
          const ix = (0.3 - b.position.x) * 0.12, iz = (-0.2 - b.position.z) * 0.12;
          b.rotation.set(-iz + Math.sin(T * 0.9 + i) * 0.35, 0, ix + Math.cos(T * 0.7 + i * 1.7) * 0.35);
        });
        const A = pal(0)[1], B = pal(1)[1];
        fl.material.uniforms.uA.value.setRGB(...A); fl.material.uniforms.uB.value.setRGB(...B); fl.material.uniforms.uK.value = (0.12 + 0.1 * pulse) * k;
        sm.material.uniforms.uC.value.setRGB(A[0] * 0.07 * k + 0.01, A[1] * 0.07 * k + 0.01, A[2] * 0.07 * k + 0.015);
        flecks.rotation.y = g.time * 0.25; fm.uniforms.uK.value = 0.3 + st.slow * 0.7; fm.uniforms.uC.value.setRGB(1, 0.9 - st.slow * 0.2, 0.8 - st.slow * 0.3);
        const w = 0.85 + pulse * 0.2;
        kit.G.uBake.value.setRGB(b0.r * w, b0.g * w, b0.b * w); kit.G.uBake2.value.setRGB(b1.r * (1 + st.slow * 0.2), b1.g, b1.b * (1 - st.slow * 0.2));
      },
      dispose() { kit.G.uBake.value.copy(b0); kit.G.uBake2.value.copy(b1); pg.dispose(); fm.dispose(); dispose(kit); },
    };
  });
  return st;
}

// A wash of colour over the frame. st.k 0..1.
export function tint(g, st, color = [1, 0.5, 0.2]) {
  return g.gfx(kit => {
    const u = veil(kit, 'float r = length(vUv - .5) * 1.4; c = vec4(uC * uK * (.4 + r), 1.);', { uK: { value: 0 }, uC: { value: new kit.THREE.Vector3(...color) } }, true);
    return { update: () => { u.uK.value = st.k; }, dispose: () => dispose(kit) };
  });
}

// ---------------------------------------------------------------- the morning after
// A sheet stretched between two people's hands. st: { on, strain 0..1 }.
export function sheet(g, a, b, st) {
  return g.gfx(kit => {
    const { THREE } = kit, nu = 18, nv = 10, geo = new THREE.PlaneGeometry(1, 1, nu, nv), pos = geo.attributes.position;
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), R = rng(3);
    x.fillStyle = '#e0a8b0'; x.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 40; i++) { x.fillStyle = i % 2 ? '#f4d8dc' : '#c88090'; x.beginPath(); x.arc(R() * 128, R() * 128, 3 + R() * 3, 0, 7); x.fill(); }
    x.fillStyle = 'rgba(90,60,25,.55)'; for (let i = 0; i < 9; i++) { x.beginPath(); x.ellipse(50 + R() * 28, 50 + R() * 28, 6 + R() * 8, 5 + R() * 6, R() * 3, 0, 7); x.fill(); }
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const m = kit.add(new THREE.Mesh(geo, kit.mat({ map: tex, side: THREE.DoubleSide, roughness: 0.95 }))); m.frustumCulled = false; m.castShadow = true;
    const A = new THREE.Vector3(), B = new THREE.Vector3(), t1 = new THREE.Vector3(), side = new THREE.Vector3(); let t = 0;
    const hands = (id, o) => { const f = kit.figure(id), p = g.who(id); if (f?.bonePos) { f.bonePos('handL', o); f.bonePos('handR', t1); o.lerp(t1, 0.5); } else o.set(p.x + Math.sin(p.ry) * 0.4, p.y + 1.1, p.z + Math.cos(p.ry) * 0.4); };
    return { update(dt) {
      m.visible = !!st.on; if (!m.visible) return; t += dt; hands(a, A); hands(b, B);
      side.subVectors(B, A).setY(0).normalize(); side.set(-side.z, 0, side.x);
      const k = st.strain || 0;
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        const u = i / nu, v = j / nv - 0.5, mid = Math.sin(u * Math.PI), w = 0.22 + mid * (1.05 - k * 0.3);
        const fold = Math.sin(v * 18 + u * 5) * 0.07 * mid + Math.sin(t * 25 + u * 9) * 0.012 * k * mid;
        const sag = mid * (0.4 - k * 0.25) + (v + 0.2) * mid * 0.7;
        pos.setXYZ(j * (nu + 1) + i, A.x + (B.x - A.x) * u + side.x * v * w, A.y + (B.y - A.y) * u - sag + fold, A.z + (B.z - A.z) * u + side.z * v * w);
      }
      pos.needsUpdate = true; geo.computeVertexNormals();
    }, dispose: () => dispose(kit) };
  });
}

// Four ragged splats in a 2x2 atlas: a lumpy core smeared one way, spatter thrown off it and, on the lower pair, runs.
function splatAtlas(THREE) {
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N * 2; const x = c.getContext('2d'), R = rng(17);
  const dot = (px, py, r, a = 0, k = 1) => { x.beginPath(); x.ellipse(px, py, r * k, r, a, 0, 7); x.fill(); };
  const ink = (a = 0.9, l = 0) => `rgba(${62 + l | 0},${40 + l * 0.7 | 0},${16 + l * 0.3 | 0},${a})`;
  for (let n = 0; n < 4; n++) {
    x.save(); x.translate((n % 2) * N, Math.floor(n / 2) * N); x.beginPath(); x.rect(4, 4, N - 8, N - 8); x.clip(); x.lineCap = 'round';
    const runs = n >= 2, cx = N / 2 + (R() - 0.5) * 20, cy = runs ? N * 0.34 : N / 2, dir = R() * 6.283, lumps = [];
    for (let i = 0; i < 26; i++) { const d = (R() - 0.3) * 70, o = (R() - 0.5) * 40 * (1 - Math.abs(d) / 90); lumps.push([cx + Math.cos(dir) * d - Math.sin(dir) * o, cy + (Math.sin(dir) * d + Math.cos(dir) * o) * 0.8, 6 + R() * 16 * (1 - Math.abs(d) / 80)]); }
    x.fillStyle = ink(0.35, 40); for (const [a, b, r] of lumps) dot(a, b, r * 1.35, dir, 1.4);
    x.fillStyle = ink(0.92, 10); for (const [a, b, r] of lumps) dot(a, b, r, dir + (R() - 0.5), 1 + R() * 0.6);
    x.fillStyle = ink(0.9, -14); for (const [a, b, r] of lumps) if (R() < 0.5) dot(a + 2, b + 2, r * 0.55, dir, 1.3);
    for (let i = 0; i < 9; i++) { // short thrown tails
      const [a, b] = lumps[i], q = dir + (R() - 0.5) * 2.6 + (R() < 0.3 ? 3.14 : 0), L = 15 + R() * 35, w = 3 + R() * 5, ca = Math.cos(q), sa = Math.sin(q);
      x.fillStyle = ink(0.9, 10); x.beginPath(); x.moveTo(a - sa * w, b + ca * w); x.quadraticCurveTo(a + ca * L * 0.6, b + sa * L * 0.6, a + ca * L, b + sa * L); x.lineTo(a + sa * w, b - ca * w); x.fill();
      dot(a + ca * (L + 5), b + sa * (L + 5), w * 0.45, q, 1.6);
    }
    for (let i = 0; i < 70; i++) { const q = dir + (R() - 0.5) * (R() < 0.7 ? 2.2 : 6.3), d = 30 + R() * 85; x.fillStyle = ink(0.5 + R() * 0.45, R() * 35); dot(cx + Math.cos(q) * d, cy + Math.sin(q) * d, 0.8 + R() * R() * 4.5, q, 1 + R() * 1.6); }
    if (runs) for (let i = 0; i < 3 + n; i++) {
      const [a, b] = lumps[(R() * lumps.length) | 0], L = 25 + R() * R() * 110, w = 2.5 + R() * 7; let px = a;
      x.strokeStyle = x.fillStyle = ink(0.88, 6); x.lineWidth = w; x.beginPath(); x.moveTo(px, b);
      for (let d = 0; d <= L; d += 10) { px += (R() - 0.5) * 3; x.lineTo(px, b + d); } x.stroke(); dot(px, b + L, w * 0.8, 1.57, 1.3);
    }
    x.restore();
  }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; return tex;
}

// The contents of the sheets, flung across the kitchen and left where they land. Call st.go(x, y, z).
// `marks` are extra splats placed by hand: [x, y, z, axis (0 wall facing X, 1 floor, 2 wall facing Z), size].
// `onto(end)` may move a landing place onto furniture, or return null where there is nothing to land on.
export function splatter(g, st, { box = [-1, -2.8, 5.2, 2.8], top = 2.7, table = null, marks = [], onto = e => e } = {}) {
  st.go = (x, y, z) => { st.at = [x, y, z]; st.t = 0; };
  g.every(dt => { if (st.at) st.t += dt; });
  return g.gfx(kit => {
    const { THREE } = kit, n = kit.q.mat < 2 ? 70 : 140, R = rng(11);
    const mat = kit.mat({ color: 0x4a2e14, roughness: 0.35 });
    const mesh = kit.add(new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), mat, n)); mesh.frustumCulled = false; mesh.visible = false;
    const bits = Array.from({ length: n }, () => { const a = R() * 6.283, s = 1.5 + R() * 4.5; return { v: [Math.cos(a) * s + 1.5, 1 + R() * 3.5, Math.sin(a) * s], r: 0.01 + R() * R() * 0.03, sp: R() * 6 }; });
    // where each one ends up
    let from = null;
    const land = b => {
      let [x, y, z] = from, [vx, vy, vz] = b.v, t = 0; const h = 1 / 60;
      for (; t < 4; t += h) {
        vy -= 9.8 * h; x += vx * h; y += vy * h; z += vz * h;
        if (table && vy < 0 && y < table[1] && Math.hypot(x - table[0], z - table[2]) < table[3]) { b.end = [x, table[1], z, 1]; break; }
        if (y < 0.01) { b.end = [x, 0.01, z, 1]; break; } if (y > top) { b.end = [x, top - 0.01, z, 1]; break; }
        if (x < box[0] + 0.07 || x > box[2] - 0.01) { b.end = [Math.min(box[2] - 0.01, Math.max(box[0] + 0.07, x)), y, z, 0]; break; }
        if (z < box[1] + 0.01 || z > box[3] - 0.01) { b.end = [x, y, Math.min(box[3] - 0.01, Math.max(box[1] + 0.01, z)), 2]; break; }
      }
      b.T = t; b.end = onto(b.end || [x, 0.01, z, 1]) || [x + (x > 0 ? 0.3 : 0), 0.01, z, 1];
    };
    const tex = splatAtlas(THREE), smat = kit.mat({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    let stains = null, quads = [];
    const build = () => {
      if (stains) { stains.removeFromParent(); stains.geometry.dispose(); }
      const r = rng(23); quads = [];
      bits.forEach((b, i) => { if (i % 2 === 0 || b.end[3] !== 1) quads.push({ at: b.end, s: 0.16 + b.r * 11, t: b.T }); });
      for (const [x, y, z, ax, s] of marks) quads.push({ at: [x, y, z, ax], s, t: 0.35 + r() * 0.4 });
      quads.sort((a, b) => a.t - b.t);
      const P = new Float32Array(quads.length * 12), U = new Float32Array(quads.length * 8), I = [];
      quads.forEach((q, i) => {
        const [x, y, z, ax] = q.at, wall = ax !== 1, tile = (wall && r() < 0.5 ? 2 : 0) + (r() < 0.5 ? 1 : 0), ang = tile > 1 ? (r() - 0.5) * 0.4 : r() * 6.283, mir = r() < 0.5 ? -1 : 1, h = q.s / 2, ca = Math.cos(ang), sa = Math.sin(ang), o = (i % 7) * 0.0008;
        [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([u, v], k) => {
          const a = (u * mir * ca - v * sa) * h, b = (u * sa + v * ca) * h;
          P.set(ax === 1 ? [x + a, y + (y > 2 ? -o : o), z + b] : ax === 0 ? [x + (x > 2 ? -o : o), y + b, z + a] : [x + a, y + b, z + (z > 0 ? -o : o)], i * 12 + k * 3);
          U.set([(tile % 2 + (u + 1) / 2) / 2, (1 - Math.floor(tile / 2) + (v + 1) / 2) / 2], i * 8 + k * 2);
        });
        I.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
      });
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(U, 2)); geo.setIndex(I); geo.computeVertexNormals();
      stains = kit.add(new THREE.Mesh(geo, smat)); stains.frustumCulled = false; stains.renderOrder = 2;
    };
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3();
    return { update() {
      mesh.visible = !!st.at; if (stains) stains.visible = !!st.at; if (!st.at) return;
      if (from !== st.at) { from = st.at; bits.forEach(land); build(); }
      let shown = 0; while (shown < quads.length && quads[shown].t <= st.t) shown++;
      stains.geometry.setDrawRange(0, shown * 6);
      bits.forEach((b, i) => {
        const t = Math.min(st.t, b.T), r = b.r;
        if (st.t >= b.T) { P.set(b.end[0], b.end[1], b.end[2]); const f = i % 3 ? 0 : r * 0.7, th = i % 3 ? 0 : r * 0.35, l = 1 + (b.sp % 1.5); S.set(b.end[3] === 0 ? th : f * l, b.end[3] === 1 ? th : f, b.end[3] === 2 ? th : f); }
        else { P.set(from[0] + b.v[0] * t, from[1] + b.v[1] * t - 4.9 * t * t, from[2] + b.v[2] * t); S.set(r, r, r * 1.3); }
        mesh.setMatrixAt(i, M.compose(P, Q, S));
      });
      mesh.instanceMatrix.needsUpdate = true;
    }, dispose: () => { mesh.dispose(); tex.dispose(); smat.dispose(); dispose(kit); } };
  });
}

// A clean notice in the video shop door.
export function closed(g) {
  return g.gfx(kit => {
    painted(kit, { x: -8.92, y: 1.62, z: 20, ry: Math.PI / 2, w: 0.7, h: 0.48 }, (c, W, H) => {
      c.fillStyle = '#f2f0e8'; c.fillRect(0, 0, W, H); c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillStyle = '#b01818'; c.font = `bold ${H * 0.34}px Arial`; c.fillText('CLOSED', W / 2, H * 0.36);
      c.fillStyle = '#222'; c.font = `bold ${H * 0.2}px Arial`; c.fillText('Opens 11am', W / 2, H * 0.74);
    }, { px: 256, gain: 0.7 });
    return { dispose: () => dispose(kit) };
  });
}

// ---------------------------------------------------------------- the falling glass
// An empty pint glass, drawn so that its edges, rim and dregs read against a dark room.
// Follows `st` ({ x, y, z, rx, ry, rz, s, off }), or someone's right hand while `st.hand` names them.
export function pintGlass(g, st) {
  return g.gfx(kit => {
    const { THREE } = kit, grp = kit.add(new THREE.Group());
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec3 vN; varying vec3 vV; varying vec3 vP; void main(){ vP=position; vN=normalize(normalMatrix*normal); vec4 mv=modelViewMatrix*vec4(position,1.); vV=-mv.xyz; gl_Position=projectionMatrix*mv; }',
      fragmentShader: `varying vec3 vN; varying vec3 vV; varying vec3 vP; ${NOISE}
        void main(){ vec3 n=normalize(vN); if(!gl_FrontFacing) n=-n; vec3 v=normalize(vV); float f=pow(1.-abs(dot(n,v)),3.);
          float a=atan(vP.z,vP.x); float lace=smoothstep(.55,.75,vn(vec2(a*3.,vP.y*60.)))*smoothstep(-.05,.04,vP.y);
          float s1=pow(max(dot(reflect(-v,n),normalize(vec3(-.6,.5,.6))),0.),24.); float s2=pow(max(dot(reflect(-v,n),normalize(vec3(.8,.1,.4))),0.),40.);
          float rim=smoothstep(.064,.07,vP.y)+smoothstep(-.058,-.066,vP.y)*.6;
          vec3 c=vec3(.9,.75,.6)*(.01+f*.3)+vec3(1.,.8,.55)*s1*.9+vec3(.7,.8,1.)*s2*.5+vec3(.9,.85,.75)*(lace*.04+rim*.22);
          gl_FragColor=vec4(c*(gl_FrontFacing?1.:.35),1.); }` });
    const prof = [[0, -0.07], [0.03, -0.07], [0.033, -0.066], [0.04, 0.03], [0.045, 0.045], [0.043, 0.058], [0.044, 0.07], [0.042, 0.07], [0.031, -0.058], [0, -0.058]].map(([r, y]) => new THREE.Vector2(r, y));
    const body = new THREE.Mesh(new THREE.LatheGeometry(prof, 32), mat); body.renderOrder = 8; grp.add(body);
    const dregs = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.03, 0.012, 20), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.55, 0.28, 0.05), transparent: true, opacity: 0.85 }));
    dregs.position.y = -0.052; grp.add(dregs);
    const froth = new THREE.Mesh(new THREE.TorusGeometry(0.029, 0.004, 6, 24).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.7, 0.62, 0.5) }));
    froth.position.y = -0.046; grp.add(froth);
    // drops hanging in the air behind it
    const drops = new THREE.Group(); kit.add(drops); const R = rng(4), dg = new THREE.SphereGeometry(1, 8, 6), dm = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.9, 0.55, 0.18), transparent: true, opacity: 0.8 });
    for (let i = 0; i < 8; i++) { const d = new THREE.Mesh(dg, dm), u = R(); d.position.set((R() - 0.5) * 0.2, u * 0.35 + 0.05, u * 0.3 + (R() - 0.5) * 0.1); d.scale.setScalar(0.003 + R() * 0.005); d.scale.y *= 1.5; drops.add(d); }
    const v = new THREE.Vector3(), w = new THREE.Vector3();
    return { update() {
      grp.visible = !st.off; drops.visible = !st.off && !!st.drops;
      if (st.hand) { const f = kit.figure(st.hand); if (!f?.bonePos) return; f.bonePos('handR', v); f.bonePos('fingersR', w); grp.position.copy(w).add(v.set(0, 0.04, 0)); grp.rotation.set(0, 0, 0); grp.scale.setScalar(1); return; }
      grp.position.set(st.x, st.y, st.z); grp.rotation.set(st.rx || 0, st.ry || 0, st.rz || 0, 'YXZ'); grp.scale.setScalar(st.s || 1); drops.position.copy(grp.position);
    }, dispose: () => dispose(kit) };
  });
}
