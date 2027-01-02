// Dressing for flight: gates, hazards, bolts, speed streaks, tunnels and the cab.
import { THREE, V3, vec, staged, prop, load, sprite, glowMat, addMat, shellMat, flowMat, clamp, damp } from './kit.js';
import { material } from '../../gfx/materials.js';
import { dress } from '../../gfx/build.js';
import { fly as FLY } from '../fly.js';
import { rng } from '../../core/util.js';

const W = (s, d, x, y) => FLY.world(s, d, x, y);

// ------------------------------------------------------------ tunnels that follow the course
function tube(s, from, to, step, sides, rx, ry, square = 0) {
  const n = Math.max(2, Math.ceil((to - from) / step)), pos = [], nor = [], uv = [], idx = [];
  for (let i = 0; i <= n; i++) {
    const d = from + (to - from) * i / n, F = s.path.frame(d);
    for (let j = 0; j <= sides; j++) {
      const a = j / sides * Math.PI * 2; let c = Math.cos(a), q = Math.sin(a);
      if (square) { c = Math.sign(c) * Math.abs(c) ** square; q = Math.sign(q) * Math.abs(q) ** square; }
      const x = c * rx, y = q * ry;
      pos.push(F.p.x + F.r.x * x + F.u.x * y, F.p.y + F.r.y * x + F.u.y * y, F.p.z + F.r.z * x + F.u.z * y);
      const nx = -(F.r.x * c + F.u.x * q), ny = -(F.r.y * c + F.u.y * q), nz = -(F.r.z * c + F.u.z * q), l = Math.hypot(nx, ny, nz) || 1; nor.push(nx / l, ny / l, nz / l);
      uv.push(j / sides, d);
    }
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < sides; j++) { const a = i * (sides + 1) + j, b = a + sides + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return g;
}
const orient = (o, F) => { const m = new THREE.Matrix4().makeBasis(V3(-F.r.x, -F.r.y, -F.r.z), vec(F.u), vec(F.f)); o.quaternion.setFromRotationMatrix(m); return o; };

// Lit metal tunnel with ribs and rows of lamps, after the ear canal.
function canal(S, s) {
  const k = s.k, rx = s.bw + 9 * k, ry = s.bh + 8 * k, L = s.path.len, hot = s.theme === 'escape';
  const from = -80, to = L + 500, grp = S.put(new THREE.Group());
  const geo = tube(s, from, to, 12, S.low ? 16 : 28, rx, ry);
  const uv = geo.attributes.uv, circ = Math.PI * (rx + ry);
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.round(circ / 8), uv.getY(i) / 8);
  dress(geo, 'metal', hot ? 0x8a7470 : 0x7c8088);
  const wall = new THREE.Mesh(S.own(geo), S.own(new THREE.MeshStandardMaterial({ color: 0x444850, side: THREE.DoubleSide, roughness: 0.6, metalness: 0.5 })));
  grp.add(wall);
  material('metal').then(m => { if (S.dead) return; const c = m.clone(); c.side = THREE.DoubleSide; c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; wall.material = S.own(c); }).catch(() => {});
  // self-lit skin so the far tunnel never drops to pure black
  const skin = new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uC: { value: new THREE.Color(hot ? 0xff3010 : 0x8090b0) }, uT: { value: 0 }, uK: { value: hot ? 1 : 0.35 } },
    vertexShader: 'varying vec2 vUv; varying float vD; void main(){ vUv=uv; vec4 mv=modelViewMatrix*vec4(position,1.); vD=-mv.z; gl_Position=projectionMatrix*mv; }',
    fragmentShader: `uniform vec3 uC; uniform float uT,uK; varying vec2 vUv; varying float vD; void main(){ float band=pow(.5+.5*sin(vUv.y*.9-uT*(uK>.5?6.:1.)),6.); float seam=smoothstep(.96,1.,fract(vUv.x*1.))*.5; gl_FragColor=vec4(uC*(.03+band*.22*uK+seam*.05)*uK*1.5,1.); }` });
  const sk = new THREE.Mesh(geo, S.own(skin)); sk.material.side = THREE.DoubleSide; sk.renderOrder = 2; grp.add(sk);
  // ribs and lamps
  const gap = 24, n = Math.floor((to - from) / gap);
  const ribG = S.own(new THREE.TorusGeometry(1, 0.035, 6, S.low ? 20 : 36));
  const ribs = new THREE.InstancedMesh(ribG, S.own(new THREE.MeshStandardMaterial({ color: 0x2c2e33, roughness: 0.45, metalness: 0.7 })), n);
  const lampG = S.own(new THREE.CircleGeometry(1, 12));
  const per = 2, lg = 8, lamps = new THREE.InstancedMesh(lampG, S.own(glowMat(hot ? 0xffb0a0 : 0xfff4e8, 3.2, { side: THREE.DoubleSide })), Math.floor((to - from) / lg) * per);
  const pipes = new THREE.InstancedMesh(S.own(new THREE.BoxGeometry(1, 1, 1)), S.own(new THREE.MeshStandardMaterial({ color: 0x55585e, roughness: 0.5, metalness: 0.6 })), n * 3);
  const o = new THREE.Object3D(), R = rng(11);
  for (let i = 0; i < n; i++) {
    const F = s.path.frame(from + i * gap); orient(o, F); o.position.copy(vec(F.p)); o.scale.set(rx * 0.985, ry * 0.985, rx * 1.6); o.updateMatrix(); ribs.setMatrixAt(i, o.matrix);
    for (let j = 0; j < 3; j++) {
      const a = [1.2, 1.57, 1.95][j] + (j === 1 ? 0 : 0), G = s.path.frame(from + i * gap + gap / 2); orient(o, G);
      o.position.set(G.p.x + G.r.x * Math.cos(a) * rx * 0.93 + G.u.x * Math.sin(a) * ry * 0.93, G.p.y + G.r.y * Math.cos(a) * rx * 0.93 + G.u.y * Math.sin(a) * ry * 0.93, G.p.z + G.r.z * Math.cos(a) * rx * 0.93 + G.u.z * Math.sin(a) * ry * 0.93);
      o.rotateZ(a); o.scale.set(1.2 * k + R(), (1 + j * 0.6) * k, gap * 1.02); o.updateMatrix(); pipes.setMatrixAt(i * 3 + j, o.matrix);
    }
  }
  for (let i = 0; i < lamps.count / per; i++) {
    const F = s.path.frame(from + i * lg);
    for (let j = 0; j < per; j++) {
      const a = j ? Math.PI + 0.42 : -0.42, c = Math.cos(a) * rx * 0.97, q = Math.sin(a) * ry * 0.97;
      const p = V3(F.p.x + F.r.x * c + F.u.x * q, F.p.y + F.r.y * c + F.u.y * q, F.p.z + F.r.z * c + F.u.z * q);
      o.position.copy(p); o.up.copy(vec(F.f)); o.lookAt(vec(F.p)); o.scale.set(1.1 * k, 1.7 * k, 1); o.updateMatrix(); lamps.setMatrixAt(i * 2 + j, o.matrix);
    }
  }
  for (const m of [ribs, lamps, pipes]) { m.frustumCulled = false; grp.add(m); S.own(m); }
  // travelling work lights
  const lights = [0, 1, 2].map(i => ({ pos: V3(), color: hot ? 0xff5030 : i === 1 ? 0xff4030 : 0xc8d8ff, i: 500 * k * k, range: 90 * k }));
  const base = S.V.R.lights; S.V.R.setLights([...lights, ...base]);
  const end = S.put(sprite(hot ? 0xc0d0ff : 0xff6040, 60 * k, 1.5)); end.position.copy(vec(s.path.at(L + 420)));
  S.ticks.push(() => {
    skin.uniforms.uT.value = S.t;
    lights.forEach((l, i) => { const d = Math.floor(s.d / 48) * 48 + i * 48 + 24, p = W(s, d, 0, ry * 0.5); l.pos.set(p.x, p.y, p.z); });
  });
  return () => { if (S.V.R.lights[0] === lights[0]) S.V.R.setLights(base); };
}

// Hyperspace, plaid and golden tunnels.
function warpTube(S, s) {
  const kind = s.theme === 'plaid' ? 1 : s.theme === 'gold' ? 2 : 0, R = 70 * Math.max(0.7, s.k);
  const geo = tube(s, -100, s.path.len + 900, 30, 40, R, R);
  const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: kind === 1 ? THREE.NormalBlending : THREE.AdditiveBlending, uniforms: { uT: { value: 0 }, uKind: { value: kind }, uA: { value: 0 } },
    vertexShader: 'varying vec2 vUv; varying float vD; void main(){ vUv=uv; vec4 mv=modelViewMatrix*vec4(position,1.); vD=length(mv.xyz); gl_Position=projectionMatrix*mv; }',
    fragmentShader: `uniform float uT,uKind,uA; varying vec2 vUv; varying float vD;
    float h(float n){ return fract(sin(n*127.1)*43758.5453); }
    vec3 tartan(float x){ x=fract(x); vec3 c=vec3(.55,.04,.05); c=mix(c,vec3(.05,.25,.12),step(.5,x)*step(x,.8)); c=mix(c,vec3(.05,.07,.25),step(.15,x)*step(x,.3)); c=mix(c,vec3(.95,.8,.2),step(.62,x)*step(x,.65)); c=mix(c,vec3(.95),step(.4,x)*step(x,.415)); return c; }
    void main(){ float far=smoothstep(900.,250.,vD), near=smoothstep(10.,80.,vD);
      if(uKind>.5&&uKind<1.5){ vec2 q=vec2(vUv.x*8.,vUv.y/55.-uT*1.5); float tw=step(.5,fract((q.x+q.y)*40.));
        vec3 c=mix(tartan(q.x),tartan(q.y),.35+.3*tw); c=mix(vec3(dot(c,vec3(.33))),c,.8); gl_FragColor=vec4(c*(.22+.5*smoothstep(100.,700.,vD)),uA*.95*near); return; }
      float lane=floor(vUv.x*160.), r=h(lane), r2=h(lane+7.);
      float y=fract(vUv.y/(120.+r*200.)-uT*(.8+r2)+r*9.);
      float streak=smoothstep(0.,.05,y)*smoothstep(.35*r2+.08,0.,y)*step(.6,r);
      float edge=smoothstep(.5,.1,abs(fract(vUv.x*160.)-.5));
      vec3 c=uKind>1.5?mix(vec3(1.,.6,.15),vec3(1.,.9,.6),r2):mix(vec3(.3,.55,1.),vec3(.9,.95,1.),r2);
      float mist=.5+.5*sin(vUv.x*18.85+sin(vUv.y*.01+uT)*2.);
      gl_FragColor=vec4(c*(streak*edge*1.1+mist*.025)*far*near*uA,1.); }` });
  const mesh = S.mesh(geo, m); mesh.frustumCulled = false; mesh.renderOrder = 1;
  const core = S.put(sprite(kind === 2 ? 0xffc060 : kind === 1 ? 0xffe0a0 : 0xa0c8ff, 140, 0.7));
  S.ticks.push(dt => { m.uniforms.uT.value += dt * (0.4 + 0.6 * S.motion); m.uniforms.uA.value = damp(m.uniforms.uA.value, s.out ? 0.3 : 1, 3, dt); core.position.copy(vec(s.path.at(s.d + 700))); });
}

// Domed blocks and lit roadways sliding past below.
function city(S, s) {
  const R = rng(5), k = s.k, floor = -s.bh - 22 * k, grp = S.put(new THREE.Group());
  const F0 = s.path.frame(0); orient(grp, F0); grp.position.copy(vec(F0.p));
  const L = s.path.len + 800;
  const ground = S.mesh(new THREE.PlaneGeometry(1600, L + 400).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 } },
    vertexShader: 'varying vec3 vP; varying float vD; void main(){ vP=position; vec4 mv=modelViewMatrix*vec4(position,1.); vD=-mv.z; gl_Position=projectionMatrix*mv; }',
    fragmentShader: `varying vec3 vP; varying float vD; uniform float uT; float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
      void main(){ vec2 p=vP.xz; vec2 c=floor(p/60.), f=fract(p/60.); float road=step(f.x,.12)+step(f.y,.12);
      vec3 col=mix(vec3(.05,.055,.065)*(.7+.6*h(c)),vec3(.02,.022,.03),min(road,1.));
      float dots=step(.6,fract(p.y/6.))*smoothstep(.012,0.,abs(f.x-.13))+step(.6,fract(p.x/6.))*smoothstep(.012,0.,abs(f.y-.13));
      float car=smoothstep(.03,0.,abs(fract(p.y/240.-uT*.3+h(c.xx))-.5))*smoothstep(.02,0.,abs(f.x-.06));
      col+=vec3(1.,.9,.7)*dots*1.5+vec3(1.,.3,.2)*car*3.; col*=smoothstep(1400.,300.,vD); gl_FragColor=vec4(col,1.); }` }), grp);
  ground.position.set(0, floor, L / 2 - 200);
  load('dome').then(md => {
    if (!md || S.dead) return;
    const list = [], n = Math.round((S.low ? 50 : 110));
    for (let i = 0; i < n; i++) { const side = i % 2 ? 1 : -1, r = R.range(14, 40) * k, x = side * (s.bw + r + R.range(8, 260)), z = R.range(-100, L); list.push(new THREE.Matrix4().compose(V3(x, floor + r * 0.2, z), new THREE.Quaternion(), V3(r, r * R.range(0.8, 1.6), r))); }
    for (let i = 0; i < n / 3; i++) { const r = R.range(8, 14) * k; list.push(new THREE.Matrix4().compose(V3(R.range(-1, 1) * s.bw * 1.5, floor - r * 0.6, R.range(0, L)), new THREE.Quaternion(), V3(r, r, r))); }
    for (const p of md.parts) { const im = S.own(new THREE.InstancedMesh(p.geo, p.mat, list.length)); list.forEach((m, i) => im.setMatrixAt(i, m)); im.frustumCulled = false; grp.add(im); }
  });
  S.ticks.push(() => { ground.material.uniforms.uT.value = S.t; });
}

// Scenery outside the lane, for a sense of speed.
function scenery(S, s) {
  const R = rng(9), k = s.k;
  if (s.theme === 'space' && !s.cabin && s.o.scenery !== false && (s.o.hazards ?? 14) > 0) {
    for (let v = 0; v < 3; v++) load('rock' + v).then(md => {
      if (!md || S.dead) return; const n = Math.round((S.low ? 8 : 18) * clamp(s.path.len / 1500, 0.5, 2)), list = [];
      for (let i = 0; i < n; i++) { const d = R.range(0, s.path.len + 400), a = R() * 6.28, r = R.range(70, 320) * k, p = W(s, d, Math.cos(a) * r * 1.4, Math.sin(a) * r * 0.7), sc = R.range(2, 12) * k * (r / 150); list.push(new THREE.Matrix4().compose(vec(p), new THREE.Quaternion().setFromEuler(new THREE.Euler(R() * 6, R() * 6, R() * 6)), V3(sc, sc, sc))); }
      for (const p of md.parts) { const im = S.own(new THREE.InstancedMesh(p.geo, p.mat, n)); list.forEach((m, i) => im.setMatrixAt(i, m)); im.frustumCulled = false; S.put(im); }
    });
  }
  if ((s.theme === 'descent' || s.theme === 'desert') && s.o.scenery !== false) load('spire').then(md => {
    if (!md || S.dead) return; const n = S.low ? 10 : 22, list = [];
    for (let i = 0; i < n; i++) { const d = R.range(100, s.path.len + 500), side = i % 2 ? 1 : -1, p = W(s, d, side * R.range(90, 400), 0), sc = R.range(10, 26); const gy = S.g.world.ground(p.x, p.z); list.push(new THREE.Matrix4().compose(V3(p.x, gy + sc * R.range(0.5, 1.5), p.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, R() * 6, 0)), V3(sc, sc * 0.6, sc))); }
    for (const p of md.parts) { const im = S.own(new THREE.InstancedMesh(p.geo, p.mat, n)); list.forEach((m, i) => im.setMatrixAt(i, m)); im.frustumCulled = false; S.put(im); }
  });
  if (s.theme === 'sky') {
    // banks of cloud
    const puffs = Array.from({ length: S.low ? 16 : 36 }, () => { const d = R.range(0, s.path.len + 600), side = R() < 0.5 ? -1 : 1; return { p: W(s, d, side * R.range(90, 400), R.range(-120, 30)), r: R.range(40, 100) }; });
    for (const c of puffs) { const sp = S.put(new THREE.Sprite(S.own(new THREE.SpriteMaterial({ map: cloudTex(), color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false, fog: false })))); sp.position.copy(vec(c.p)); sp.scale.set(c.r * 1.8, c.r, 1); }
  }
}
let cloudT;
function cloudTex() {
  if (cloudT) return cloudT; const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d'), R = rng(3);
  for (let i = 0; i < 40; i++) { const u = R(), cx = 40 + u * 176, cy = 80 - Math.sin(u * 3.14) * 25 * R() - 5, r = 18 + R() * 26, g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 256, 128); }
  cloudT = new THREE.CanvasTexture(c); cloudT.colorSpace = THREE.SRGBColorSpace; return cloudT;
}

export const flyView = staged((S, s, g) => {
  const k = s.k, T = s.T, ringC = s.o.ringColor || T.ring, boltC = s.o.color || T.bolt || 0x60ff80;
  const cleanups = [];
  if (s.o.scenery !== false && !s.cabin) {
    if (T.tunnel && s.o.tunnel !== false) cleanups.push(canal(S, s));
    if (['hyper', 'plaid', 'gold'].includes(s.theme)) warpTube(S, s);
    if (s.theme === 'city') city(S, s);
    if (s.o.scenery || (!s.crowded && !(T.guessed && s.theme === 'desert'))) scenery(S, s);
  } else if (s.cabin && ['hyper', 'plaid', 'gold'].includes(s.theme)) { /* streaks below carry it */ }
  S.cleanup = () => { S.dead = true; cleanups.forEach(f => f?.()); if (s.ship && S.V.obj(s.ship)) S.V.obj(s.ship).visible = s.ship.visible; };

  // ---- course furniture
  const torus = S.own(new THREE.TorusGeometry(1, 0.035, 8, 64)), thin = S.own(new THREE.TorusGeometry(1, 0.012, 6, 64));
  const chev = S.own((() => { const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(0.16, 0.14); sh.lineTo(0.16, 0.24); sh.lineTo(0, 0.12); sh.lineTo(-0.16, 0.24); sh.lineTo(-0.16, 0.14); return new THREE.ShapeGeometry(sh); })());
  const physical = !['hyper', 'plaid', 'gold', 'sky'].includes(s.theme);
  const inner = S.own(new THREE.CircleGeometry(1, 48));
  const veil = c => S.own(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uC: { value: new THREE.Color(c) }, uA: { value: 1 }, uT: { value: 0 } },
    vertexShader: 'varying vec2 vP; void main(){ vP=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'uniform vec3 uC; uniform float uA,uT; varying vec2 vP; void main(){ float r=length(vP); float a=atan(vP.y,vP.x); float sw=.5+.5*sin(a*6.+r*8.-uT*4.); float pip=smoothstep(.03,0.,abs(r-.4))*.5; gl_FragColor=vec4(uC*(pow(r,4.)*.5*(.6+.4*sw)+pip*.6)*uA,1.); }' }));
  S.makers.ring = p => {
    const it = p.data.it, o = new THREE.Group(), body = new THREE.Group(); o.add(body); body.scale.setScalar(it.r);
    const mat = glowMat(ringC, 3), mat2 = addMat(ringC, 1.5, 0.8), vm = veil(ringC);
    body.add(new THREE.Mesh(torus, mat)); const t2 = new THREE.Mesh(thin, mat2); t2.scale.setScalar(0.9); body.add(t2); body.add(new THREE.Mesh(inner, vm));
    if (physical) { const gm = prop('gate', { shadow: false }); body.add(gm); }
    const arrows = new THREE.Group(); body.add(arrows);
    for (let i = 0; i < 4; i++) { const a = new THREE.Mesh(chev, mat2), h = new THREE.Group(); h.rotation.z = i * Math.PI / 2; a.position.y = 1.2; h.add(a); arrows.add(h); }
    let pop = 0; const base = new THREE.Color(ringC);
    return { o, end: () => { mat.dispose(); mat2.dispose(); }, up(dt) {
      const next = s.next === it, ahead = (it.d - s.d) / s.speed; vm.uniforms.uT.value = S.t;
      if (it.done) { pop += dt; if (it.hit) { body.scale.setScalar(it.r * (1 + pop * 2.5)); mat2.opacity = Math.max(0, 0.8 - pop * 2); vm.uniforms.uA.value = 0; body.children[0].visible = pop < 0.08; if (body.children[3] && physical) body.children[3].visible = false; arrows.visible = false; } return; }
      const vis = clamp(1.4 - ahead / 5, 0.25, 1) * (next ? 1 : 0.45);
      mat.color.copy(base).multiplyScalar(next ? 3 + Math.sin(S.t * 8) * 0.8 : 1.2 * vis + 0.4);
      vm.uniforms.uA.value = vis; arrows.visible = next; mat2.opacity = next ? 0.9 : 0.3;
      const b = 1.18 + Math.sin(S.t * 7) * 0.07; for (const h of arrows.children) h.children[0].position.y = b;
      t2.scale.setScalar(next ? 0.4 + ((S.t * 1.2) % 1) * 0.55 : 0.9);
    } };
  };
  S.makers.rock = p => {
    const it = p.data.it, o = new THREE.Group(); let name = it.look, spin = true;
    if (name === 'rock') name = 'rock' + Math.floor(it.seed * 3);
    const m = prop(name, { s: it.r * (it.look === 'rock' ? 1.05 : 1), shadow: !S.space }); o.add(m);
    if (it.tall) { spin = false; m.rotation.y = it.seed * 6; if (it.look === 'spire') m.scale.set(it.r * 1.15, it.r * 1.3, it.r * 1.15); else m.scale.set(it.r * 1.1, it.r * 1.4, it.r * 1.1); m.position.y = it.look === 'spire' ? s.bh * 0.6 : 0; }
    if (it.look === 'balloon') { spin = false; m.scale.setScalar(it.r * 1.2); }
    if (it.look === 'girder') { spin = false; const a = Math.atan2(it.y, it.x || 0.01), len = 30 * k; const arm = new THREE.Mesh(S.own(new THREE.BoxGeometry(len, it.r * 0.45, it.r * 0.45)), S.girderM ||= S.own(new THREE.MeshStandardMaterial({ color: 0x4a4d52, metalness: 0.7, roughness: 0.5 }))); arm.position.set(-Math.cos(a) * len / 2, Math.sin(a) * len / 2, 0); arm.rotation.z = Math.PI - a; o.add(arm); }
    const warn = it.look === 'mine' || it.look === 'girder' || it.look === 'pylon' ? sprite(0xff3020, it.r * 2.5, 1.5) : null; if (warn) { o.add(warn); if (it.tall) warn.position.y = 0; warn.position.z = -it.r; }
    m.rotation.x = spin ? it.seed * 6 : 0;
    return { o, end: () => warn?.material.dispose(), up(dt) { if (spin) { m.rotation.x += dt * it.spin * 0.5; m.rotation.y += dt * 0.3 * (it.seed - 0.5); } if (it.look === 'balloon') m.position.y = Math.sin(S.t * 1.5 + it.seed * 9) * 0.4 * k; if (warn) warn.material.opacity = 0.35 + 0.65 * (Math.sin(S.t * 9 + it.seed * 9) > 0 ? 1 : 0.2); } };
  };
  S.makers.coin = p => { const o = new THREE.Group(), m = prop('coin', { s: 0.9 * k, shadow: false }), h = sprite(0xffb030, 4.5 * k, 0.8); o.add(m, h); return { o, end: () => h.material.dispose(), up() { m.rotation.y = S.t * 4 + p.z * 0.1; } }; };
  S.makers.fix = p => { const o = new THREE.Group(), m = prop('tape', { s: 1.5 * k, shadow: false }), h = sprite(0x50ff90, 9 * k, 1); o.add(m, h); return { o, end: () => h.material.dispose(), up() { m.rotation.y = S.t * 2.5; m.rotation.x = 0.4; } }; };

  // ---- ship dressing
  const ship = s.ship, ext = !s.cockpit;
  const jets = [];
  if (ext) {
    const M = ship.def?.marks || {}, sz = ship.size, sc = ship.scale || 1;
    const pts = M.jetL ? [M.jetL, M.jetR] : M.tail ? [M.tail] : [[0, 0, -sz[2] / 2]];
    for (const j of pts) { const f = S.mesh(new THREE.ConeGeometry(0.45, 3, 12, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -1.5), flowMat(s.theme === 'gold' ? 0xffc040 : s.theme === 'hyper' || s.o.model === 'mercedes' || ship.model === 'mercedes' ? 0x60a0ff : 0xff9040, 1.5, 6)); jets.push({ f, j, sc, h: S.put(sprite(0xffa050, 2.5 * k, 1.2)) }); }
  }
  const shield = ext ? S.mesh(new THREE.SphereGeometry(1, 24, 16), shellMat(0x80c0ff, 0)) : null;
  const trail = [[], []];

  // ---- cockpit
  let cab, wheel;
  if (s.cockpit && !s.cabin && s.o.frame !== false) {
    cab = S.put(new THREE.Group()); const inner = new THREE.Group(); inner.rotation.y = Math.PI; cab.add(inner);
    inner.add(prop('cockpit', { shadow: false })); wheel = prop('wheel', { shadow: false }); wheel.position.set(0, -0.5, 0.78); wheel.rotation.x = 0.35; inner.add(wheel);
    const lamp = { pos: V3(), color: 0xffc890, i: 6, range: 6 }; const base = S.V.R.lights; S.V.R.setLights([lamp, ...base]); cleanups.push(() => { if (S.V.R.lights[0] === lamp) S.V.R.setLights(base); });
    const near0 = S.V.R.cam.near; S.V.R.cam.near = 0.1; S.V.R.cam.updateProjectionMatrix(); cleanups.push(() => { S.V.R.cam.near = near0; S.V.R.cam.updateProjectionMatrix(); });
    S.ticks.push(() => {
      const c = S.V.R.cam; cab.position.copy(c.position); cab.quaternion.copy(c.quaternion);
      const sh = (s.wob * 0.03 + s.kick * 0.006) * (S.V.opts.shake ?? 1);
      inner.position.set((s.vx / (s.bw * 1.45)) * 0.06 * S.motion + (Math.random() - 0.5) * sh, -0.1 + (Math.random() - 0.5) * sh - (s.vy / 20) * 0.03, 0.1);
      inner.rotation.z = s.roll > 0 ? Math.sin(s.roll * 6) * 0.12 * S.motion : 0;
      const asp = c.aspect; inner.scale.set(asp < 1 ? 0.55 : 1, 1, 1);
      wheel.rotation.z = (s.bank) * 1.6; lamp.pos.copy(c.position);
    });
  }

  // ---- speed streaks
  const R = rng(21), N = Math.round((S.low ? 40 : 90) * (s.theme === 'hyper' || s.theme === 'gold' ? 1.3 : 1));
  const motes = Array.from({ length: Math.min(N, 80) }, () => ({ d: s.d + R() * 300 * k, a: R() * 6.28, r: R.range(10, 45) * k }));
  const moteC = { hyper: 0x90c0ff, gold: 0xffc860, plaid: 0xffe0c0, descent: 0xffe0b0, escape: 0xff9060, canal: 0xc0c8d8, sky: 0xffffff }[s.theme] || 0xaabbdd;

  // ---- events
  const vel = () => { const f = s.cabin ? { x: 0, y: 0, z: 0 } : s.here.f; return { vx: f.x * s.vel * 0.8, vy: f.y * s.vel * 0.8, vz: f.z * s.vel * 0.8 }; };
  S.on.ring = e => { const p = e.it.p; S.burst(p, { ...vel(), c: [ringC, 0xffffff], n: e.perfect ? 40 : 22, speed: 16, scale: k * 1.5, size: 0.25, grav: 0, life: 0.6 }); for (let i = 0; i < 16 * S.k; i++) { const a = i / (16 * S.k) * 6.28, q = W(s, e.it.d, e.it.x + Math.cos(a) * e.it.r, e.it.y + Math.sin(a) * e.it.r); S.emit(q, { ...vel(), c: ringC, s0: 1.6 * k, life: 0.4 }); } if (e.perfect) S.fovKick = 3; };
  S.on.coin = e => S.burst(W(s, e.it.d + 6 * k, e.it.x, e.it.y), { ...vel(), c: 0xffc040, n: 8, speed: 8, scale: k, size: 0.3, grav: 0 });
  S.on.fix = e => S.burst(W(s, s.d + 8 * k, s.x, s.y), { ...vel(), c: 0x50ff90, n: 24, speed: 10, scale: k, size: 0.4, grav: 0 });
  S.on.spark = e => { S.burst(e.at, { ...vel(), c: 0xffc080, n: 8, speed: 20, scale: k * 1.5, size: 0.2, grav: 0 }); S.glow(e.at, 0xffd0a0, 6 * k, 0.1); };
  S.on.kill = e => { S.burst(e.at, { ...vel(), c: [0xff8030, 0xffd080, 0xff4020], n: 36, speed: 30, scale: k * 2, size: 0.35, grav: 0, life: 0.8 }); S.glow(e.at, 0xffa060, 22 * k, 0.3); S.wave(e.at, 0xffa060, 12 * k, 0.4, false); S.light(e.at, 0xff8040, 4000 * k, 120 * k, 0.4); };
  S.on.smash = e => { const p = W(s, e.it.d, e.it.x, e.it.tall ? s.y : e.it.y); S.burst(p, { ...vel(), c: [0xffa060, 0xc0a080], n: 30, speed: 25, scale: k * 2, size: 0.3, grav: 0, life: 0.7 }); S.smoke(p, { ...vel(), scale: 5 * k, n: 6 }); };
  S.on.bump = () => { S.fovKick = -4; if (ext) S.burst(ship, { ...vel(), c: 0xffb060, n: 24, speed: 18, scale: k * 1.5, size: 0.2, grav: 0 }); };
  S.on.deflect = e => { S.burst(e.at, { ...vel(), c: 0x80c0ff, n: 20, speed: 20, scale: k * 1.5, size: 0.25, grav: 0 }); S.defl = 1; };
  S.on.scrape = e => S.burst(W(s, s.d + 2, s.x + e.side * 4 * k, s.y), { ...vel(), c: 0xffc080, n: 16, speed: 12, scale: k * 1.5, size: 0.15 });
  S.on.blast = e => { const p = W(s, e.d, e.x, e.y); S.burst(p, { c: [0xff6020, 0xffc060], n: 24, speed: 14, scale: k * 3, size: 0.6, grav: 0, life: 0.9, st: 0.01 }); S.glow(p, 0xff7030, 26 * k, 0.5); S.smoke(p, { scale: 6 * k, n: 4, c: 0x201818 }); S.light(p, 0xff6020, 3000, 100, 0.5); };
  S.on.roll = () => { S.fovKick = 2; };

  const tmp = V3(), q = new THREE.Quaternion(), e3 = new THREE.Euler(0, 0, 0, 'YXZ');
  S.ticks.push(dt => {
    // streaks
    const fast = s.theme === 'hyper' || s.theme === 'gold' || s.theme === 'plaid', len = (4 + s.kick * 22 + (fast ? 30 : 0)) * k * (0.3 + 0.7 * S.motion);
    if (s.o.streaks !== false) for (const m of motes) {
      if (m.d < s.d - 20 * k) { m.d = s.d + R.range(180, 320) * k; m.a = R() * 6.28; m.r = (T.tunnel ? R.range(8, 18) : R.range(9, 45)) * k; }
      const x = s.x * 0.5 + Math.cos(m.a) * m.r * 1.3, y = s.y * 0.5 + Math.sin(m.a) * m.r;
      S.bolts.put(W(s, m.d + len, x, y), W(s, m.d, x, y), moteC, 0.06 * k, (fast ? 0.35 : S.space ? 0.3 : 0.18) + s.kick * 0.3);
    }
    // guide motes toward the next ring
    if (s.next && s.o.guide !== false) { const a = s.next.d - s.d; if (a < s.speed * 3) for (let i = 1; i < 7; i++) { const d = s.next.d - ((i * 14 - (S.t * 30) % 14) * k); if (d < s.d + 10 * k) continue; const c = s.line(d); S.halo(W(s, d, c.x, c.y), ringC, 1.3 * k, 0.9); } }
    // bolts
    for (const b of s.bolts) {
      if (b.mine) S.bolts.put(W(s, b.d - 14 * k, b.x, b.y), b.p, boltC, 0.35 * k, 1.2);
      else { const tail = W(s, b.d + (b.rear ? -8 : 10) * k, b.x, b.y); S.bolts.put(tail, b.p, 0xff3020, 0.6 * k, 1.4); S.halo(b.p, 0xff4020, 5 * k, 1.5); if (!b.passed && !b.ally) { const at = W(s, s.d + 25 * k, b.tx, b.ty); S.halo(at, 0xff2010, (2 + 3 * (1 - b.t / b.T)) * k, 0.8); } }
    }
    for (const it of s.items) if (it.kind === 'foe' && !it.done && it.p) {
      if (it.wind > 0) { const u = 1 - it.wind / it.wind0; S.halo(it.p, 0xff3020, (4 + u * 12) * k, 1 + u * 2); }
      else S.halo(W(s, it.d + 4 * k, it.x, it.y), 0xff7040, 5 * k, 0.8);
    }
    for (const w of s.wrecks) if (Math.random() < 0.8) { S.smoke(w.p, { scale: 3 * k, n: 1, c: 0x302828, life: 0.8 }); S.emit(w.p, { c: 0xff7020, s0: 5 * k, s1: 1, life: 0.3 }); }
    // engines
    if (ext) {
      q.setFromEuler(e3.set(-ship.pitch, ship.yaw, ship.roll, 'YXZ'));
      const flick = s.theme === 'descent' ? (Math.sin(S.t * 23) * Math.sin(S.t * 7.1) > 0.2 ? 1 : 0.2) : 1;
      jets.forEach((J, i) => {
        tmp.set(J.j[0] * J.sc, J.j[1] * J.sc, J.j[2] * J.sc).applyQuaternion(q).add(vec(ship));
        J.f.position.copy(tmp); J.f.quaternion.copy(q); const L = (0.8 + s.kick * 1.8 + Math.random() * 0.15) * flick; J.f.scale.set(k * 0.9, k * 0.9, k * L); J.f.material.uniforms.uTime.value = S.t + i;
        J.h.position.copy(tmp); J.h.scale.setScalar((2.2 + s.kick * 2) * k * flick);
        if (s.theme === 'descent' && Math.random() < 0.5 * S.k) S.smoke(tmp, { ...vel(), scale: 1.6 * k, n: 1, c: 0x2a2624, life: 1, a: 0.6 });
        if (s.theme === 'gold' && Math.random() < 0.9) S.emit(tmp, { ...vel(), vx: vel().vx * 0.9 + (Math.random() - 0.5) * 3, c: 0xffc040, s0: 0.9 * k, life: 1.2, sys: Math.random() < 0.3 ? 'star' : undefined });
      });
      // wingtip trails while banking or rolling
      const show = Math.abs(s.bank) > 0.4 || s.roll > 0 || s.kick > 0.6;
      for (let i = 0; i < 2; i++) {
        const tr = trail[i]; tmp.set((i ? 1 : -1) * ship.size[0] * 0.5 * (ship.scale || 1), -0.3 * k, -1 * k).applyQuaternion(q).add(vec(ship));
        if (dt > 0) { tr.unshift({ p: tmp.clone(), a: show ? 1 : 0 }); if (tr.length > 8) tr.pop(); }
        for (let j = 1; j < tr.length; j++) if (tr[j].a) S.bolts.put(tr[j].p, tr[j - 1].p, 0xc8d8ff, 0.07 * k, 0.22 * (1 - j / tr.length));
      }
      if (s.hp < s.maxHp * 0.4 && Math.random() < 0.3 * S.k) S.smoke(ship, { ...vel(), scale: 1.5 * k, n: 1, c: 0x333333 });
      S.defl = Math.max(0, (S.defl || 0) - dt * 3);
      const sk = Math.max(s.roll > 0 ? 0.7 : 0, S.defl); shield.visible = sk > 0.02;
      if (shield.visible) { shield.position.set(ship.x, ship.y, ship.z); shield.quaternion.copy(q); const z = Math.max(...ship.size) * 0.62 * (ship.scale || 1); shield.scale.set(z, z * 0.6, z); shield.material.uniforms.uA.value = sk; shield.material.uniforms.uTime.value = S.t; }
      const ob = S.V.obj(ship); if (ob) ob.visible = !(s.mercy > 0 && s.hurtAt !== undefined && s.t - s.hurtAt < 0.8 && Math.floor(s.t * 16) % 2 && S.flashK > 0.5);
    }
    if (s.quarry) { const Q = s.quarry; if (Q.on) for (let i = 0; i < 6; i++) { const u = ((i / 6 + S.t * 1.5) % 1); S.halo(W(s, s.d + Q.ahead * (1 - u), Q.x + (s.x - Q.x) * u, Q.y + (s.y - Q.y) * u), 0xffc040, 2 * k, 0.7); } S.halo(W(s, s.d + Q.ahead - 3 * k, Q.x, Q.y), 0x80b0ff, 6 * k, 1); }
    if (s.ally && s.ally.hp < s.ally.max * 0.5 && Math.random() < 0.3) S.smoke(s.ally.p, { ...vel(), scale: 1.5 * k, n: 1 });
  });
});
