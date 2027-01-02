import { mergeGeometries } from '../../../vendor/addons/utils/BufferGeometryUtils.js';
import { THREE, load, take, lights, view, door, halo, clamp, lerp, damp, feed, gain, canvasTex, rng, shaft, full, glowTex, pristine } from './kit.js';
import { makeBug } from './bug.js';
import { paperMaterial } from './surfaces.js';
import { dresser } from './garment.js';
import { navelDent } from './skin.js';
import { pointOf, torso, bend } from './rig.js';
import { PAGES } from '../sets/interrogation.js';

// Wall of identical monitors fed by a live camera in the corner of the room.
function monitorWall(ctx, [cx, cy, cz], camPos) {
  const { R, q } = ctx, geos = [];
  for (let i = -6; i <= 6; i++) for (let j = -4; j <= 4; j++) {
    const g = new THREE.PlaneGeometry(0.56, 0.43, 8, 6), p = g.attributes.position;
    for (let k = 0; k < p.count; k++) { const u = p.getX(k) / 0.28, v = p.getY(k) / 0.215; p.setZ(k, 0.03 * (1 - 0.5 * (u * u + v * v))); }
    g.translate(cx + i * 0.72, cy + j * 0.58, cz + 0.005); geos.push(g);
  }
  const F = feed(R, q.detail ? 512 : 256, q.detail ? 384 : 192, 52, 0.05, 20), { rt, cam } = F; cam.position.fromArray(camPos); cam.lookAt(0.1, 0.8, 0);
  const mat = new THREE.ShaderMaterial({ uniforms: { map: { value: rt.texture }, t: { value: 0 }, gain: { value: 1 } },
    vertexShader: 'varying vec2 v; varying float s; void main(){ v=uv; s=fract(sin(dot(floor(position.xy/vec2(.72,.58)+.5),vec2(12.9,78.2)))*437.5); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform sampler2D map; uniform float t, gain; varying vec2 v; varying float s;
      void main(){ vec2 c=v-.5; float r=dot(c,c); vec2 uv=.5+c*(1.+r*.25); vec3 col=texture2D(map,uv).rgb*gain; float l=dot(col,vec3(.3,.59,.11));
        // The room is evenly bright, so the feed stretches its contrast around middle grey.
        float k=clamp((l-.16)/.5,0.,1.2); k=k*k*(3.-2.*min(k,1.)); col=mix(vec3(1.),col/max(l,1e-3),.3)*vec3(.72,1.05,.82)*(.02+k*.95);
        float ln=v.y*150.; col*=1.-.16*(.5+.5*sin(ln*6.2832))*(1.-smoothstep(.25,.6,fwidth(ln))); col*=max(0.,1.-r*1.6); col*=.9+.1*s+.04*sin(t*20.+s*50.);
        col+=.05*smoothstep(.1,0.,abs(fract(v.y-t*.2+s)-.5));
        vec2 e=abs(c)*2.; float m=1.-smoothstep(.9,1.,pow(pow(e.x,6.)+pow(e.y,6.)+1e-6,1./6.)); gl_FragColor=vec4(min(col,vec3(3.))*m/gain,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const mesh = new THREE.Mesh(mergeGeometries(geos), mat);
  let acc = 1;
  return { mesh,
    update(rdt, t) {
      mat.uniforms.t.value = t; mat.uniforms.gain.value = 1 / gain(R); acc += rdt; if (acc < 1 / 15) return; acc = 0;
      F.draw([mesh]);
    },
    dispose() { rt.dispose(); mesh.geometry.dispose(); mat.dispose(); } };
}

// A surveillance photograph, drawn from simple shapes and then blurred and grained like a long-lens print.
function photo(kind, seed) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 176; const x = c.getContext('2d'), r = rng(seed);
  const g = (v, a = 1) => `rgba(${v},${v},${v},${a})`;
  const sky = x.createLinearGradient(0, 0, 0, 176); sky.addColorStop(0, g(kind === 0 ? 170 : 50)); sky.addColorStop(1, g(kind === 0 ? 90 : 18)); x.fillStyle = sky; x.fillRect(0, 0, 256, 176);
  if (kind === 0) { // street by day
    for (let i = 0; i < 6; i++) { const bx = i * 48 - 10, by = r() * 50; x.fillStyle = g(90 + r() * 60); x.fillRect(bx, by, 44, 130); x.fillStyle = g(50, 0.6); for (let j = 0; j < 6; j++) for (let k = 0; k < 3; k++) x.fillRect(bx + 6 + k * 13, by + 8 + j * 16, 8, 10); }
    x.fillStyle = g(120); x.fillRect(0, 130, 256, 46);
  } else if (kind === 1) { // lit window at night
    x.fillStyle = g(28); x.fillRect(0, 0, 256, 176); x.fillStyle = g(190); x.fillRect(70, 24, 116, 120); x.fillStyle = g(90); for (let j = 0; j < 12; j++) x.fillRect(70, 26 + j * 5, 116, 2);
  } else { // club lights
    for (let i = 0; i < 40; i++) { x.fillStyle = g(150 + r() * 100, 0.5); x.beginPath(); x.arc(r() * 256, r() * 90, 2 + r() * 7, 0, 7); x.fill(); }
    for (let i = 0; i < 9; i++) { const px = r() * 256; x.fillStyle = g(30 + r() * 30); x.beginPath(); x.arc(px, 100 + r() * 20, 12, 0, 7); x.fill(); x.fillRect(px - 18, 118, 36, 60); }
  }
  const man = (px, py, s, tone) => {
    x.fillStyle = g(tone); x.beginPath(); x.ellipse(px, py + 62 * s, 30 * s, 40 * s, 0, 0, 7); x.fill(); x.fillRect(px - 7 * s, py + 10 * s, 14 * s, 20 * s);
    x.fillStyle = g(kind === 1 ? 40 : 150); x.beginPath(); x.ellipse(px, py, 14 * s, 18 * s, 0, 0, 7); x.fill();
    x.fillStyle = g(22); x.beginPath(); x.ellipse(px, py - 8 * s, 15 * s, 12 * s, 0, Math.PI, 0); x.fill();
    if (kind !== 1) { x.fillStyle = g(40); x.fillRect(px - 8 * s, py - 2 * s, 5 * s, 3 * s); x.fillRect(px + 3 * s, py - 2 * s, 5 * s, 3 * s); x.fillRect(px - 5 * s, py + 9 * s, 10 * s, 2 * s); }
  };
  if (kind === 2) man(170, 84, 1.1, 12);
  man(kind === 2 ? 112 : 128, kind === 1 ? 78 : 70, kind === 1 ? 1.2 : 1.35, 35);
  if (kind === 1) { x.fillStyle = g(20); x.fillRect(126, 24, 5, 120); x.fillRect(70, 82, 116, 5); }
  const out = document.createElement('canvas'); out.width = 256; out.height = 176; const o = out.getContext('2d');
  o.drawImage(c, 0, 0); o.globalAlpha = 0.3; for (const [dx, dy] of [[3, 0], [-3, 0], [0, 3], [0, -3], [2, 2], [-2, -2]]) o.drawImage(c, dx, dy); o.globalAlpha = 1;
  for (let i = 0; i < 2500; i++) { o.fillStyle = g(r() < 0.5 ? 0 : 255, 0.08); o.fillRect(r() * 256, r() * 176, 2, 2); }
  const v = o.createRadialGradient(128, 88, 40, 128, 88, 170); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.6)'); o.fillStyle = v; o.fillRect(0, 0, 256, 176);
  o.globalCompositeOperation = 'multiply'; o.fillStyle = '#c8d8c8'; o.fillRect(0, 0, 256, 176); o.globalCompositeOperation = 'source-over';
  o.fillStyle = '#ffb060'; o.font = 'bold 13px monospace'; o.fillText(`02 1${seed} 9${kind}  0${seed}:4${kind}`, 110, 166);
  return out;
}
function drawPage(c, w, h, i = 0, side = 0) {
  const P = PAGES[i] || PAGES[0], r = rng(11 + i * 7 + side);
  c.fillStyle = '#b4b8aa'; c.fillRect(0, 0, w, h);
  c.fillStyle = '#22261f'; c.textBaseline = 'top'; c.textAlign = 'left';
  const rows = (x, y, n, ww) => { c.fillStyle = 'rgba(40,44,40,0.55)'; for (let k = 0; k < n; k++) c.fillRect(x, y + k * 15, ww * (0.55 + r() * 0.45), 5); c.fillStyle = '#22261f'; };
  const print = (px, py, pw, ph, kind, seed, rot) => { c.save(); c.translate(px + pw / 2, py + ph / 2); c.rotate(rot); c.shadowColor = 'rgba(0,0,0,0.4)'; c.shadowBlur = 8; c.fillStyle = '#f6f6f0'; c.fillRect(-pw / 2 - 8, -ph / 2 - 8, pw + 16, ph + 16); c.shadowBlur = 0; c.drawImage(photo(kind, seed), -pw / 2, -ph / 2, pw, ph); c.restore(); };
  if (!side) {
    c.font = 'bold 15px monospace'; c.fillText('FEDERAL RECORDS  //  FILE 3031-' + (i + 4), 40, 28); c.fillRect(40, 52, w - 80, 3);
    c.font = 'bold 27px monospace'; c.fillText(P.title, 40, 68, w - 80);
    c.strokeStyle = '#556'; c.lineWidth = 2; c.strokeRect(40, 112, w - 80, 190);
    c.font = '19px monospace'; P.lines.forEach((l, k) => { c.fillText(l, 54, 126 + k * 35, w - 110); c.fillRect(40, 156 + k * 35, w - 80, 1); });
    print(90, 350, 330, 227, i, 3 + i, -0.05 + i * 0.04);
    c.save(); c.translate(360, 330); c.rotate(-0.18); c.strokeStyle = c.fillStyle = 'rgba(170,30,30,0.8)'; c.lineWidth = 4; c.font = 'bold 30px monospace'; c.textAlign = 'center'; c.textBaseline = 'middle'; const sw = c.measureText(P.stamp).width + 24; c.strokeRect(-sw / 2, -24, sw, 48); c.fillText(P.stamp, 0, 2); c.restore();
  } else {
    c.font = 'bold 15px monospace'; c.fillText('CONTINUATION SHEET', 40, 28); c.fillRect(40, 52, w - 80, 2);
    rows(40, 74, 12, w - 80);
    c.fillStyle = '#111'; for (let k = 0; k < 4; k++) c.fillRect(60 + r() * 200, 86 + ((r() * 10) | 0) * 15, 60 + r() * 90, 11);
    print(60, 290, 220, 151, (i + 1) % 3, 5 + i, 0.06); print(230, 420, 220, 151, (i + 2) % 3, 7 + i, -0.08);
    c.strokeStyle = '#888'; c.lineWidth = 4; c.beginPath(); c.moveTo(120, 270); c.lineTo(120, 320); c.arc(128, 320, 8, Math.PI, 0, true); c.lineTo(136, 276); c.stroke();
  }
}
// A sheet of paper lying face up with its top toward -Z.
function sheet(R, w, d, side) {
  const t = canvasTex(512, 640, (c, W, H, i) => drawPage(c, W, H, i, side));
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), paperMaterial(R, t)); m.rotation.x = -Math.PI / 2; m.userData.tex = t; m.receiveShadow = true; return m;
}

export async function build(ctx) {
  const { root, def, V, R } = ctx, LY = def.layout;
  const M = await load(ctx, 'interrogation');
  const chair = take(M, 'chair'), bug = makeBug(M);
  const props = { chair_n: chair, chair_s: chair.clone(), door: door(M, 'door', 1.6), dossier: take(M, 'dossier'), bug, case: take(M, 'case') };
  pristine(props.dossier, props.case, bug);
  const lid = props.dossier.getObjectByName('dossier_lid');
  // Pages inside the binder, and one loose leaf that turns.
  const right = sheet(R, 0.24, 0.295, 0); right.position.set(0.005, 0.0815, 0); right.rotation.z = Math.PI; props.dossier.add(right);
  if (lid) { const left = sheet(R, 0.24, 0.295, 1); left.rotation.set(Math.PI / 2, 0, 0); left.position.set(0.15, -0.0015, 0); lid.add(left); props.dossier.userData.left = left; }
  const hinge = new THREE.Group(); hinge.position.set(-0.115, 0.084, 0); props.dossier.add(hinge);
  const lg = new THREE.PlaneGeometry(0.24, 0.295, 10, 1); lg.rotateX(-Math.PI / 2); lg.translate(0.12, 0, 0);
  const lp = lg.attributes.position; for (let i = 0; i < lp.count; i++) lp.setY(i, Math.sin(lp.getX(i) / 0.24 * Math.PI) * 0.03); lg.computeVertexNormals();
  const leaf = new THREE.Mesh(lg, paperMaterial(R, right.userData.tex, { side: THREE.DoubleSide })); hinge.add(leaf); hinge.visible = false;
  // Loose prints spread on the table for the player to pick from.
  const prints = PAGES.map((P, i) => { const s = sheet(R, 0.2, 0.25, 0); s.userData.tex.redraw(i); s.visible = false; root.add(s); return s; });

  const wall = monitorWall(ctx, LY.cctv, LY.cam); root.add(wall.mesh);
  const [cx, cy, cz] = LY.cctv;
  const bloom = halo(0x80c0a0, 14, 0.1, [cx, cy, cz + 0.5]); root.add(bloom);
  // One hard source over the table models the people. The walls get their own wash, so the box stays bright
  // without burning out faces.
  const L = lights(ctx, [
    { pos: [0, 2.9, 0], target: [0, 0, 0], color: 0xeaffea, intensity: 11, range: 7, angle: 0.95, penumbra: 0.3, shadow: true, radius: 0.12, beam: false, volumetric: 0.5, fxShare: 0.4, contact: true },
    { pos: [0, 2.8, 0.7], target: [0, 1.2, -0.9], color: 0xe8f8e8, intensity: 3.2, range: 5, angle: 0.45, penumbra: 0.5, only: 'chars', beam: false, radius: 0.1 },
    { pos: [0, 2.8, -0.7], target: [0, 1.2, 0.9], color: 0xe8f8e8, intensity: 3.2, range: 5, angle: 0.45, penumbra: 0.5, only: 'chars', beam: false, radius: 0.1 },
    { pos: [0, 0.95, 0], color: 0xd0e8d0, intensity: 0.35, range: 2.5, only: 'chars', specular: 0 },
    { pos: [1.2, 2.6, -4], color: 0xc8e0d0, intensity: 6, range: 4 },
    { pos: [0, 1.3, 0], color: 0xff3010, intensity: 0.06, range: 0.5, contact: false },
    { pos: [0, 2.3, 0], color: 0xdcf0d8, intensity: 5.5, range: 7, decay: 1.2, only: 'world', volumetric: 0, specular: 0.3, fxShare: 0, contact: false },
  ]);
  L[5].set(0);
  if (full(R)) shaft(ctx, { pos: [0, 2.92, 0], target: [0, 0, 0], size: [1.7, 1.2], color: 0xd8f0d8, intensity: 0.5, soft: 0.8 });
  // Ripples in the skin where the bug goes in.
  const dentTex = canvasTex(128, 128, (c, w) => { const g = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); g.addColorStop(0, 'rgba(30,8,6,0.95)'); g.addColorStop(0.18, 'rgba(70,20,14,0.8)'); g.addColorStop(0.4, 'rgba(120,40,30,0.35)'); g.addColorStop(0.55, 'rgba(120,50,40,0.2)'); g.addColorStop(0.7, 'rgba(90,30,20,0.2)'); g.addColorStop(1, 'rgba(90,30,20,0)'); c.fillStyle = g; c.fillRect(0, 0, w, w); });
  const decal = (map, color) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map, color, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); m.visible = false; m.renderOrder = 2; root.add(m); return m; };
  const dent = decal(dentTex, 0xffffff);
  const ringTex = canvasTex(128, 128, (c, w) => { const g = c.createRadialGradient(w / 2, w / 2, w * 0.25, w / 2, w / 2, w / 2); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,0.8)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, w, w); });
  const rings = [0, 1, 2].map(() => decal(ringTex, 0x5a2a20));
  const lump = decal(glowTex(), 0x6a3028);

  const a = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3(), f = new THREE.Vector3(), x = new THREE.Vector3(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1);
  let page = 0, dimK = 1, wound = null, wounded = null; const dress = dresser(V.cast);
  const lay = (o, p, lift) => { o.position.copy(p).addScaledVector(n, lift); o.quaternion.setFromUnitVectors(Z, n); o.visible = true; };
  return view(ctx, { props,
    sync(p, o) { if (p.id === 'dossier' && lid) lid.rotation.z = p.state * 3.05; },
    tick(dt, rdt, g, s, t) {
      bend(g, V, rdt);
      { const na = g.actor('neo'), nf = na?.costume === 'shirtless' ? V.figure(na) : null; dress.set(nf, 'open');
        if (nf !== wounded) { wound?.drop(); wounded = nf; wound = nf ? navelDent(nf) : null; } wound?.set(0); }
      if (R.camera.position.x > 15) { wall.update(rdt || 1, t); bloom.material.color.set(0x80c0a0).multiplyScalar(gain(R) * 0.4); }
      dimK = damp(dimK, s.dim ?? 1, 3, rdt || 1); L[0].set(dimK); L[1].set(dimK); L[2].set(dimK); L[6].set(lerp(1, dimK, 0.6));
      L[3].set(wounded ? 0 : 1);   // it would sit inside a body lying on the table
      if ((s.page || 0) !== page) { page = s.page || 0; right.userData.tex.redraw(page); props.dossier.userData.left?.userData.tex.redraw(page); }
      hinge.visible = s.flip > 0 && s.flip < 1; if (hinge.visible) hinge.rotation.z = s.flip * 3.0;
      prints.forEach((m, i) => { const p = s.prints?.[i]; m.visible = !!p; if (p) { m.position.set(p[0], p[1] + 0.003, p[2]); m.rotation.set(-Math.PI / 2, 0, p[3] || 0); } });
      dent.visible = lump.visible = false; for (const r of rings) r.visible = false;
      const p = g.props.get('bug'); L[5].set(0);
      if (!p?.visible) return;
      bug.userData.pose(t, p.state, s.burrow !== undefined ? 1 : s.frenzy ?? 0.3);
      L[5].set(p.state * 0.8);
      // Dangle by the tail from a real hand, or settle onto the real belly of whatever body the cast supplies.
      const hf = s.held && V.figure(s.held);
      if (hf?.bones?.handR) {
        hf.root.updateMatrixWorld(true); pointOf(hf, 'handR', a);
        const sw = Math.sin(t * 2.3) * 0.12;
        bug.rotation.set(1.5 + sw * 0.5, s.heldYaw ?? 0, sw, 'YXZ');
        bug.position.copy(a).add(b.set(sw * 0.05, -0.17, 0));
      }
      const fig = s.onBelly && V.figure('neo');
      if (fig?.bones?.spine) {
        fig.root.updateMatrixWorld(true); if (wound && wounded === fig) wound.at(a); else pointOf(fig, 'navel', a); const T = torso(fig), up = T.up; n.copy(T.out);
        const k = clamp(s.onBelly, 0, 1), u = s.burrow || 0, crawl = s.crawl ?? 1;
        // Crawl down from the ribs, then tip head first into the navel.
        f.copy(up).negate();
        const dive = clamp(u * 5, 0, 1), sink = clamp((u - 0.1) / 0.9, 0, 1);
        f.addScaledVector(n, -dive * 5).normalize(); x.crossVectors(n, f).normalize(); b.crossVectors(f, x);
        q.setFromRotationMatrix(m4.makeBasis(x, b, f));
        // It goes in along its own length, so the part still outside always meets the skin at the navel.
        b.copy(a).addScaledVector(up, 0.1 * (1 - crawl)).addScaledVector(n, 0.022 * (1 - dive)).addScaledVector(f, dive * 0.005 + sink * sink * 0.06 + sink * 0.08);
        bug.position.lerp(b, k); bug.quaternion.slerp(q, k);
        if (s.burrow !== undefined && wound && wounded === fig) {
          const under = clamp((sink - 0.3) / 0.7, 0, 1);
          wound.set(Math.max(0.01, dive * (1 - clamp((u - 0.85) * 4, 0, 0.6))), t, dive * (1 - under * 0.6), under * 0.12, Math.sin(under * Math.PI));
        } else if (s.burrow !== undefined) {
          lay(dent, a, 0.004); dent.scale.setScalar(0.03 + 0.05 * dive + 0.006 * Math.sin(t * 18)); dent.material.opacity = Math.min(1, dive * 1.5) * (1 - clamp((u - 0.85) * 4, 0, 0.6));
          rings.forEach((r, i) => { const ph = (t * 1.6 + i / 3) % 1; lay(r, a, 0.006); r.scale.setScalar(0.04 + ph * 0.16); r.material.opacity = (1 - ph) * 0.5 * dive; });
          if (sink > 0.3) { lay(lump, b.copy(a).addScaledVector(up, (sink - 0.3) * 0.16), 0.008); lump.scale.set(0.07, 0.07, 1); lump.material.opacity = 0.35 * Math.sin(clamp((sink - 0.3) / 0.7, 0, 1) * Math.PI); }
        }
      }
      L[5].move(bug.position.toArray());
    },
    dispose() { wall.dispose(); dress.drop(); wound?.drop(); } });
}
