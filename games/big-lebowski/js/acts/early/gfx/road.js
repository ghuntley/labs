// Night driving seen from outside: headlight beams and tail glow on the hero car and the traffic,
// oncoming lights across the median, a lit guide down the off-ramp and dust off the verge.
// g.vars.beam: id of the car whose headlights throw a real beam. g.vars.guide: show the way off the freeway.
import { chapter, THREE, glow, canvasTex, rng } from './common.js';
import { Scenery, sceneryLight, sceneryMaterial, sparkMaterial } from '../../../gfx/scenery.js';
import { traffic } from './drive.js';

function beamMaterial(color, k) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uC: { value: new THREE.Color(color).multiplyScalar(k) } },
    vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv = uv; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform vec3 uC; varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(abs(dot(normalize(vN), normalize(vV))), 2.5); float l = vUv.y * vUv.y * smoothstep(1.0, 0.93, vUv.y); gl_FragColor = vec4(uC * f * l, 1.0); }',
  });
}

export default chapter((S, g, B) => {
  const V = S.v, R = g.x.road || {}, rigs = new Map(), oncoming = [];
  let cone, coneMat, pool, poolMat, redMat, guide, mat, smat, dustT = 0, t = 0;
  const tail = V.addLight([0, 0, 0], '#ff2010', 0, 7, 'fill'); tail.off = true;

  function rig(p) {
    const G = B.add(new THREE.Group()), o = S.obj(p.id), c = o?.userData.car;
    const L = (c?.L || 4.8) / 2, W = (c?.W || 1.9) * 0.36, bike = p.data.bike;
    const xs = bike ? [0] : [-W, W], len = bike ? 0.75 : L, y = bike ? 0.92 : 0.72;
    for (const x of xs) {
      const h = glow('#fff0d0', bike ? 1.4 : 0.7, 0.5); h.position.set(x, y, len + 0.15); G.add(h);
      const r = glow('#ff1808', bike ? 1.4 : 0.7, 0.6); r.position.set(x, bike ? 0.8 : y, -len - 0.2); G.add(r);
      if (bike || (p.data.hero && !R.lanes)) { const b = new THREE.Mesh(cone, coneMat); b.position.set(x, y, len); b.rotation.x = 0.04; G.add(b); }
    }
    const pl = new THREE.Mesh(pool, poolMat); pl.position.set(0, 0.12, len + 9); pl.scale.set(bike ? 0.6 : 1, 1, 1); G.add(pl);
    const rp = new THREE.Mesh(pool, redMat); rp.position.set(0, 0.12, -len - 1.5); rp.scale.set(0.5, 1, 0.25); G.add(rp);
    const e = { G, p }; rigs.set(p.id, e); return e;
  }

  return {
    build: {
      // The decoy in flight, pale enough to follow by moonlight.
      decoy: () => {
        const skin = B.mat('#b07a48', { roughness: 0.5, emissive: '#24160a' }), brass = B.mat('#e0c070', { metalness: 0.6, roughness: 0.3, emissive: '#403010' });
        return B.keep(B.group(B.box(0.5, 0.36, 0.13, skin), B.box(0.51, 0.02, 0.14, '#4a2c18', 0, 0.08, 0), B.box(0.14, 0.03, 0.03, '#3a2414', 0, 0.22, 0),
          ...[-0.15, 0.15].map(x => B.box(0.05, 0.05, 0.15, brass, x, 0.12, 0))));
      },
    },
    async load() {
      // moonlight glinting off the creek reads as glitter, so calm it
      if (!R.lanes) V.scene.traverse(o => { const u = o.material?.uniforms; if (u?.uWave) { u.uWave.value = 0.15; u.uSunCol = { value: u.uSunCol.value.clone().multiplyScalar(0.08) }; } });
      cone = new THREE.CylinderGeometry(0.12, 2.6, 22, 16, 1, true); cone.translate(0, -11, 0); cone.rotateX(-Math.PI / 2);
      coneMat = beamMaterial('#ffe8c0', R.lanes ? 0.015 : 0.03);
      const tex = canvasTex(64, 128, (c, w, h) => {
        const img = c.createImageData(w, h);
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
          const v = j / h, u = (i / w - 0.5) * 2, spread = 0.25 + v * 0.75, a = Math.max(0, 1 - (u / spread) ** 2) * Math.sin(Math.min(1, v * 1.0) * Math.PI) ** 0.8 * (1 - v * 0.6);
          const o = (j * w + i) * 4; img.data[o] = img.data[o + 1] = img.data[o + 2] = 255; img.data[o + 3] = a * 255;
        }
        c.putImageData(img, 0, 0);
      });
      pool = new THREE.PlaneGeometry(7, 20).rotateX(-Math.PI / 2);
      poolMat = new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(1, 0.9, 0.7).multiplyScalar(R.lanes ? 0.04 : 0.08), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
      redMat = new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(1, 0.05, 0.02).multiplyScalar(0.06), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
      if (R.lanes) {
        const light = sceneryLight(V.look, V.sunDir, V.lookName);
        mat = await sceneryMaterial(light, { ground: 'tarmac', gain: 1.2, fog: 1.4 }); smat = sparkMaterial(light, (V.H || 720) * 1.1);
        const protos = [0, 1, 2, 3, 4, 5].map(i => { const sc = new Scenery(40 + i * 7); traffic(sc, i); const o = new THREE.Group(); o.add(sc.mesh(mat)); const sp = sc.sparks(smat); if (sp) o.add(sp); return o; });
        const r = rng(4), n = V.q.mat <= 1 ? 10 : 20;
        for (let i = 0; i < n; i++) {
          const o = S.add(protos[i % 6].clone()); o.position.set(-R.lanes[i % 4], 0.04, (r() - 0.5) * 500); oncoming.push({ o, v: 22 + r() * 8 });
        }
        // chevrons leading off the freeway
        const path = g.route('exit'); guide = B.add(new THREE.Group());
        const sh = new THREE.Shape([[-1.3, 0], [0, -1.4], [1.3, 0], [1.3, 0.7], [0, -0.7], [-1.3, 0.7]].map(([x, y]) => new THREE.Vector2(x, y)));
        const geo = new THREE.ShapeGeometry(sh).rotateX(Math.PI / 2);
        const gm = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.0, 0.25), transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
        for (let d = 20; d < path.len - 60; d += 14) { const q = path.at(d); const m = new THREE.Mesh(geo, gm); m.position.set(q.x, 0.12, q.z); m.rotation.y = q.ry + Math.PI; m.userData.d = d; guide.add(m); }
        guide.visible = false;
      }
    },
    update(dt) {
      t += dt;
      for (const id in g.props) {
        const p = g.props[id]; if (!p.data.lit) continue;
        let e = rigs.get(id);
        if (e && e.p !== p) { e.G.removeFromParent(); rigs.delete(id); e = null; }
        if (!e) { if (!S.obj(id)) continue; e = rig(p); }
        e.G.visible = !p.hidden && p.data.lit !== 'off'; e.G.position.set(p.x, p.y, p.z); e.G.rotation.y = p.ry;
      }
      for (const [id, e] of rigs) if (!g.props[id]) { e.G.removeFromParent(); rigs.delete(id); }
      const cz = V.cam.position.z;
      for (const c of oncoming) { c.o.position.z += c.v * dt; if (c.o.position.z > cz + 120) c.o.position.z -= 520; if (c.o.position.z < cz - 400) c.o.position.z += 520; }
      if (guide) { guide.visible = !!g.vars.guide; if (guide.visible) for (const m of guide.children) m.scale.setScalar(0.8 + 0.3 * Math.max(0, Math.sin(t * 6 - m.userData.d * 0.15))); }
      const car = g.props[g.vars.beam];
      tail.off = !car || car.hidden;
      if (car) {
        tail.p = g.up(car, 0, 0.8, -3.6); tail.i = 0.08;
        if (car.data.dust && car.v > 3 && (dustT -= dt) <= 0) {
          dustT = 0.05; const [x, y, z] = g.up(car, (Math.random() - 0.5) * 1.8, 0.3, -1.6);
          V.fx.alpha.spawn({ x, y, z, vx: (Math.random() - 0.5) * 2, vy: 0.8, vz: (Math.random() - 0.5) * 2, s: 0.8, s2: 3.5, c: [0.16, 0.17, 0.22], a: 0.3, drag: 1.5, life: 1.6 });
        }
      }
    },
    after() {
      const car = g.props[g.vars.beam], s = V.spot;
      if (car && !car.hidden && car.data.lit !== 'off') {
        S.keepSpot = true; const fx = Math.sin(car.ry), fz = Math.cos(car.ry);
        s.position.set(car.x + fx * 2.4, car.y + 1.1, car.z + fz * 2.4); s.target.position.set(car.x + fx * 25, car.y - 1, car.z + fz * 25);
        s.intensity = g.vars.beamI || 260; s.distance = 110; s.angle = 0.5; s.target.updateMatrixWorld();
      } else if (S.keepSpot) { S.keepSpot = false; s.intensity = 0; }
    },
    dispose() {
      S.keepSpot = false; V.spot.intensity = 0;
      for (const c of oncoming) c.o.traverse(o => o.geometry?.dispose());
      mat?.dispose(); smat?.dispose(); cone?.dispose(); coneMat?.dispose(); pool?.dispose(); poolMat?.map.dispose(); poolMat?.dispose(); redMat?.dispose();
    },
  };
});
