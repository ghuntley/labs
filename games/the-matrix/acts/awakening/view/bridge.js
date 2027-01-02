import { THREE, asset, load, take, own, lights, view, halo, pool, beam, haze, backdrop, canvasTex, rng, damp, clamp, flashK, additive } from './kit.js';
import { makeBug } from './bug.js';

// Falling water in a fixed box, with an optional dry box (the car cabin) and a roof span.
function rainBox(n, box, o = {}) {
  const r = rng(o.seed || 5), pos = new Float32Array(n * 6);
  for (let i = 0; i < n; i++) { const x = r(), y = r(), z = r(); pos.set([x, y, z, x, y + 10, z], i * 6); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const U = { t: { value: 0 }, scroll: { value: 0 }, lo: { value: new THREE.Vector3(box[0], box[1], box[2]) }, size: { value: new THREE.Vector3(box[3] - box[0], box[4] - box[1], box[5] - box[2]) },
    vel: { value: new THREE.Vector3(0.4, -13, 0) }, k: { value: o.k ?? 0.3 }, col: { value: new THREE.Color(o.color ?? 0x9cc8c0) }, len: { value: o.len ?? 0.5 },
    dry0: { value: new THREE.Vector3(...(o.dry || [0, 0, 0]).slice(0, 3)) }, dry1: { value: new THREE.Vector3(...(o.dry || [0, 0, 0, 0, 0, 0]).slice(3)) } };
  const m = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `uniform float t, scroll, len; uniform vec3 lo, size, vel, dry0, dry1; varying float a;
      void main(){ float e=step(5.,position.y); vec3 s=position-vec3(0.,e*10.,0.); float sp=.8+.4*fract(s.x*91.7);
        vec3 p=mod(s*size+vel*sp*t-vec3(0.,0.,scroll),size)+lo; vec3 d=normalize(vel); p-=d*e*len*sp; a=(1.-e)*(.4+.6*fract(s.z*57.3));
        if(all(greaterThan(p,dry0))&&all(lessThan(p,dry1))) a=0.; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
    fragmentShader: 'uniform float k; uniform vec3 col; varying float a; void main(){ gl_FragColor=vec4(col*k*a,1.); }' });
  const l = new THREE.LineSegments(g, m); l.frustumCulled = false; l.userData.noAO = true; l.userData.U = U; return l;
}

// Sheet of water pouring off the bridge.
function curtain(w, h) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { t: { value: 0 }, k: { value: 1 } },
    vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform float t,k; varying vec2 v; float h(float n){return fract(sin(n)*43758.5453);}
      void main(){ float c=floor(v.x*260.); float r=h(c); float y=fract(v.y*(1.5+r*2.)+t*(1.2+r)+r*7.); float s=smoothstep(.0,.6,y)*smoothstep(1.,.8,y);
        float f=fract(v.x*260.); s*=smoothstep(0.,.5,f)*smoothstep(1.,.5,f)*step(.25,h(c+3.));
        float body=.25+.75*smoothstep(.0,.5,v.x)*smoothstep(1.,.5,v.x); float mist=smoothstep(.25,0.,v.y)*.25;
        gl_FragColor=vec4(vec3(.45,.85,.75)*(s*.5*body+mist+.06*body)*k,1.); }` }));
  m.userData.noAO = true; return m;
}

function dropsTex() {
  const t = canvasTex(256, 256, (c, w, h) => { const r = rng(31); c.clearRect(0, 0, w, h);
    for (let i = 0; i < 700; i++) { const x = r() * w, y = r() * h, s = 0.6 + r() ** 3 * 3.5; c.fillStyle = `rgba(200,240,230,${0.15 + r() * 0.4})`; c.beginPath(); c.ellipse(x, y, s, s * 1.3, 0, 0, 7); c.fill(); }
    for (let i = 0; i < 26; i++) { let x = r() * w, y = r() * h; c.strokeStyle = 'rgba(200,240,230,0.3)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x, y); for (let j = 0; j < 4; j++) { x += (r() - 0.5) * 6; y += 8; c.lineTo(x, y); } c.stroke(); } }, 'drops');
  t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

export async function build(ctx) {
  const { root, def, q, V, R } = ctx, LY = def.layout, [rx] = LY.road, AR = LY.arch;
  const [M, bugSrc] = await Promise.all([load(ctx, 'bridge'), R.loadModel(asset('interrogation.glb'))]);
  backdrop(ctx, 'night', { r0: 260, r1: 600, y: -5, cx: 100, cz: -50, h0: 40, h1: 140 });
  const det = q.detail > 0, np = q.particles ?? 1;

  // ---- underpass
  const sheet = curtain(13, 7); sheet.position.set(0, 3.5, AR.z0 - 0.8); root.add(sheet);
  const back = halo(0x60d0b0, 26, 0.5, [0, 4, AR.z0 - 10]); root.add(back);
  root.add(pool(0x50c0a0, 12, 30, 0.35, [0, 0.06, AR.z0 + 10]));
  for (const s of [-1, 1]) { root.add(halo(0xff2010, 4, 0.8, [s * 6.5, 5.3, -39.6]), pool(0xff2010, 2.5, 26, 0.5, [s * 4, 0.06, -22])); }
  for (const z of [-7, 7]) for (const s of [-1, 1]) root.add(halo(0xffb070, 1.6, 0.6, [s * 6.6, 2.2, z]), pool(0xffa060, 5, 5, 0.2, [s * 5.5, 0.06, z]));
  for (const z of LY.lamps) root.add(halo(0xffcf90, 3, 0.6, [-4.6, 6.2, z]), pool(0xffc080, 12, 12, 0.25, [-4.6, 0.07, z]), pool(0xffc080, 2, 14, 0.25, [-4.6, 0.07, z + 6]));
  const mist = haze(det ? 8 : 0, [-6, 0.5, -22, 6, 3, -12], 0x60a090, 0.35, 7); root.add(mist);
  const stub = !V.fx?.chrome;
  const rainA = stub ? rainBox(Math.round(3000 * np), [-10, 0, 16, 10, 14, 70]) : null; if (rainA) root.add(rainA);

  // ---- looping avenue
  const tile = take(M, 'loop'), tiles = [];
  for (let i = 0; i < 3; i++) {
    const T = i ? tile.clone() : tile; root.add(T); tiles.push(T);
    LY.loopLamps.forEach((z, j) => { const x = (j % 2 ? 1 : -1) * 5.6; T.add(halo(0xffcf90, 3, 0.6, [x, 6.2, z]), pool(0xffc080, 12, 12, 0.25, [x, 0.07, z]), pool(0xffc080, 1.6, 16, 0.3, [x, 0.07, z - 7])); });
    for (let j = 0; j < 4; j++) { const s = j % 2 ? 1 : -1, c = [0xff3020, 0x40d0c0, 0xffb060, 0x4080ff][j % 4]; T.add(pool(c, 3, 12, 0.3, [s * 5.5, 0.07, -40 + j * 27]), halo(c, 4, 0.35, [s * 10.5, 3.4, -40 + j * 27])); }
  }
  const far = new THREE.Mesh(new THREE.PlaneGeometry(60, 2000), new THREE.MeshLambertMaterial({ color: 0x0c0f0f })); far.rotation.x = -Math.PI / 2; far.position.set(rx, -0.05, 0); root.add(far);
  const rainB = rainBox(Math.round(3500 * np), [rx - 12, 0, -14, rx + 12, 10, 22], { dry: [rx - 1.15, -1, -3.1, rx + 1.15, 1.75, 3.1], k: 0.35 }); root.add(rainB);

  // ---- car
  const car = new THREE.Group(), body = take(M, 'car'); car.add(body);
  const doorN = body.getObjectByName('car_door'), dome = own(body, /glow_dome/); dome.emissiveIntensity = 0;
  const domeH = halo(0xffd9a0, 0.3, 0, [0, 1.55, -0.5]); body.add(domeH);
  const lamps = new THREE.Group(); body.add(lamps);
  for (const s of [-1, 1]) {
    lamps.add(halo(0xfff0d8, 1.8, 0.9, [s * 0.77, 0.72, 3.25]), halo(0xff2010, 1.0, 0.8, [s * 0.92, 0.72, -3.25]), pool(0xff2010, 1.2, 8, 0.5, [s * 0.92, 0.05, -7]), pool(0xfff0d8, 1.4, 8, 0.3, [s * 0.77, 0.05, 7]));
    if (det) { const b = beam(0xcfeee8, 18, 0.15, 2.8, 0.2); b.position.set(s * 0.77, 0.72, 3.15); b.rotation.x = 0.05; lamps.add(b); }
  }
  lamps.add(pool(0xfff0d8, 6, 14, 0.25, [0, 0.04, 10]));
  // rain beading on the glass
  const dt_ = dropsTex(); dt_.repeat.set(2, 1);
  const dm = additive(0x9fd8c8, dt_, 0.28);
  const pane = (w, h, p, ry, rx_ = 0, parent = body) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), dm); m.position.set(...p); m.rotation.set(rx_, ry, 0, 'YXZ'); m.userData.noAO = true; parent.add(m); return m; };
  pane(2.3, 0.62, [0.955, 1.28, -0.3], Math.PI / 2, -0.17); pane(1.0, 0.62, [-0.955, 1.28, 0.4], -Math.PI / 2, -0.17);
  pane(1.8, 0.75, [0, 1.28, 1.02], 0, -0.6); pane(1.8, 0.7, [0, 1.28, -1.67], Math.PI, -0.48);
  if (doorN) pane(1.35, 0.62, [0.105, 1.28, 0.72], -Math.PI / 2, -0.17, doorN);

  // ---- extractor and bugs
  const ex = take(M, 'extractor'), needle = ex.getObjectByName('needle'), scr = own(ex, /exscreen/);
  let piv = null; if (needle) { piv = new THREE.Group(); piv.position.copy(needle.position); piv.rotation.x = -0.5; ex.add(piv); piv.add(needle); needle.position.set(0, 0, -0.016); }
  const inner = makeBug(bugSrc); inner.position.z = -0.17; inner.scale.setScalar(0.85); ex.add(inner);
  const zap = halo(0x40c0ff, 0.5, 0, [0, 0, 0]); ex.add(zap);
  const bug = makeBug(bugSrc); bug.scale.setScalar(1.2);

  const L = lights(ctx, [
    { pos: [0, 5, -24], color: 0x60d0b0, intensity: 60, range: 45 },
    { pos: [0, 1.45, -0.5], color: 0xffd9a0, intensity: 1.6, range: 3.5 },
    { pos: [-4.6, 6, 40], color: 0xffc080, intensity: 30, range: 20 },
    { pos: [0, 3, -30], color: 0xff2010, intensity: 20, range: 30 },
    { pos: [-5.5, 2.4, 7], color: 0xffb070, intensity: 6, range: 10 },
    { pos: [5.5, 2.4, -7], color: 0xffb070, intensity: 6, range: 10 },
  ]);
  let scroll = 0, bolt = 0, fl = 0, dk = 0, sp = 0;
  return view(ctx, { props: { car, extractor: ex, bug },
    tick(dt, rdt, g, s, t) {
      const onRoad = V.camera.position.x > 100;
      if ((s.bolt || 0) !== bolt) { if ((s.bolt || 0) > bolt) fl = 1; bolt = s.bolt || 0; }
      fl = Math.max(0, fl - rdt * 2); const f = fl * flashK(ctx);
      sheet.material.uniforms.t.value = t; sheet.material.uniforms.k.value = 1 + f * 2; mist.userData.tick(t);
      if (rainA) rainA.userData.U.t.value = t;
      // car
      if (doorN) doorN.rotation.y = -(s.door || 0) * 1.15;
      const flick = s.flicker ? (Math.sin(t * 47) > 0 ? 1 : 0.2) : 1;
      dk = damp(dk, (s.dome || 0) * flick, 20, rdt || 1); dome.emissiveIntensity = 3 * dk; domeH.material.opacity = 0.15 * dk;
      lamps.visible = !!(s.lights || onRoad) || !s.gen;
      sp = s.speed || 0; scroll = (scroll + sp * dt) % LY.loop;
      body.position.y = sp ? Math.sin(t * 9) * 0.004 + Math.sin(t * 2.3) * 0.006 : 0;
      dt_.offset.set(scroll * 0.02, t * 0.05);
      tiles.forEach((T, i) => { T.visible = onRoad; let z = (i - 1) * LY.loop - scroll; if (z < -1.25 * LY.loop) z += 3 * LY.loop; T.position.set(rx, 0, z); });
      rainB.visible = onRoad; const U = rainB.userData.U; U.t.value = t; U.vel.value.set(0.4, -13, -sp); U.len.value = 0.5 + sp * 0.04;
      const c = car.position;
      L[1].move([c.x, 1.45, c.z - 0.5]);
      if (onRoad) {
        // street lamps sweep over the cabin
        let best = 99; for (let i = 0; i < 4; i++) { const z = ((LY.loopLamps[i] - scroll + 60 + 240) % 120) - 60; if (Math.abs(z) < Math.abs(best)) best = z; }
        L[0].move([rx + 3, 5, best]); L[0].set(0.5);
        L[2].move([rx - 3, 2.5, -2]); L[2].set(0.12);
        L[3].move([rx - 4, 2, 6]); L[3].set(0.15);
        L[1].l?.color?.set(dk > 0.1 ? 0xffd9a0 : 0x70c0b0); L[1].set(0.5 + dk);
      } else {
        L[0].move([0, 5, -24]); L[0].set(1 + f * 3); L[2].move([-4.6, 6, V.camera.position.z > 36 ? 46 : 26]); L[2].set(1); L[3].move([0, 3, -30]); L[3].set(1); L[1].set(dk);
      }
      const e = g.props.get('extractor');
      if (e?.visible) {
        inner.visible = e.state > 0.5; if (inner.visible) inner.userData.pose(t, 1, 0.8);
        if (needle) needle.rotation.z = 2.2 - (s.needle ?? (e.state ? 0.05 : 0.1)) * 4.4;
        scr.emissiveIntensity = 1.4 + Math.sin(t * 30) * 0.2;
        zap.material.opacity = s.flicker ? 0.9 * flick * Math.max(0.3, flashK(ctx)) : (s.pulling ? 0.25 + 0.15 * Math.sin(t * 25) : 0);
      }
      const bp = g.props.get('bug');
      if (bp?.visible) bug.userData.pose(t, 0.3 + bp.state, bp.state * 3, clamp(bp.state * 5, 0, 1));
    } });
}
