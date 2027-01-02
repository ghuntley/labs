import { Reflector } from '../../../vendor/addons/objects/Reflector.js';
import { THREE, load, node, take, own, lights, view, canvasTex, halo, pool, beam, aimBeam, door, screen, place, haze, damp, lerp, clamp, rng, flashK, skyline, target, release } from './kit.js';

const WINS = [-3, 0, 3];

function stormTex(day) {
  return canvasTex(512, 256, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h), r = rng(3);
    if (day) { g.addColorStop(0, '#b8c8c0'); g.addColorStop(1, '#e4ece4'); } else { g.addColorStop(0, '#0a1a22'); g.addColorStop(0.7, '#2c5866'); g.addColorStop(1, '#4a7c88'); }
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) { const x = r() * w, y = r() * h * 0.7, s = 20 + r() * 60, q = c.createRadialGradient(x, y, 0, x, y, s); q.addColorStop(0, day ? 'rgba(255,255,255,0.25)' : 'rgba(120,170,190,0.16)'); q.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = q; c.fillRect(x - s, y - s, s * 2, s * 2); }
    for (let x = 0; x < w;) { const bw = 15 + r() * 40, bh = 30 + r() * 110; c.fillStyle = day ? '#7d8c88' : '#08141a'; c.fillRect(x, h - bh, bw, bh); if (!day) for (let i = 0; i < 12; i++) { c.fillStyle = 'rgba(255,210,150,0.5)'; c.fillRect(x + r() * bw, h - r() * bh, 2, 2); } x += bw; }
  }, 'storm' + day);
}
function rainGlass() {
  const t = canvasTex(256, 512, (c, w, h) => { const r = rng(5); c.clearRect(0, 0, w, h); for (let i = 0; i < 160; i++) { const x = r() * w, y = r() * h, l = 10 + r() * 60; const g = c.createLinearGradient(0, y, 0, y + l); g.addColorStop(0, 'rgba(180,220,230,0)'); g.addColorStop(1, 'rgba(200,235,245,0.7)'); c.fillStyle = g; c.fillRect(x, y, 1.5, l); } }, 'rainglass');
  t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

// Mirror that starts as a mosaic of tilted shards, heals outward from a point and then ripples like liquid.
const MIRROR = { name: 'AwkMirror', uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, time: { value: 0 }, ripple: { value: 0 }, heal: { value: 0 } },
  vertexShader: `uniform mat4 textureMatrix; uniform float time; uniform float ripple; varying vec4 vUv; varying vec2 vP;
    void main(){ vUv=textureMatrix*vec4(position,1.); vP=uv; vec3 p=position; float d=distance(uv*vec2(.53,1.),vec2(.265,.53)); p.z+=sin(d*60.-time*6.)*.004*ripple*exp(-d*4.); gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`,
  fragmentShader: `uniform vec3 color; uniform sampler2D tDiffuse; uniform float time; uniform float ripple; uniform float heal; varying vec4 vUv; varying vec2 vP;
    vec2 h2(vec2 p){ p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))); return fract(sin(p)*43758.5453); }
    vec3 cells(vec2 x){ vec2 n=floor(x), f=fract(x), mg=vec2(0.), mr=vec2(0.); float md=8.;
      for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 g=vec2(float(i),float(j)); vec2 r=g+h2(n+g)-f; float d=dot(r,r); if(d<md){ md=d; mr=r; mg=g; } }
      md=8.; for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 g=mg+vec2(float(i),float(j)); vec2 r=g+h2(n+g)-f; if(dot(mr-r,mr-r)>1e-5) md=min(md,dot(.5*(mr+r),normalize(r-mr))); }
      return vec3(md,h2(n+mg+17.)); }
    void main(){ vec2 q=(vP-vec2(.5,.53))*vec2(.53,1.); float d=length(q);
      float w=sin(d*55.-time*6.)*exp(-d*7.)*ripple; w+=sin(vP.y*18.+time*1.5+sin(vP.x*9.))*.25*ripple;
      vec2 off=q/(d+1e-4)*w*.012; float crack=0., seam=0., shade=1.;
      if(heal<1.){ vec2 k=q-vec2(.06,.12); float r=length(k)+.04*sin(atan(k.y,k.x+1e-5)*5.); float front=heal*.95-.1;
        float live=smoothstep(front,front+.08,r); seam=(1.-smoothstep(0.,.06,abs(r-front-.04)))*step(.001,heal);
        if(live>0.){ vec3 c=cells(k/(.25+r*.8)*3.2); crack=(1.-smoothstep(.01,.035,c.x))*live; off+=(c.yz-.5)*.05*live; shade=1.-(c.y*.25)*live; } }
      vec4 uv=vUv; uv.xy+=off*uv.w; vec3 c=texture2DProj(tDiffuse,uv).rgb*color*shade; c+=vec3(.5,.6,.65)*max(w,0.)*.06; c*=1.-crack*.75; c+=vec3(.6,.7,.75)*seam*.15;
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` };

export async function build(ctx) {
  const { root, V, R, variant, q } = ctx;
  const day = variant === 'day' || variant === 'bricked', bricked = variant === 'bricked';
  const [M, W] = await Promise.all([load(ctx, 'lafayette'), day ? null : load(ctx, 'lafayette_wings')]);
  node(M, 'vestibule').visible = day; node(M, 'bricks').visible = bricked;
  const chair = take(M, 'armchair');
  const props = { chair_a: chair, chair_b: chair.clone(), table1313: take(M, 'table1313'), sidetable: take(M, 'sidetable'), phone: take(M, 'phone'), water: take(M, 'water'), curtains: take(M, 'curtains'), door: door(M, 'door', 1.7), sidedoor: door(M, 'sidedoor', 1.7) };
  const glow = own(M, /glow_candle/); const glow0 = glow.emissiveIntensity;

  // Outside the windows.
  let sky = null, drops = null; const shafts = [];
  if (!bricked) {
    sky = new THREE.Mesh(new THREE.PlaneGeometry(60, 30), new THREE.MeshBasicMaterial({ map: stormTex(day), fog: false })); place(sky, [3, 4, -22], 0, root);
    if (!day) { drops = new THREE.Mesh(new THREE.PlaneGeometry(20, 4), new THREE.MeshBasicMaterial({ map: rainGlass(), transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending })); drops.material.map.repeat.set(8, 1); place(drops, [3, 2, -4.25], 0, root); }
    if (q.detail > 0) for (const x of WINS) { const s = aimBeam(beam(day ? 0xdfeee0 : 0x6fb0c8, 6, 0.7, 1.5, day ? 0.12 : 0.16), [x, 2.6, -4], [x + 0.6, 0, 0.5]); root.add(s); shafts.push(s); root.add(pool(day ? 0xdfeee0 : 0x5fa0b8, 2.2, 3.5, day ? 0.12 : 0.16, [x + 0.4, 0.02, -1.6])); }
  }
  const L = lights(ctx, day ? [
    { pos: [0, 3.2, -3.2], target: [0, 0, 0.5], color: 0xe6f0e4, intensity: bricked ? 12 : 40, range: 16, angle: 1.1, shadow: true },
    { pos: [0, 3.3, 1.5], color: 0xf0e8d8, intensity: 14, range: 12 }, { pos: [-3.5, 2.5, -0.5], color: 0xd8e0d0, intensity: 6, range: 8 },
  ] : [
    { pos: [0.5, 3.6, -3.6], target: [0, 0.5, 0], color: 0x78b8d0, intensity: 38, range: 16, angle: 1.0, shadow: true },
    { pos: [0, 2.9, -0.5], color: 0xffc890, intensity: 7, range: 9 },
    { pos: [9.4, 2.6, 0.6], color: 0xd8ecff, intensity: 12, range: 10 },
    { pos: [-3, 2.6, 5.5], color: 0xffc890, intensity: 6, range: 10 },
    { pos: [-3.8, 2.2, -0.5], color: 0xffb070, intensity: 5, range: 7 },
    { pos: [8, 1.6, -2.4], color: 0x50ff9a, intensity: 4, range: 6 },
    { pos: [1.5, 2.2, 3.2], color: 0xffb070, intensity: 4, range: 7 },
    { pos: [-12.6, 5, 5.5], color: 0x9fc4d0, intensity: 30, range: 50 },
  ]);
  const hz = haze(q.detail ? 8 : 0, [-4, 1, -3, 4, 3, 2], day ? 0xcccccc : 0x6a90a0, 0.25, 4); root.add(hz);

  // ---- operations room extras
  let mirror = null, leads = null, strands = [], scope = null, alarm = null;
  if (W) {
    props.opschair = take(W, 'opschair'); leads = take(W, 'leads'); props.opschair.add(leads); leads.visible = false;
    const mf = props.mirror = take(W, 'mirrorframe');
    if (q.detail > 0) { mirror = new Reflector(new THREE.PlaneGeometry(0.9, 1.7, 24, 40), { textureWidth: 512, textureHeight: 512, color: 0x9aa4a4, shader: MIRROR, multisample: 0 }); }
    else mirror = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.7), new THREE.MeshStandardMaterial({ color: 0x889999, metalness: 1, roughness: 0.1 }));
    mirror.position.set(0, 1.2, 0); mf.add(mirror);
    mirror.userData.noGI = true;
    const chrome = new THREE.MeshStandardMaterial({ color: 0xdde6ea, metalness: 0.9, roughness: 0.12, emissive: 0x30383c });
    for (let i = 0; i < 5; i++) { const prof = []; for (let j = 0; j <= 10; j++) { const u = j / 10; prof.push(new THREE.Vector2(0.45 + 1.8 * (2 * u - 1) ** 4, u - 0.5)); } const s = new THREE.Mesh(new THREE.LatheGeometry(prof, 10), chrome); s.visible = false; root.add(s); strands.push(s); }
    scope = screen(0.5, 0.38, 256, (c, w, h, v = 0, t = 0) => { c.fillStyle = '#021a0c'; c.fillRect(0, 0, w, h); c.strokeStyle = '#2f8'; c.lineWidth = 2; for (let i = 1; i < 5; i++) { c.beginPath(); c.arc(w / 2, h / 2, i * 20, 0, 7); c.stroke(); } c.beginPath(); c.moveTo(w / 2, h / 2); c.lineTo(w / 2 + Math.cos(t * 4) * 85, h / 2 + Math.sin(t * 4) * 85); c.stroke(); c.strokeStyle = v > 0.95 ? '#fff' : '#f64'; c.strokeRect(w / 2 - 60 + v * 50, h / 2 - 60 + v * 50, 120 - v * 100, 120 - v * 100); c.fillStyle = '#2f8'; c.font = '16px monospace'; c.fillText(v > 0.95 ? 'LOCK' : 'SEEK ' + Math.round(v * 100), 8, h - 8); });
    place(scope, [7.6, 1.75, -3.25], 0, root);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.44, 0.3), new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.5 })); back.position.z = -0.16; scope.add(back);
    alarm = halo(0xff2010, 3, 0, [9, 3, 0]); root.add(alarm);
  }

  // ---- the pills and their reflection in Morpheus's lenses
  const pillGeo = new THREE.CapsuleGeometry(0.011, 0.022, 6, 12);
  const mk = (c) => { const m = new THREE.Mesh(pillGeo, new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.6, roughness: 0.15 })); m.rotation.x = Math.PI / 2; m.add(halo(c, 0.09, 0.5)); return m; };
  const red = mk(0xff1010), blue = mk(0x1050ff); const pillsG = new THREE.Group(); pillsG.add(red, blue); pillsG.visible = false; root.add(pillsG);
  let lens = null;
  if (W) lens = makeLenses(ctx, mk);

  let bolt = 0, fl = 0, dim = 0, lastScope = -1;
  const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  return view(ctx, { props,
    sync(p, o) {
      if (p.id === 'curtains') for (const c of o.children) if (/^cur/.test(c.name)) c.scale.x = 1 + p.state * 0.9;
      if (p.id === 'mirror' && mirror.material.uniforms) mirror.material.uniforms.heal.value = p.state;
    },
    tick(dt, rdt, g, s, t) {
      hz.userData.tick(t);
      if ((s.bolt || 0) !== bolt) { if ((s.bolt || 0) > bolt) fl = 1; bolt = s.bolt || 0; }
      fl = Math.max(0, fl - rdt * 2.2); const f = fl > 0 ? (fl > 0.75 || (fl > 0.4 && fl < 0.6) ? fl : fl * 0.3) * flashK(ctx) : 0;
      dim = damp(dim, s.dim || 0, 3, rdt || 1);
      if (!day) {
        L[0].set(1 + f * 5 - dim * 0.5); L[1].set((1 - dim * 0.6) * (0.96 + Math.sin(t * 9) * 0.02 + Math.sin(t * 23) * 0.02)); L[4].set(1 - dim * 0.6); L[6].set(1 - dim * 0.5);
        glow.emissiveIntensity = glow0 * (1 - dim * 0.5);
        sky.material.color.setScalar(1 + f * 6); drops.material.map.offset.y = t * 0.35;
        for (const b of shafts) b.material.uniforms.opacity.value = 0.16 + f * 0.5;
      }
      if (!W) return;
      leads.visible = !!s.wired;
      if (mirror.material.uniforms) { const u = mirror.material.uniforms; u.time.value = t; u.ripple.value = damp(u.ripple.value, s.touch ? 1 : (g.props.get('mirror')?.state || 0) * 0.35, 4, rdt || 1); }
      const neo = g.actor('neo'), hand = neo?.ik?.handR;
      strands.forEach((m, i) => { m.visible = !!(s.touch && hand); if (!m.visible) return; const a = i * 1.3; v1.set(11.67 + Math.cos(a) * 0.02, 1.25 + Math.sin(a) * 0.06, 1.74 + Math.cos(a) * 0.05); const hb = V.figure(neo)?.bones?.handR; if (hb) hb.getWorldPosition(v2); else v2.fromArray(hand); v2.y += Math.sin(a) * 0.03; v2.z += Math.cos(a) * 0.03; const len = v1.distanceTo(v2), r = 0.022 * (1 - (s.pull || 0) * 0.7) * (i ? 0.4 + (i % 3) * 0.2 : 1.2); m.position.lerpVectors(v1, v2, 0.5); m.scale.set(r, len, r); m.quaternion.setFromUnitVectors(up, v2.sub(v1).normalize()); });
      const lk = s.lock || 0; if (s.alarm || lastScope < 0) { if (Math.abs(t - lastScope) > 0.1) { scope.userData.draw(lk, t); lastScope = t; } }
      alarm.material.opacity = s.alarm ? (0.25 + 0.25 * Math.sin(t * 8)) * Math.max(0.3, flashK(ctx)) : 0;
      // pills rest in Morpheus's palms
      const mo = g.actor('morpheus'), fig = mo && V.figure(mo);
      pillsG.visible = !!s.pills && !!mo && !s.reflect;
      if (pillsG.visible) {
        for (const [m, side, k] of [[blue, 'handR', -1], [red, 'handL', 1]]) {
          const b = fig?.bones?.[side]; if (b && (mo.ik?.[side] || mo.base === 'sit_offer')) { b.localToWorld(m.position.set((k > 0 ? 0.085 : -0.085) * (fig.scale || 1), -0.035, 0)); m.position.y += 0.012; } else m.position.set(mo.pos[0] + 0.45, 0.98, mo.pos[2] + k * 0.25);
          m.scale.setScalar(s.sel === k ? 1.3 : 1);
        }
      }
      lens.update(s, fig, mo, t, rdt);
      if (lens.group.visible && g.cam.mode === 'custom') { const c = R.camera, p = lens.group.position, off = c.position.z - (mo.pos[2]); c.position.set(p.x + 0.34 - (s.pick || 0) * 0.08, p.y, p.z + off); c.lookAt(p.x, p.y, p.z + off); c.updateMatrixWorld(); g.cam.focus = c.position.distanceTo(p); g.cam.aperture = 0; }
    },
    dispose() { mirror?.dispose?.(); lens?.dispose(); },
  });
}

// Two convex lenses that mirror Neo and the offered pills. Rendered from a private stage so the
// composition matches the film whatever head the cast module supplies.
function makeLenses(ctx, mk) {
  const { V, R, root, q } = ctx;
  const group = new THREE.Group(); group.visible = false; root.add(group);
  const size = q.detail > 1 ? 512 : 256, items = [];
  let fig = null, an = null;
  const stage = new THREE.Scene(); stage.background = new THREE.Color(0x0b0f0d);
  const bg = new THREE.Mesh(new THREE.SphereGeometry(8, 16, 8), new THREE.MeshBasicMaterial({ side: THREE.BackSide, map: canvasTex(256, 128, (c, w, h) => { c.fillStyle = '#3a3a2c'; c.fillRect(0, 0, w, h); for (let i = 0; i < 16; i++) { c.fillStyle = i % 2 ? '#5a5440' : '#2c2a20'; c.fillRect(i * 16, 20, 12, 80); } c.fillStyle = '#ffcf90'; for (let i = 0; i < 6; i++) c.fillRect(20 + i * 42, 50, 4, 6); }, 'lensbg') }));
  stage.add(bg, new THREE.HemisphereLight(0xc8d8d0, 0x403020, 3)); const key = new THREE.DirectionalLight(0xffe0c0, 4); key.position.set(1, 2, 3); stage.add(key);
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.3, 0.2), new THREE.MeshStandardMaterial({ color: 0x5a1010, roughness: 0.5 })); back.position.set(0, 0.75, -0.4); stage.add(back);
  const skin = new THREE.MeshStandardMaterial({ color: 0x8a6450, roughness: 0.6, emissive: 0x2a1810 });
  const cam = new THREE.PerspectiveCamera(62, 1, 0.05, 30); cam.position.set(0, 1.3, 1.35); cam.lookAt(0, 1.08, 0);
  const actor = { pos: [0, 0, 0], vel: [0, 0, 0], yaw: 0, base: 'sit', act: null, speed: 0, moveDir: [0, 0, 0], mode: 'fixed', grounded: true, held: {}, hands: {}, fx: {}, ik: {}, data: { gestures: false }, face: 'focus', faceW: 0.6, talk: 0, cast: 'neo', costume: 'casual', height: 1.85, lookAt: null, aim: null, timeScale: 1, visible: true, alive: true, hp: 100, maxHp: 100, id: 'lensneo' };
  for (const k of [-1, 1]) {
    const rt = target(R, size, size);
    const hand = new THREE.Group(); const palm = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 10), skin); palm.scale.set(1, 0.35, 1.2); hand.add(palm);
    for (let i = 0; i < 4; i++) { const f = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.06, 4, 8), skin); f.rotation.x = Math.PI / 2 - 0.3; f.position.set((i - 1.5) * 0.028, 0.01, 0.1); hand.add(f); }
    const p = mk(k > 0 ? 0xff1010 : 0x1050ff); p.position.y = 0.045; p.scale.setScalar(2.4); p.rotation.set(0, 0, Math.PI / 2); hand.add(p); hand.position.set(k * 0.13, 0.98, 0.85); stage.add(hand);
    const mat = new THREE.ShaderMaterial({ uniforms: { map: { value: rt.texture }, k: { value: 1 } },
      vertexShader: `varying vec2 v; void main(){ v=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `uniform sampler2D map; uniform float k; varying vec2 v; void main(){ float r=length(v); if(r>1.) discard; vec2 uv=v*(.55+.45*r*r)*.5+.5; vec3 c=texture2D(map,vec2(1.-uv.x,uv.y)).rgb*k; c*=1.-smoothstep(.6,1.,r)*.7; c+=vec3(.9,.95,1.)*smoothstep(.25,0.,length(v-vec2(-.4,.5)))*.35; c=mix(c,vec3(.02),smoothstep(.93,.97,r)); gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.052, 0.046), mat); m.position.x = k * 0.033; group.add(m);
    items.push({ k, rt, hand, m, p });
  }
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.003, 0.003), new THREE.MeshStandardMaterial({ color: 0x888888, metalness: 1, roughness: 0.3 })); bridge.position.y = 0.006; group.add(bridge);
  const a = new THREE.Vector3(), b = new THREE.Vector3(); let acc = 1, fit = null, fitFor = null;
  // Measure the cast's own lenses so ours sit exactly over them.
  function measure(f) {
    const m = f.root.getObjectByName('glassesLens'), head = f.bones.head; if (!m?.isSkinnedMesh || !head) return null;
    const bi = m.skeleton.bones.indexOf(head); if (bi < 0) return null;
    const M = new THREE.Matrix4().multiplyMatrices(m.skeleton.boneInverses[bi], m.bindMatrix), pos = m.geometry.attributes.position, v = new THREE.Vector3();
    const box = [new THREE.Box3(), new THREE.Box3()];
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(M); box[v.x > 0 ? 1 : 0].expandByPoint(v); }
    if (box[0].isEmpty() || box[1].isEmpty()) return null;
    const c0 = box[0].getCenter(new THREE.Vector3()), c1 = box[1].getCenter(new THREE.Vector3()), sz = box[1].getSize(new THREE.Vector3());
    const d = Math.max(sz.x, sz.y); return { mesh: m, c: c0.clone().lerp(c1, 0.5).setZ(Math.max(box[0].max.z, box[1].max.z) + 0.001), dx: (c1.x - c0.x) / 2, w: d, h: d };
  }
  return {
    group,
    update(s, mfig, mo, t, rdt) {
      const on = !!s.reflect && !!mfig;
      if (on && fitFor !== mfig) {
        fitFor = mfig; fit = measure(mfig);
        if (fit) { group.scale.setScalar(1); bridge.visible = false; for (const it of items) { it.m.position.x = it.k * fit.dx; it.m.scale.set(fit.w * 1.04 / 0.052, fit.h * 1.04 / 0.046, 1); } }
      }
      if (group.visible !== on) { group.visible = on; if (!fit) mfig?.setGlasses?.(!on); else if (!on) fit.mesh.visible = true; acc = 1; }
      if (on && fit) fit.mesh.visible = false;
      if (!on) return;
      if (!fig) { try { fig = V.cast.create('neo:casual', { hero: false }); fig.setGlasses?.(false); stage.add(fig.root); an = V.anim.bind(fig, actor); } catch (e) { fig = null; } }
      const eL = mfig.bones.eyeL, eR = mfig.bones.eyeR;
      if (fit) { group.position.copy(mfig.bones.head.localToWorld(a.copy(fit.c))); mfig.bones.head.getWorldQuaternion(group.quaternion); }
      else {
        if (eL && eR) { eL.getWorldPosition(a); eR.getWorldPosition(b); group.position.lerpVectors(a, b, 0.5); const d = a.distanceTo(b); group.scale.setScalar(clamp(d / 0.064, 0.8, 1.3)); }
        else group.position.set(mo.pos[0] + 0.08, mo.eye[1], mo.pos[2]);
        group.rotation.set(0, mo.yaw, 0); group.translateZ(mfig.bones.head && !mfig.bones.eyeL ? 0.06 : 0.045); if (blocky(mfig)) group.translateZ(0.035);
      }
      acc += rdt; if (acc < 1 / 30) return; acc = 0;
      try { an?.update(1 / 30, actor, { ground: () => 0, camera: cam, held: {}, dist: 2 }); fig?.update(1 / 30, { camera: cam, dist: 2 }); } catch (e) { }
      const r = R.renderer, prev = r.getRenderTarget(), ac = r.autoClear; r.autoClear = true;
      const gain = R.fxLight?.sceneExposure ? 1 / R.fxLight.sceneExposure : 1;
      for (const it of items) { for (const o of items) o.hand.visible = o === it; const sel = s.sel === it.k; it.hand.position.set(-it.k * 0.04, 1.08 + (sel ? 0.02 + (s.pick || 0) * 0.03 : 0), 0.95); it.hand.rotation.x = 0.5; it.m.material.uniforms.k.value = (s.sel && !sel ? 0.55 : 1.15) * gain; r.setRenderTarget(it.rt); r.render(stage, cam); }
      r.setRenderTarget(prev); r.autoClear = ac;
    },
    dispose() { for (const it of items) it.rt.dispose(); an?.dispose(); fig?.root.removeFromParent(); fig?.dispose(); release(stage); },
  };
}

// The placeholder cast builds heads from boxes.
const blocky = f => f.bones.head.children.some(c => c.geometry?.type === 'BoxGeometry');
