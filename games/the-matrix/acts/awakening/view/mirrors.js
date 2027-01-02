// Live reflections for the Lafayette: the cheval glass that heals and turns liquid, and Morpheus's lenses.
import { THREE, feed, clamp, damp, lerp, canvasTex, rng, liveGain } from './kit.js';
import { viewFov } from '../../../core/layout.js';
import { LENS, lensFrame } from '../hud.js';

const TAIL = `
      #include <tonemapping_fragment>
      #include <colorspace_fragment>`;

// ---------------------------------------------------------------- cheval glass
const GLASS = {
  vertexShader: `varying vec2 vP; void main(){ vP=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform sampler2D map; uniform sampler2D grime; uniform vec2 size; uniform vec4 win; uniform vec2 hit; uniform vec2 touch; uniform float time, heal, ripple, age, k, dent, lit, pull;
    varying vec2 vP;
    float h1(float n){ return fract(sin(n*127.1)*43758.5453); }
    vec2 h2(vec2 p){ p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))); return fract(sin(p)*43758.5453); }
    // A struck pane: wedges fanning out from the impact, cut into rings. Returns (edge distance, shard id).
    vec3 shards(vec2 q){
      float r=length(q)+1e-4, a=atan(q.y,q.x)/6.2832+.5;
      float N=11.; float wob=.004*sin(r*9.+floor(a*N)*3.);
      float s=(a+wob*min(r*4.,1.))*N; float i=floor(s); float f=fract(s);
      float edge=min(f,1.-f)/N*6.2832*r;
      float ring=log(r*9.+1.)*2.2+h1(i)*1.7; float j=floor(ring); float g=fract(ring);
      float ringEdge=min(g,1.-g)/2.2*(r+.11);
      if(h1(i*7.+j*3.)>.25) edge=min(edge,ringEdge);
      return vec3(edge,h2(vec2(i,j)));
    }
    float wave(float d, float t0){ float x=d-t0*.32; return sin(x*70.)*exp(-x*x*60.)*exp(-t0*.7); }
    void main(){
      vec2 p=(vP-.5)*size;
      vec2 off=vec2(0.); float shade=1., crack=0., glint=0., seam=0.;
      if(heal<1.){
        vec2 q=p-hit; float r=length(q);
        float front=pow(heal,1.5)*1.5-.06-(.04*sin(atan(q.y,q.x)*3.+1.)+.015*sin(atan(q.y,q.x)*7.));
        float live=smoothstep(front,front+.1,r);
        seam=(1.-smoothstep(0.,.07,abs(r-front-.05)))*step(.001,heal);
        if(live>0.){
          vec3 c=shards(q);
          float px=max(fwidth(p.x),.0006);
          crack=(1.-smoothstep(px*.6+.0006,px*2.+.0016,c.x))*live;
          glint=(1.-smoothstep(.0005,.004,c.x))*live*(.2+c.y*.6);
          off+=(c.yz-.5)*.07*live; shade=mix(1.,.6+c.z*.6,live);
        }
        off+=normalize(q+1e-4)*sin((r-front)*60.)*.004*seam;
      }
      if(ripple>0.){
        vec2 q=p-touch; float d=length(q);
        float w=0.;
        for(int i=0;i<4;i++){ float t0=mod(age+float(i)*.9,3.6); if(age>float(i)*.9||age>3.6) w+=wave(d,t0); }
        w+=sin(d*110.-time*7.)*exp(-d*16.)*1.2;
        w+=sin(p.y*11.+time*1.3+sin(p.x*8.+time))*.18+sin(p.x*13.-time*1.1+p.y*5.)*.12;
        w*=ripple;
        off+=q/(d+1e-3)*w*.004;
        off-=q*dent*exp(-d*d*120.)*.5;
        if(pull>0.){
          // Drawn out after the hand, the sheet stretches its reflection in toward the point of contact.
          float a=atan(q.y,q.x+1e-5), s=pull*exp(-d*7.);
          float ray=sin(a*6.+sin(a*2.+time*.7)*1.5+d*10.-time*1.5)*smoothstep(0.,.06,d);
          off+=q/(d+.02)*s*(.05+.012*ray);
          off+=vec2(-q.y,q.x)*s*.1*sin(d*20.-time*2.5);
          shade*=1.+s*ray*.2; glint+=s*max(ray-.5,0.)*.5;
        }
        glint+=max(w,0.)*.08; shade*=1.+w*.18;
      }
      vec2 uv=(vec2(1.-vP.x,vP.y)+vec2(-off.x,off.y)/size-win.xy)/win.zw;
      vec3 c=texture2D(map,clamp(uv,.002,.998)).rgb*vec3(.9,.95,.93)*k*shade;
      float gr=texture2D(grime,vP).r;
      vec2 e=min(vP,1.-vP)*size; float rim=smoothstep(.0,.12,min(e.x,e.y));
      c*=mix(.55,1.,rim)*(1.-gr*.35);
      c=mix(c,c*.15,crack*.85);
      c+=vec3(.5,.6,.6)*(glint*.06+seam*.05)*lit;
      gl_FragColor=vec4(c,1.);${TAIL}
    }`,
};

// A mirror `w` by `h` metres facing +Z in its own frame. The reflection is drawn through a frustum fitted to
// the glass, so all of its resolution lands on the pane.
export function chevalGlass(ctx, w, h) {
  const { R, q } = ctx;
  const H = [256, 448, 768, 1024, 1280][q.detail] ?? 768, W = H;
  const F = feed(R, W, H, 50, 0.05, 40);
  const grime = canvasTex(128, 256, (c, cw, ch) => {
    const r = rng(8); c.fillStyle = '#000'; c.fillRect(0, 0, cw, ch);
    for (let i = 0; i < 260; i++) {
      const edge = r() < 0.7, x = edge ? (r() < 0.5 ? r() * 18 : cw - r() * 18) : r() * cw, y = r() * ch, s = 1 + r() ** 3 * 14;
      const g = c.createRadialGradient(x, y, 0, x, y, s); g.addColorStop(0, `rgba(255,255,255,${0.2 + r() * 0.5})`); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(x - s, y - s, s * 2, s * 2);
    }
  });
  const U = { map: { value: F.tex }, grime: { value: grime }, size: { value: new THREE.Vector2(w, h) }, hit: { value: new THREE.Vector2(-0.12, 0.12) }, touch: { value: new THREE.Vector2() },
    time: { value: 0 }, heal: { value: 0 }, ripple: { value: 0 }, age: { value: 0 }, k: { value: 1 }, dent: { value: 0 }, pull: { value: 0 }, lit: { value: 1 }, win: { value: new THREE.Vector4(0, 0, 1, 1) } };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({ uniforms: U, ...GLASS }));
  mesh.userData.noGI = mesh.userData.noAO = true; mesh.userData.tex = grime;
  const inv = new THREE.Matrix4(), e = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), N = new THREE.Vector3(), C = new THREE.Vector3(), m = new THREE.Matrix4();
  const fr = new THREE.Frustum(), sph = new THREE.Sphere(new THREE.Vector3(), Math.hypot(w, h) / 2);
  let acc = 1, drawn = false;
  const q0 = new THREE.Vector3(), box = [0, 0, 0, 0];
  // The part of the glass the camera sees, so a close-up spends the whole reflection on it.
  function seen(cam) {
    box[0] = box[1] = 1e9; box[2] = box[3] = -1e9;
    const n = 16;
    for (let j = 0; j <= n * 2; j++) for (let i = 0; i <= n; i++) {
      const x = (i / n - 0.5) * w, y = (j / (n * 2) - 0.5) * h;
      q0.set(x, y, 0).applyMatrix4(mesh.matrixWorld).project(cam);
      if (q0.z > 1 || Math.abs(q0.x) > 1.25 || Math.abs(q0.y) > 1.25) continue;
      box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y);
    }
    if (box[2] < box[0]) return false;
    box[0] -= w / n; box[2] += w / n; box[1] -= h / (n * 2); box[3] += h / (n * 2);
    return true;
  }
  return { mesh, U,
    // Local coordinates of a world point on the glass.
    local(p, out) { mesh.updateWorldMatrix(true, false); return out.copy(p).applyMatrix4(inv.copy(mesh.matrixWorld).invert()); },
    draw(dt, hide = [], every = 0) {
      const cam = R.camera; mesh.updateWorldMatrix(true, false);
      mesh.matrixWorld.extractBasis(X, Y, N); C.setFromMatrixPosition(mesh.matrixWorld);
      e.copy(cam.position).applyMatrix4(inv.copy(mesh.matrixWorld).invert());
      if (e.z < 0.03) return;
      sph.center.copy(C); fr.setFromProjectionMatrix(m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
      if (!fr.intersectsSphere(sph)) { acc = 1; return; }
      acc += dt; if (drawn && acc < every) return; acc = 0; drawn = true;
      const d = e.z, fc = F.cam;
      fc.position.copy(C).addScaledVector(X, e.x).addScaledVector(Y, e.y).addScaledVector(N, -d);
      m.makeBasis(X.negate(), Y, N.negate()); fc.quaternion.setFromRotationMatrix(m);
      let x0 = -w / 2, x1 = w / 2, y0 = -h / 2, y1 = h / 2;
      if (d < 1.5 && seen(cam)) {
        // Stretch the target over the seen rectangle, with a margin for ripples.
        const mg = 0.55 + 0.1 * U.pull.value, hw = clamp((box[2] - box[0]) * mg, 0.08, w / 2), hh = clamp((box[3] - box[1]) * mg, 0.08, h / 2);
        const cx = clamp((box[0] + box[2]) / 2, -w / 2 + hw, w / 2 - hw), cy = clamp((box[1] + box[3]) / 2, -h / 2 + hh, h / 2 - hh);
        x0 = cx - hw; x1 = cx + hw; y0 = cy - hh; y1 = cy + hh;
      }
      U.win.value.set(0.5 - x1 / w, 0.5 + y0 / h, (x1 - x0) / w, (y1 - y0) / h);
      fc.near = d; fc.far = d + 30; fc.fov = 2 * Math.atan((y1 - y0) / 2 / d) * 180 / Math.PI; fc.aspect = (x1 - x0) / (y1 - y0);
      fc.projectionMatrix.makePerspective(-x1 + e.x, -x0 + e.x, y1 - e.y, y0 - e.y, d, fc.far);
      fc.projectionMatrixInverse.copy(fc.projectionMatrix).invert();
      F.draw([mesh, ...hide]);
    },
    dispose() { F.dispose(); } };
}

// Liquid metal stretched between the glass and the fingertips. Each strand is rebuilt in metres every frame:
// a broad meniscus lying in the plane of the glass, a long taper that thins and sags as it is drawn out, and
// a sleeve that clings to the fingertip. It carries the glass's own reflection out along its length.
export function strands(ctx, glass, n = 2) {
  const U = glass.U;
  const mat = new THREE.ShaderMaterial({ uniforms: { map: U.map, win: U.win, size: U.size, k: U.k, lit: U.lit, time: U.time },
    vertexShader: `attribute vec3 src; varying vec3 vS; varying vec3 vN; varying vec3 vV;
      void main(){ vS=src; vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalMatrix*normal; vV=-mv.xyz; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `uniform sampler2D map; uniform vec4 win; uniform vec2 size; uniform float k, lit, time; varying vec3 vS; varying vec3 vN; varying vec3 vV;
      void main(){
        vec3 N=normalize(vN), V=normalize(vV), R=reflect(-V,N);
        // vS: where on the glass this metal came from, and how far along the strand it has travelled.
        vec2 p=vS.xy+N.xy*(.02+.16*vS.z);
        vec2 uv=(vec2(.5-p.x/size.x,.5+p.y/size.y)-win.xy)/win.zw;
        uv=1.-abs(1.-mod(uv,2.));
        vec3 c=texture2D(map,clamp(uv,.01,.99)).rgb*vec3(.9,.95,.93)*k;
        // A cool overhead light and a darker floor give the round of the strand its shape.
        float up=R.y, fr=pow(1.-max(dot(N,V),0.),3.);
        float key=smoothstep(.3,.85,up)*.4+smoothstep(.8,.97,dot(R,normalize(vec3(-.5,.6,.6))))*.7+smoothstep(.6,.9,-up)*.08;
        vec3 env=vec3(.72,.86,.88)*(key+.03+.05*up+fr*.12)*lit;
        c=c*(1.+vS.z*.6)+env*smoothstep(0.,.35,vS.z);
        gl_FragColor=vec4(c,1.);${TAIL}
      }` });
  const ROWS = 44, SEG = 16;
  const attr = () => new THREE.BufferAttribute(new Float32Array((ROWS + 1) * SEG * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const list = Array.from({ length: n }, () => {
    const geo = new THREE.BufferGeometry(), I = [];
    geo.setAttribute('position', attr()); geo.setAttribute('normal', attr()); geo.setAttribute('src', attr());
    for (let j = 0; j < ROWS; j++) for (let i = 0; i < SEG; i++) { const a = j * SEG + i, b = j * SEG + (i + 1) % SEG; I.push(a, b, a + SEG, b, b + SEG, a + SEG); }
    geo.setIndex(I);
    const s = new THREE.Mesh(geo, mat); s.visible = false; s.frustumCulled = false; s.userData.noGI = s.userData.noAO = true; s.userData.finish = false; ctx.root.add(s); return s;
  });
  const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), c0 = V3(), c1 = V3(), c2 = V3(), end = V3(), p = V3(), q = V3(), T = V3(), X = V3(), Y = V3(), A = V3(), D = V3(), L = V3(), UP = V3(0, 1, 0);
  const at = (u, sag, out) => { const v = 1 - u; out.set(0, 0, 0).addScaledVector(c0, v * v * v).addScaledVector(c1, 3 * v * v * u).addScaledVector(c2, 3 * v * u * u).addScaledVector(end, u * u * u); out.y -= sag * 4 * u * v; return out; };
  return { list,
    hide() { for (const s of list) s.visible = false; },
    // a: foot on the glass, n: its normal, b: fingertip, f: the way the finger points, r: radius of the finger.
    // k thins the strand until it snaps; t animates it.
    set(i, a, n, b, f, r, k = 1, t = 0) {
      const s = list[i], len = a.distanceTo(b); s.visible = len > 0.008 && k > 0.03; if (!s.visible) return;
      const G = s.geometry.attributes, P = G.position.array, N = G.normal.array, S = G.src.array;
      glass.local(a, L);
      c0.copy(a); end.copy(b).addScaledVector(f, -r * 1.8);
      c1.copy(a).lerp(end, 0.3).addScaledVector(n, len * 0.08); c2.copy(end).lerp(a, 0.3).addScaledVector(f, len * 0.1);
      const draw = clamp(len / 0.2, 0, 1), thin = 0.3 + 0.7 * k, neck = r * lerp(0.9, 0.5, Math.sqrt(draw)) * thin, sag = len * 0.015 * draw;
      const foot = Math.min(0.08, len * 0.7) * (0.5 + 0.5 * k) * (i ? 0.5 : 1), reach = Math.max(0.004, len * 0.24);
      X.crossVectors(UP, D.subVectors(end, a).normalize()).normalize();
      const rad = u => {
        const d0 = u * len, d1 = (1 - u) * len;
        const m = foot * Math.exp(-d0 / reach) * (1 - u), tip = r * 1.1 * Math.exp(-Math.max(0, d1 - r) / (r * 1.6));
        const bead = neck * 0.25 * draw * (0.5 + 0.5 * Math.sin(u * 11 - t * 4 + i * 2)) ** 4;
        const cap = d1 < r ? 1 - 0.25 * (1 - d1 / r) : 1;
        return Math.cbrt((neck + bead) ** 3 + tip ** 3) * cap + m;
      };
      let o = 0;
      for (let j = 0; j <= ROWS; j++) {
        // Rings crowd toward the glass, where the shape changes fastest.
        const w = j / ROWS, u = w * (0.35 + 0.65 * w);
        at(u, sag, p); at(Math.min(1, u + 0.01), sag, q); at(Math.max(0, u - 0.01), sag, T); T.subVectors(q, T).normalize();
        const lie = clamp(1 - u / 0.4, 0, 1) ** 2; A.copy(T).lerp(n, lie).normalize();
        Y.crossVectors(A, X).normalize(); D.crossVectors(Y, A);
        const R0 = rad(u), e = 0.004, slope = clamp((rad(Math.min(1, u + e)) - rad(Math.max(0, u - e))) / (2 * e * len), -8, 8), il = 1 / Math.hypot(1, slope);
        for (let g = 0; g < SEG; g++, o += 3) {
          const th = g / SEG * Math.PI * 2, cs = Math.cos(th), sn = Math.sin(th);
          // The foot spreads unevenly over the glass.
          const rr = R0 * (1 + lie * 0.15 * Math.sin(th * 3 + i * 1.7 + t * 1.5));
          const rx = D.x * cs + Y.x * sn, ry = D.y * cs + Y.y * sn, rz = D.z * cs + Y.z * sn;
          P[o] = p.x + rx * rr; P[o + 1] = p.y + ry * rr; P[o + 2] = p.z + rz * rr;
          N[o] = (rx - A.x * slope) * il; N[o + 1] = (ry - A.y * slope) * il; N[o + 2] = (rz - A.z * slope) * il;
          S[o] = L.x + cs * rr; S[o + 1] = L.y + sn * rr; S[o + 2] = u;
        }
      }
      G.position.needsUpdate = G.normal.needsUpdate = G.src.needsUpdate = true;
    } };
}

// ---------------------------------------------------------------- Morpheus's lenses
// Each lens shows the real room from just behind one of his hands: the pill low in the glass and Neo beyond it.
// For that one pass Neo and his chair are brought closer, as the film's composite did. The cast's own glasses
// give way to a pair built for this extreme close-up.
function lensGeo() {
  const N = 64, M = 10, P = [], I = [];
  for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) {
    const r = j / M, t = i / N * Math.PI * 2;
    P.push(Math.cos(t) * r, Math.sin(t) * r, (1 - r * r) * 0.12);
  }
  for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; I.push(a, b, b + 1, a, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}
const wire = (pts, r, mat, closed = false) => new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), closed), closed ? 64 : 20, r, 8, closed), mat);

export function lenses(ctx, o) {
  const { V, R, root, q } = ctx, size = [192, 320, 448, 640, 768][q.detail] ?? 448, ratio = LENS.ry / LENS.rx;
  const group = new THREE.Group(); group.visible = false; root.add(group);
  // Everything below is in units of half the distance between the lenses; `pair` scales it to the face.
  const pair = new THREE.Group(); group.add(pair);
  const geo = lensGeo(), metal = new THREE.MeshStandardMaterial({ color: 0x5a6462, metalness: 0.85, roughness: 0.38 });
  const items = [-1, 1].map(k => {
    const F = feed(R, size, Math.round(size * ratio), 56, 0.03, 30);
    const mat = new THREE.ShaderMaterial({ uniforms: { map: { value: F.tex }, k: { value: 1 }, glow: { value: 0 }, sel: { value: 0 }, tint: { value: new THREE.Color(k > 0 ? 0xff3020 : 0x3070ff) } },
      vertexShader: 'varying vec2 v; void main(){ v=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform sampler2D map; uniform float k, glow, sel; uniform vec3 tint; varying vec2 v;
        void main(){ float r=length(v); vec2 p=v*(.8+.22*r*r); p.x=-p.x;
          vec3 c=texture2D(map,clamp(p*.5+.5,.001,.999)).rgb*vec3(.86,1.,.93)*k;
          c*=mix(1.,.3,smoothstep(.7,1.,r));
          // A cool sheen over the upper glass and a fine bright edge.
          c+=vec3(.35,.6,.62)*smoothstep(-.1,1.,v.y+v.x*.3)*.05*glow;
          c+=vec3(.8,.9,.9)*smoothstep(.25,0.,length((v-vec2(-.5,.55))*vec2(1.,1.8)))*.1*glow;
          c+=vec3(.6,.75,.75)*smoothstep(.93,.99,r)*(.04+.12*max(v.y,0.))*glow;
          c+=tint*smoothstep(.9,1.,r)*.3*sel*glow;
          gl_FragColor=vec4(c,1.);${TAIL}
        }` });
    const m = new THREE.Mesh(geo, mat); m.userData.noGI = m.userData.noAO = true;
    m.position.x = k; m.scale.set(LENS.rx, LENS.ry, LENS.rx); pair.add(m);
    const ring = []; for (let i = 0; i < 32; i++) { const t = i / 32 * Math.PI * 2; ring.push([k + Math.cos(t) * LENS.rx, Math.sin(t) * LENS.ry, 0]); }
    pair.add(wire(ring, 0.014, metal, true));
    return { k, F, m, sel: 0 };
  });
  pair.add(wire([[-0.23, 0.16, 0], [-0.13, 0.21, 0.08], [0, 0.23, 0.12], [0.13, 0.21, 0.08], [0.23, 0.16, 0]], 0.028, metal));
  pair.traverse(m => { if (m.isMesh) { m.castShadow = false; m.userData.noGI = true; } });

  const a = new THREE.Vector3(), b = new THREE.Vector3(), hand = new THREE.Vector3(), eye = new THREE.Vector3(), fwd = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3();
  let fit = null, fitFor = null, turn = 0, fresh = true, zoom = 0, pan = 0, worn = [];
  const dress = () => { for (const m of worn) m.visible = true; worn = []; };
  function measure(f) {
    const m = f.root.getObjectByName('glassesLens'), head = f.bones.head; if (!m?.isSkinnedMesh || !head) return null;
    const bi = m.skeleton.bones.indexOf(head); if (bi < 0) return null;
    const M = new THREE.Matrix4().multiplyMatrices(m.skeleton.boneInverses[bi], m.bindMatrix), pos = m.geometry.attributes.position, v = new THREE.Vector3();
    const box = [new THREE.Box3(), new THREE.Box3()];
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(M); box[v.x > 0 ? 1 : 0].expandByPoint(v); }
    if (box[0].isEmpty() || box[1].isEmpty()) return null;
    const c0 = box[0].getCenter(new THREE.Vector3()), c1 = box[1].getCenter(new THREE.Vector3());
    return { c: c0.clone().lerp(c1, 0.5).setZ(Math.max(box[0].max.z, box[1].max.z) + 0.003), dx: (c1.x - c0.x) / 2 };
  }
  const moveBy = (obj, dx, dy, dz) => { obj.position.x += dx; obj.position.y += dy; obj.position.z += dz; obj.updateMatrixWorld(true); };
  return { group,
    update(s, g, mo, fig, rdt) {
      const on = !!s.reflect && !!fig?.bones?.head;
      if (on && fitFor !== fig) {
        dress(); fitFor = fig; fit = measure(fig);
        pair.scale.setScalar(fit ? clamp(fit.dx, 0.028, 0.036) : 0.033);
      }
      if (group.visible !== on) { group.visible = on; fresh = true; zoom = pan = 0; if (!on) dress(); }
      if (!on) return;
      for (const m of fig.meshes || fig.root.children) if (m.visible && (m.userData.glasses || /^glasses/.test(m.name))) { m.visible = false; if (!worn.includes(m)) worn.push(m); }
      fig.root.updateMatrixWorld(true);
      const head = fig.bones.head;
      if (fit) group.position.copy(head.localToWorld(a.copy(fit.c)));
      else if (fig.bones.eyeL && fig.bones.eyeR) { group.position.lerpVectors(fig.bones.eyeL.getWorldPosition(a), fig.bones.eyeR.getWorldPosition(b), 0.5); }
      else group.position.set(mo.pos[0], mo.eye[1], mo.pos[2]);
      head.getWorldQuaternion(group.quaternion);
      if (!fit) group.translateZ(0.03);
      group.updateMatrixWorld(true);

      // Hold the camera square on the lenses, whatever the pose, so that the pair fills the width.
      const cam = R.camera, dt = rdt || 1 / 60;
      pan = damp(pan, s.sel || 0, 5, dt); zoom = damp(zoom, s.pick || 0, 12, dt);
      if (g.cam.mode === 'custom') {
        fwd.set(Math.sin(mo.yaw), 0, Math.cos(mo.yaw)); side.set(fwd.z, 0, -fwd.x);   // side = screen right
        const asp = cam.aspect, u = pair.scale.x, L = lensFrame(asp);
        const vf = viewFov(asp < 1 ? 30 : 24, asp) * Math.PI / 180, t = Math.tan(vf / 2);
        const across = 2 * (1 + LENS.rx) * u / L.fill, high = across / asp;
        const dist = high / 2 / t * (1 - zoom * 0.25);
        at.copy(group.position).addScaledVector(side, pan * u * (0.04 + zoom * 0.6));
        at.y -= (0.5 - L.cy) * high * (1 - zoom * 0.6);
        cam.position.copy(at).addScaledVector(fwd, dist); cam.up.set(0, 1, 0); cam.lookAt(at);
        if (Math.abs(cam.fov - vf * 180 / Math.PI) > 1e-3) { cam.fov = vf * 180 / Math.PI; cam.updateProjectionMatrix(); }
        cam.updateMatrixWorld(); g.cam.focus = dist; g.cam.aperture = 0;
      }

      const neo = g.actor('neo'), nf = neo && V.figure(neo);
      fwd.set(Math.sin(mo.yaw), 0, Math.cos(mo.yaw)); side.set(-fwd.z, 0, fwd.x);   // side = Morpheus's left
      const gain = liveGain(R);
      turn ^= 1;
      for (const it of items) {
        it.sel = damp(it.sel, s.sel === it.k ? 1 : s.sel ? -1 : 0, 8, dt);
        const u = it.m.material.uniforms; u.k.value = 1.7 + it.sel * 0.5 + (it.sel > 0 ? zoom * 0.4 : 0); u.glow.value = gain; u.sel.value = Math.max(0, it.sel);
        if (!fresh && (it.k > 0 ? 1 : 0) !== turn) continue;
        const pill = o.pill(it.k); if (!pill) continue;
        hand.copy(pill.position);
        // Compose each reflection: Neo's face a little above centre, the pill below it and toward the outer edge.
        const fc = it.F.cam, reach = 0.28 - zoom * Math.max(0, it.sel) * 0.04, tilt = 0.42, drop = 0.26, out = 0.2;
        // The image is mirrored on the lens, so the outer edge of the lens is the inner side of this view.
        const look = fwd.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(up, -Math.sin(tilt)), cup = up.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(fwd, Math.sin(tilt));
        eye.copy(hand).addScaledVector(look, -reach).addScaledVector(cup, reach * Math.tan(drop)).addScaledVector(side, it.k * reach * Math.tan(out));
        fc.position.copy(eye);
        const moved = [];
        if (nf) {
          const far = 1.05, face = eye.clone().addScaledVector(look, far).addScaledVector(cup, far * 0.17).addScaledVector(side, it.k * 0.12);
          const np = nf.root.position, dx = face.x - np.x, dz = face.z - np.z, dy = face.y - 1.3;
          for (const ob of [nf.root, o.chair]) if (ob) { moveBy(ob, dx, dy, dz); moved.push([ob, dx, dy, dz]); }
        }
        at.copy(eye).add(look);
        fc.lookAt(at);
        pill.position.y += 0.008;
        const ps = pill.scale.x; pill.scale.setScalar(ps * 2);
        it.F.draw([group, ...(o.hide || [])]);
        pill.scale.setScalar(ps); pill.position.y -= 0.008;
        for (const [ob, dx, dy, dz] of moved) moveBy(ob, -dx, -dy, -dz);
      }
      fresh = false;
    },
    dispose() { dress(); for (const it of items) it.F.dispose(); } };
}
