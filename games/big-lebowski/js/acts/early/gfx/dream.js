// Things of the dream: the flying rug, rings of sparks, fireworks and bowling balls of every size.
import { chapter, THREE, lit, mesh, canvasTex, glow, rng } from './common.js';
import { glowTex } from './util.js';

const FW = [[6, 1.5, 0.8], [1.5, 5, 2], [1.5, 2.5, 7], [6, 4.5, 1], [5, 1.5, 5], [1, 4.5, 5]];

function firework(S, x, y, z, s = 1, ci) {
  const P = S.v.fx.add_, c = FW[ci ?? Math.floor(Math.random() * FW.length)], c2 = FW[Math.floor(Math.random() * FW.length)];
  const n = Math.round(48 * Math.max(0.5, S.v.q.fx));
  for (let i = 0; i < n; i++) {
    const th = Math.random() * 6.283, ph = Math.acos(Math.random() * 2 - 1), v = 15 * s * (0.6 + Math.random() * 0.5);
    const dx = Math.sin(ph) * Math.cos(th), dy = Math.cos(ph), dz = Math.sin(ph) * Math.sin(th), col = i % 3 ? c : c2, life = 1.5 + Math.random() * 0.8;
    for (let k = 0; k < 3; k++) { const q = v * (1 - k * 0.12), b = 0.6 - k * 0.18; P.spawn({ x, y, z, vx: dx * q, vy: dy * q, vz: dz * q, s: (0.55 - k * 0.12) * s, s2: 0.1 * s, c: col.map(e => e * b), c2: [col[0] * 0.15, col[1] * 0.08, col[2] * 0.06], g: 3 * s, drag: 1.6, life: life * (1 - k * 0.15), fin: 0.02 }); }
  }
  P.spawn({ x, y, z, vx: 0, vy: 0, vz: 0, s: 8 * s, s2: 2 * s, c: [c[0] * 0.04, c[1] * 0.04, c[2] * 0.04], life: 0.4, fin: 0.05 });
}

// A glossy marbled bowling ball of unit radius, centred on the origin.
function ball(tex, tint, seg = 48, holes = true, glowK = 0.25) {
  const G = new THREE.Group(), spin = new THREE.Group(); G.add(spin);
  const mat = S_phys(tex, tint, glowK);
  const m = mesh(new THREE.SphereGeometry(1, seg, seg >> 1), mat); spin.add(m);
  if (holes) {
    const dark = new THREE.MeshBasicMaterial({ color: '#050408', side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4 });
    const rim = new THREE.MeshBasicMaterial({ color: '#6a5a80', transparent: true, opacity: 0.5, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3 });
    for (const [a, b, r] of [[-0.17, 0.3, 0.11], [0.17, 0.3, 0.11], [0, -0.25, 0.13]]) {
      const d = new THREE.Vector3(a, b, 1).normalize();
      for (const [rr, mt, k] of [[r * 1.15, rim, 1.0], [r, dark, 1.004]]) {
        const h = new THREE.Mesh(new THREE.CircleGeometry(rr, 24), mt); h.position.copy(d).multiplyScalar(k); h.lookAt(d.clone().multiplyScalar(2)); spin.add(h);
      }
    }
  }
  G.userData.spin = spin; G.userData.shell = m;
  return G;
}
function S_phys(tex, tint, k) {
  const m = lit(tint, { map: tex, roughness: 0.12, metalness: 0.25 });
  if (m.isMeshStandardMaterial) { m.envMapIntensity = 2.2; m.emissive = new THREE.Color(tint); m.emissiveMap = tex; m.emissiveIntensity = k; }
  return m;
}

export default chapter((S, g, B) => {
  let swirl, red, rugTex, t = 0, fwT = 1, trail = 0;
  const key = S.v.addLight([0, 0, 0], '#ffd8c0', 0, 12, 'fill'), under = S.v.addLight([0, 0, 0], '#ff9a50', 0, 10, 'fill'), rugL = S.v.addLight([0, 0, 0], '#ffc0e0', 0, 10, 'fill');
  key.off = under.off = rugL.off = true;
  const sky = g.sc.set === 'overcity';
  let shellMat = null;

  return {
    async load() {
      [swirl, rugTex] = await Promise.all([S.kit.image('tex/x/early_swirl.webp', { repeat: true }), S.kit.image('tex/x/early_rugs.webp')]);
      red = canvasTex(512, 256, (c, w, h) => {
        const r = rng(12); c.fillStyle = '#120808'; c.fillRect(0, 0, w, h); c.lineCap = 'round';
        for (let i = 0; i < 40; i++) { let x = r() * w, y = r() * h, a = r() * 6; c.strokeStyle = ['#c01810', '#e8401a', '#801010', '#ff7030'][i % 4]; c.globalAlpha = 0.5 + r() * 0.4; c.lineWidth = 4 + r() * 22; c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 14; k++) { a += (r() - 0.5) * 1.1; x += Math.cos(a) * 14; y += Math.sin(a) * 14; c.lineTo(x, y); } c.stroke(); }
      });
      if (g.sc.set === 'dream') {
        // a few bright panels for the polished ball to mirror
        const env = canvasTex(512, 256, (c, w, h) => {
          const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#3a3440'); gr.addColorStop(0.5, '#6a5048'); gr.addColorStop(0.55, '#c89858'); gr.addColorStop(1, '#5a3a20'); c.fillStyle = gr; c.fillRect(0, 0, w, h);
          c.fillStyle = '#fff'; for (let i = 0; i < 6; i++) c.fillRect(i * 86 + 10, 30 + (i % 2) * 30, 60, 8);
          c.fillStyle = '#ff4080'; c.fillRect(0, 110, 200, 5); c.fillStyle = '#40c0ff'; c.fillRect(260, 112, 220, 5);
        });
        env.mapping = THREE.EquirectangularReflectionMapping;
        const pm = new THREE.PMREMGenerator(S.v.r); shellMat = pm.fromEquirectangular(env); pm.dispose(); env.dispose();
      }
    },
    build: {
      rug() {
        const G = new THREE.Group(), W = 2.6, L = 3.8;
        const geo = new THREE.PlaneGeometry(W, L, 10, 20).rotateX(-Math.PI / 2), uv = geo.attributes.uv;
        for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 0.5);
        const base = Float32Array.from(geo.attributes.position.array);
        const mat = lit('#ffffff', { map: rugTex, side: THREE.DoubleSide, roughness: 0.9 });
        if (mat.emissive) { mat.emissive = new THREE.Color(1, 0.8, 0.7); mat.emissiveMap = rugTex; mat.emissiveIntensity = 0.35; }
        const m = mesh(geo, mat); G.add(m);
        const fr = canvasTex(256, 32, (c, w, h) => { const r = rng(3); c.fillStyle = '#e8dcc0'; for (let i = 0; i < 64; i++) c.fillRect(i * 4, 0, 2, h * (0.7 + r() * 0.3)); });
        for (const s of [-1, 1]) { const f = mesh(new THREE.PlaneGeometry(W, 0.25).rotateX(-Math.PI / 2), lit('#ffffff', { map: fr, alphaTest: 0.5, side: THREE.DoubleSide }), 0, 0, s * (L / 2 + 0.12)); if (s < 0) f.rotation.y = Math.PI; G.add(f); f.userData.s = s; }
        const halo = glow('#ffb070', 7, 0.25); halo.position.y = -0.3; G.add(halo);
        G.userData.update = () => {
          const P = geo.attributes.position, wave = z => Math.sin(z * 1.8 - t * 7) * 0.07 * (0.4 + Math.abs(z) / 1.9) + (z > 1.2 ? (z - 1.2) * 0.25 : 0);
          for (let i = 0; i < P.count; i++) { const x = base[i * 3], z = base[i * 3 + 2]; P.setY(i, wave(z) + Math.abs(x) * 0.06); }
          P.needsUpdate = true; geo.computeVertexNormals();
          for (const f of G.children) if (f.userData.s) f.position.y = wave(f.userData.s * L / 2);
        };
        return B.keep(G);
      },
      ring(p) {
        const G = new THREE.Group(), r = p.data.r || 5, c = new THREE.Color(p.data.c || '#ffc860');
        const core = new THREE.Mesh(new THREE.TorusGeometry(r, 0.07, 8, 64), new THREE.MeshBasicMaterial({ color: c.clone().multiplyScalar(1.6), transparent: true, opacity: 0.8, fog: false }));
        const halo = new THREE.Mesh(new THREE.TorusGeometry(r, 0.35, 8, 64), new THREE.MeshBasicMaterial({ color: c.clone().multiplyScalar(0.4), transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
        const n = 20, pos = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) { const a = i / n * 6.283; pos.set([Math.cos(a) * r, Math.sin(a) * r, 0], i * 3); }
        const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        const pts = new THREE.Points(pg, new THREE.PointsMaterial({ map: glowTex(), color: c.clone().multiplyScalar(1.0), size: 1.3, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
        const I = new THREE.Group(); I.add(core, halo, pts); G.add(I);
        let k = 0;
        G.userData.update = (dt, p) => {
          pts.rotation.z = t * 0.8; halo.scale.setScalar(1 + Math.sin(t * 5 + p.x) * 0.03);
          if (p.data.gone) { k = Math.min(1, k + dt * 2.5); I.scale.setScalar(1 + k * 0.8); core.material.opacity = 1 - k; halo.material.opacity = 0.25 * (1 - k); pts.material.opacity = 1 - k; I.visible = k < 1; }
        };
        return B.keep(G);
      },
      star(p) {
        const G = new THREE.Group(), c = new THREE.Color(p.data.c || '#ffe080');
        const sh = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283 + 1.5708, r = i % 2 ? 0.6 : 1.5; sh[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
        const m = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.3, bevelEnabled: true, bevelSize: 0.1, bevelThickness: 0.1, bevelSegments: 1 }), new THREE.MeshBasicMaterial({ color: c.clone().multiplyScalar(1.2), fog: false }));
        m.scale.setScalar(0.8); G.add(m, glow(p.data.c || '#ffe080', 4.5, 0.35));
        G.userData.update = (dt, p) => { m.rotation.y = t * 3 + p.x; m.position.y = Math.sin(t * 3 + p.x) * 0.3; };
        return B.keep(G);
      },
      ball(p) {
        const G = ball(p.data.red ? red : swirl, p.data.c || '#ffffff', p.data.big ? 64 : 40, true, p.data.glow || 0.25);
        if (shellMat && G.userData.shell.material.isMeshStandardMaterial) G.userData.shell.material.envMap = shellMat.texture;
        G.userData.update = (dt, p) => { const D = p.data; G.userData.spin.rotation.set(D.spin || 0, D.turn || 0, D.lean || 0); };
        return B.keep(G);
      },
      // the ball seen from outside while someone tumbles within: a glassy shell
      shell() {
        const G = ball(swirl, '#c8b8ff', 48, false), m = G.userData.shell.material;
        Object.assign(m, { transparent: true, opacity: 0.3, depthWrite: false }); G.userData.shell.renderOrder = 4; G.userData.shell.castShadow = false;
        if (shellMat && m.isMeshStandardMaterial) m.envMap = shellMat.texture;
        const rim = new THREE.Mesh(new THREE.SphereGeometry(1.01, 40, 24), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
          vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }',
          fragmentShader: 'varying vec3 vN; varying vec3 vV; void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.5); gl_FragColor = vec4(vec3(0.6, 0.45, 1.0) * f * 1.0, 1.0); }' }));
        rim.renderOrder = 5; G.add(rim);
        G.userData.update = (dt, p) => { G.userData.spin.rotation.set(p.data.spin || 0, 0, p.data.lean || 0); };
        return B.keep(G);
      },
      // a glowing chevron on the lane
      mark(p) {
        const tex = canvasTex(128, 128, (c) => { c.strokeStyle = '#fff'; c.lineWidth = 16; c.lineJoin = 'round'; c.lineCap = 'round'; for (const y of [30, 75]) { c.beginPath(); c.moveTo(20, y + 35); c.lineTo(64, y); c.lineTo(108, y + 35); c.stroke(); } });
        const m = new THREE.Mesh(new THREE.PlaneGeometry(3, 3).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(p.data.c || '#40d0ff').multiplyScalar(2), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
        m.renderOrder = 3; const G = new THREE.Group(); G.add(m);
        const h = glow(p.data.c || '#40d0ff', 5, 0.5); h.position.y = 0.6; G.add(h);
        G.userData.update = (dt, p) => { m.material.opacity = 0.6 + 0.4 * Math.sin(t * 6 + p.z * 0.2); };
        return B.keep(G);
      },
    },
    cue(name, d) {
      if (name === 'fw') firework(S, d[0], d[1], d[2], d[3] || 1, d[4]);
      if (name === 'pop') for (let i = 0; i < 16; i++) { const a = i * 2.4, v = 5 + Math.random() * 4; S.v.fx.add_.spawn({ x: d[0], y: d[1], z: d[2], vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: 12, s: 0.35, s2: 0, c: [3, 2.4, 1.2], drag: 2.5, life: 0.6 }); }
      if (name === 'sparkle') for (let i = 0; i < 40; i++) { const a = i / 40 * 6.283; S.v.fx.add_.spawn({ x: d[0] + Math.cos(a) * 4, y: d[1] + Math.sin(a) * 4, z: d[2], vx: Math.cos(a) * 6, vy: Math.sin(a) * 6, vz: 10, s: 0.4, s2: 0, c: [3, 2.2, 1], drag: 2, life: 0.7 }); }
    },
    update(dt) {
      t += dt;
      if (!sky) return;
      const me = g.me, rug = g.props.rug;
      key.off = me.hidden; key.p = [me.x + 2.5, me.y + 3, me.z - 3]; key.i = 0.9; key.r = 10;
      under.off = me.hidden; under.p = [me.x - 2, me.y - 2.5, me.z + 1]; under.i = 0.6; under.r = 8;
      rugL.off = !rug || rug.hidden;
      if (rug && !rug.hidden) {
        rugL.p = [rug.x + 2, rug.y + 3.5, rug.z + 3]; rugL.i = 1.2;
        if ((trail -= dt) <= 0) { trail = 0.05; const v = g.vars.fly?.v || 30; S.v.fx.add_.spawn({ x: rug.x + (Math.random() - 0.5) * 2.4, y: rug.y, z: rug.z + 1.9, vx: 0, vy: -0.3, vz: v * 0.8, s: 0.35, s2: 0, c: [4, 2.6, 1.2], c2: [2, 0.6, 1.5], life: 0.8 }); }
      }
      if (g.vars.fireworks && (fwT -= dt) <= 0) { fwT = 3 + Math.random() * 3; const sd = Math.random() < 0.5 ? -1 : 1; firework(S, me.x + sd * (50 + Math.random() * 100), me.y + 15 + Math.random() * 40, me.z - 200 - Math.random() * 120, 2.6); }
    },
    dispose() { red?.dispose(); swirl?.dispose(); rugTex?.dispose(); shellMat?.dispose(); },
  };
});
