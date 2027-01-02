import * as THREE from '../../../vendor/three.module.min.js';
import { setup, done, Geo, clamp } from '../art/stage.js';
import { shade } from '../art/mat.js';
import { standIn, motes, shaft } from '../art/dress.js';
import { pageTex, coverTex, SPREAD_COUNT } from '../art/storybook.js';

const PW = 3, PD = 4, TOP = 0.42, N = 14;

// Height of a resting page across its width: a soft rise out of the gutter.
const rest = u => TOP + 0.16 * Math.sin(Math.min(1, u * 1.6) * Math.PI * 0.5) * (1 - 0.5 * u);

function sheet(side) {
  const g = new THREE.PlaneGeometry(PW, PD, N, 1).rotateX(-Math.PI / 2);
  g.translate((side * PW) / 2, 0, 0);
  return g;
}

export async function build(ctx) {
  const S = await setup(ctx);
  const book = new THREE.Group(); S.props.book = book;
  const mats = [];
  const paper = t => { const m = shade(new THREE.MeshStandardMaterial({ map: t, roughness: 0.85 }), { lite: true }); mats.push(m); return m; };
  const mesh = (g, m, parent = book) => { const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.userData.own = true; o.frustumCulled = false; parent.add(o); return o; };

  // leather boards and page blocks
  const half = async side => {
    const G = new Geo();
    G.m('leather', '#6a3a2a', 0.5).box((side * (PW + 0.16)) / 2, 0, 0, PW + 0.16, 0.1, PD + 0.3);
    G.m('gold', '#d8b050');
    for (const z of [-1, 1]) G.box(side * (PW + 0.02), -0.01, z * (PD / 2 + 0.01), 0.32, 0.12, 0.32);
    G.m('paper', '#e0cca0').box((side * PW) / 2, 0.1, 0, PW - 0.02, TOP - 0.1, PD - 0.02);
    return G.build();
  };
  book.add(await half(1));
  const left = await half(-1); book.add(left);

  // front cover, hinged at the spine
  const hinge = new THREE.Group(); book.add(hinge);
  const C = new Geo(); C.m('leather', '#6a3a2a', 0.5).box((PW + 0.16) / 2, 0, 0, PW + 0.16, 0.1, PD + 0.3);
  hinge.add(await C.build());
  const cover = mesh(new THREE.PlaneGeometry(PW + 0.1, PD + 0.24).rotateX(-Math.PI / 2).translate((PW + 0.16) / 2, 0.105, 0), paper(coverTex()));
  cover.material.metalness = 0.25; cover.material.roughness = 0.5;

  const flat = (side, t) => { const g = sheet(side), P = g.attributes.position; for (let i = 0; i < P.count; i++) P.setY(i, rest(Math.abs(P.getX(i)) / PW)); g.computeVertexNormals(); return mesh(g, paper(t)); };
  const first = flat(-1, pageTex(0, 0)); flat(1, pageTex(SPREAD_COUNT - 1, 1));
  // fill under the curved pages
  const fillG = new THREE.Shape(); fillG.moveTo(0, TOP - 0.01); for (let i = 0; i <= N; i++) fillG.lineTo((i / N) * PW, rest(i / N) - 0.005); fillG.lineTo(PW, TOP - 0.01);
  const F = new Geo(); F.m('paper', '#e0cca0').add(new THREE.ExtrudeGeometry(fillG, { depth: PD - 0.02, bevelEnabled: false }).translate(0, 0, -PD / 2 + 0.01));
  const fr = await F.build(); book.add(fr); const fl = fr.clone(); fl.scale.x = -1; left.add(fl);

  // turning leaves: front shows the right page of spread j, back the left page of spread j+1
  const leaves = [];
  for (let j = 0; j < SPREAD_COUNT - 1; j++) {
    const a = sheet(1), b = sheet(1), uv = b.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
    const idx = b.index.array; for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]];
    b.setAttribute('position', a.attributes.position);
    leaves.push({ a, b, A: mesh(a, paper(pageTex(j, 1))), B: mesh(b, paper(pageTex(j + 1, 0))), t: -1 });
  }
  const bend = (L, j, t) => {
    if (L.t === t) return; L.t = t;
    const P = L.a.attributes.position, lift = 0.004 * (t < 0.5 ? SPREAD_COUNT - j : j + 1);
    let x = 0, y = 0; const pts = [[0, 0]];
    for (let i = 1; i <= N; i++) {
      const u = i / N, lag = Math.sin(t * Math.PI) * 0.9 * u * u, ang = clamp(t * Math.PI - lag * 0.6 + Math.sin(t * Math.PI) * 0.25, 0, Math.PI);
      x += (Math.cos(ang) * PW) / N; y += (Math.sin(ang) * PW) / N; pts.push([x, y]);
    }
    for (let i = 0; i < P.count; i++) { const k = i % (N + 1); P.setXY(i, pts[k][0], rest(k / N) + pts[k][1] + lift); }
    P.needsUpdate = true; L.a.computeVertexNormals();
    const na = L.a.attributes.normal, nb = L.b.attributes.normal; for (let i = 0; i < na.array.length; i++) nb.array[i] = -na.array[i]; nb.needsUpdate = true;
    L.A.visible = t < 1; L.B.visible = t > 0;
  };

  const apply = s => {
    const o = clamp(s);
    hinge.rotation.z = o * Math.PI; hinge.position.y = (TOP + 0.2) * (1 - o) + 0.1 * o;
    left.visible = first.visible = o > 0.55; hinge.visible = o < 1;
    leaves.forEach((L, j) => bend(L, j, clamp(s - 1 - j)));
    key.set(30 + 50 * o); key.l?.position.set(1.5 * (1 - o), 9, 2);
  };
  const key = S.light([1.5, 9, 2], '#ffe0b0', 60, 30, { haze: 0.2 });
  S.light([-5, 3, 6], '#ffc890', 12, 20, { haze: 0 });
  apply(0);
  book.userData.update = (dt, d, p) => apply(p.state);
  book.userData.set = s => apply(s);

  const void_ = new THREE.Mesh(new THREE.SphereGeometry(60, 16, 8), new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.BackSide })); void_.userData.own = void_.userData.ownMat = true; S.add(void_);
  shaft(S, [0.5, 16, -1], [0.5, 0, 0], 1.5, 4.5, '#ffe0a8', 0.12);
  motes(S, { n: 120, center: [0, 4, 0], size: [7, 8, 6], color: '#ffd890', px: 0.05, k: 0.9, vel: [0.05, 0.15, 0] });
  await standIn(S);
  S.onDispose(() => { for (const m of mats) { m.map.dispose(); m.dispose(); } });
  return done(S);
}
