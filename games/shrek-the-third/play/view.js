// Gameplay presentation: attack telegraphs, sight cones, course gates and ground markers.
import * as THREE from '../vendor/three.module.min.js';
import { DRAW, drawFight, wantsFight } from './draw.js';

const VERT = 'varying vec2 vUv; varying vec2 vP; void main(){ vUv=uv; vP=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }';
// shape 0 disc, 1 sector, 2 strip. vP in unit space.
const FRAG = `uniform vec3 col; uniform float u; uniform float shape; uniform float arc; uniform float alpha; uniform float time; varying vec2 vP;
void main(){ float d; float edge;
  if(shape<1.5){ d=length(vP); if(d>1.) discard; float a=abs(atan(vP.x,vP.y)); if(shape>.5&&a>arc) discard; edge=smoothstep(.9,.97,d); if(shape>.5) edge=max(edge,smoothstep(arc-.06,arc-.01,a)); }
  else { d=vP.y; edge=max(smoothstep(.82,.95,abs(vP.x)),smoothstep(.96,1.,vP.y)); }
  float fill=step(d,u); float front=smoothstep(.06,0.,abs(d-u));
  float stripes=.5+.5*sin((d*14.-time*6.));
  float a=(.10+.06*stripes)+fill*.2+edge*.55+front*.3;
  gl_FragColor=vec4(col,clamp(a,0.,.85)*alpha); }`;

export async function createPlayView(V) {
  const root = new THREE.Group(); root.name = 'play'; V.scene.add(root);
  const quad = new THREE.PlaneGeometry(2, 2), strip = new THREE.PlaneGeometry(2, 1).translate(0, 0.5, 0);
  const pool = []; let used = 0, time = 0;
  function decal(shape, pos, yaw, sx, sz, col, u, arc = 3.2, alpha = 1) {
    let m = pool[used];
    if (!m) { m = new THREE.Mesh(quad, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: { col: { value: new THREE.Color() }, u: { value: 0 }, shape: { value: 0 }, arc: { value: 3 }, alpha: { value: 1 }, time: { value: 0 } } })); m.renderOrder = 5; m.frustumCulled = false; root.add(m); pool.push(m); }
    used++; m.visible = true; m.geometry = shape === 2 ? strip : quad;
    // Plane +Y maps to world forward.
    m.rotation.set(-Math.PI / 2, 0, 0); m.rotateOnWorldAxis(UP, yaw + Math.PI);
    m.position.set(pos[0], pos[1] + 0.06, pos[2]); m.scale.set(sx, sz, 1);
    const U = m.material.uniforms; U.col.value.set(col); U.u.value = u; U.shape.value = shape; U.arc.value = arc; U.alpha.value = alpha; U.time.value = time;
    return m;
  }
  const UP = new THREE.Vector3(0, 1, 0);

  // course furniture
  let owner = null, props = [];
  const ringGeo = new THREE.TorusGeometry(1.7, 0.14, 10, 40), postGeo = new THREE.CylinderGeometry(0.09, 0.12, 3.4, 8), flagGeo = new THREE.ConeGeometry(0.4, 1.1, 3);
  const gold = new THREE.MeshStandardMaterial({ color: 0xf2b632, emissive: 0xa86a10, emissiveIntensity: 0.8, metalness: 0.8, roughness: 0.3 });
  const next = new THREE.MeshStandardMaterial({ color: 0xfff0a0, emissive: 0xffb020, emissiveIntensity: 1.8, metalness: 0.6, roughness: 0.3 });
  const wood = new THREE.MeshStandardMaterial({ color: 0x7a5534, roughness: 0.8 }), cloth = new THREE.MeshStandardMaterial({ color: 0xc0302a, roughness: 0.7, side: THREE.DoubleSide });
  const orbGeo = new THREE.IcosahedronGeometry(0.35, 1), orbMat = { fire: new THREE.MeshBasicMaterial({ color: 0xff7a20 }), magic: new THREE.MeshBasicMaterial({ color: 0xc080ff }), rock: new THREE.MeshStandardMaterial({ color: 0x77706a, roughness: 0.9 }) };
  const orbs = [];
  const kit = (k, o) => { try { return V.world.prop(k, o); } catch { return new THREE.Group(); } };
  function gate(s, m) {
    const G = new THREE.Group();
    if (s.gate !== 'ring') { const o = kit(s.gate, { pickup: true }); o.scale.multiplyScalar(2.5); o.position.y = s.course === 'fly' ? 0.8 : 1.4; G.add(o); G.userData.spin = o; return G; }
    if (s.course === 'fly') { const r = new THREE.Mesh(ringGeo, gold); r.scale.setScalar(1.6); r.position.y = 0.8; G.add(r); G.userData.ring = r; return G; }
    for (const x of [-2.1, 2.1]) { const p = new THREE.Mesh(postGeo, wood); p.position.set(x, 1.7, 0); p.castShadow = true; const f = new THREE.Mesh(flagGeo, cloth); f.rotation.z = x > 0 ? Math.PI / 2 : -Math.PI / 2; f.scale.z = 0.15; f.position.set(x * 0.74, 3, 0); G.add(p, f); }
    const r = new THREE.Mesh(ringGeo, gold); r.scale.setScalar(0.45); r.position.y = 1.6; G.add(r); G.userData.ring = r; G.userData.spin = r; return G;
  }
  function build(s) {
    for (const m of s.marks) {
      let o;
      if (m.coin) { o = kit('coin', { pickup: true }); o.position.fromArray(m.pos); o.position.y += s.course === 'fly' ? 0.8 : 1; }
      else if (m.bad) { const k = m.kind || (m.low ? s.lowKind : s.obstacle); o = new THREE.Group(); const inner = kit(k); const sz = V.world.sizes?.[k] || [1, 1, 1]; const sc = m.low ? 1.3 : Math.min(2.5, Math.max(0.6, 2.2 / Math.max(sz[0], sz[1]))); inner.scale.multiplyScalar(sc); if (s.course === 'fly') inner.position.y = -sz[1] * sc / 2 + 0.8; o.add(inner); o.position.fromArray(m.pos); o.rotation.y = m.yaw; }
      else { o = gate(s, m); o.position.fromArray(m.pos); o.rotation.y = m.yaw; }
      root.add(o); props.push({ m, o, k: 1 });
    }
  }
  function clearProps() { for (const p of props) p.o.removeFromParent(); props = []; owner = null; }
  const clear = () => { clearProps(); for (const m of pool) m.visible = false; for (const o of orbs) o.visible = false; };

  return {
    draw: DRAW, overlay: g => (wantsFight(g) ? drawFight : null),
    async preload() { try { await V.world.preload(['barrel', 'crate', 'log', 'haybale', 'balloons']); } catch { /* optional */ } },
    event() {}, clear,
    update(g, dt, rdt) {
      time += rdt; used = 0; const P = g.play; let no = 0;
      const orb = (kind, x, y, z, k = 1) => { let o = orbs[no]; if (!o) { o = orbs[no] = new THREE.Mesh(orbGeo, orbMat.rock); root.add(o); } no++; o.visible = true; o.material = orbMat[kind] || orbMat.magic; o.position.set(x, y, z); o.scale.setScalar(k); o.rotation.x += dt * 5; };
      if (P) {
        for (const f of P.fighters) {
          const t = f.f?.tele; if (!t || !f.alive) continue; const col = t.heavy ? 0xff3a20 : 0xffa020;
          if (t.shape === 'arc') decal(1, t.pos, t.yaw, t.r, t.r, col, t.u, t.arc);
          else if (t.shape === 'line' || t.shape === 'charge') decal(2, t.pos, t.yaw, (t.shape === 'charge' ? 1.6 : t.width) / 2 + 0.2, t.len + (t.shape === 'charge' ? 2 : 0), col, t.u);
          else if (t.shape === 'shot') decal(2, t.pos, t.yaw, 0.18, Math.min(t.len, 16), col, t.u, 3.2, 0.7);
          else decal(0, t.pos, 0, t.r, t.r, col, t.u);
        }
        for (const z of P.zones) if (z.kind === 'lob' && z.t > 0) { const u = z.t / z.dur; decal(0, z.pos, 0, z.r, z.r, 0xff3a20, u); orb(z.shot, z.from[0] + (z.pos[0] - z.from[0]) * u, z.from[1] + (z.pos[1] - z.from[1]) * u + 16 * u * (1 - u), z.from[2] + (z.pos[2] - z.from[2]) * u, z.shot === 'rock' ? 1.8 : 1.1); }
        if (P.enc?.zone) decal(0, P.enc.zone.at, 0, P.enc.zone.r, P.enc.zone.r, 0x60c0ff, 0, 3.2, 0.8);
        if (V.fx.shots) V.fx.shots(P.shots, g); else for (const s of P.shots) orb(s.kind, ...s.pos, 0.5);
      }
      const s = g.ui.activity;
      if ((s?.marks ? s : null) !== owner) { clearProps(); if (s?.marks) { owner = s; build(s); } }
      if (owner) {
        let first = true;
        for (const p of props) {
          const { m, o } = p, ahead = m.d - s.d;
          if (m.done && (m.took || m.coin)) { p.k -= dt * 5; if (p.k <= 0) { o.visible = false; continue; } o.scale.setScalar(m.bad ? p.k : 1 + (1 - p.k) * 0.6); if (!m.bad && p.k < 0.5) o.visible = false; }
          else o.visible = ahead < 160 && ahead > -20;
          if (!o.visible) continue;
          if (m.coin) o.rotation.y = time * 4 + m.d;
          if (o.userData.spin) o.userData.spin.rotation.y = time * 3;
          if (o.userData.ring && !m.done) { o.userData.ring.material = first ? next : gold; first = false; }
        }
      }
      if (s?.kind === 'sneak') { for (const w of s.guards) decal(1, w.a.pos, w.yaw, w.range, w.range, w.see > 0.5 ? 0xff4020 : 0xffe080, w.see > 0.5 ? s.alert : 0, w.fov / 2, 0.55); for (const [x, z, r] of s.hide) decal(0, [x, g.world.height(x, z, g.player.pos[1] + 2), z], 0, r, r, 0x60e080, 0, 3.2, 0.5); }
      if (s?.kind === 'catch') for (const d of s.drops) decal(0, d.ground, 0, 0.6, 0.6, d.bad ? 0xff3020 : 0x80e040, 1 - d.y / 8);
      if (s?.kind === 'juggle') for (const m of s.spots) if (m.v > 0.3) decal(0, g.where(m.at).pos, 0, 1.3, 1.3, m.v > 0.75 ? 0xff4020 : 0xffc040, m.v, 3.2, 0.7);
      for (let i = used; i < pool.length; i++) pool[i].visible = false;
      for (let i = no; i < orbs.length; i++) orbs[i].visible = false;
    },
  };
}
