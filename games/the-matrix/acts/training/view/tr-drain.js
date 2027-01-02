import { stage, THREE, TX, pool, fxFallback } from './kit.js';
import { pipePath } from '../sets/own.js';
import { surface, FILM } from './pbr.js';

export async function build(ctx) {
  // Sludge on the walls: heavy runs with wet hollows, deep enough to read across the sump.
  const S = await stage(ctx, 'tr-drain', { rt: { gunk: S => surface('gunk', { color: 0x2e2c22, rough: 0.36, tile: [2.5, 4], pom: 0.08, cut: false, fine: true, detail: S.tier, finish: { weather: 0.4, sss: 0.2, thin: 0 }, through: 0x90b080 }) } });
  S.ambient({ sky: 0x4a8898, ground: 0x101818, hemi: 1.0, env: 0.4, bg: 0x040c10, fog: [0x081a22, 0.028] });
  // Lamps that travel with the camera or with Neo stay out of the light estimate effects use.
  const follow = S.light([0, 60, 0], 0x60a0d0, 30, 25, { fxShare: 0 });
  const top = S.light([0, 15, 200], 0xcfe6ff, 140, 50, { target: [0, 0, 200], angle: 0.6, volumetric: 0.1 });
  const deep = S.light([0, -2, 200], 0x90c8e8, 14, 10, { only: 'chars', priority: 3, fxShare: 0 });
  const side = S.light([6, 6, 204], 0x5088a8, 40, 30);
  // Rim from the hatch that edges Neo's silhouette on the way up.
  const rim = S.light([0, 14, 199], 0xb8dcff, 30, 8, { only: 'chars', priority: 4, volumetric: 0, fxShare: 0 });
  const water = pool(S, { kind: 'water', pos: [0, 0, 200], w: 36, d: 36, seg: 48, color: 0x0c2028, glow: 0x02080c, opacity: 0.88, amp: 0.06, freq: 1.7, fxo: { opacity: 0.85, foam: 0.25, glow: [0.004, 0.02, 0.028], flow: [0.2, 0, 0.6], wave: { amp: 0.12, speed: 3, len: 1.2, decay: 1.5, width: 1.5 } } });
  let rip = 0;
  // Torrent down the pipe floor: churning water with streaks of foam, lit by the lamps that ride along.
  const tu = { tT: { value: 0 }, tTex: { value: TX.noise4() }, tGain: { value: S.fb ? 0.8 : 0.4 } };
  const tm = S.keep(surface('ripple', { ...FILM.params, name: 'torrent', color: 0x1c3a44, rough: 0.12, tile: 1, ao: 0, detail: S.q.detail ?? 2, side: THREE.DoubleSide, hook: {
    key: 'torrent', uniforms: tu, pars: FILM.pars + 'uniform float tT, tGain; uniform sampler2D tTex; vec3 tGlow; vec3 tN;\n',
    surf: `{ vec2 q=pbU*vec2(1.3,.22);
      float a=texture2D(tTex,q-vec2(0.,tT*.7)).r, b=texture2D(tTex,q*vec2(2.3,1.6)+vec2(.3,-tT*1.2)+a*.2).g, c=texture2D(tTex,vec2(pbU.x*4.,pbU.y*.2-tT*1.1)).b;
      float e=abs(pbU.x-.5)*2.; float foam=smoothstep(.55,1.05,a*.5+b*.5+c*.45+e*.3);
      float lamp=.55+.45*sin(pbU.y*1.05);
      tGlow=mix(vec3(.02,.07,.1)*(.6+b),vec3(.6,.78,.9),foam*foam)*(lamp*.6+.5)*tGain;
      tN=vec3((texture2D(normalMap,pbU*vec2(1.5,.6)-vec2(0.,tT*1.6)).xy*2.-1.)*1.5,1.);
      roughnessFactor=mix(roughnessFactor,.7,foam*foam);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.6,.7,.75),foam*foam*.6);
      pbCover=smoothstep(1.,.7,e+(a-.5)*.3)*(.6+.4*foam)*(1.-smoothstep(25.,60.,length(vViewPosition)));
      pbSpec=pbCover; }`,
    normal: 'normal=normalize(tbn*normalize(tN));', emit: 'totalEmissiveRadiance+=tGlow*pbCover;', post: FILM.post, fog: FILM.fog } }));
  tm.userData.atmosphere = false;
  const pos = [], uv = [], idx = [], NS = 110, NW = 8;
  for (let i = 0; i <= NS; i++) {
    const u = -0.05 + 1.1 * i / NS, p = pipePath(u), q = pipePath(u + 0.005), f = new THREE.Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]).normalize(), r = new THREE.Vector3().crossVectors(f, new THREE.Vector3(0, 1, 0)).normalize(), up = new THREE.Vector3().crossVectors(r, f);
    for (let j = 0; j <= NW; j++) {
      const a = (j / NW - 0.5) * 2.0, x = Math.sin(a) * 3.1, y = -2.1 - Math.cos(a) * 0.5 + Math.sin(i * 1.7 + j) * 0.06;
      pos.push(p[0] + r.x * x + up.x * y, p[1] + r.y * x + up.y * y, p[2] + r.z * x + up.z * y); uv.push(j / NW, i * 1.0);
      if (i < NS && j < NW) { const k = i * (NW + 1) + j; idx.push(k, k + 1, k + NW + 1, k + 1, k + NW + 2, k + NW + 1); }
    }
  }
  const fg = S.keep(new THREE.BufferGeometry()); fg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); fg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); fg.setIndex(idx); fg.computeVertexNormals();
  const torrent = new THREE.Mesh(fg, tm); torrent.renderOrder = 2; torrent.userData.noGI = true; S.root.add(torrent);
  // Lamps that hop along the bore ahead of the camera, matching the fixtures on the ribs.
  const lamps = [0, 1, 2, 3].map(i => S.light([0, 60, 0], i === 3 ? 0xff5040 : 0x80c8ff, 14, 22, { bounce: 0, priority: 3, volumetric: 0.6, fxShare: 0 }));
  const key = S.light([0, 60, 0], 0xb8dcff, 10, 14, { bounce: 0, priority: 4, volumetric: 0.2, fxShare: 0 });
  const body = S.light([0, 60, 0], 0xc8e4ff, 60, 10, { bounce: 0, priority: 5, only: 'chars', volumetric: 0, fxShare: 0 });
  const fm = S.keep(new THREE.MeshBasicMaterial({ map: TX.cloudTex(), color: 0x88b8d0, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false }));
  const fall = new THREE.PlaneGeometry(4, 10, 4, 10), fp = fall.attributes.position;
  for (let i = 0; i < fp.count; i++) { const v = 0.5 - fp.getY(i) / 10; fp.setXYZ(i, fp.getX(i) * (1 + v * 0.5), 7 - v * v * 7.5 - v, 186.5 + Math.sqrt(v) * 5); }
  const fallM = new THREE.Mesh(S.keep(fall), fm); S.root.add(fallM); fallM.visible = fxFallback(S.V);

  S.relight({ fill: { key: 0.1, rim: 1.6, color: '#c8e4ff', rimColor: '#90d0ff' }, exposure: -0.8, vol: { density: 0.004 } }, c => c.lift);
  const belly = S.node('belly'), beams = [];
  for (const [x, z] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) { beams.push(S.shaft([x, 16.4, 200 + z], [x * 0.7, 0, 200 + z * 0.7], 0.6, 3, 0xbcd8ff, 0.035)); beams.push(S.sprite([x, 16.3, 200 + z], 0xcfe6ff, 2.5, 0.5)); }
  beams.push(S.shaft([0, 17, 200], [0, 0, 200], 3.6, 5, 0xd0e8ff, 0.03));
  // Faint light leaking from the outflow before the ship arrives.
  const seep = S.beam([0, 9.5, 186.5], [0, 0, 196], { r0: 2.4, radius: 4.5, color: 0x5088a8, intensity: 0.12, raw: true, fixed: true });
  const claw = new THREE.Group(), head = S.node('claw'), fin = S.node('finger'); head.removeFromParent(); fin.removeFromParent(); claw.add(head);
  const fingers = [0, 1, 2, 3].map(i => { const p = new THREE.Group(); p.rotation.y = i * Math.PI / 2 + 0.78; const f = fin.clone(true); f.position.set(0.3, 0.7, 0); p.add(f); claw.add(p); return f; });
  const line = new THREE.Mesh(S.keep(new THREE.CylinderGeometry(0.05, 0.05, 40, 6).translate(0, 21.6, 0)), S.keep(new THREE.MeshStandardMaterial({ name: 'cable_steel', color: 0x555a5c, metalness: 1, roughness: 0.4 }))); claw.add(line);
  S.root.add(claw); S.props.claw = claw;
  const junk = S.node('junk'); junk.removeFromParent();
  const junks = Array.from({ length: 8 }, () => { const j = junk.clone(true); j.visible = false; j.scale.setScalar(1.3); S.root.add(j); return j; });
  const under = new THREE.Mesh(S.keep(new THREE.SphereGeometry(1, 12, 8)), S.keep(new THREE.MeshBasicMaterial({ color: 0x0a3a50, transparent: true, opacity: 0.3, side: THREE.BackSide, depthTest: false, depthWrite: false })));
  under.renderOrder = 999; under.frustumCulled = false; S.root.add(under);
  const bub = S.motes([0, -3, 200], [8, 6, 8], 300, 0xa0d0ff, 0.03, 0.7);
  S.haze([[0, 3, 195, 20], [5, 6, 205, 18]], 0x406070, 0.15);
  S.on((dt, rdt, g, c) => {
    tu.tT.value += dt; rip -= dt; if (rip <= 0) { rip = 0.4; water.ripple([(Math.random() - .5) * 4, 0, 191 + Math.random() * 2], 1); }
    const cam = S.R.camera.position, inPipe = cam.z < 160;
    const lift = !!c.lift; follow?.set(inPipe || lift ? 0 : 1); side?.set(lift ? 0.15 : 1); if (!inPipe) follow?.move(cam.x, cam.y + 1.5, cam.z + 4);
    torrent.visible = inPipe; key?.set(inPipe ? 1 : 0);
    const rib0 = Math.floor(((cam.z - 1) / 130 + 0.05) / 1.1 * 20);
    lamps.forEach((l, i) => { if (!l) return; l.set(inPipe ? 1 : 0); if (!inPipe) return; const n = rib0 + i, p = pipePath(-0.05 + n * 0.055); l.move(p[0] + (n % 2 ? 1.6 : -1.6), p[1] + 1.8, p[2]); });
    if (inPipe) key?.move(cam.x + 1.0, cam.y + 0.8, cam.z + 2.5);
    body?.set(inPipe ? 1 : 0); if (inPipe && g.player) body?.move(g.player.pos[0] + 1.2, g.player.pos[1] + 3, g.player.pos[2] - 1.2);
    const on = !!c.lights; belly.visible = on; seep?.set(inPipe || lift ? 0 : on ? 0.4 : 1); for (const b of beams) b.visible = on; top?.set(on ? (lift ? 0.15 : 1) : 0); S.glow('search', lift ? 0.15 : 1); S.glow('hatch', lift ? 0.6 : 1);
    rim?.set(lift ? 1 : 0); if (lift && g.player) rim.move(g.player.pos[0] - 0.6, g.player.pos[1] + 3.5, g.player.pos[2] - 0.8);
    claw.scale.setScalar(lift ? 0.6 : 1);
    const p = g.props.get('claw'); for (const f of fingers) f.rotation.z = (p?.state || 0) * 0.6 - 0.15;
    junks.forEach((j, i) => { const q = c.debris?.[i]; j.visible = !!q; if (q) { j.position.fromArray(q.pos); j.position.y += Math.sin(S.t * 3 + i) * 0.08; j.rotation.set(i, i * 2 + S.t * 0.7, 0); } });
    under.visible = !inPipe && (!!c.under || cam.y < 0); under.position.copy(cam); if (bub) bub.visible = under.visible;
    deep?.set(under.visible ? 1 : 0); if (under.visible) deep?.move(cam.x, Math.min(-0.3, cam.y + 1), cam.z);
  });
  return S.done();
}
