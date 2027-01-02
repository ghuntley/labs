import { THREE, load, take, group, rng, Puffs, Decals, cable, glow, light, bareFx, mergeGeometries, sprite } from './kit.js';
import { makeCity, daylight, towers, TOWER } from './city.js';
import { buildOffice } from './office.js';
import { crashFacade } from './facade.js';
import { AIR, OFFICE as O } from '../layout.js';

const AIR_SUN = [-0.55, 0.62, -0.56];

// A column of smoke that is always full, so it survives cuts and cold starts.
function plume(n, o) {
  const r = rng(o.seed || 2), q = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry();
  g.index = q.index; g.attributes.position = q.attributes.position; g.attributes.uv = q.attributes.uv;
  const a = new Float32Array(n * 4); for (let i = 0; i < n; i++) a.set([i / n, r(), r(), r()], i * 4);
  g.setAttribute('a', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n;
    const m = new THREE.ShaderMaterial({
      uniforms: { map: { value: sprite('smoke') }, t: { value: 0 }, k: { value: 1 }, rise: { value: new THREE.Vector3(...o.rise) }, spread: { value: o.spread }, size: { value: new THREE.Vector2(...o.size) }, c0: { value: new THREE.Color(...o.c0) }, c1: { value: new THREE.Color(...o.c1) }, life: { value: o.life } },
      vertexShader: `attribute vec4 a; uniform float t, life, spread; uniform vec3 rise; uniform vec2 size; varying vec2 vU; varying float vL; varying float vA;
        void main(){ float u=fract(a.x+t/life); vL=u; vec3 p=vec3((a.y-.5)*spread,(a.z-.5)*spread*0.6,(a.w-.5)*3.)*(1.+u*1.5)+rise*u; p.x+=sin(u*5.+a.w*6.)*u*4.;
          float s=mix(size.x,size.y,u)*(0.7+0.6*a.z); float an=a.w*6.28+u*1.5; vec2 c=mat2(cos(an),-sin(an),sin(an),cos(an))*position.xy;
          vec4 mv=viewMatrix*modelMatrix*vec4(p,1.); mv.xy+=c*s; vU=uv; vA=smoothstep(0.,0.1,u)*(1.-smoothstep(0.6,1.,u)); gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `uniform sampler2D map; uniform vec3 c0,c1; uniform float k; varying vec2 vU; varying float vL; varying float vA;
        void main(){ float al=texture2D(map,vU).a; gl_FragColor=vec4(mix(c0,c1,smoothstep(0.,0.25,vL)), min(1.,al*1.6)*vA*k);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`,
      transparent: true, depthWrite: false, blending: o.add ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = o.add ? 7 : 6; mesh.userData.noAO = true; return mesh;
}

export async function build(ctx) {
  const { R, root, q, V } = ctx, r = rng(61), real = !bareFx(V);
  const L = AIR.land, PL = AIR.plant, G = AIR.glass, I = AIR.impact, CX = (L.x0 + L.x1) / 2, CZ = (L.z0 + L.z1) / 2;
  const city = makeCity(R, { tower: 'hole', sun: AIR_SUN, expo: 1.1 }); root.add(city);
  const S = daylight(R, root, city, { key: 'air', at: [0, 0, -10], ext: 22 });
  const [M, off] = await Promise.all([load(R, 'air'), buildOffice(ctx, { outside: true, env: S.on ? R.scene.environment : null })]);

  // ---- towers that belong to this set
  const FH = 44, fy0 = I[1] - FH / 2, fy1 = I[1] + FH / 2, st = AIR.street;
  root.add(towers(city, A => {
    // landing building
    const bw = PL.x1 - L.x0, bx = (L.x0 + PL.x1) / 2, bd = L.z1 - L.z0;
    A.style('sand', 0.21, 1e4); A.box(bx, st, CZ, bw, L.y - 0.05 - st - 29, bd);
    A.box(bx, L.y - 29.05, CZ + 0.4, bw - 0.02, 29, bd - 0.8, { v0: st, cap: false });
    A.style('sand', 0.5, 40); A.box(bx, st, CZ, bw + 14, 30, bd + 12);
    // glass tower around the breach
    const gz = G.z - G.d / 2;
    A.solid(0x9aa8a4); A.box(G.x, G.top - 0.5, gz, G.w + 0.6, 1.5, G.d + 0.6); A.box(G.x, G.top, gz, G.w - 8, 6, G.d - 8); A.box(G.x, G.top + 6, gz, G.w - 20, 5, G.d - 18); A.box(G.x + 6, G.top + 11, gz, 0.8, 24, 0.8);
    A.box(G.x, st, gz, G.w + 8, 10, G.d + 8);
    // crown and plant on the government tower
    A.solid(0x4a5054); A.box(0, TOWER.top, 16, 30, 5, 22); A.box(0, TOWER.top + 5, 18, 16, 4, 12); A.box(8, TOWER.top + 9, 20, 0.7, 22, 0.7);
    A.solid(0x5a6064); A.box(0, TOWER.top - 1, 13.9, 45.6, 1.6, 41.8);
    // mechanical floors
    for (const y of [-40, -95]) A.box(0, y, 13.9, 45.4, 4, 41.6);
  }));

  // The tower is unlit geometry, so a shadow-only shell keeps the sun out of the office.
  if (q.shadows) {
    const gs = [], bx = (x0, y0, z0, x1, y1, z1) => gs.push(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2));
    bx(-22, O.cove + 0.05, -7.6, 22, 12, 20); bx(-22, -12, -7.6, 22, -0.05, 20); bx(-22, 0, -6.2, O.x0 - 0.1, O.cove, 20); bx(O.corr.x1 + 0.1, 0, -6.2, 22, O.cove, 20);
    bx(O.bay.x, 0, -6.2, O.corr.x0, O.cove, -6); bx(O.x0, 0, -6.2, -O.bay.x, O.cove, -6); bx(O.x0, 0, O.z1 + 0.1, O.x1, O.cove, 20);
    const m = new THREE.Mesh(mergeGeometries(gs), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); m.castShadow = true; m.userData.noAO = true; root.add(m);
  }
  // relief around the bay: floor bands and mullion caps that catch the light up close
  {
    const gs = [], bx = (w, h, d, x, y, z) => gs.push(new THREE.BoxGeometry(w, h, d).translate(x, y, z));
    for (let f = -6; f <= 4; f++) {
      const y = f * 3.8 - 0.6;
      if (f === 0 || f === 1) { bx(TOWER.x1 - 8, 0.5, 0.5, (TOWER.x1 + 8) / 2, y, TOWER.z0 - 0.3); bx(TOWER.x1 - 5.5, 0.5, 0.5, -(TOWER.x1 + 5.5) / 2, y, TOWER.z0 - 0.3); }
      else bx(44, 0.5, 0.5, 0, y, TOWER.z0 - 0.3);
    }
    const m = new THREE.Mesh(mergeGeometries(gs), new THREE.MeshStandardMaterial({ color: 0x4a5054, roughness: 0.5, metalness: 0.4 })); m.receiveShadow = true; root.add(m);
    // stacked bays above and below, echoing the office window
    const b = O.bay, fp = [[-b.x, TOWER.z0 + 0.2], [-b.fx, b.z], [b.fx, b.z], [b.x, TOWER.z0 + 0.2]];
    root.add(towers(city, A => {
      for (const [y0, y1] of [[st + 14, -1.2], [b.top + 1, TOWER.top - 1]]) { A.style('gov', 0.4, 1e4); A.prism(fp, y0, y1, { v0: 0 }); }
      A.solid(0x262b2e); for (let y = -1.2 - 3.8; y > -60; y -= 3.8) A.prism(fp.map(([x, z]) => [x * 1.03, z - 0.12]), y, y + 0.9);
      for (let y = b.top + 1 + 3.8; y < TOWER.top - 2; y += 3.8) A.prism(fp.map(([x, z]) => [x * 1.03, z - 0.12]), y - 0.9, y);
    }));
  }

  // ---- landing roof
  const deck = group(M.parts.static, M.parts.floor, M.parts.face); deck.position.set(CX, L.y, CZ); root.add(deck);
  const props = { ...off.props };
  const hinge = group(take(M, 'plantleaf')); hinge.position.x = -0.7; hinge.position.z = -0.15; props.plantdoor = group(hinge);
  props.harness = take(M, 'straps');
  const crack = await Decals.make(R, 4, { emissive: 0x404848 }); root.add(crack.mesh);
  crack.add(11, [CX, L.y - 9.4, L.z0 + 0.03], [0, 0, -1], 2.4); crack.add(11, [CX + 0.3, L.y - 9.2, L.z0 + 0.02], [0, 0, -1], 1.8, 2);

  // ---- the glass tower
  const fac = crashFacade(city.userData.U, G.w, FH, q.detail, { below: fy0 - st, above: G.top - fy1, depth: G.d }); fac.group.position.fromArray(I); root.add(fac.group);
  const guts = take(M, 'guts'); guts.position.fromArray(I); guts.visible = false; root.add(guts);
  const P = Math.max(0.35, q.particles);
  const smokeCol = plume(Math.round(90 * P), { rise: [25, 90, 18], spread: 16, size: [12, 40], c0: [0.5, 0.2, 0.06], c1: [0.05, 0.05, 0.05], life: 16 });
  smokeCol.position.set(I[0], I[1] - 2, I[2] + 3);
  const flames = plume(Math.round(50 * P), { rise: [2, 14, 5], spread: 14, size: [8, 4], c0: [1.6, 0.6, 0.12], c1: [0.6, 0.12, 0.02], life: 1.6, add: true, seed: 5 });
  flames.position.set(I[0], I[1] - 4, I[2] - 5);
  smokeCol.visible = flames.visible = false; root.add(smokeCol, flames);
  const blast = new Puffs(140, { add: true, drag: 1.4, grav: -3, gain: 1.6 }), soot = new Puffs(100, { drag: 1.2, grav: -3, gain: 2 });
  root.add(blast.mesh, soot.mesh);
  const core = glow(0xff8030, 60, 0.8); core.position.set(I[0], I[1], I[2] + 8); core.visible = false; root.add(core);
  const fireLight = q.lights > 3 ? light(R, root, { pos: [I[0], I[1] + 6, I[2] + 14], color: 0xff8030, intensity: 900, range: 80 }) : null; fireLight?.set(0);
  const hot = new THREE.Color(1.8, 0.8, 0.2), warm = new THREE.Color(1.1, 0.3, 0.06);

  // ---- rope
  const rope = cable(48, 0.022, 0x1c1c1a, 6); rope.visible = false; root.add(rope);

  let live = false, t = 0, since = 99;
  const api = {
    cache: true, noPlaceholders: true, props,
    held: id => (id === 'harness' ? take(M, 'strapsheld') : null),
    resume() { S.apply(); live = false; },
    onProp: off.onProp, onBreak: off.onBreak, onRestore: off.onRestore,
    onFx(name, o) {
      if (name === 'impact' || name === 'debris') off.impact(o);
      return false;
    },
    update(dt, rdt, g) {
      t += dt;
      const cam = R.camera.position, nearOffice = cam.z > -150;
      off.group.visible = nearOffice;
      if (off.group.visible) off.update(dt, rdt, g);
      city.userData.update(dt);
      if (S.sun) { const h = g.props.get('heli'); S.sun.userData.follow(cam.z < -300 ? [CX, L.y, CZ] : cam.z > -60 ? [0, 0, -10] : h?.visible ? h.pos : cam.toArray()); }

      const st = id => g.props.get(id)?.state || 0;
      hinge.rotation.y = -st('plantdoor') * 1.8;
      crack.mesh.visible = st('crack') > 0;
      const rd = g.props.get('rope')?.data;
      rope.visible = !!rd?.pts;
      if (rd?.pts) rope.userData.set(rd.pts, rd.sag || 0, Math.max(0.022, cam.distanceTo(rope.userData.points[24]) * 0.0012));

      const f = st('facade');
      if (fac.set(f, dt, live)) {
        since = 0;
        const n = real ? 0 : 90;
        for (let i = 0; i < n; i++) { const a = r() * 6.283, s = 8 + r() * 30; blast.add([I[0] + Math.cos(a) * 6, I[1] + Math.sin(a) * 5, I[2] + 2], [Math.cos(a) * s, Math.sin(a) * s * 0.8 + 4, 10 + r() * 35], 1.5 + r() * 2, 8, 20 + r() * 12, i % 2 ? hot : warm, 0.5, r() * 0.4); }
        if (!real) for (let i = 0; i < 80; i++) { const a = r() * 6.283, s = 6 + r() * 20; soot.add([I[0], I[1], I[2] + 4], [Math.cos(a) * s, Math.sin(a) * s + 8, 8 + r() * 25], 5 + r() * 3, 10, 34, 0x141414, 0.7, 0.6 + r()); }
      }
      live = true; since += dt;
      const open = f >= 0.5; if (!open) since = 99;
      guts.visible = smokeCol.visible = flames.visible = open;
      if (open) { smokeCol.material.uniforms.t.value = flames.material.uniforms.t.value = t; smokeCol.material.uniforms.k.value = Math.min(0.9, 0.2 + since * 0.3); }
      core.visible = open && !real && since < 2.5; if (core.visible) { core.scale.setScalar(40 + since * 50); core.material.opacity = Math.max(0, 1 - since / 2.5); }
      fireLight?.set(open ? (0.5 + 0.1 * Math.sin(t * 13) + 0.08 * Math.sin(t * 7.3)) + Math.max(0, 3 - since * 1.5) : 0);
      blast.update(dt); soot.update(dt);
    },
    dispose() { off.dispose(); fac.dispose(); S.dispose(); blast.dispose(); soot.dispose(); },
  };
  return api;
}
