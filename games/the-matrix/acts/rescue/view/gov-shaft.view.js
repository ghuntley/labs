import { THREE, load, take, group, canvasTex, rng, light, stage, envFrom, bare, bareFx, Puffs, glow, cable, instances, mat4, mergeGeometries, sprite, disposeTree, surface, extend, beams } from './kit.js';
import { chamferBox, metreUV } from './dress.js';
import { SHAFT as H } from '../layout.js';

// Vertex colour carries the baked pools of the strip lights; feed part of it back as emission.
function baked(src, k) {
  if (!src.isMeshStandardMaterial) return src;
  return extend(src.clone(), 'baked' + k, sh => {
    // The baked light also picks out the relief of the normal map and settles into its hollows.
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      #ifdef USE_COLOR
      float rsB = clamp(1.0 + dot(normal - nonPerturbedNormal, vec3(0.3, 0.8, 0.5)) * 1.2, 0.5, 1.6);
      #ifdef USE_AOMAP
      rsB *= texture2D(aoMap, vAoMapUv).r;
      #endif
      totalEmissiveRadiance += diffuseColor.rgb * vColor.rgb * ${k.toFixed(2)} * rsB;
      #endif`);
  });
}

function panelTex(stop) {
  return canvasTex(256, 320, (x, w, h) => {
    x.fillStyle = '#0a4a58'; x.fillRect(0, 0, w, h);
    x.fillStyle = 'rgba(120,240,255,0.12)'; for (let i = 0; i < h; i += 4) x.fillRect(0, i, w, 2);
    x.textAlign = 'center'; x.fillStyle = '#a0f4ff'; x.font = 'bold 26px monospace'; x.fillText('FLOOR', w / 2, 34);
    x.strokeStyle = stop ? '#ffb0d0' : '#a0f4ff'; x.lineWidth = 4; x.strokeRect(14, 48, w - 28, 170);
    if (stop) { x.fillStyle = '#ffc0e0'; x.font = 'bold 32px Arial'; x.fillText('EMERGENCY', w / 2, 100, w - 44); x.font = 'bold 60px Arial'; x.fillText('STOP', w / 2, 190); }
    else { x.font = 'bold 110px monospace'; x.fillText('12', w / 2, 172); }
    x.fillStyle = '#a0f4ff'; x.font = 'bold 24px monospace'; x.fillText(stop ? 'ENJOY THE' : 'GOING UP', w / 2, 256); x.fillText(stop ? 'RIDE' : '▲', w / 2, 292);
  });
}
function readout(t, on) {
  return canvasTex(256, 96, (x, w, h) => { x.fillStyle = '#140404'; x.fillRect(0, 0, w, h); x.fillStyle = on ? '#ff3020' : '#3a0c08'; x.font = 'bold 64px monospace'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, w / 2, h / 2 + 4, w - 16); });
}

// The churning front of the fire climbing the shaft.
function fireColumn() {
  const g = new THREE.PlaneGeometry(1, 1, 16, 16); g.rotateX(-Math.PI / 2);
  const m = new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, k: { value: 1 } },
    vertexShader: `uniform float t; varying vec2 vU; varying vec3 vP; void main(){ vU=uv; vec3 p=position; float r=length(p.xz); p.y+=(0.5-r)*0.5+0.06*sin(p.x*14.+t*9.)*sin(p.z*11.-t*7.); vP=p; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`,
    fragmentShader: `uniform float t, k; varying vec2 vU; varying vec3 vP;
      float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5); }
      float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      float fb(vec2 p){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*n(p); p=p*2.1+7.3; a*=.5; } return s; }
      void main(){ vec2 c0=vU-.5; float r=length(c0)*2.; vec2 q=c0*5./(0.6+r*0.5);
        float w=fb(q+vec2(t*1.3,-t*0.9)); float f=fb(q*1.7+w*2.5-t*1.8);
        float e=clamp(f*1.6-r*0.35+0.05,0.,1.3);
        vec3 c=mix(vec3(0.05,0.01,0.), vec3(1.3,0.25,0.03), smoothstep(0.2,0.55,e)); c=mix(c, vec3(3.,1.3,0.25), smoothstep(0.55,0.85,e)); c=mix(c, vec3(3.5,2.2,0.8), smoothstep(0.95,1.3,e));
        gl_FragColor=vec4(c*k,1.); }`,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(g, m); mesh.scale.setScalar(4.2); mesh.frustumCulled = false; mesh.renderOrder = 6; mesh.userData.noAO = true; return mesh;
}

export async function build({ R, root, q, g, V }) {
  const M = await load(R, 'shaft'), r = rng(5), C = H.car, [cx, cz] = H.cable;
  const env = bare(R) ? envFrom(R, 'shaft', ({ panel, shell }) => {
    shell(0x1c2424, 1); panel(12, 12, [0, 14, 0], 0xd0f0e8, 3);
    for (const s of [-1, 1]) { panel(2, 20, [s * 14, 0, -6], 0xe0f0ff, 5); panel(2, 20, [s * 14, 0, 6], 0xe0f0ff, 5); }
    panel(3, 3, [6, 0, 14], 0x40d0e0, 2); panel(30, 30, [0, -12, 0], 0x101414, 1);
  }) : null;
  const S = stage(R, root, { env, envK: 0.6, hemi: 0.3, sky: 0xc0d8d4, ground: 0x202828, bg: 0x050808, fog: [0x0a1212, 0.018] });

  // hoistway
  const mats = new Map(), bm = m => { if (!mats.has(m)) mats.set(m, baked(m, bare(R) ? 2.4 : 1.2)); return mats.get(m); };
  // Detailed storeys follow the camera; the rest use a cheap module.
  const total = Math.round((H.y1 - H.y0) / H.lightStep), nNear = [5, 8, 10, 14, 18][q.detail] ?? 14;
  const nearG = instances(M.parts.storey, Array.from({ length: nNear }, () => mat4(0, 0, 0)), { mat: bm, cast: false });
  const farG = instances(M.parts.storeyfar, Array.from({ length: total }, () => mat4(0, 0, 0)), { mat: bm, cast: false });
  for (const G2 of [nearG, farG]) { G2.children.forEach(c => { c.frustumCulled = false; }); root.add(G2); }
  let slot = null; const m4 = new THREE.Matrix4();
  const place = camY => {
    const k0 = Math.max(0, Math.min(total - nNear, Math.floor((camY - H.y0) / H.lightStep) - Math.floor(nNear * 0.4)));
    if (k0 === slot) return; slot = k0; let a = 0, f = 0;
    for (let k = 0; k < total; k++) {
      m4.makeTranslation(0, H.y0 + k * H.lightStep, 0);
      if (k >= k0 && k < k0 + nNear) { for (const c of nearG.children) c.setMatrixAt(a, m4); a++; } else { for (const c of farG.children) c.setMatrixAt(f, m4); f++; }
    }
    for (const c of nearG.children) { c.count = a; c.instanceMatrix.needsUpdate = true; }
    for (const c of farG.children) { c.count = f; c.instanceMatrix.needsUpdate = true; }
  };
  place(0);
  const head = take(M, 'head'); head.position.y = H.y1; root.add(head);
  const pit = take(M, 'pit'); pit.position.y = H.y0; root.add(pit);
  // halos around the strip lights
  let halos;
  {
    const lamps = []; for (const s of [-1, 1]) for (const z of [-1.25, 0.85]) lamps.push([s * (H.x - 0.12), z]); for (const x of [-1.3, 1.3]) lamps.push([x, H.z0 + 0.12]); for (const x of [-1.25, 1.25]) lamps.push([x, H.z1 - 0.12]);
    const pos = []; for (let y = H.y0; y < H.y1; y += H.lightStep) for (const [x, z] of lamps) pos.push(x, y + 1.9, z);
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const pts = new THREE.Points(pg, new THREE.PointsMaterial({ map: sprite('glow'), color: new THREE.Color(0.4, 0.52, 0.52), size: 2.4, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: true }));
    pts.userData.noAO = true; halos = pts; pts.renderOrder = 5; root.add(pts);
  }

  // car
  const props = {};
  const car = props.car = take(M, 'car');
  car.userData.contact = false;   // a room people stand in, not a prop to ground
  const carLight = light(R, car, { pos: [0, 2.2, 0.3], color: 0xd0ece4, intensity: 5, range: 5 });
  const roofLight = q.lights > 3 ? light(R, car, { pos: [0, C.roof + 2.2, 0.6], color: 0xe0f0ff, intensity: 5, range: 6 }) : null;
  const tIdle = panelTex(false), tStop = panelTex(true);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.22), new THREE.MeshBasicMaterial({ map: tIdle, color: new THREE.Color(1.4, 1.4, 1.4) }));
  scr.position.set(0.95, 1.3, C.z1 - 0.022); scr.rotation.y = Math.PI; car.add(scr);
  const ind = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.1), new THREE.MeshBasicMaterial({ map: readout('▲ 12', true), color: new THREE.Color(1.5, 1.5, 1.5) }));
  ind.position.set(0, 2.37, C.z1 - 0.012); ind.rotation.y = Math.PI; car.add(ind);
  const scrGlow = glow(0x30c0e0, 0.5, 0.5); scrGlow.position.set(0.95, 1.3, C.z1 - 0.05); car.add(scrGlow);

  const hs = H.hatch[2];
  const hinge = group(take(M, 'hatchlid')); hinge.position.z = hs / 2; props.hatch = group(hinge);

  // charge
  const ch = props.charge = group(take(M, 'case'));
  const lid = group(take(M, 'lid')); lid.position.set(0, 0.13, -0.21); ch.add(lid);
  const y2 = 0.124, leds = [], reads = [];
  [[-0.09, 0.07], [0.01, 0.07], [0.235, 0.03]].forEach(([x, z]) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 6), new THREE.MeshBasicMaterial({ color: 0x220000 })); m.position.set(x, y2 + 0.006, z); ch.add(m); leds.push(m.material); });
  const rOff = readout('8888', false), rOn = [readout('0.00', true), readout('ARMD', true)];
  [-0.21, 0.13].forEach(x => { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.095, 0.034), new THREE.MeshBasicMaterial({ map: rOff, color: new THREE.Color(2, 2, 2) })); m.rotation.x = -Math.PI / 2; m.position.set(x, y2 + 0.014, 0.025); ch.add(m); reads.push(m.material); });
  const bead = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 8), new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.05 })); bead.scale.x = 1.5; bead.position.set(0, 0.158, -0.11); ch.add(bead);
  const chGlow = glow(0xff2010, 0.5, 0.6); chGlow.position.set(0, 0.2, 0.08); ch.visible = true; ch.add(chGlow);

  // counterweight and its ropes
  const weight = props.weight = take(M, 'cweight');
  const ropeMat = await surface(R, 'rope', { color: 0x55585a });
  const liveMat = await surface(R, 'rope', { color: 0x606365 }); liveMat.side = THREE.DoubleSide;
  // Ropes are stretched to length, so their lay is laid out for a typical run.
  const bundle = (n, gap, len) => mergeGeometries(Array.from({ length: n }, (_, i) => {
    const c = new THREE.CylinderGeometry(0.011, 0.011, 1, 6, 1, true).translate((i - (n - 1) / 2) * gap, 0.5, 0), uv = c.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setY(k, uv.getY(k) * len / 0.07); return c;
  }));
  const wropes = new THREE.Mesh(bundle(5, 0.06, 40), ropeMat); wropes.position.y = 3.6; weight.add(wropes);

  // hoist ropes: intact bundle, or a bundle that follows the clamp once cut
  const cab = props.cable = new THREE.Group(); cab.userData.fixed = true;
  const intact = new THREE.Mesh(bundle(5, 0.06, H.y1 - C.roof), ropeMat); intact.position.set(cx, C.roof + 0.4, cz); intact.scale.y = H.y1 - C.roof - 0.9; cab.add(intact);
  const live = [0, 1, 2].map(i => { const c = cable(30, i ? 0.011 : 0.016, 0x55585a, 6, liveMat, 0.07); cab.add(c); return c; });
  props.clamp = take(M, 'grip');

  // falling junk
  const junk = Array.from({ length: 4 }, (_, i) => { const o = take(M, 'junk' + (i % 3)); o.visible = false; root.add(o); return o; });
  const sparks = new Puffs(200, { kind: 'glow', add: true, grav: 9, drag: 0.4, stretch: 0.06 });
  const fire = new Puffs(160, { add: true, drag: 0.8, grav: -6 });
  root.add(sparks.mesh, fire.mesh);
  const hot = new THREE.Color(5, 2.6, 0.8), flame = new THREE.Color(2.2, 0.8, 0.18);

  // speed streaks around the riders
  const N = Math.round(80 * Math.max(0.4, q.particles)), sg = new THREE.BufferGeometry(), sp = new Float32Array(N * 6), seeds = Array.from({ length: N }, () => [(r() - 0.5) * 3, r() * 30, H.z0 + 0.3 + r() * 3]);
  sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  const streaks = new THREE.LineSegments(sg, new THREE.LineBasicMaterial({ color: 0x9ab0b0, transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false })); streaks.frustumCulled = false; streaks.visible = false; root.add(streaks);

  // lights that travel with the camera
  const follow = [light(R, root, { pos: [0, 5, 0], color: 0xd8ecf0, intensity: 7, range: 9 })];
  if (q.lights > 4) follow.push(light(R, root, { pos: [0, 12, 0], color: 0xd8ecf0, intensity: 8, range: 10 }));
  const fireLight = light(R, root, { pos: [0, H.y0, 0], color: 0xff7020, intensity: 150, range: 30 }); fireLight.set(0);
  const col = fireColumn(); col.visible = false; root.add(col);
  const core = glow(0xff6020, 6, 0.5); core.visible = false; root.add(core);

  // The one landing that opens, laid over the module's fixed doors.
  const landing = new THREE.Group(); landing.position.set(0, H.landingY, H.z1); landing.visible = false; root.add(landing);
  const [leafMat, ribMat] = await Promise.all([surface(R, 'grime', { color: 0x7a8486, roughK: 0.9 }), surface(R, 'grime', { color: 0x3a4044 })]);
  const DW = H.door, slab = (w, h, d, x, y, z) => metreUV(chamferBox(w, h, d, 0.006).translate(x, y - h / 2, z), 1.5);
  const leafGeo = slab(DW, 2.3, 0.04, 0, 1.15, 0);
  const ribGeo = mergeGeometries([...[0.5, 1.2, 1.9].map(y => slab(DW - 0.08, 0.05, 0.02, 0, y, -0.03)), slab(0.04, 2.3, 0.03, 0, 1.15, -0.03), slab(0.3, 0.16, 0.03, 0, 2.42, -0.02)]);
  const leaves = [-1, 1].map(s => { const l = group(new THREE.Mesh(leafGeo, leafMat), new THREE.Mesh(ribGeo, ribMat)); l.position.set(s * DW / 2, 0, -0.13); landing.add(l); return l; });
  const beyond = canvasTex(128, 256, (x, w, h) => {
    const gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#f4fff8'); gr.addColorStop(0.55, '#b8d0c4'); gr.addColorStop(0.72, '#6c8478'); gr.addColorStop(1, '#3a4a44'); x.fillStyle = gr; x.fillRect(0, 0, w, h);
    x.fillStyle = 'rgba(40,60,50,0.35)'; x.fillRect(18, 70, 10, 120); x.fillRect(w - 28, 70, 10, 120); x.fillStyle = '#fff'; x.fillRect(44, 20, 40, 10); x.fillRect(52, 60, 24, 5);
  });
  const gap = new THREE.Mesh(new THREE.PlaneGeometry(DW * 2, 2.3), new THREE.MeshBasicMaterial({ map: beyond, color: new THREE.Color(2.2, 2.2, 2.2) }));
  gap.position.set(0, 1.15, -0.105); gap.rotation.y = Math.PI; landing.add(gap);
  const sill = new THREE.Mesh(slab(1.9, 0.1, 0.4, 0, -0.1, -0.2), ribMat); landing.add(sill);
  const spill = light(R, landing, { pos: [0, 1.6, -0.7], color: 0xe0f4ec, intensity: 8, range: 6 }); spill.set(0);

  const rays = beams(R, 'gov-shaft', { hatch: { follow: car } });

  let G = g, t = 0, lastY = 0, spT = 0;
  const P = id => G.props.get(id);
  return {
    cache: true, noPlaceholders: true, props,
    resume(g2) { G = g2; S.apply(); sparks.clear(); fire.clear(); },
    onFx(name, o) {
      if (name === 'sparks' && o.pos) { sparks.burst(o.pos, 40, { dir: [0, 0.3, 0], speed: 4, size: 0.025, grow: 1, color: hot, life: 0.9 }); return bareFx(V); }
      return false;
    },
    update(dt, rdt, g2) {
      G = g2; t += dt;
      const camY = R.camera.position.y; place(camY);
      const carP = P('car'), carY = carP?.pos[1] ?? 0;
      scr.material.map = P('stop')?.state ? tStop : tIdle;
      const hatch = P('hatch')?.state || 0; hinge.rotation.x = hatch * 1.75; rays.set('hatch', carP?.visible && P('hatch')?.visible ? hatch : 0);
      const cs = P('charge')?.state || 0;
      lid.rotation.x = -Math.min(1, cs / 0.2) * 1.75;
      const step = cs >= 0.99 ? 3 : cs >= 0.69 ? 2 : cs >= 0.39 ? 1 : 0;
      leds.forEach((m, i) => { if (i < step) { const on = step < 3 || (t * 3) % 1 < 0.6; m.color.setRGB(i === 1 ? 0.3 : 4 * on, i === 1 ? 3 : 0.3, 0.2); } else m.color.setRGB(0.15, 0.02, 0.02); });
      reads[0].map = step >= 1 ? rOn[0] : rOff; reads[1].map = step >= 3 ? rOn[1] : step >= 2 ? rOn[0] : rOff;
      bead.position.x = step >= 2 ? 0 : Math.sin(t * 2.5) * 0.03;
      chGlow.visible = step >= 1; chGlow.material.opacity = step >= 3 ? 0.4 + 0.4 * Math.sin(t * 18) : 0.3;

      const wy = P('weight')?.pos[1] ?? 0; wropes.scale.y = Math.max(0.1, H.y1 - wy - 4.1);

      // ropes
      const cutRope = (P('cable')?.state || 0) > 0.5, gp = P('clamp');
      intact.visible = !cutRope; live.forEach(c => { c.visible = cutRope; });
      const held = gp?.visible && cutRope;
      let speed = 0;
      if (cutRope) {
        const e = held ? gp.pos : [cx, H.exitY + 3.5, cz];
        speed = dt > 0 ? Math.max(0, (e[1] - lastY) / dt) : 0; lastY = e[1];
        live.forEach((c, i) => {
          const pts = c.userData.points, off = (i - 1) * 0.05;
          pts.forEach((p, k) => {
            const u = k / (pts.length - 1), dy = -1.2 + u * u * 60, bend = Math.exp(-Math.max(0, dy) / 6);
            const wob = Math.sin(dy * 1.3 - t * 14 + i) * 0.02 * Math.min(1, speed / 10) * (1 - bend * 0.5);
            const tail = dy < 0 ? -dy * 0.25 * Math.sin(t * 9 + i * 2) : 0;
            p.set(cx + off * (1 - bend * 0.8) + (e[0] - cx) * bend + wob + tail, e[1] + dy, cz + (e[2] - cz) * bend + tail * 0.6);
          });
          c.userData.commit();
        });
      }
      streaks.visible = speed > 6 && speed < 80;
      if (streaks.visible) seeds.forEach((s, i) => { const y = lastY - 8 + ((s[1] - lastY * 0.5) % 30 + 30) % 30; sp.set([s[0], y, s[2], s[0], y + speed * 0.06, s[2]], i * 6); });
      if (streaks.visible) sg.attributes.position.needsUpdate = true;

      const dd = P('debris')?.data, list = dd?.list || [];
      let j = 0;
      for (const ob of list) {
        if (j >= junk.length) break;
        if (ob.y < lastY - 10 || ob.y > lastY + 60) continue;
        const o = junk[j++]; o.visible = true; o.position.set(dd.ox + ob.x, ob.y, dd.oz - ob.z); o.rotation.set(t * 3 + ob.i, t * 2 + ob.i * 2, ob.i);
        if ((spT -= dt) <= 0 && j === 1) { sparks.burst([o.position.x, o.position.y, o.position.z], 3, { dir: [0, -1, 0], speed: 5, size: 0.03, grow: 1, color: hot, life: 0.5 }); }
      }
      if (spT <= 0) spT = 0.05;
      for (; j < junk.length; j++) junk[j].visible = false;

      // travelling light snaps between storeys so it strobes past the riders
      const inCar = carP?.visible && camY < carY + C.h && camY > carY - 0.5;
      carLight.set(carP?.visible ? 1 : 0); roofLight?.set(carP?.visible ? 1 : 0);
      follow.forEach((l, i) => {
        const focus = held ? lastY + 1.5 : camY, base = Math.round((focus - 1.9) / H.lightStep) * H.lightStep + 1.9 + i * 8;
        l.obj?.position?.set((Math.round(base / 4) % 2 ? 1 : -1) * 1.2, base, i ? -0.8 : 0.8);
        l.set(inCar ? 0 : 1);
      });

      // fire climbing from the pit
      const lp = P('landing'); landing.visible = !!lp?.visible;
      if (landing.visible) { const o = lp.state || 0; leaves.forEach((l, i) => { l.position.x = (i ? 1 : -1) * (DW / 2 + o * DW * 0.95); }); spill.set(o); rays.set('landing', Math.min(1, o * 1.6)); } else { spill.set(0); rays.set('landing', 0); }

      const fp = P('fire'), f = fp?.state || 0, fk = fp?.data.k ?? 1, fixed = fp?.data.y;
      col.visible = core.visible = f > 0; halos.visible = f <= 0 || fixed !== undefined;
      if (f > 0) {
        const top = fixed ?? camY - 45 + f * 50;
        col.position.set(0, top, -0.3); col.material.uniforms.t.value = t; col.material.uniforms.k.value = fk; core.position.set(0, top + 2.5, -0.3); core.material.opacity = fk;
        fireLight.obj?.position?.set(0, top + 3, -0.3); fireLight.set(fk);
        if (dt > 0) for (let i = 0; i < 4; i++) fire.add([(r() - 0.5) * 2.6, top + r() * 3, -0.3 + (r() - 0.5) * 2.6], [(r() - 0.5) * 2, 30 + r() * 20, (r() - 0.5) * 2], 0.5, 1.2, 3, flame, 0.5);
      } else fireLight.set(0);
      sparks.update(dt); fire.update(dt);
    },
    dispose() { S.dispose(); sparks.dispose(); fire.dispose(); for (const m of mats.values()) m.dispose(); disposeTree(root); },
  };
}
