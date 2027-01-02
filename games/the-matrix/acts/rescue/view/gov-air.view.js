import { THREE, mapsFor, surface, extras, load, take, group, rng, Puffs, Decals, cable, glow, light, bareFx, mergeGeometries, sprite, disposeTree, beams } from './kit.js';
import { dress } from './dress.js';
import { makeCity, daylight, towers, glazing, TOWER } from './city.js';
import { buildOffice } from './office.js';
import { crashFacade } from './facade.js';
import { AIR, OFFICE as O } from '../layout.js';
import { AIR_ENV, GUN_LOOK, GUN_DONE } from '../looks.js';
import { pairDriver } from './pairs.js';
import { officePlace } from '../rigs.js';
import { AIR_PATHS } from '../city.js';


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
  const maps = await mapsFor(R, 'clad');
  const city = makeCity(R, { tower: 'hole', env: AIR_ENV, near: { key: 'air', paths: AIR_PATHS, maps, quiet: [0, 1.5, -4, 45] }, casters: [[G.x - G.w / 2, G.z - G.d, G.x + G.w / 2, G.z, G.top], [L.x0, L.z0, PL.x1, L.z1, L.y]] }); root.add(city);
  const S = daylight(R, root, city, { key: 'air', at: [0, 0, -10], ext: 22 });
  const [M, off] = await Promise.all([load(R, 'air'), buildOffice(ctx, { outside: true, env: S.on ? R.scene.environment : null })]);

  // ---- towers that belong to this set
  const FH = 44, fy0 = I[1] - FH / 2, fy1 = I[1] + FH / 2, st = AIR.street;
  root.add(towers(city, (A, K) => {
    // street life in the gap below the drop: a low annex, trees, traffic
    A.style('brick', 0.33, 16); A.box(-2, st, -470, 22, 16, 40); A.style('stone', 0.7, 12); A.box(0, st, -430, 18, 11, 22);
    A.solid(0x5c605c); A.box(-2, st + 16, -470, 8, 3, 8); A.box(2, st + 11, -432, 5, 2.5, 5);
    const rr = rng(12);
    for (let i = 0; i < 26; i++) { const x = -10 + rr() * 30, z = -500 + rr() * 150; if (x < 12 && z < -416 && z > -492) continue; if (x > L.x0 - 9 && z > L.z0 - 8) continue; const s = 2.5 + rr() * 2.5; A.solid(rr() < 0.5 ? 0x3c5a30 : 0x4c6a38); A.prism(K.ngon(x, z, s, 7), st + 2, st + 3 + s * 1.6); A.prism(K.ngon(x, z, s * 0.6, 7), st + 3 + s * 1.6, st + 4 + s * 2); }
    for (let i = 0; i < 40; i++) { const along = i < 24, x = along ? -10 + rr() * 80 : 16 + (i % 2) * 5, z = along ? -404 - (i % 3) * 6 : -420 - rr() * 90; A.solid(rr.pick([0x8a2a20, 0xc8c8c0, 0x202428, 0xc8a030, 0x40586a])); const big = rr() < 0.15; A.box(x, st, z, along ? (big ? 10 : 4.4) : 2, big ? 3 : 1.4, along ? 2 : (big ? 10 : 4.4)); }
    // landing building
    const bw = PL.x1 - L.x0, bx = (L.x0 + PL.x1) / 2, bd = L.z1 - L.z0;
    A.clad = 1; A.style('sand', 0.21, 1e4); A.box(bx, st, CZ, bw, L.y - 0.05 - st - 29, bd);
    A.box(bx, L.y - 29.05, CZ + 0.4, bw - 0.02, 29, bd - 0.8, { v0: st, cap: false });
    A.style('sand', 0.5, 40); A.box(bx, st, CZ, bw + 14, 30, bd + 12);
    // cornice under the modelled floors and piers down the flanks
    A.trim(0xb8b0a0); A.box(bx, L.y - 30, CZ, bw + 0.8, 0.9, bd + 0.8, { under: true, nocast: true });
    if (q.detail > 0) for (let z = L.z0; z <= L.z1 + 0.1; z += bd / 8) A.prism(K.chamfer(L.x0 - 0.15, z, 0.5, 0.7, 0.1), st + 30, L.y - 0.6, { nocast: true });
    A.clad = 3;
    // glass tower around the breach
    const gz = G.z - G.d / 2;
    A.solid(0x9aa8a4); A.box(G.x, G.top - 0.5, gz, G.w + 0.6, 1.5, G.d + 0.6); A.box(G.x, G.top, gz, G.w - 8, 6, G.d - 8); A.box(G.x, G.top + 6, gz, G.w - 20, 5, G.d - 18); A.box(G.x + 6, G.top + 11, gz, 0.8, 24, 0.8);
    A.box(G.x, st, gz, G.w + 8, 10, G.d + 8);
    // crown and plant on the government tower
    A.clad = 3; A.solid(0x4a5054); A.box(0, TOWER.top, 16, 30, 5, 22); A.box(0, TOWER.top + 5, 18, 16, 4, 12); A.box(8, TOWER.top + 9, 20, 0.7, 22, 0.7);
    A.solid(0x5a6064); A.box(0, TOWER.top - 1, 13.9, 45.6, 1.6, 41.8);
    // mechanical floors
    for (const y of [-40, -95]) A.box(0, y, 13.9, 45.4, 4, 41.6, { under: true });
  }));

  // The tower casts no shadows of its own, so a shadow-only shell just behind its skin keeps the sun out of the office.
  if (q.shadows) {
    const gs = [], bx = (x0, y0, z0, x1, y1, z1) => gs.push(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2));
    const zf = city.userData.lit ? TOWER.z0 + 0.3 : -7.6;
    bx(-22, O.cove + 0.05, zf, 22, 12, 20); bx(-22, -12, zf, 22, -0.05, 20);
    if (zf > -7.6) { bx(-O.bay.fx, O.bay.top + 0.1, -7.45, O.bay.fx, 12, zf); bx(-O.bay.fx, -12, -7.45, O.bay.fx, -0.05, zf); } bx(-22, 0, -6.2, O.x0 - 0.1, O.cove, 20); bx(O.corr.x1 + 0.1, 0, -6.2, 22, O.cove, 20);
    bx(O.bay.x, 0, -6.2, O.corr.x0, O.cove, -6); bx(O.x0, 0, -6.2, -O.bay.x, O.cove, -6); bx(O.x0, 0, O.z1 + 0.1, O.x1, O.cove, 20);
    const m = new THREE.Mesh(mergeGeometries(gs), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); m.castShadow = true; m.userData.noAO = true; m.userData.noGI = true; root.add(m);
  }
  // relief around the bay: moulded floor bands, stacked bays and mullion caps that catch the light up close
  {
    const b = O.bay, fp = [[-b.x, TOWER.z0 + 0.2], [-b.fx, b.z], [b.fx, b.z], [b.x, TOWER.z0 + 0.2]];
    root.add(towers(city, (A, K) => {
      A.clad = 3; A.trim(0x3c4246);
      const mould = [[0, -0.25], [0.42, -0.25], [0.5, -0.17], [0.5, 0.17], [0.42, 0.25], [0, 0.3]];
      for (let f = -6; f <= 4; f++) {
        const y = f * 3.8 - 0.6, z = TOWER.z0 - 0.05;
        if (f === 0 || f === 1) { A.mould([8, z], [TOWER.x1, z], y, mould); A.mould([TOWER.x0, z], [-5.5, z], y, mould); }
        else A.mould([TOWER.x0, z], [TOWER.x1, z], y, mould);
      }
      for (const [y0, y1] of [[st + 14, -1.2], [b.top + 1, TOWER.top - 1]]) {
        A.style('gov', 0.4, 1e4); A.prism(fp, y0, y1, { v0: 0 });
        A.trim(0x30363a);
        for (let i = 0; i <= b.panes; i++) A.prism(K.chamfer(-b.fx + i * 2 * b.fx / b.panes, b.z - 0.05, 0.12, 0.16, 0.03), y0, y1, { nocast: true });
      }
      A.solid(0x262b2e); const lip = fp.map(([x, z]) => [x * 1.03, z - 0.12]);
      for (let y = -1.2 - 3.8; y > -60; y -= 3.8) A.prism(lip, y, y + 0.9, { under: true });
      for (let y = b.top + 1 + 3.8; y < TOWER.top - 2; y += 3.8) A.prism(lip, y - 0.9, y, { under: true });
    }));
  }

  // ---- landing roof
  const deck = group(M.parts.static, M.parts.floor, M.parts.face); deck.position.set(CX, L.y, CZ); root.add(deck);
  // glazing behind the modelled spandrels below the north edge (art/air.py)
  { const base = L.y - 0.5 - 8 * 3.6; root.add(glazing(city, [L.x0, L.z0 + 0.05], [PL.x1, L.z0 + 0.05], base, L.y - 0.5, [0x8c9492, 0x1e3438, (PL.x1 - L.x0) / 12, 3.6, 0.98, 0.74, 0.8, 2], 0.43, base + 0.49)); }
  deck.add(await dress(R, 'gov-air', ctx.g.setDef, { offset: [CX, L.y, CZ] }));
  const rays = beams(R, 'gov-air');
  const props = { ...off.props }, crowd = extras(V, { keep: ['smith', 'brown', 'jones', 'morpheus', 'trinity', 'neo'] });
  if (q.detail < 2) {
    // The office sits in the tower's shade, so its contents need not cast sun shadows.
    for (const o of [off.group, ...Object.values(off.props)]) o.traverse(c => { c.castShadow = false; });
    deck.traverse(c => { if (c.isMesh && !/concrete|grime|galv/.test(c.material.name)) c.castShadow = false; });
  }
  const hinge = group(take(M, 'plantleaf')); hinge.position.x = -0.7; hinge.position.z = -0.15; props.plantdoor = group(hinge);
  props.harness = take(M, 'straps');
  const crack = await Decals.make(R, 4, { emissive: 0x404848 }); root.add(crack.mesh);
  crack.add(11, [AIR.edgeX, L.y - 9.4, L.z0 + 0.03], [0, 0, -1], 2.4); crack.add(11, [AIR.edgeX + 0.3, L.y - 9.2, L.z0 + 0.02], [0, 0, -1], 1.8, 2);

  // ---- the glass tower
  const fac = crashFacade(city.userData.U, G.w, FH, q.detail, { below: fy0 - st, above: G.top - fy1, depth: G.d }, maps); fac.group.position.fromArray(I); root.add(fac.group);
  const guts = take(M, 'guts'); guts.position.set(I[0], I[1], I[2] - 1.5); guts.visible = false; root.add(guts);
  // Charred slabs read as silhouettes against the fire.
  const char = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.018, 0.012, 0.01) }); guts.traverse(c => { if (c.isMesh) c.material = char; });
  const P = Math.max(0.35, q.particles);
  const smokeCol = plume(Math.round(90 * P), { rise: [34, 100, 14], spread: 14, size: [10, 42], c0: [0.3, 0.12, 0.04], c1: [0.06, 0.06, 0.06], life: 16 });
  smokeCol.position.set(I[0], I[1] + 3, I[2] + 3);
  const flames = plume(Math.round(50 * P), { rise: [2, 12, 6], spread: 12, size: [6, 3], c0: [1.5, 0.55, 0.1], c1: [0.5, 0.1, 0.02], life: 1.4, add: true, seed: 5 });
  flames.position.set(I[0], I[1] - 5, I[2] - 3);
  smokeCol.visible = flames.visible = false; root.add(smokeCol, flames);
  const blast = new Puffs(140, { add: true, drag: 1.4, grav: -3, gain: 1.6 }), soot = new Puffs(100, { drag: 1.2, grav: -3, gain: 2 });
  root.add(blast.mesh, soot.mesh);
  const core = glow(0xff8030, 60, 0.8); core.position.set(I[0], I[1], I[2] + 8); core.visible = false; root.add(core);
  const fireLight = q.lights > 3 ? light(R, root, { pos: [I[0], I[1] + 6, I[2] + 14], color: 0xff8030, intensity: 500, range: 70 }) : null; fireLight?.set(0);
  const hot = new THREE.Color(1.8, 0.8, 0.2), warm = new THREE.Color(1.1, 0.3, 0.06);

  // ---- rope
  const ropeMat = await surface(R, 'rope', { color: 0x3a3a36, metalK: 0, roughK: 1.6 }); ropeMat.side = THREE.DoubleSide;
  const rope = cable(48, 0.022, 0x1c1c1a, 6, ropeMat, 0.2); rope.visible = false; root.add(rope);

  // The office lamps are boosted to compete with daylight, which would make gun smoke and dust glow.
  // Near the office, tell the effects how bright that room really reads.
  const room = { ambient: [0, 0, 0], ground: [0, 0, 0], sunColor: [0, 0, 0], lights: [], interior: true };
  let lit = false, litT = 0;
  const lightFx = (on, rdt) => {
    if (!V.fx?.setLighting || S.on) return;
    if (on && (!lit || (litT -= rdt) <= 0)) {
      litT = 0.25; const k = 0.14 / Math.max(0.2, R.exposure || 1);
      [0.95, 1, 1].forEach((c, i) => { room.ambient[i] = c * k; room.ground[i] = c * k * 0.5; room.sunColor[i] = c * k * 0.6; });
      V.fx.setLighting(room);
    } else if (!on && lit) V.fx.setLighting(null);
    lit = on;
  };

  let live = false, t = 0, since = 99, gunning = false;
  const pairs = pairDriver(V);
  const api = {
    cache: true, noPlaceholders: true, props,
    held: id => (id === 'harness' ? take(M, 'strapsheld') : null),
    resume() { S.apply(); live = false; gunning = false; lit = false; },
    onProp: off.onProp, onBreak: off.onBreak, onRestore: off.onRestore,
    onFx(name, o) {
      if (name === 'impact' || name === 'debris') off.impact(o);
      return false;
    },
    update(dt, rdt, g) {
      t += dt;
      const cam = R.camera.position, nearOffice = cam.z > -150;
      crowd(dt, g); pairs(dt, rdt, g);
      if (q.detail < 2) deck.visible = cam.z < -120;
      off.group.visible = nearOffice;
      lightFx(cam.z > -32 && Math.abs(cam.x) < 20 && Math.abs(cam.y) < 12, rdt ?? dt);
      off.place(officePlace(O, cam.x, cam.y, cam.z));
      if (off.group.visible) off.update(dt, rdt, g);
      const gun = g.ui.activity?.kind === 'minigun';
      // Both changes fall on a cut, so the exposure can jump with it.
      if (gun !== gunning && !S.on && R.setEnv) { gunning = gun; R.setEnv(gun ? GUN_LOOK : GUN_DONE, 0); }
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
      rays.set('after', open && cam.z < -300 ? Math.min(1, since / 4) : 0);
      if (open) { smokeCol.material.uniforms.t.value = flames.material.uniforms.t.value = t; smokeCol.material.uniforms.k.value = Math.min(0.9, 0.2 + since * 0.3); }
      core.visible = open && !real && since < 2.5; if (core.visible) { core.scale.setScalar(40 + since * 50); core.material.opacity = Math.max(0, 1 - since / 2.5); }
      fireLight?.set(open ? (0.5 + 0.1 * Math.sin(t * 13) + 0.08 * Math.sin(t * 7.3)) + Math.max(0, 3 - since * 1.5) : 0);
      blast.update(dt); soot.update(dt);
    },
    dispose() { off.dispose(); fac.dispose(); S.dispose(); blast.dispose(); soot.dispose(); disposeTree(root); },
  };
  return api;
}
