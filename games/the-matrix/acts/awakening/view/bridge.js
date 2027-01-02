import { THREE, model, load, take, own, meshes, lights, view, halo, pool, beam, haze, backdrop, canvasTex, screen, rng, damp, clamp, lerp, flashK, glows, gain, lux, full, shafts, lampCone, pristine } from './kit.js';
import { makeBug } from './bug.js';
import { dresser } from './garment.js';
import { pointOf, torso, bend } from './rig.js';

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

// A tile of scattered beads. R: light caught in each bead, G: its dark rim, B: cover.
function beadTex() {
  const t = canvasTex(512, 512, (c, w) => {
    const r = rng(21); c.fillStyle = '#000'; c.fillRect(0, 0, w, w); c.globalCompositeOperation = 'lighter';
    const bead = (x, y, s, st, k) => {
      for (const ox of [-w, 0, w]) for (const oy of [-w, 0, w]) {
        const X = x + ox, Y = y + oy; if (X < -s * 2 || Y < -s * 3 || X > w + s * 2 || Y > w + s * 3) continue;
        c.save(); c.translate(X, Y); c.scale(1, st);
        let g = c.createRadialGradient(0, 0, 0, 0, 0, s); g.addColorStop(0, 'rgb(0,0,150)'); g.addColorStop(0.6, 'rgb(0,60,200)'); g.addColorStop(0.85, 'rgb(0,200,160)'); g.addColorStop(1, 'rgb(0,0,0)');
        c.fillStyle = g; c.beginPath(); c.arc(0, 0, s, 0, 7); c.fill();
        // A bead is a small lens: the sky gathers in its lower half, a pin of light sits on top.
        g = c.createRadialGradient(0, s * 0.45, 0, 0, s * 0.4, s * 0.6); g.addColorStop(0, `rgba(255,0,0,${0.7 * k})`); g.addColorStop(1, 'rgba(255,0,0,0)');
        c.fillStyle = g; c.beginPath(); c.arc(0, s * 0.4, s * 0.6, 0, 7); c.fill();
        c.fillStyle = `rgba(255,0,0,${k})`; c.beginPath(); c.arc(-s * 0.3, -s * 0.4, Math.max(0.6, s * 0.2), 0, 7); c.fill();
        c.restore();
      }
    };
    // Beads gather in drifts, with clearer patches between.
    const drift = (x, y) => 0.5 + 0.25 * Math.sin(x / w * 12.566 + 1) * Math.sin(y / w * 6.283 + 2) + 0.25 * Math.sin((x + y) / w * 18.85);
    for (let i = 0; i < 5200; i++) { const x = r() * w, y = r() * w; if (r() > 0.25 + drift(x, y)) continue; const u = r(); bead(x, y, 1.1 + u ** 4 * 5.5, 1 + r() * 0.5 + u * 0.4, 0.25 + r() * 0.75); }
  });
  t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

// Rain on the car glass: fine beads that catch the light and heavier drops that run down, or stream back
// while the car moves. Coordinates come from the object position, so every pane shares one material.
function wetGlass() {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { t: { value: 0 }, run: { value: 0 }, wind: { value: 0 }, k: { value: 1 }, col: { value: new THREE.Color(0.5, 0.85, 0.75) }, tint: { value: 0.22 }, beads: { value: beadTex() } },
    vertexShader: `varying vec3 vP; varying vec3 vN; varying vec3 vV; varying vec3 vVN;
      void main(){ vP=position; vN=normal; vec4 mv=modelViewMatrix*vec4(position,1.); vV=-mv.xyz; vVN=normalMatrix*normal; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `uniform float t, run, wind, k, tint; uniform vec3 col; uniform sampler2D beads; varying vec3 vP; varying vec3 vN; varying vec3 vV; varying vec3 vVN;
      float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      // One running drop per lane. p in metres. Returns (light, cover, wiped).
      vec3 runners(vec2 p, float lane, float seed){
        float cx=floor(p.x/lane); float r=h(vec2(cx,seed)); if(r<.45) return vec3(0.);
        float sp=.12+.3*h(vec2(cx,seed+2.)); float span=1.2+h(vec2(cx,seed+4.));
        float y=fract((p.y+run*sp)/span+r*5.)*span;           // metres above the head
        float x=(fract(p.x/lane)-.5)*lane+((vn(vec2(p.y*9.,cx))-.5)*lane*.5);
        float w=.0022+.002*h(vec2(cx,seed+6.));
        float head=smoothstep(1.,.55,length(vec2(x/w,(y-.01)/(w*1.7))));
        float along=smoothstep(.0,.01,y)*smoothstep(.5,.02,y);
        float seg=step(.45,vn(vec2(cx*3.,p.y*70.)));
        float trail=smoothstep(w*.6,0.,abs(x))*along*(.35+.65*seg);
        return vec3(head*.9+trail*.55, max(head,trail), smoothstep(w*2.5,w,abs(x))*along);
      }
      void main(){
        vec3 n=normalize(vN); bool side=abs(n.x)>.5; vec2 p=side? vec2(vP.z,vP.y) : vec2(vP.x,vP.y*1.2+vP.z*.5);
        vec3 a=texture2D(beads,p*1.25).rgb, b=texture2D(beads,mat2(.8,.6,-.6,.8)*p*2.3+.37).rgb;
        // Running drops lean back with speed.
        float an=side? wind*1.15 : 0.; vec2 q=mat2(cos(an),-sin(an),sin(an),cos(an))*p;
        vec3 c=max(runners(q,.045,9.),runners(q+3.1,.07,17.)*.8);
        float keep=1.-c.z;
        // Lamps outside light patches of the glass as they pass.
        float lamp=.3+1.8*pow(vn(p*vec2(1.4,2.)+vec2(t*.3*(.3+wind),0.)),1.6);
        float hi=(a.r+b.r*.6)*keep*lamp+c.x*(.6+lamp*.5), sh=(a.g+b.g*.5)*keep, m=max(max(a.b,b.b*.7)*keep,c.y);
        float fr=pow(1.-abs(dot(normalize(vVN),normalize(vV))),4.);
        float mist=vn(p*5.)*.08;
        float alpha=clamp(tint+mist+fr*.5+m*.15+sh*.2,0.,.92);
        vec3 rgb=col*(hi*.55+fr*.2+m*.03+mist*.12)*k;
        gl_FragColor=vec4(rgb/max(alpha,.05),alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
}
// Clear glass for the extractor bell: bright at grazing angles.
function bell() {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { k: { value: 1 }, glow: { value: 0 } },
    vertexShader: 'varying vec3 vV; varying vec3 vN; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); vV=-mv.xyz; vN=normalMatrix*normal; gl_Position=projectionMatrix*mv; }',
    fragmentShader: `uniform float k, glow; varying vec3 vV; varying vec3 vN; void main(){ vec3 n=normalize(vN), v=normalize(vV); float f=pow(1.-abs(dot(n,v)),3.);
      float s=pow(max(dot(reflect(-v,n),normalize(vec3(.4,.8,.3))),0.),40.); gl_FragColor=vec4((vec3(.6,.8,.85)*f*.35+vec3(s*.8)+vec3(.1,.5,1.)*glow*(.2+f))*k,1.); }` });
}

export async function build(ctx) {
  const { root, def, q, V, R } = ctx, LY = def.layout, [rx] = LY.road, AR = LY.arch;
  const [M, bugSrc] = await Promise.all([load(ctx, 'bridge'), model(R, 'interrogation', { bare: true })]);
  backdrop(ctx, 'night', { r0: 260, r1: 600, y: -5, cx: 100, cz: -50, h0: 40, h1: 140 });
  const det = q.detail > 0, np = q.particles ?? 1, rich = full(R);

  // ---- underpass
  const home = new THREE.Group(); root.add(home);
  const stat = M.getObjectByName('static'); if (stat) home.add(stat);
  const sheet = curtain(13, 7); sheet.position.set(0, 3.5, AR.z0 - 0.8); home.add(sheet);
  home.add(halo(0x60d0b0, 26, 0.4, [0, 4, AR.z0 - 10]), pool(0x50c0a0, 12, 30, 0.3, [0, 0.06, AR.z0 + 10]));
  const G = [];
  for (const s of [-1, 1]) { G.push([s * 6.5, 5.3, -39.6, 2.5, 0xff2010, 1.2]); home.add(pool(0xff2010, 2.5, 26, 0.45, [s * 4, 0.06, -22])); }
  for (const z of [-7, 7]) for (const s of [-1, 1]) { G.push([s * 6.6, 2.2, z, 1.0, 0xffb070, 0.8]); home.add(pool(0xffa060, 5, 5, 0.18, [s * 5.5, 0.06, z])); }
  for (const z of LY.lamps) { G.push([-4.6, 6.2, z, 1.8, 0xffcf90, 0.9]); home.add(pool(0xffc080, 12, 12, 0.22, [-4.6, 0.07, z]), pool(0xffc080, 2, 14, 0.22, [-4.6, 0.07, z + 6])); }
  const gl = [glows(G)]; home.add(gl[0]);
  const mist = haze(det ? 8 : 0, [-6, 0.5, -22, 6, 3, -12], 0x60a090, 0.3, 7); home.add(mist);
  const stub = !V.fx?.chrome;
  const rainA = stub ? rainBox(Math.round(3000 * np), [-10, 0, 16, 10, 14, 70]) : null; if (rainA) home.add(rainA);

  // ---- looping avenue
  const tile = take(M, 'loop'), tiles = [];
  tile.traverse(o => { if (o.isMesh) o.castShadow = false; });
  // Shop fronts seen through rain: dim and drained toward the night's green.
  for (const [re, k] of [[/scr_shops2/, 0.5], [/scr_windows2/, 0.8]]) {
    const m = own(tile, re); m.emissiveIntensity *= k;
    m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance = mix(vec3(dot(totalEmissiveRadiance, vec3(.3,.6,.1)))*vec3(.75,1.1,.85), totalEmissiveRadiance, .2);'); };
    m.customProgramCacheKey = () => 'awkDrain';
  }
  {
    const T = [];
    LY.loopLamps.forEach((z, j) => { const x = (j % 2 ? 1 : -1) * 5.6; T.push([x, 6.2, z, 1.8, 0xffcf90, 0.9]); tile.add(pool(0xffc080, 12, 12, 0.2, [x, 0.07, z]), pool(0xffc080, 1.6, 16, 0.25, [x, 0.07, z - 7])); });
    for (let j = 0; j < 4; j++) { const s = j % 2 ? 1 : -1, c = [0xff3020, 0x40d0c0, 0xffb060, 0x4080ff][j % 4]; tile.add(pool(c, 3, 12, 0.22, [s * 5.5, 0.07, -40 + j * 27])); T.push([s * 10.5, 3.4, -40 + j * 27, 2.2, c, 0.5]); }
    const g2 = glows(T); tile.add(g2); gl.push(g2);
  }
  for (let i = 0; i < 3; i++) { const T = i ? tile.clone() : tile; root.add(T); tiles.push(T); }
  const far = new THREE.Mesh(new THREE.PlaneGeometry(60, 2000), new THREE.MeshStandardMaterial({ color: 0x0c0f0f, roughness: 0.5 })); far.rotation.x = -Math.PI / 2; far.position.set(rx, -0.05, 0); root.add(far);
  const rainB = rainBox(Math.round(3500 * np), [rx - 12, 0, -14, rx + 12, 10, 22], { dry: [rx - 1.15, -1, -3.1, rx + 1.15, 1.75, 3.1], k: 0.3 }); root.add(rainB);

  // ---- car
  const car = new THREE.Group(), body = take(M, 'car'); car.add(body);
  const doorN = body.getObjectByName('car_door'), dome = own(body, /glow_dome/); dome.emissiveIntensity = 0;
  const domeH = halo(0xffd9a0, 0.3, 0, [0, 1.55, -0.5]); body.add(domeH);
  const lamps = new THREE.Group(); body.add(lamps);
  const LG = [];
  for (const s of [-1, 1]) {
    LG.push([s * 0.77, 0.72, 3.25, 1.1, 0xfff0d8, 1.4], [s * 0.92, 0.72, -3.25, 0.6, 0xff2010, 1.2]);
    lamps.add(pool(0xff2010, 1.2, 8, 0.45, [s * 0.92, 0.05, -7]), pool(0xfff0d8, 1.4, 8, 0.25, [s * 0.77, 0.05, 7]));
    if (det) { const b = beam(0xcfeee8, 18, 0.15, 2.8, 0.16); b.position.set(s * 0.77, 0.72, 3.15); b.rotation.x = 0.05; lamps.add(b); }
  }
  const lg = glows(LG); lamps.add(lg, pool(0xfff0d8, 6, 14, 0.2, [0, 0.04, 10])); gl.push(lg);
  const glass = wetGlass(), GU = glass.uniforms;
  for (const m of meshes(body, /carglass/)) { m.material = glass; m.castShadow = false; m.renderOrder = 3; m.userData.noAO = true; }

  // ---- extractor and bugs
  const ex = take(M, 'extractor'); pristine(ex); const needle = ex.getObjectByName('needle'), scr = own(ex, /exscreen/);
  const bm = bell(); for (const m of meshes(ex, /extube/)) { m.material = bm; m.castShadow = false; m.renderOrder = 4; }
  let piv = null; if (needle) { piv = new THREE.Group(); piv.position.copy(needle.position); piv.rotation.x = -0.5; ex.add(piv); piv.add(needle); needle.position.set(0, 0, -0.016); }
  const inner = makeBug(bugSrc); inner.position.set(0, -0.008, -0.05); inner.scale.setScalar(0.68); ex.add(inner);
  // A cold backlight in the bell throws the captive bug into silhouette.
  
  const zap = halo(0x40c0ff, 0.35, 0, [0, 0, -0.08]); ex.add(zap);
  const bug = makeBug(bugSrc); bug.scale.setScalar(1.6);
  // Power lead from the back of the device down to the floor.
  const plug = new THREE.Object3D(); plug.position.set(0, 0, -0.335); ex.add(plug);
  const socket = new THREE.Object3D(); socket.position.set(0.1, 0.32, -0.45); body.add(socket);
  let cord = null; try { cord = V.fx?.rope?.({ a: plug, b: socket, kind: 'cable', radius: 0.007, slack: 0.25, color: '#101010', collide: false }) || null; } catch { cord = null; }

  const L = lights(ctx, [
    { pos: [0, 5, -24], color: 0x60d0b0, intensity: 60, range: 45 },
    { pos: [0, 1.45, -0.5], color: 0xffd9a0, intensity: 1.0, range: 3, specular: 0.2, volumetric: 0, contact: false },
    { pos: [-4.6, 6, 40], color: 0xffc080, intensity: 30, range: 20 },
    { pos: [0, 3, -30], color: 0xff2010, intensity: 20, range: 30 },
    { pos: [-5.5, 2.4, 7], color: 0xffb070, intensity: 6, range: 10 },
    { pos: [5.5, 2.4, -7], color: 0xffb070, intensity: 6, range: 10 },
    { pos: [0, -50, 0], color: 0x40c0ff, intensity: 0.3, range: 1.5, volumetric: 0, contact: false },
  ]);
  // Cold light reaching in through the far mouth, and cones under the street lamps.
  const rays = shafts(ctx, [{ pos: [0, 4.5, AR.z0 - 2], target: [0, 0.5, 4], size: [9, 4], color: 0x60d0b0, intensity: 1.8, density: 0.12, soft: 1, falloff: 1.4 },
    ...LY.lamps.map(z => lampCone(-4.6, 6.2, z, { k: 0.35 })), lampCone(-6.5, 2.1, 7, { radius: 1.2, color: 0xffb070, k: 0.3 })]);
  // Cabin light levels follow the set's exposure so faces stay readable without burning out.
  const cabin = (h, k, d) => { if (rich && h.l) h.l.intensity = lux(R, k, d); else h.set(k); };
  const dress = dresser();
  let scroll = 0, bolt = 0, fl = 0, dk = 0, run = 0, wind = 0;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), x = new THREE.Vector3(), y = new THREE.Vector3(), z = new THREE.Vector3(), m4 = new THREE.Matrix4(), qq = new THREE.Quaternion();
  return view(ctx, { props: { car, extractor: ex, bug },
    tick(dt, rdt, g, s, t) {
      bend(g, V, rdt);
      { const na = g.actor('neo'); dress.set(na?.costume === 'shirtless' ? V.figure(na) : null, 'lifted'); }
      const onRoad = V.camera.position.x > 100, E = gain(R);
      if ((s.bolt || 0) !== bolt) { if ((s.bolt || 0) > bolt) fl = 1; bolt = s.bolt || 0; }
      fl = Math.max(0, fl - rdt * 2); const f = fl * flashK(ctx);
      home.visible = !onRoad; far.visible = onRoad;
      rays.forEach((r, i) => r.set(onRoad ? 0 : i ? 1 : 1 + f * 2));
      for (const o of gl) o.material.uniforms.k.value = E * 0.8;
      sheet.material.uniforms.t.value = t; sheet.material.uniforms.k.value = 1 + f * 2; mist.userData.tick(t);
      if (rainA) rainA.userData.U.t.value = t;
      // car
      if (doorN) doorN.rotation.y = -(s.door || 0) * 1.15;
      const flick = s.flicker ? (Math.sin(t * 17) > 0 ? 1 : 0.3) : 1;
      dk = damp(dk, (s.dome || 0) * lerp(1, flick, flashK(ctx)), 20, rdt || 1); dome.emissiveIntensity = 2 * dk; domeH.material.opacity = 0.12 * dk;
      lamps.visible = !!(s.lights || onRoad) || !s.gen;
      const sp = s.speed || 0; scroll = (scroll + sp * dt) % LY.loop;
      body.position.y = sp ? Math.sin(t * 9) * 0.003 + Math.sin(t * 2.3) * 0.005 : 0;
      wind = damp(wind, clamp(sp / 11, 0, 1), 2, rdt || 1); run += dt * (1 + wind * 2.5);
      GU.t.value = t; GU.run.value = run; GU.wind.value = wind; GU.k.value = E * (s.inside ? 0.6 : 0.35); GU.tint.value = s.inside ? 0.26 : 0.3;
      tiles.forEach((T, i) => { T.visible = onRoad; let zz = (i - 1) * LY.loop - scroll; if (zz < -1.25 * LY.loop) zz += 3 * LY.loop; T.position.set(rx, 0, zz); });
      rainB.visible = onRoad; const U = rainB.userData.U; U.t.value = t; U.vel.value.set(0.4, -13, -sp); U.len.value = 0.4 + sp * 0.03; U.k.value = 0.22 * E;
      const c = car.position;
      L[1].move([c.x, 1.5, c.z - 0.45]);
      if (onRoad) {
        // Street lamps sweep over the cabin.
        let best = 99, side = 1; for (let i = 0; i < 4; i++) { const zz = ((LY.loopLamps[i] - scroll + 60 + 240) % 120) - 60; if (Math.abs(zz) < Math.abs(best)) { best = zz; side = i % 2 ? 1 : -1; } }
        L[0].move([rx + side * 3.5, 4.5, best]); cabin(L[0], 0.5 * clamp(1 - Math.abs(best) / 15, 0, 1), 6);
        L[2].move([rx - 4, 2.2, -3]); cabin(L[2], 0.12, 5);
        L[3].move([rx - 4, 1.5, 7]); cabin(L[3], 0.08, 8);
        L[4].move([rx + 2.2, 1.6, 1.5]); cabin(L[4], 0.1, 3); L[5].set(0);
        L[1].l?.color?.set(dk > 0.1 ? 0xffdcb0 : 0x70c0b0); cabin(L[1], 0.12 + dk * 0.4, 1);
      } else {
        L[0].move([0, 5, -24]); L[0].set(1 + f * 3); L[2].move([-4.6, 6, V.camera.position.z > 36 ? 46 : 26]); L[2].set(1); L[3].move([0, 3, -30]); L[3].set(1);
        if (s.lights) { L[4].move([-4.0, 2.8, 4.2]); L[4].set(1.1); } else { L[4].move([-5.5, 2.4, 7]); L[4].set(1); } L[5].set(1); L[1].l?.color?.set(0x90c8c0); L[1].set(s.door ? 0.5 : dk);
      }
      const e = g.props.get('extractor');
      L[6].set(0);
      if (cord?.object) cord.object.visible = !!e?.visible;
      if (e?.visible) {
        // Press the bell onto the real belly, sliding with the probe.
        const fig = s.press && V.figure('neo');
        if (fig?.bones?.hips) {
          fig.root.updateMatrixWorld(true); pointOf(fig, 'navel', a); const T = torso(fig);
          b.copy(a).addScaledVector(T.left, (s.px || 0) * 0.06).addScaledVector(T.up, (s.py || 0) * 0.05 + 0.03).addScaledVector(T.out, 0.002 + (1 - s.press) * 0.14);
          // The body of the device leans back toward the operator; its grip hangs toward her.
          z.copy(T.out).negate().addScaledVector(T.up, 0.55).normalize(); x.crossVectors(T.up, z).normalize(); y.crossVectors(z, x);
          qq.setFromRotationMatrix(m4.makeBasis(x, y, z));
          ex.position.copy(b); ex.quaternion.copy(qq);
        }
        ex.updateMatrixWorld(true);
        const B = g.actor('trinity')?.data?.bend;
        if (B?.hold && B.reach) {
          B.reach.R.at = ex.localToWorld(a.set(0, -0.1, -0.28)).toArray();
          if (B.reach.L) B.reach.L.at = ex.localToWorld(a.set(-0.085, 0, -0.255)).toArray();
        }
        inner.visible = e.state > 0.5; if (inner.visible) inner.userData.pose(t, 1, 0.8);
        if (needle) needle.rotation.z = 2.2 - (s.needle ?? (e.state ? 0.05 : 0.1)) * 4.4;
        scr.emissiveIntensity = 0.5 + Math.sin(t * 30) * 0.08;
        const zk = s.flicker ? 0.6 * lerp(1, flick, flashK(ctx)) : s.pulling ? 0.25 + 0.12 * Math.sin(t * 25) : 0;
        zap.material.opacity = zk * 0.5; bm.uniforms.glow.value = zk; bm.uniforms.k.value = E * 0.6;
        if (zk > 0) { L[6].move(ex.localToWorld(a.set(0, 0, 0.05)).toArray()); cabin(L[6], zk * 0.5, 0.6); }
        else if (inner.visible) { L[6].move(ex.localToWorld(a.set(0, 0.25, 0.05)).toArray()); cabin(L[6], 0.25, 0.4); }
      }
      const bp = g.props.get('bug');
      if (bp?.visible) { bug.userData.pose(t, 0.45 + bp.state * 2, bp.state * 3, clamp(bp.state * 5, 0, 1)); L[6].move([bp.pos[0], 0.25, bp.pos[2]]); L[6].l?.color?.set(0xff3010); cabin(L[6], clamp(bp.state * 5, 0, 1) * 0.4, 0.4); L[4].move([bp.pos[0] - 0.3, 1.2, bp.pos[2] + 0.6]); cabin(L[4], 0.35, 1.4); }
      else L[6].l?.color?.set(0x40c0ff);
    },
    dispose() { dress.drop(); } });
}
