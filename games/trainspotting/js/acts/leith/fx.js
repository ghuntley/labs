// Custom drawing for the signature moments of `leith` and `mates`. Everything here runs only inside g.gfx().
import { halo } from '../../play/base.js';
import { dispose } from './kit.js';

const NOISE = `float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
float caus(vec2 p, float t){ vec2 q=p; float c=0.; for(int i=0;i<3;i++){ q += vec2(sin(q.y*1.7+t*.7+float(i)), cos(q.x*1.3-t*.6+float(i)*2.))*.6; c += abs(sin(q.x*2.+t*.4)*sin(q.y*2.-t*.3)); } return pow(1.-c/3., 4.); }`;

// A full-screen layer. `frag` sets vec4 c from vUv; uniforms are floats or THREE.Vector3/Color.
export function veil(kit, frag, uniforms = {}, add = false) {
  const { THREE } = kit;
  const decl = Object.keys(uniforms).map(k => `uniform ${typeof uniforms[k].value === 'number' ? 'float' : 'vec3'} ${k};`).join(' ');
  const m = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { uT: kit.G.uTime, uA: { value: 1.78 }, ...uniforms }, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform float uT, uA; ${decl} varying vec2 vUv; ${NOISE} void main(){ vec4 c = vec4(0.0); vec2 p = (vUv - .5) * vec2(uA, 1.0); ${frag} gl_FragColor = c; }` });
  const q = kit.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m)); q.frustumCulled = false; q.renderOrder = 50;
  q.onBeforeRender = () => { m.uniforms.uA.value = kit.camera.aspect; };
  return m.uniforms;
}
// The twin circles of a pair of binoculars. st.k 0..1.
export function binoculars(g, st) {
  return g.gfx(kit => {
    const u = veil(kit, 'float s = min(1., uA); vec2 q = p / s; float r = min(length(q - vec2(.2, 0.)), length(q + vec2(.2, 0.))); c = vec4(0., 0., 0., smoothstep(.36, .42, r) * uK);', { uK: { value: 0 } });
    return { update: () => { u.uK.value = st.k; }, dispose: () => dispose(kit) };
  });
}
// A tinted vignette whose strength follows st.k.
export function vignette(g, st, color = [0, 0, 0]) {
  return g.gfx(kit => {
    const u = veil(kit, 'float r = length(vUv - .5) * 1.4; c = vec4(uC, clamp(smoothstep(.35, 1.1, r) * uK + max(uK - 1., 0.), 0., 1.));', { uK: { value: 0 }, uC: { value: new kit.THREE.Vector3(...color) } });
    return { update: () => { u.uK.value = st.k; }, dispose: () => dispose(kit) };
  });
}

// ---------------------------------------------------------------- the sea under the toilet
export function sea(g, { top = 30, mouth = [0, 0], st = {} } = {}) {
  return g.gfx(kit => {
    const { THREE, view } = kit, low = view.q.mat < 2, fog = view.scene.fog;
    const deepC = new THREE.Color(0.004, 0.05, 0.11), midC = new THREE.Color(0.01, 0.16, 0.27);
    fog.color.copy(midC); fog.density = 0.03; view.sky.mesh.visible = false;
    const uT = kit.G.uTime, uK = { value: 1 };
    const dome = kit.add(new THREE.Mesh(new THREE.SphereGeometry(300, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uT, uK },
      vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: `uniform float uT, uK; varying vec3 vD; ${NOISE}
        void main(){ vec3 d = normalize(vD); float h = d.y;
          vec3 c = mix(vec3(.002,.025,.06), vec3(.01,.16,.27), smoothstep(-.5,.05,h)); c = mix(c, vec3(.07,.36,.52), smoothstep(.1,.95,h));
          float a = atan(d.x, d.z); float r = vn(vec2(a*9., uT*.15)) * vn(vec2(a*23.+3., uT*.25));
          c += vec3(.06,.2,.26) * r * 1.8 * smoothstep(-.1,.7,h); gl_FragColor = vec4(c*uK, 1.); }` })));
    dome.renderOrder = -1; dome.frustumCulled = false;

    // the underside of the surface, brightest over the way out
    const surf = kit.add(new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uT, uM: { value: new THREE.Vector2(...mouth) } },
      vertexShader: 'varying vec3 vW; void main(){ vW = (modelMatrix*vec4(position,1.)).xyz; gl_Position = projectionMatrix*viewMatrix*vec4(vW,1.); }',
      fragmentShader: `uniform float uT; uniform vec2 uM; varying vec3 vW; ${NOISE}
        void main(){ vec2 q = vW.xz - uM; float r = length(q*vec2(1.,.8)); float k = caus(vW.xz*.35, uT);
          float win = smoothstep(40., 4., r); float eye = smoothstep(4.5, 1.5, r);
          vec3 c = vec3(.05,.3,.42)*(.5+k*1.5)*win + vec3(.8,1.3,1.5)*eye*(.8+k*.6) + vec3(.1,.4,.5)*exp(-r*.08);
          gl_FragColor = vec4(c, clamp(win*.9+eye, 0., 1.)); }` })));
    surf.position.y = top + 1.2; surf.renderOrder = 1;

    // shafts of light fanning down from the mouth
    const rays = kit.add(new THREE.Group()); rays.position.set(mouth[0], top + 1, mouth[1]);
    const rayMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uT },
      vertexShader: 'varying vec2 vUv; varying float vF; void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.); vec3 n=normalize(mat3(modelMatrix)*normal); vF=abs(dot(n,normalize(cameraPosition-w.xyz))); gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: `uniform float uT; varying vec2 vUv; varying float vF; ${NOISE}
        void main(){ float s = vn(vec2(vUv.x*14., uT*.3)); float a = pow(vUv.y, 1.6) * pow(vF, 2.) * (.4+s); gl_FragColor = vec4(vec3(.25,.6,.75)*a*.22, 1.); }` });
    const rayGeo = new THREE.CylinderGeometry(0.6, 4.5, 34, 16, 1, true).translate(0, -17, 0);
    for (let i = 0; i < (low ? 5 : 9); i++) { const m = new THREE.Mesh(rayGeo, rayMat); m.rotation.set(Math.sin(i * 2.4) * 0.35, i, Math.cos(i * 1.7) * 0.35); m.scale.setScalar(0.6 + (i % 3) * 0.25); m.renderOrder = 3; rays.add(m); }
    const glow = halo(kit, [0.3, 0.6, 0.8], 14); glow.position.set(mouth[0], top, mouth[1]);

    // caustics crawling over the bed
    let caus = null;
    if (view.land?.mesh) {
      caus = kit.add(new THREE.Mesh(view.land.mesh.geometry, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, uniforms: { uT },
        vertexShader: 'varying vec3 vW; void main(){ vW=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }',
        fragmentShader: `uniform float uT; varying vec3 vW; ${NOISE} void main(){ float d = length(vW-cameraPosition); float k = caus(vW.xz*.9, uT*1.3); gl_FragColor = vec4(vec3(.2,.55,.7)*k*.3*exp(-d*.05), 1.); }` })));
      caus.userData.m = 'shared';
    }

    // drifting motes wrapped round the camera
    const n = low ? 400 : 1100, a = new Float32Array(n * 3); for (let i = 0; i < a.length; i++) a[i] = Math.random() * 40;
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(a, 3));
    const motes = kit.add(new THREE.Points(pg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT },
      vertexShader: 'uniform float uT; varying float vA; void main(){ vec3 p = position + vec3(sin(uT*.3+position.y)*.5, uT*.15, cos(uT*.25+position.x)*.5); p = mod(p - cameraPosition + 20., 40.) - 20. + cameraPosition; vec4 mv = viewMatrix*vec4(p,1.); vA = smoothstep(20., 4., -mv.z)*smoothstep(.3,1.5,-mv.z); gl_PointSize = clamp(40./-mv.z, 1., 7.); gl_Position = projectionMatrix*mv; }',
      fragmentShader: 'varying float vA; void main(){ float r = length(gl_PointCoord-.5)*2.; gl_FragColor = vec4(vec3(.4,.7,.8)*max(0.,1.-r)*vA*.6, 1.); }' })));
    motes.frustumCulled = false;

    // kelp swaying in clumps
    const kelpN = low ? 90 : 220, kg = new THREE.PlaneGeometry(0.4, 1, 1, 10).translate(0, 0.5, 0);
    { const a = kg.attributes.position; for (let i = 0; i < a.count; i++) { const y = a.getY(i), w = Math.sin(Math.min(1, y * 1.05 + 0.08) * Math.PI) * (0.75 + 0.25 * Math.sin(y * 40)); a.setX(i, a.getX(i) * w + Math.sin(y * 9) * 0.12); a.setZ(i, Math.cos(y * 7) * 0.15); } }
    const km = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uT, uF: { value: fog.color } },
      vertexShader: `uniform float uT; varying float vH; varying float vD; void main(){ vec4 o = instanceMatrix*vec4(0,0,0,1); vec4 w = modelMatrix*instanceMatrix*vec4(position,1.); float h = position.y; vH=h;
        w.x += sin(uT*.8+o.x+h*2.)*h*h*1.2; w.z += cos(uT*.6+o.z+h*1.5)*h*h*.9; vD = length(w.xyz-cameraPosition); gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: 'uniform vec3 uF; varying float vH; varying float vD; void main(){ vec3 c = mix(vec3(.005,.03,.035), vec3(.03,.13,.12), vH); gl_FragColor = vec4(mix(c, uF, 1.-exp(-vD*.035)), 1.); }' });
    const kelp = kit.add(new THREE.InstancedMesh(kg, km, kelpN)); const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    const clumps = [[-18, -6], [18, -10], [-4, -30], [6, 6], [-16, 12], [22, 0], [-26, -20], [10, -32], [-8, 2], [4, -14]];
    for (let i = 0; i < kelpN; i++) { const c = clumps[i % clumps.length], x = c[0] + (Math.random() - 0.5) * 7, z = c[1] + (Math.random() - 0.5) * 7; Q.setFromAxisAngle(up, Math.random() * 6.3); M.compose(P.set(x, g.w.height(x, z) - 0.2, z), Q, S.set(0.7 + Math.random(), 3 + Math.random() * 6, 1)); kelp.setMatrixAt(i, M); }
    kelp.frustumCulled = false;

    // a shoal wheeling between the stacks
    const fn = low ? 40 : 90, fg = new THREE.ConeGeometry(0.12, 0.6, 4).rotateX(Math.PI / 2).scale(0.5, 1, 1);
    const fish = kit.add(new THREE.InstancedMesh(fg, new THREE.MeshBasicMaterial({ color: new THREE.Color(0.12, 0.3, 0.4) }), fn)); fish.frustumCulled = false;
    const F = Array.from({ length: fn }, (_, i) => ({ o: Math.random() * 0.9, r: 9 + Math.random() * 4, y: (i % 2 ? 9 : 16) + Math.random() * 3, c: i % 2 ? [-6, -8] : [10, -12], ph: Math.random() * 6 }));
    const E = new THREE.Euler();
    // columns of bubbles rising off the bed
    const bn = low ? 80 : 200, ba = new Float32Array(bn * 3), vents = [[-12, -12], [13, -20], [-5, -4], [2, -6], [8, -12], [-16, 4]];
    for (let i = 0; i < bn; i++) { const v = vents[i % vents.length]; ba.set([v[0] + 1.5 + Math.random() * 0.6, Math.random() * top, v[1] + Math.random() * 0.6], i * 3); }
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.BufferAttribute(ba, 3));
    const bub = kit.add(new THREE.Points(bg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT },
      vertexShader: `uniform float uT; varying float vA; void main(){ vec3 p = position; p.y = mod(p.y + uT*(1.2+fract(p.x*7.)), ${top.toFixed(1)}); p.x += sin(uT*3.+position.y)*.15; vec4 mv=viewMatrix*vec4(p,1.); vA=exp(mv.z*.04); gl_PointSize=clamp(90./-mv.z,1.,14.); gl_Position=projectionMatrix*mv; }`,
      fragmentShader: 'varying float vA; void main(){ float r=length(gl_PointCoord-.5)*2.; float a=smoothstep(1.,.8,r)*(.25+smoothstep(.5,.9,r)); gl_FragColor=vec4(vec3(.5,.8,.9)*a*vA,1.); }' })));
    bub.frustumCulled = false;

    let t = 0;
    return {
      update(dt) {
        t += dt; const cam = kit.camera.position; dome.position.copy(cam);
        const k = Math.min(1, Math.max(0, cam.y / top)); fog.color.copy(deepC).lerp(midC, 0.35 + k * 0.65); fog.density = 0.032 - k * 0.008;
        uK.value = st.k ?? 1; rays.rotation.y = t * 0.03;
        for (let i = 0; i < fn; i++) { const f = F[i], an = t * 0.25 + f.o; P.set(f.c[0] + Math.cos(an) * f.r, f.y + Math.sin(t + f.ph) * 0.4, f.c[1] + Math.sin(an) * f.r); Q.setFromEuler(E.set(0, -an + Math.sin(t * 8 + f.ph) * 0.15, 0)); fish.setMatrixAt(i, M.compose(P, Q, S.set(1, 1, 1))); }
        fish.instanceMatrix.needsUpdate = true;
      },
      dispose() { view.sky.mesh.visible = true; pg.dispose(); bg.dispose(); motes.material.dispose(); bub.material.dispose(); caus?.material.dispose(); kelp.dispose(); fish.dispose(); dispose(kit); },
    };
  });
}

// A whirlpool on the surface of the bowl. st.k 0..1.
export function whirl(g, at, r, st) {
  return g.gfx(kit => {
    const { THREE } = kit;
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: kit.G.uTime, uK: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform float uT, uK; varying vec2 vUv; ${NOISE}
        void main(){ vec2 p=vUv*2.-1.; float r=length(p); float a=atan(p.y,p.x); float s=sin(a*4.+log(r+.05)*9.-uT*9.)*.5+.5; float n=vn(vec2(a*3.+uT*2., r*8.-uT*3.));
          vec3 c = mix(vec3(.05,.04,.02), vec3(.02,.25,.4), uK*smoothstep(1.,.2,r)); c += vec3(.5,.6,.6)*pow(s,4.)*.35*(.4+n)*uK; c *= smoothstep(0.,.35,r);
          gl_FragColor=vec4(c, smoothstep(1.,.85,r)*min(1.,uK*3.)); }` });
    const d = kit.add(new THREE.Mesh(new THREE.CircleGeometry(r, 40).rotateX(-Math.PI / 2), m)); d.position.set(at[0], at[1], at[2]); d.scale.z = 1.25; d.renderOrder = 4;
    return { update: () => { m.uniforms.uK.value = st.k; }, dispose: () => dispose(kit) };
  });
}

// The rush down the pipe: rings of light streaming past.
export function tunnel(g, st) {
  return g.gfx(kit => {
    const u = veil(kit, `float r=length(p); float a=atan(p.y,p.x); float z=1./(r+.08); float s=vn(vec2(a*6., z*1.5-uT*14.)); float ring=sin(z*6.-uT*30.)*.5+.5;
      vec3 col = mix(vec3(.01,.06,.12), vec3(.2,.7,.9), pow(s,3.)*1.5 + ring*.15) * smoothstep(0.,.5,r); col += vec3(.6,.9,1.)*exp(-r*6.)*uK; c=vec4(col, clamp(uK,0.,1.));`, { uK: { value: 0 } });
    return { update: () => { u.uK.value = st.k; }, dispose: () => dispose(kit) };
  });
}

// A live picture on a television. `paint(ctx, w, h, t)` redraws it a few times a second.
// Where the screen of a `tv(m, w)` from the set kit sits, given where that set stands.
export function crt(x, y, z, ry = 0, w = 0.6, rx = 0) {
  const f = w * 0.21 + 0.032, u = w * 0.4, s = -w * 0.08, ff = f * Math.cos(rx) + u * Math.sin(rx), uu = u * Math.cos(rx) - f * Math.sin(rx);
  return { x: x + Math.sin(ry) * ff + Math.cos(ry) * s, y: y + uu, z: z + Math.cos(ry) * ff - Math.sin(ry) * s, ry, rx, w: w * 0.7, h: w * 0.59 };
}
export function telly(g, { x, y, z, ry = 0, rx = 0, w = 0.3, h = 0.22 }, paint, { fps = 12, gain = 1.3, st = {} } = {}) {
  return g.gfx(kit => {
    const s = kit.screen(w, h, 256); s.mesh.position.set(x, y, z); s.mesh.rotation.set(rx, ry, 0, 'YXZ'); s.mesh.material.color.setScalar(gain);
    let t = 0, acc = 1;
    return { update(dt) { t += dt; acc += dt; s.mesh.visible = st.on !== false; if (acc < 1 / fps || !s.mesh.visible) return; acc = 0; const c = s.ctx, W = s.canvas.width, H = s.canvas.height; paint(c, W, H, t, st); c.fillStyle = 'rgba(0,0,0,.18)'; for (let i = 0; i < H; i += 4) c.fillRect(0, i, W, 2); s.tex.needsUpdate = true; }, dispose: () => dispose(kit) };
  });
}
export const pictures = {
  snow(c, W, H) { for (let i = 0; i < 900; i++) { const v = Math.random() * 255 | 0; c.fillStyle = `rgb(${v},${v},${v})`; c.fillRect(Math.random() * W, Math.random() * H, 6, 4); } },
  quiz(c, W, H, t) {
    c.fillStyle = '#2a1a7a'; c.fillRect(0, 0, W, H);
    for (let i = 0; i < 12; i++) { c.fillStyle = (i + Math.floor(t * 6)) % 2 ? '#ffd23f' : '#ff3a6a'; c.beginPath(); c.arc(W / 2 + Math.cos(i / 12 * 6.28) * W * 0.38, H / 2 + Math.sin(i / 12 * 6.28) * H * 0.38, 8, 0, 7); c.fill(); }
    c.fillStyle = '#fff'; c.font = `bold ${H * 0.24}px Arial`; c.textAlign = 'center'; c.fillText('PRIZES!', W / 2, H * 0.58 + Math.sin(t * 5) * 4);
  },
  race(c, W, H, t) {
    c.fillStyle = '#8ab0d0'; c.fillRect(0, 0, W, H * 0.35); c.fillStyle = '#3a8a3a'; c.fillRect(0, H * 0.35, W, H);
    c.fillStyle = '#fff'; for (let i = 0; i < 8; i++) c.fillRect(((i * 40 - t * 160) % (W + 40) + W + 40) % (W + 40) - 20, H * 0.4, 4, 20); c.fillRect(0, H * 0.4, W, 3);
    for (let i = 0; i < 5; i++) { const x = W * (0.2 + i * 0.14) + Math.sin(t * 0.7 + i * 2) * 20, y = H * (0.55 + (i % 3) * 0.12) + Math.abs(Math.sin(t * 9 + i)) * -5; c.fillStyle = '#4a2a14'; c.fillRect(x, y, 30, 12); c.fillRect(x + 24, y - 8, 9, 12); c.fillRect(x + 3, y + 10, 4, 12); c.fillRect(x + 22, y + 10, 4, 12); c.fillStyle = ['#e33', '#fd3', '#39f', '#f6c', '#fff'][i]; c.fillRect(x + 10, y - 10, 10, 11); }
  },
  goal(c, W, H, t) {
    const u = (t % 4) / 4;
    c.fillStyle = '#2f8a3a'; c.fillRect(0, 0, W, H); c.fillStyle = '#3a9a44'; for (let i = 0; i < 6; i++) c.fillRect(i * 48, 0, 24, H);
    c.fillStyle = '#555'; c.fillRect(0, 0, W, H * 0.2); c.strokeStyle = '#fff'; c.lineWidth = 4; c.strokeRect(W * 0.3, H * 0.14, W * 0.4, H * 0.22);
    const px = W * 0.3 + Math.min(u, 0.5) * W * 0.4, py = H * 0.85 - Math.min(u, 0.5) * H * 0.5;
    c.fillStyle = '#1a3aa0'; c.fillRect(px - 7, py - 20, 14, 22); c.fillStyle = '#fff'; c.fillRect(px - 7, py, 14, 8);
    const b = Math.max(0, Math.min(1, (u - 0.5) / 0.15)); c.fillStyle = '#fff'; c.beginPath(); c.arc(px + 10 + (W * 0.64 - px) * b, py + 6 + (H * 0.2 - py) * b, 5, 0, 7); c.fill();
    if (u > 0.66) { c.fillStyle = Math.floor(t * 8) % 2 ? '#ffe040' : '#fff'; c.font = `bold ${H * 0.3}px Arial`; c.textAlign = 'center'; c.fillText('GOAL!', W / 2, H * 0.7); }
  },
};

// A line strung between two moving points, such as a dog's lead. `hand` ties the near end to that person's right hand as drawn.
export function tether(g, a, b, { color = 0x8a1a14, sag = 0.3, r = 0.012, hand = null } = {}) {
  return g.gfx(kit => {
    const { THREE } = kit, n = 10, geo = new THREE.CylinderGeometry(r, r, 1, 5).translate(0, 0.5, 0).rotateX(Math.PI / 2), mat = kit.mat({ color });
    const segs = Array.from({ length: n }, () => kit.add(new THREE.Mesh(geo, mat))); const P = new THREE.Vector3(), Q = new THREE.Vector3(), H = new THREE.Vector3();
    const at = (A, B, u, o) => o.set(A.x + (B.x - A.x) * u, A.y + (B.y - A.y) * u - sag * 4 * u * (1 - u), A.z + (B.z - A.z) * u);
    return { update() { const f = hand && kit.figure(hand), A = f?.bonePos ? f.bonePos('handR', H) : a(), B = b(); for (let i = 0; i < n; i++) { at(A, B, i / n, P); at(A, B, (i + 1) / n, Q); segs[i].position.copy(P); segs[i].lookAt(Q); segs[i].scale.z = P.distanceTo(Q) + r; } }, dispose: () => dispose(kit) };
  });
}

// Small things riding on a bone of someone's body: [{ prop, off: [left, up, fwd], s, ry, rx, rz, along }].
// `along` moves the anchor that far down the fingers of a hand. `bone` may be a pair of bones to sit midway between.
export function onBone(g, who, bone, list, st = {}) {
  return g.gfx(kit => {
    const { THREE } = kit, v = new THREE.Vector3(), w = new THREE.Vector3(), ms = list.map(o => { const m = kit.prop(o.prop, false); m.scale.setScalar(o.s || 1); return m; });
    return { update() {
      const f = kit.figure(who); if (!f?.bonePos) return; const p = g.who(who), a = p.ry, c = Math.cos(a), s = Math.sin(a);
      if (Array.isArray(bone)) { f.bonePos(bone[0], v); f.bonePos(bone[1], w); v.lerp(w, 0.5); } else f.bonePos(bone, v);
      if (st.along && bone.startsWith?.('hand')) { f.bonePos('fingers' + bone.slice(4), w); v.addScaledVector(w.sub(v).normalize(), st.along); }
      list.forEach((o, i) => { const [x, y, z] = o.off || [0, 0, 0]; ms[i].visible = !p.hidden && !st.off; ms[i].position.set(v.x + x * c + z * s, v.y + y, v.z - x * s + z * c); ms[i].rotation.set(o.rx || 0, a + (o.ry || 0), o.rz || 0, 'YXZ'); });
    } };
  });
}

// A picture painted once onto a wall: paint(ctx, w, h, rnd).
export function mural(g, { x, y, z, ry = 0, w, h }, paint, { px = 1024, seed = 3, gain = 1 } = {}) {
  return g.gfx(kit => {
    const s = kit.screen(w, h, kit.q.mat < 2 ? Math.min(px, 1024) : px * 1.5 | 0);
    s.mesh.material.dispose(); s.mesh.material = kit.mat({ map: s.tex, roughness: 0.85 }); s.mesh.material.color.setScalar(gain);
    s.mesh.position.set(x, y, z); s.mesh.rotation.y = ry;
    let a = seed; const rnd = () => { a = (a * 16807) % 2147483647; return a / 2147483647; };
    paint(s.ctx, s.canvas.width, s.canvas.height, rnd); s.tex.needsUpdate = true;
    return { dispose: () => dispose(kit) };
  });
}
// The tropical beach on the wall of a council office.
export function beach(c, W, H, r) {
  const hz = H * 0.55, grad = (y0, y1, ...st) => { const g = c.createLinearGradient(0, y0, 0, y1); st.forEach((s, i) => g.addColorStop(i / (st.length - 1), s)); return g; };
  c.fillStyle = grad(0, hz, '#1a5aa8', '#4a9ad8', '#bfe0f0'); c.fillRect(0, 0, W, hz);
  for (let i = 0; i < 9; i++) { const x = r() * W, y = hz * (0.3 + r() * 0.55), s = H * (0.05 + r() * 0.07);
    for (let k = 0; k < 14; k++) { const g = c.createRadialGradient(0, 0, 0, 0, 0, s); g.addColorStop(0, 'rgba(255,255,255,.75)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.save(); c.translate(x + (r() - 0.5) * s * 4, y + (r() - 0.5) * s * 0.7); c.scale(1.4, 0.8); c.fillStyle = g; c.fillRect(-s, -s, s * 2, s * 2); c.restore(); } }
  c.fillStyle = grad(hz, H * 0.75, '#1a6a9a', '#2aa8b8', '#8ad8d0'); c.fillRect(0, hz, W, H * 0.3);
  c.fillStyle = '#3a5a4a'; c.beginPath(); c.ellipse(W * 0.62, hz, W * 0.1, H * 0.025, 0, Math.PI, 0); c.fill();
  for (let i = 0; i < 160; i++) { c.fillStyle = `rgba(255,255,255,${r() * 0.35})`; c.fillRect(r() * W, hz + r() * H * 0.15, W * 0.02 * r() + 4, 2); }
  c.fillStyle = grad(H * 0.66, H, '#f0e4c8', '#d8c8a0'); c.beginPath(); c.moveTo(0, H); for (let i = 0; i <= 20; i++) c.lineTo(W * i / 20, H * (0.7 + 0.04 * Math.sin(i * 0.5))); c.lineTo(W, H); c.fill();
  // granite boulders
  for (let i = 0; i < 16; i++) { const x = (i < 8 ? r() * 0.3 : 0.7 + r() * 0.3) * W, y = H * (0.78 + r() * 0.2), s = H * (0.08 + r() * 0.14);
    const g = c.createRadialGradient(x - s * 0.4, y - s * 0.5, s * 0.1, x, y, s * 1.3); g.addColorStop(0, '#c8c0b8'); g.addColorStop(0.6, '#7a7470'); g.addColorStop(1, '#3a3634');
    c.fillStyle = g; c.beginPath(); c.ellipse(x, y, s * 1.3, s, r() - 0.5, 0, 7); c.fill(); }
  const frond = (x, y, a, L, col) => { c.strokeStyle = col; c.lineCap = 'round'; let px = x, py = y;
    for (let i = 1; i <= 22; i++) { const u = i / 22, nx = x + Math.cos(a) * L * u, ny = y + Math.sin(a) * L * u + L * 0.45 * u * u; c.lineWidth = Math.max(1, L * 0.02 * (1 - u)); c.beginPath(); c.moveTo(px, py); c.lineTo(nx, ny); c.stroke();
      const l = L * 0.28 * Math.sin(u * 3.1) + 4; c.lineWidth = Math.max(1.5, L * 0.014);
      for (const s of [-1, 1]) { c.beginPath(); c.moveTo(nx, ny); c.quadraticCurveTo(nx + Math.cos(a + s) * l * 0.6, ny + Math.sin(a + s) * l * 0.6, nx + Math.cos(a + s * 0.8) * l, ny + Math.sin(a + s * 0.8) * l + l * 0.5); c.stroke(); }
      px = nx; py = ny; } };
  const palm = (x, y, tx, ty, L) => { c.strokeStyle = '#6a5a48'; c.lineWidth = L * 0.09; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo((x + tx) / 2 + L * 0.2, (y + ty) / 2, tx, ty); c.stroke();
    for (let i = 0; i < 11; i++) frond(tx, ty, -Math.PI + i / 10 * Math.PI - 0.2 + r() * 0.3, L * (0.7 + r() * 0.4), ['#1e4a24', '#2e6a2a', '#3e7a30', '#16381c'][i % 4]); };
  for (let i = 0; i < 6; i++) palm(W * (0.55 + i * 0.028), hz, W * (0.55 + i * 0.028) + 5, hz - H * 0.07, H * 0.04);
  palm(W * 0.08, H, W * 0.2, H * 0.22, H * 0.42); palm(W * 0.95, H, W * 0.8, H * 0.18, H * 0.45); palm(W * 0.4, H * 1.05, W * 0.36, H * 0.12, H * 0.3);
  for (let i = 0; i < 14; i++) frond(i < 7 ? -10 : W + 10, H * (0.6 + r() * 0.4), i < 7 ? -1.2 + r() : -1.9 - r(), H * 0.35, i % 2 ? '#2a5a28' : '#1a4020');
  // seams between the panels of the photo mural
  c.fillStyle = 'rgba(0,0,0,.12)'; for (let i = 1; i < 8; i++) c.fillRect(W * i / 8, 0, 1.5, H);
}
