import { THREE, load, lights, view, pools, haze, rain, fxStub, gfxStub, backdrop, crowd, rng, flashK, glows, gain, scatter, dome, feed, lean, byTier, thinReflections, meshes, shafts, lampCone } from './kit.js';
import { garage } from './vehicles.js';
import { nightCity } from './city.js';

// A round handlebar mirror with a live, slightly convex reflection. The script aims what it shows.
function bikeMirror(ctx) {
  const { R, root, q } = ctx, n = q.detail ? 512 : 256, F = feed(R, n, n, 30, 0.3, 400);
  const g = new THREE.Group(), chrome = new THREE.MeshStandardMaterial({ color: 0xc8cccc, metalness: 1, roughness: 0.2 }), black = new THREE.MeshStandardMaterial({ color: 0x111213, roughness: 0.45, metalness: 0.3 });
  const r = 0.065, geo = new THREE.CircleGeometry(r, 48);
  const glass = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: { map: { value: F.tex }, k: { value: 1 } },
    vertexShader: 'varying vec2 v; void main(){ v=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform sampler2D map; uniform float k; varying vec2 v;
      void main(){ float r=length(v); vec2 p=v*(.72+.4*r*r); p.x=-p.x; vec3 c=texture2D(map,p*.5+.5).rgb*k;
        c*=mix(1.,.45,smoothstep(.7,1.,r)); c+=vec3(.05,.06,.06)*smoothstep(.2,1.,v.y-v.x*.5)*k;
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }));
  const rim = new THREE.Mesh(new THREE.TorusGeometry(r, 0.006, 10, 48), chrome), back = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(-Math.PI / 2).scale(1, 1, 0.4), black);
  const stalk = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0.05, -0.03, -0.015], [0.13, -0.07, -0.01], [0.2, -0.16, 0], [0.22, -0.24, 0.01]].map(p => new THREE.Vector3(...p))), 16, 0.008, 8), black);
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.7, 10).rotateZ(Math.PI / 2), black); bar.position.set(0.45, -0.24, 0.01);
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.13, 12).rotateZ(Math.PI / 2), black); grip.position.set(0.16, -0.24, 0.01);
  g.add(glass, rim, back, stalk, bar, grip); g.visible = false; root.add(g);
  let acc = 1;
  return { g, F,
    update(dt, s, hide) {
      g.visible = !!s; if (!s) { acc = 1; return; }
      g.position.fromArray(s.at); g.lookAt(s.eye[0], s.eye[1], s.eye[2]); g.rotateZ(s.tilt || 0);
      acc += dt; if (acc < (q.detail > 1 ? 1 / 30 : 1 / 15)) return; acc = 0;
      F.cam.position.fromArray(s.from || s.at); F.cam.lookAt(s.look[0], s.look[1], s.look[2]);
      if (F.cam.fov !== s.fov) { F.cam.fov = s.fov; F.cam.updateProjectionMatrix(); }
      glass.material.uniforms.k.value = s.k ?? 0.95;
      F.draw([g, ...hide]);
    }, dispose() { F.dispose(); } };
}

export async function build(ctx) {
  const { root, variant, def, V, q, R } = ctx, day = variant === 'day', laf = variant === 'lafayette';
  const [S, H, make] = await Promise.all([load(ctx, 'street'), load(ctx, day ? 'street_corp' : laf ? 'street_laf' : 'street_heart'), garage(ctx)]);
  const cheap = lean(q);
  if (cheap) {
    // At night only the lamp over the entrance casts shadows, so the blocks around it need not. Small trim
    // stays out of the reflection in the road.
    for (const m of meshes(S)) { if (!day) m.castShadow = false; if (/signs|paper|rubber|corrugated|metal_brushed|decals/.test(m.material.name)) m.userData.noRefl = true; }
    for (const m of meshes(H)) { const n = m.material.name; if (/brass|metal_brushed|decals/.test(n) || (!day && /tile|concrete_dark/.test(n))) m.castShadow = false; if (/brass|metal_brushed|decals/.test(n)) m.userData.noRefl = true; }
  }
  let city = null;
  if (day) backdrop(ctx, 'day', { r0: 160, r1: 450, y: -5, h0: 40, h1: 140 });
  else { if (gfxStub(R)) root.add(dome(0x020504, 0x1c2e2a, 0x050807)); city = nightCity(ctx, { y: -2, r0: 170, r1: 600, cell: 80, seed: 8, lit: 0.12, fog: 0.003, cores: [[400, 100, 250], [-400, -100, 200]] }); }
  const props = {}, cars = [];
  for (const [id, p] of Object.entries(def.props)) {
    if (!p) continue;
    const c = props[id] = make(p.kind === 'car' ? p.data.type : p.kind, { lit: !day || p.kind === 'bike', beams: !day && p.kind === 'car' && id.startsWith('sedan'), shadow: !/cruiser[34]/.test(id) && !(cheap && /cruiser2|sedan2/.test(id)) }); cars.push(c);
    if (cheap && /cruiser[34]|sedan2/.test(id)) c.userData.noRefl = true;
  }
  // Parked cars down the street, instanced.
  if (q.detail) {
    const r = rng(4), spots = { saloon: [], taxi: [], sedan: [] }, kinds = cheap ? ['saloon'] : ['saloon', 'taxi', 'sedan'];
    for (let i = 0; i < 9; i++) { const x = (i % 2 ? 1 : -1) * (32 + (i >> 1) * 14 + r() * 5); spots[kinds[i % kinds.length]].push([x, -0.12, i % 3 ? 4.8 : -4.8, i % 3 ? -Math.PI / 2 : Math.PI / 2]); }
    for (const k in spots) { const t = make.src.getObjectByName(k); if (t) for (const im of scatter(t, spots[k], root)) { im.castShadow = false; im.userData.noRefl = true; if (cheap && /^glow/.test(im.material.name)) im.visible = false; } }
  }
  let L = [], rn = null, hz = null, gl = null;
  if (!day) {
    const G = [], P = [];
    for (const x of [-36, -18, 18, 36]) for (const [px, pz] of [[x, 4.6], [x + 9, -4.6]]) { G.push([px, 6.2, pz, 1.5, 0xffcf90, 0.7]); P.push([px, -0.08, pz, 12, 12, 0xffc080, 0.2]); }
    if (laf) {
      L = lights(ctx, [{ pos: [0, 3.5, 8], color: 0xffc890, intensity: 25, range: 16 }, { pos: [-12, 14, -4], target: [0, 22, 10], color: 0x80c0c8, intensity: 260, range: 60, angle: 0.6, beam: false, volumetric: 0 }, { pos: [10, 30, -6], target: [0, 38, 10], color: 0x80b0c0, intensity: 200, range: 60, angle: 0.6, beam: false, volumetric: 0 }]);
      G.push([0, 4.0, 8, 4, 0xffc890, 0.4]);
      if (fxStub(V)) { rn = rain(q.detail ? 2500 : 500); root.add(rn); }
    } else {
      L = lights(ctx, [
        { pos: [-3.4, 3.3, 8.6], color: 0x40e8e0, intensity: 14, range: 14 },
        { pos: [-6, 2.6, 4.4], color: 0xff2010, intensity: 16, range: 16, contact: false }, { pos: [10, 2.6, 3.5], color: 0x2050ff, intensity: 16, range: 16, contact: false },
        { pos: [0, 2.7, 9], color: 0xffd8a0, intensity: 6, range: 9 },
        { pos: [-1.5, 5.5, 4.5], target: [1.5, 1.2, 7.6], color: 0xd0e8c8, intensity: 30, range: 16, angle: 0.36, penumbra: 0.7, shadow: true, beam: false, volumetric: 0.3 },
        { pos: [3.5, 9, 7.5], color: 0xd8e8b0, intensity: 6, range: 12 },
        { pos: [6, 4.5, 5], target: [2, 1.5, 8], color: 0x60d8d0, intensity: 30, range: 14, angle: 0.4, penumbra: 0.7, beam: false, volumetric: 0, only: 'chars' },
      ]);
      G.push([-3.4, 3.3, 9.5, 2.4, 0x40e8e0, 0.4], [5, 9, 8.6, 4.5, 0xd8e8b0, 0.1], [2, 2.75, 9.6, 0.6, 0xffd890, 0.6], [-2, 2.75, 9.6, 0.6, 0xffd890, 0.6]);
      P.push([-3.4, 0.03, 8, 7, 6, 0x40e8e0, 0.25]);
      if (gfxStub(R)) { hz = haze(q.detail ? 10 : 0, [-25, 1, -5, 25, 4, 6], 0x60807a, 0.3, 10); root.add(hz); }
    }
    gl = glows(G); root.add(gl, pools(P));
  }
  // Light in the air: under the nearest lamps and out of the entrance.
  if (day) shafts(ctx, [{ pos: [-14, 34, -8], target: [4, 0, 4], size: [7, 5], color: 0xf0f4e8, intensity: 3, density: 0.08, soft: 1, falloff: 0.6 }, { pos: [16, 30, -9], target: [30, 0, 3], size: [6, 5], color: 0xf0f4e8, intensity: 2.5, density: 0.08, soft: 1, falloff: 0.6 }]);
  else {
    const lamp = (x, z) => ({ ...lampCone(x, 6.2, z, { k: 0.36, radius: 3, r0: 0.25 }), soft: 1, falloff: 1.1 });
    shafts(ctx, laf ? [{ pos: [0, 3.9, 8.4], target: [0, 0, 7.6], size: [7, 2.6], color: 0xffc890, intensity: 1.5, soft: 0.9, spread: 1.3 }, lamp(-18, 4.6), lamp(-9, -4.6), lamp(18, 4.6), lamp(-27, -4.6)]
      : [{ pos: [0, 2.95, 9.2], target: [0, 0, 8.2], size: [2.4, 1.1], color: 0xffd8a0, intensity: 1.5, soft: 0.9, spread: 1.5 }, lamp(-9, -4.6), lamp(-18, 4.6), lamp(18, 4.6), lamp(27, -4.6), lamp(-27, -4.6)]);
  }
  // Keep the stretch in front of the entrance clear for the arrest.
  const peds = day ? crowd(ctx, byTier(q, [20, 20, 18, 30, 30]), { shadow: !cheap, kind: 'business', seed: 4, lanes: [{ a: [-45, 0, -8], b: [45, 0, -8], w: 2.4 }, { a: [-45, 0, 8.3], b: [-6, 0, 8.3], w: 2 }, { a: [7, 0, 8.3], b: [45, 0, 8.3], w: 2 }] }) : null;
  const mir = day ? bikeMirror(ctx) : null;
  // Background figures and parked props stay out of the road's reflection on phones.
  const extra = [];
  const unthin = day ? () => {} : thinReflections(ctx, () => {
    extra.length = 0;
    for (const c of cars) { if (c.userData.noRefl) extra.push(c); else for (const o of c.children) if (o.userData.noRefl) extra.push(o); }
    for (const [a, f] of V.figs) if (a.data?.lod >= 2 || a.data?.extra) extra.push(f.fig.root);
    return extra;
  });
  return view(ctx, { props,
    tick(dt, rdt, g, s, t) {
      if (mir) { mir.update(rdt || 1, s.mirror, [props.bike, V.figure('trinity')?.root].filter(Boolean)); if (props.bike) props.bike.visible = !s.mirror; }
      for (const c of cars) c.userData.tick?.(t);
      if (gl) gl.material.uniforms.k.value = gain(R); city?.userData.tick(t);
      if (L[5]) { const u = (t * 1.4) % 1 < 0.5, k = flashK(ctx); L[1].set(0.6 + (u ? 0.6 : -0.5) * k); L[2].set(0.6 + (u ? -0.5 : 0.6) * k); }
      hz?.userData.tick(t); rn?.userData.tick(t, V.camera);
      peds?.update(dt);
    },
    dispose() { unthin(); peds?.dispose?.(); mir?.dispose(); },
  });
}
