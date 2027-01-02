// Moving parts, weather and effects that a baked set asks for.
import * as THREE from '../three.js';
import { shaft, weather, sprite, holoMat } from '../fx.js';
import { makeSky, loadEarth } from '../sky.js';
import { U, NOISE } from '../materials.js';
import { canvasTex, loadTex } from '../assets.js';
import { rng } from '../../../core/util.js';

const AX = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };
const DOWN = new THREE.Vector3(0, -1, 0);

// Flames on crossed cards.
function flame(s = 1) {
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uTime: U.uTime, uNoise: U.uNoise },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; vec4 c = modelViewMatrix*vec4(0.0,0.0,0.0,1.0); c.xy += position.xy*${s.toFixed(3)}; gl_Position = projectionMatrix*c; }`,
    fragmentShader: `varying vec2 vUv; ${NOISE}
      void main(){ vec2 p = vUv; float n = texture2D(uNoise, vec2(p.x*0.5, p.y*0.4-uTime*0.5)).r*0.6+texture2D(uNoise, vec2(p.x*1.3+0.3, p.y-uTime*0.9)).g*0.4;
        float x = abs(p.x-0.5)*2.0; float body = (1.0-x*(1.0+p.y*1.6))*(1.0-p.y);
        float f = clamp(body*1.8-(n-0.3)*1.6*p.y-0.15, 0.0, 1.0)*smoothstep(0.0,0.12,p.y);
        vec3 c = mix(vec3(1.0,0.18,0.02), vec3(1.0,0.7,0.25), smoothstep(0.2,0.8,f));
        gl_FragColor = vec4(c*f*5.0,1.0); }`,
  });
  const g = new THREE.PlaneGeometry(0.7, 0.9); g.translate(0, 0.4, 0);
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 12; return o;
}

function holoShape(kind, mat, r) {
  const g = new THREE.Group(), add = (geo, x = 0, y = 0, z = 0, m = mat) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); g.add(o); return o; };
  if (kind === 'knot') add(new THREE.TorusKnotGeometry(1, 0.18, 128, 10));
  else if (kind === 'ico') add(new THREE.IcosahedronGeometry(1, 1));
  else if (kind === 'ball') { add(new THREE.SphereGeometry(1, 24, 16)); add(new THREE.TorusGeometry(1.4, 0.03, 6, 48)).rotation.x = 1.2; }
  else if (kind === 'rings') for (let i = 0; i < 3; i++) add(new THREE.TorusGeometry(1 - i * 0.25, 0.04, 6, 48)).rotation.set(i, i * 0.7, 0);
  else if (kind === 'castle') for (const [x, z, h] of [[0, 0, 1.4], [0.8, 0.6, 1], [-0.8, 0.6, 1], [0.8, -0.6, 1], [-0.8, -0.6, 1]]) { add(new THREE.CylinderGeometry(0.2, 0.26, h, 10), x, 0, z); add(new THREE.ConeGeometry(0.3, 0.5, 10), x, h / 2 + 0.25, z); }
  else if (kind === 'city') for (let i = 0; i < 24; i++) { const h = r.range(0.3, 1.6); add(new THREE.BoxGeometry(0.2, h, 0.2), r.range(-1, 1), h / 2 - 0.5, r.range(-1, 1)); }
  else if (kind === 'spindle') {
    const pts = [[0, -3], [0.3, -2.6], [0.8, -1.8], [1, -1], [1, 1], [0.8, 1.8], [0.3, 2.6], [0.1, 3.4], [0, 3.6]].map(p => new THREE.Vector2(...p));
    add(new THREE.LatheGeometry(pts, 32)).rotation.z = Math.PI / 2;
    for (const x of [-1, 0, 1]) add(new THREE.TorusGeometry(1.05, 0.03, 6, 40), x).rotation.y = Math.PI / 2;
  } else if (kind === 'fish') {
    const b = add(new THREE.SphereGeometry(0.5, 20, 12)); b.scale.set(0.5, 0.8, 2);
    const t = add(new THREE.ConeGeometry(0.4, 0.7, 4), 0, 0, -1.2); t.rotation.x = Math.PI / 2; t.scale.x = 0.2;
    for (const s of [-1, 1]) { const f = add(new THREE.ConeGeometry(0.2, 0.6, 4), s * 0.35, -0.2, 0.2); f.rotation.z = s * 1.8; f.scale.z = 0.3; }
  } else if (kind === 'dna') for (let i = 0; i < 28; i++) { const a = i * 0.45, y = i * 0.1 - 1.4; for (const s of [0, Math.PI]) add(new THREE.SphereGeometry(0.07, 8, 6), Math.cos(a + s) * 0.5, y, Math.sin(a + s) * 0.5); add(new THREE.BoxGeometry(1, 0.02, 0.02), 0, y, 0).rotation.y = -a; }
  else if (kind === 'horror') add(new THREE.TorusKnotGeometry(1, 0.3, 128, 10, 3, 5)).scale.set(1, 1.5, 1);
  else if (kind === 'ruins') for (let i = 0; i < 12; i++) { const h = r.range(0.3, 1.6); const o = add(new THREE.CylinderGeometry(0.07, 0.15, h, 6), r.range(-0.5, 0.5), h / 2, r.range(-0.8, 0.8)); o.rotation.z = r.range(-0.3, 0.3); }
  else if (kind === 'cube') { add(new THREE.BoxGeometry(1.2, 1.2, 1.2)); add(new THREE.OctahedronGeometry(0.6)).rotation.y = 0.7; }
  else if (kind === 'pyramid') for (let i = 0; i < 5; i++) add(new THREE.BoxGeometry(2 - i * 0.38, 0.3, 2 - i * 0.38), 0, i * 0.32 - 0.6);
  else if (kind === 'figure') { // a standing silhouette in light
    add(new THREE.SphereGeometry(0.13, 16, 12), 0, 1.62); add(new THREE.CapsuleGeometry(0.17, 0.4, 6, 12), 0, 1.2).scale.z = 0.65;
    for (const s of [-1, 1]) { add(new THREE.CapsuleGeometry(0.07, 0.75, 4, 8), s * 0.1, 0.48); add(new THREE.CapsuleGeometry(0.05, 0.55, 4, 8), s * 0.26, 1.15).rotation.z = s * 0.15; }
  } else if (kind === 'butterfly') {
    for (const s of [-1, 1]) { const w = add(new THREE.CircleGeometry(0.5, 12), s * 0.45); w.scale.set(1, 1.3, 1); w.userData.wing = s; }
    add(new THREE.CapsuleGeometry(0.05, 0.6, 4, 8));
  } else add(new THREE.OctahedronGeometry(1, 1));
  if (kind === 'butterfly' || g.children.length < 2) return g;
  // one draw call per hologram
  const P = [], N = [];
  for (const c of g.children) { c.updateMatrix(); const q = (c.geometry.index ? c.geometry.toNonIndexed() : c.geometry.clone()).applyMatrix4(c.matrix); P.push(q.attributes.position.array); N.push(q.attributes.normal.array); c.geometry.dispose(); }
  const cat = a => { const o = new Float32Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(cat(P), 3)); geo.setAttribute('normal', new THREE.BufferAttribute(cat(N), 3));
  return new THREE.Mesh(geo, mat);
}

export async function dress(K) {
  const W = K.W, q = K.q, r = rng(11);
  const add = (o, p = [0, 0, 0]) => { o.position.set(p[0], p[1], p[2]); K.group.add(o); K.own.push(o); return o; };

  if (W.look.sky) {
    const { kind, land, ...o } = W.look.sky; if (kind === 'space') await loadEarth(); K.skyMesh = add(makeSky(kind, o));
    if (land && K.skyMesh.material.uniforms.tLand) { K.skyMesh.material.uniforms.tLand.value = await loadTex(`world/sky/${land}.webp`, { repeat: true, max: q.lite ? 256 : 1024 }); K.skyMesh.material.uniforms.hasLand.value = 1; }
  }
  for (const [x, y, z, k] of K.fires) {
    add(flame(k || 1), [x, y, z]);
    if (!q.lite) { const c = new THREE.Color('#ff8030'); const L = { x, y: y + 0.5, z, c: [c.r, c.g, c.b], i: 1, r: 4 * (k || 1), real: 4 }; (W.flick ||= []).push(L); K.ticks.push(t => { L.real = (3 + Math.sin(t * 11 + x) * 0.8 + Math.sin(t * 17.3 + z) * 0.6) * (k || 1); }); }
  }

  for (const m of W.movers) {
    const a = m.userData.anim; if (!a) continue;
    const { home, q: q0 } = m.userData, ph = a.ph ?? (home.x * 1.7 + home.z * 0.9);
    if (a.spin) K.ticks.push((t, dt) => { m.rotateOnAxis(AX[a.axis || 'y'], a.spin * dt); });
    if (a.bob) K.ticks.push(t => { m.position.y = home.y + Math.sin(t * (a.f || 1) + ph) * a.bob; });
    if (a.sway) K.ticks.push(t => { m.quaternion.copy(q0); m.rotateZ(Math.sin(t * (a.f || 1.3) + ph) * a.sway); m.rotateX(Math.cos(t * (a.f || 1.3) * 0.7 + ph) * a.sway * 0.6); });
    if (a.orbit) K.ticks.push(t => {
      const [cx, cz, R, sp, rz = 1] = a.orbit, an = t * sp + ph;
      m.position.set(cx + Math.cos(an) * R, home.y + Math.sin(t * 0.5 + ph) * (a.bob || 0), cz + Math.sin(an) * R * rz);
      m.rotation.set(0, Math.atan2(-Math.sin(an) * Math.sign(sp), Math.cos(an) * rz * Math.sign(sp)), a.bank || 0, 'YXZ');
    });
    if (a.tumble) K.ticks.push((t, dt) => { m.rotateX(a.tumble * dt); m.rotateY(a.tumble * 0.7 * dt); });
  }

  for (const f of W.meta.fx || []) {
    if (f.min && (q.detail || 0) < f.min) continue;
    switch (f.k) {
      case 'weather': add(weather(f.kind, Math.round((f.n || 1200) * q.parts), f.c, f.box || 24)); break;
      case 'shaft': {
        if (!q.detail) break;
        const o = add(shaft(f.c || '#ffffff', f.r || 1.5, f.h || 5, (f.i || 0.12) * (q.vol ? 0.6 : 1), f.top || 0.1), f.p);
        if (f.to) o.quaternion.setFromUnitVectors(DOWN, new THREE.Vector3(f.to[0] - f.p[0], f.to[1] - f.p[1], f.to[2] - f.p[2]).normalize());
        if (f.sweep) { const base = o.quaternion.clone(), e = new THREE.Euler(), qq = new THREE.Quaternion(); K.ticks.push(t => { o.quaternion.copy(base).multiply(qq.setFromEuler(e.set(Math.sin(t * 0.7 + f.p[0]) * f.sweep, 0, Math.cos(t * 0.5 + f.p[2]) * f.sweep))); }); }
        break;
      }
      case 'halo': {
        const o = add(sprite(f.c || '#ffffff', f.s || 1, f.i || 1), f.p);
        if (f.blink) K.ticks.push(t => { o.visible = Math.sin(t * f.blink + (f.ph || 0)) > 0; });
        break;
      }
      case 'holo': {
        const s = f.s || 1, mat = holoMat(f.c || '#40c0ff', f.i || 1.2, { freq: f.freq || 60 / s, wire: f.wire, fill: f.fill });
        const o = add(holoShape(f.shape, mat, r), f.p); o.scale.setScalar(s); o.rotation.y = f.ry || 0;
        K.ticks.push(t => {
          if (f.spin) o.rotation.y = (f.ry || 0) + t * f.spin;
          if (f.tumble) o.rotation.x = t * f.tumble;
          if (f.pulse) o.scale.setScalar(s * (1 + Math.sin(t * 2) * f.pulse));
          if (f.bob) o.position.y = f.p[1] + Math.sin(t + f.p[0]) * f.bob;
          if (f.orbit) { const an = t * (f.sp || 0.3) + f.p[2]; o.position.set(f.p[0] + Math.cos(an) * f.orbit, f.p[1] + Math.sin(t * 0.7) * f.orbit * 0.2, f.p[2] + Math.sin(an) * f.orbit); o.rotation.y = -an; }
          for (const c of o.children) if (c.userData.wing) c.rotation.y = c.userData.wing * (0.5 + Math.sin(t * 9) * 0.6);
        });
        break;
      }
      case 'dome': { // geodesic lattice overhead
        const o = add(new THREE.Mesh(new THREE.IcosahedronGeometry(f.r || 260, q.detail ? 6 : 3), new THREE.MeshBasicMaterial({ color: f.c || '#5a6068', wireframe: true, transparent: true, opacity: f.a || 0.5, fog: false })), f.p);
        o.userData.noRefl = true; break;
      }
      case 'pass': { // scenery sliding past a moving carriage
        const g = add(new THREE.Group()), span = f.span || 600, items = [];
        const mk = (c, k = 1) => { const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), fog: false }); K.own.push(m); return m; };
        const box = new THREE.BoxGeometry(1, 1, 1), cyl = new THREE.CylinderGeometry(0.5, 0.7, 1, 12);
        if (f.kind === 'tunnel') {
          const m = mk(f.c || '#ffd8a0', 4);
          for (let i = 0; i < 16; i++) { const o = new THREE.Mesh(box, m); o.scale.set(0.1, 0.12, 3); o.position.set(i % 2 ? 3.2 : -3.2, 1.9, i * 8 - 60); g.add(o); items.push(o); }
        } else {
          const m = mk(f.c || '#3a2e26'), m2 = mk(f.c2 || '#4a3038'), red = mk('#ff3020', 8), lit = mk('#ffb060', 2.5);
          const part = (o, g, mat, x, y, z, sx, sy, sz) => { const b = new THREE.Mesh(g, mat); b.scale.set(sx, sy, sz); b.position.set(x, y, z); o.add(b); return b; };
          for (let i = 0; i < (q.detail ? 60 : 24); i++) {
            const s = i % 2 ? 1 : -1, d = r.range(60, 260), k = i % 4, o = new THREE.Group(), mat = d > 160 ? m2 : m; o.position.set(s * d, -4, r.range(-span / 2, span / 2));
            if (k === 0) { const h = r.range(20, 50); part(o, cyl, mat, 0, h / 2, 0, 3, h, 3); part(o, box, red, 0, h + 0.6, 0, 1.2, 1.2, 1.2); part(o, box, mat, 6, 5, 0, 14, 10, 12); }
            else if (k === 1) { const h = r.range(18, 30); part(o, cyl, mat, 0, h / 2, 0, 22, h, 22); }
            else if (k === 2) { for (let j = 0; j < 3; j++) part(o, cyl, mat, 0, 5, j * 16 - 16, 13, 10, 13); part(o, box, lit, -s * 7, 8, 0, 0.5, 0.5, 30); }
            else { const h = r.range(8, 22); part(o, box, mat, 0, h / 2, 0, 16, h, r.range(20, 40)); for (let j = 0; j < 4; j++) part(o, box, lit, -s * 8.1, h * 0.6, j * 4 - 6, 0.3, 1.2, 2); }
            g.add(o); items.push(o);
          }
          for (let i = 0; i < 24; i++) { const o = new THREE.Group(); o.position.set(i % 2 ? 7 : -7, -3, i * 25 - span / 2); part(o, box, m, 0, 5, 0, 0.3, 10, 0.3); part(o, box, m, 0, 9, 0, 2.5, 0.2, 0.2); g.add(o); items.push(o); }
          const gr = new THREE.Mesh(new THREE.PlaneGeometry(700, 1400).rotateX(-Math.PI / 2), mk(f.ground || '#2a201c')); gr.position.y = -3; g.add(gr);
        }
        K.own.push({ traverse: fn => { fn({ geometry: box }); fn({ geometry: cyl }); } });
        const half = f.kind === 'tunnel' ? 64 : span / 2;
        K.ticks.push((t, dt) => { for (const o of items) { o.position.z += dt * (f.sp || 25); if (o.position.z > half) o.position.z -= half * 2; } });
        break;
      }
      case 'drift': { // loose sheets floating in free fall
        const tex = canvasTex(64, 96, (c, w, h) => { c.fillStyle = '#e8e6de'; c.fillRect(0, 0, w, h); c.fillStyle = '#444'; c.font = '8px monospace'; for (let y = 10; y < h; y += 9) c.fillText('0000000000', 6, y); });
        const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, color: new THREE.Color(f.c || '#ffffff').multiplyScalar(f.i || 0.6) });
        const n = Math.round((f.n || 60) * Math.max(0.35, q.parts)), o = add(new THREE.InstancedMesh(new THREE.PlaneGeometry(0.21, 0.29), mat, n)); o.frustumCulled = false;
        const P = Array.from({ length: n }, () => [r.range(f.box[0], f.box[3]), r.range(f.box[1], f.box[4]), r.range(f.box[2], f.box[5]), r() * 6, r() * 6]), d = new THREE.Object3D();
        const put = t => { P.forEach((p, i) => { d.position.set(p[0], p[1] + Math.sin(t * 0.5 + i) * 0.08, p[2]); d.rotation.set(p[3] + t * 0.2, p[4] + t * 0.15, p[3]); d.updateMatrix(); o.setMatrixAt(i, d.matrix); }); o.instanceMatrix.needsUpdate = true; };
        put(0); K.ticks.push(put); break;
      }
      case 'fish': {
        const g = new THREE.SphereGeometry(0.12, 10, 6); g.scale(0.6, 0.4, 2);
        for (let i = 0; i < (f.n || 6); i++) {
          const o = add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(i % 2 ? '#ff6020' : '#f0e0d0').multiplyScalar(f.i || 0.6) })), f.p);
          K.ticks.push(t => { const a = t * 0.3 + i * 1.7; o.position.set(f.p[0] + Math.cos(a) * (f.r[0] * (0.5 + i * 0.1)), f.p[1], f.p[2] + Math.sin(a) * f.r[1]); o.rotation.y = -a; });
        }
        break;
      }
      case 'traffic': { // streams of distant lights
        const n = Math.round((f.n || 80) * Math.max(0.3, q.parts)), pos = new Float32Array(n * 3), col = new Float32Array(n * 3), S = [];
        for (let i = 0; i < n; i++) { const lane = i % 6; S.push([r() * 800, 40 + lane * 18, -150 - (lane % 3) * 90 + r.range(-4, 4), (lane % 2 ? 1 : -1) * r.range(20, 40)]); col.set(lane % 2 ? [3, 0.4, 0.3] : [2.5, 2.3, 2], i * 3); }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
        const { glowTexture } = await import('../fx.js');
        const o = add(new THREE.Points(g, new THREE.PointsMaterial({ size: 3, map: glowTexture(), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })), f.p || [0, 0, 0]); o.frustumCulled = false;
        const put = t => { S.forEach((s, i) => { pos[i * 3] = (((s[0] + t * s[3]) % 800) + 800) % 800 - 400; pos[i * 3 + 1] = s[1]; pos[i * 3 + 2] = s[2]; }); g.attributes.position.needsUpdate = true; };
        put(0); K.ticks.push(put); break;
      }
      case 'surf': { // waves washing up a beach whose shore runs along z
        const O = [-9, -4, 0, 1.6, 3.2], w = O.length, P = [], UV = [], I = [], n = f.line.length - 1;
        f.line.forEach(([x, z, ...hs], i) => O.forEach((o, j) => { P.push(x + o, Math.max(0.04, hs[j] + 0.05), z); UV.push(o, z); if (i < n && j < w - 1) { const a = i * w + j; I.push(a, a + 1, a + w + 1, a, a + w + 1, a + w); } }));
        const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); geo.setIndex(I);
        const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide,
          uniforms: { t: U.uTime, c: { value: new THREE.Color(f.c || '#c0c4c8').multiplyScalar(f.i || 1) }, span: { value: new THREE.Vector2(f.line[0][1], f.line[n][1]) } },
          vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
          fragmentShader: `varying vec2 v; uniform float t; uniform vec3 c; uniform vec2 span;
            float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5); }
            float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
            void main(){ float a = 0.0, lace = n(v*vec2(1.6,1.1)+t*0.15)*0.5+n(v*5.0-t*0.2)*0.3+n(v*14.0)*0.2;
              for (int i=0;i<3;i++){ float fi=float(i), ph=fract(t*0.07+fi/3.0+sin(v.y*0.04)*0.3), e=mix(-9.0,2.6,1.0-(1.0-ph)*(1.0-ph))+sin(v.y*0.3+fi*2.0)*0.5+(lace-0.5)*0.8;
                float d=e-v.x; a+=smoothstep(-0.15,0.1,d)*exp(-max(d,0.0)*0.9)*sin(ph*3.1416); }
              a*=smoothstep(0.25,0.7,lace+a*0.3); float s = (v.y-span.x)/(span.y-span.x);
              gl_FragColor=vec4(c, clamp(a,0.0,1.0)*0.55*smoothstep(0.0,0.15,s)*(1.0-smoothstep(0.85,1.0,s))); }` });
        const m = add(new THREE.Mesh(geo, mat)); m.renderOrder = 2; m.userData.noRefl = true; break;
      }
      case 'strobe': { // alternating coloured light, for alarms and riots
        if (q.lite) break;
        const c = new THREE.Color(f.c), L = { x: f.p[0], y: f.p[1], z: f.p[2], c: [c.r, c.g, c.b], i: 1, r: f.r || 12, real: 0 }; (W.flick ||= []).push(L);
        const s = add(sprite(f.c, 4, 1.5), f.p);
        K.ticks.push(t => {
          // with flashes turned down the light holds steady
          const calm = (K.calm ?? 1) < 0.5, on = calm || Math.sin(t * (f.f || 6) + (f.ph || 0)) > 0;
          L.real = on ? (f.i || 40) * (calm ? 0.4 : 1) : 0; s.visible = on;
        });
        break;
      }
    }
  }
}
