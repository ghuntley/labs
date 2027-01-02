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
