// Live reflections for the Lafayette: the cheval glass that heals and turns liquid, and Morpheus's lenses.
import { THREE, feed, clamp, damp, lerp, canvasTex, rng, liveGain } from './kit.js';
import { viewFov } from '../../../core/layout.js';

const TAIL = `
      #include <tonemapping_fragment>
      #include <colorspace_fragment>`;

// ---------------------------------------------------------------- cheval glass
const GLASS = {
  vertexShader: `varying vec2 vP; void main(){ vP=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform sampler2D map; uniform sampler2D grime; uniform vec2 size; uniform vec2 hit; uniform vec2 touch; uniform float time, heal, ripple, age, k, dent, lit;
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
        w+=sin(d*80.-time*9.)*exp(-d*14.)*.8;
        w+=sin(p.y*11.+time*1.3+sin(p.x*8.+time))*.18+sin(p.x*13.-time*1.1+p.y*5.)*.12;
        w*=ripple;
        off+=q/(d+1e-3)*w*.004;
        off-=q*dent*exp(-d*d*120.)*.5;
        glint+=max(w,0.)*.08;
      }
      vec2 uv=vec2(1.-vP.x,vP.y)+vec2(-off.x,off.y)/size;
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
  const H = [256, 512, 1024, 1024, 1536][q.detail] ?? 1024, W = Math.round(H * w / h / 8) * 8;
  const F = feed(R, W, H, 50, 0.05, 40);
  const grime = canvasTex(128, 256, (c, cw, ch) => {
    const r = rng(8); c.fillStyle = '#000'; c.fillRect(0, 0, cw, ch);
    for (let i = 0; i < 260; i++) {
      const edge = r() < 0.7, x = edge ? (r() < 0.5 ? r() * 18 : cw - r() * 18) : r() * cw, y = r() * ch, s = 1 + r() ** 3 * 14;
      const g = c.createRadialGradient(x, y, 0, x, y, s); g.addColorStop(0, `rgba(255,255,255,${0.2 + r() * 0.5})`); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(x - s, y - s, s * 2, s * 2);
    }
  });
  const U = { map: { value: F.tex }, grime: { value: grime }, size: { value: new THREE.Vector2(w, h) }, hit: { value: new THREE.Vector2(-0.12, 0.12) }, touch: { value: new THREE.Vector2() },
    time: { value: 0 }, heal: { value: 0 }, ripple: { value: 0 }, age: { value: 0 }, k: { value: 1 }, dent: { value: 0 }, lit: { value: 1 } };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({ uniforms: U, ...GLASS }));
  mesh.userData.noGI = mesh.userData.noAO = true; mesh.userData.tex = grime;
  const inv = new THREE.Matrix4(), e = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), N = new THREE.Vector3(), C = new THREE.Vector3(), m = new THREE.Matrix4();
  const fr = new THREE.Frustum(), sph = new THREE.Sphere(new THREE.Vector3(), Math.hypot(w, h) / 2);
  let acc = 1, drawn = false;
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
      fc.near = d; fc.far = d + 30; fc.fov = 2 * Math.atan(h / 2 / d) * 180 / Math.PI; fc.aspect = w / h;
      fc.projectionMatrix.makePerspective(-w / 2 + e.x, w / 2 + e.x, h / 2 - e.y, -h / 2 - e.y, d, fc.far);
      fc.projectionMatrixInverse.copy(fc.projectionMatrix).invert();
      F.draw([mesh, ...hide]);
    },
    dispose() { F.dispose(); } };
}

// Strands of liquid metal stretched between the glass and the fingertips.
export function strands(ctx, n = 5) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xdfe4e6, metalness: 1, roughness: 0.07 });
  const prof = []; for (let j = 0; j <= 16; j++) { const u = j / 16, v = 2 * u - 1; prof.push(new THREE.Vector2(0.28 + (u < 0.5 ? 3.2 : 1.1) * Math.abs(v) ** 5, u)); }
  const geo = new THREE.LatheGeometry(prof, 12), up = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3();
  const list = Array.from({ length: n }, () => { const s = new THREE.Mesh(geo, mat); s.visible = false; s.userData.noGI = true; ctx.root.add(s); return s; });
  return { list,
    hide() { for (const s of list) s.visible = false; },
    set(i, a, b, r) { const s = list[i]; d.subVectors(b, a); const len = d.length(); s.visible = len > 0.004 && r > 0.0004; if (!s.visible) return; s.position.copy(a); s.scale.set(r, len, r); s.quaternion.setFromUnitVectors(up, d.divideScalar(len)); } };
}

// ---------------------------------------------------------------- Morpheus's lenses
// Each lens shows the real room from just behind one of his hands: the pill low in the glass and Neo beyond it.
// For that one pass Neo and his chair are brought closer, as the film's composite did.
export function lenses(ctx, o) {
  const { V, R, root, q } = ctx, size = q.detail > 1 ? 512 : 256;
  const group = new THREE.Group(); group.visible = false; root.add(group);
  const items = [-1, 1].map(k => {
    const F = feed(R, size, size, 62, 0.03, 30);
    const geo = new THREE.SphereGeometry(1, 40, 12, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, 0.16);
    const mat = new THREE.ShaderMaterial({ uniforms: { map: { value: F.tex }, k: { value: 1 }, glow: { value: 0 } },
      vertexShader: 'varying vec2 v; void main(){ v=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform sampler2D map; uniform float k, glow; varying vec2 v;
        void main(){ float r=length(v); vec2 p=v*(.78+.3*r*r); p.x=-p.x;
          vec3 c=texture2D(map,clamp(p*.5+.5,.001,.999)).rgb*vec3(.92,1.,.96)*k;
          c*=mix(1.,.35,smoothstep(.72,1.,r));
          c+=vec3(.8,.9,.9)*smoothstep(.22,0.,length((v-vec2(-.45,.55))*vec2(1.,1.8)))*.12*glow;
          gl_FragColor=vec4(c,1.);${TAIL}
        }` });
    const m = new THREE.Mesh(geo, mat); m.userData.noGI = m.userData.noAO = true; group.add(m);
    return { k, F, m, sel: 0 };
  });
  const a = new THREE.Vector3(), b = new THREE.Vector3(), hand = new THREE.Vector3(), eye = new THREE.Vector3(), fwd = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3();
  let fit = null, fitFor = null, turn = 0, fresh = true, zoom = 0, pan = 0;
  function measure(f) {
    const m = f.root.getObjectByName('glassesLens'), head = f.bones.head; if (!m?.isSkinnedMesh || !head) return null;
    const bi = m.skeleton.bones.indexOf(head); if (bi < 0) return null;
    const M = new THREE.Matrix4().multiplyMatrices(m.skeleton.boneInverses[bi], m.bindMatrix), pos = m.geometry.attributes.position, v = new THREE.Vector3();
    const box = [new THREE.Box3(), new THREE.Box3()];
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(M); box[v.x > 0 ? 1 : 0].expandByPoint(v); }
    if (box[0].isEmpty() || box[1].isEmpty()) return null;
    const c0 = box[0].getCenter(new THREE.Vector3()), c1 = box[1].getCenter(new THREE.Vector3()), sz = box[1].getSize(new THREE.Vector3());
    return { mesh: m, c: c0.clone().lerp(c1, 0.5).setZ(Math.max(box[0].max.z, box[1].max.z) - 0.001), dx: (c1.x - c0.x) / 2, r: Math.max(sz.x, sz.y) / 2 };
  }
  const moveBy = (obj, dx, dy, dz) => { obj.position.x += dx; obj.position.y += dy; obj.position.z += dz; obj.updateMatrixWorld(true); };
  return { group,
    update(s, g, mo, fig, rdt) {
      const on = !!s.reflect && !!fig?.bones?.head;
      if (on && fitFor !== fig) {
        fitFor = fig; fit = measure(fig);
        // A touch larger than life, so the reflection reads on a small screen.
        for (const it of items) { it.m.position.x = it.k * (fit ? fit.dx * 1.04 : 0.033); it.m.scale.setScalar(fit ? fit.r * 1.16 : 0.022); }
      }
      if (group.visible !== on) { group.visible = on; fresh = true; zoom = pan = 0; if (!on && fit) fit.mesh.visible = true; }
      if (!on) return;
      if (fit) fit.mesh.visible = false;
      fig.root.updateMatrixWorld(true);
      const head = fig.bones.head;
      if (fit) group.position.copy(head.localToWorld(a.copy(fit.c)));
      else if (fig.bones.eyeL && fig.bones.eyeR) { group.position.lerpVectors(fig.bones.eyeL.getWorldPosition(a), fig.bones.eyeR.getWorldPosition(b), 0.5); }
      else group.position.set(mo.pos[0], mo.eye[1], mo.pos[2]);
      head.getWorldQuaternion(group.quaternion);
      if (!fit) group.translateZ(0.03);
      group.updateMatrixWorld(true);

      // Hold the camera square on the lenses, whatever the pose.
      const cam = R.camera, dt = rdt || 1 / 60;
      pan = damp(pan, s.sel || 0, 5, dt); zoom = damp(zoom, s.pick || 0, 12, dt);
      if (g.cam.mode === 'custom') {
        fwd.set(Math.sin(mo.yaw), 0, Math.cos(mo.yaw)); side.set(fwd.z, 0, -fwd.x);   // side = screen right
        const span = (fit ? fit.dx * 2 + fit.r * 2.3 : 0.11) * 1.9, asp = cam.aspect;
        const fov = asp < 1 ? 30 : 24, vf = viewFov(fov, asp) * Math.PI / 180;
        const tall = clamp((1.3 - asp) / 0.8, 0, 1);
        // In landscape the lenses stay between the two cards beside them.
        const across = fit ? (fit.dx + fit.r * 1.16) * 2 / 0.5 : 0;
        const dist = Math.max(0.15 / 2 / Math.tan(vf / 2), Math.max(span * lerp(1.1, 0.85, tall), asp > 0.95 ? across : 0) / 2 / (Math.tan(vf / 2) * asp)) * (1 - zoom * 0.35);
        at.copy(group.position).addScaledVector(side, pan * (0.008 + zoom * 0.024));
        at.y -= lerp(0.016, 0.025, tall) * (1 - zoom);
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
        const u = it.m.material.uniforms; u.k.value = 1.7 + it.sel * 0.5 + (it.sel > 0 ? zoom * 0.4 : 0); u.glow.value = gain;
        if (!fresh && (it.k > 0 ? 1 : 0) !== turn) continue;
        const pill = o.pill(it.k); if (!pill) continue;
        hand.copy(pill.position);
        // Compose each reflection: Neo's face a little above centre, the pill below it and toward the outer edge.
        const fc = it.F.cam, reach = 0.26 - zoom * Math.max(0, it.sel) * 0.04, tilt = 0.42, drop = 0.3, out = 0.16;
        // The image is mirrored on the lens, so the outer edge of the lens is the inner side of this view.
        const look = fwd.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(up, -Math.sin(tilt)), cup = up.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(fwd, Math.sin(tilt));
        eye.copy(hand).addScaledVector(look, -reach).addScaledVector(cup, reach * Math.tan(drop)).addScaledVector(side, it.k * reach * Math.tan(out));
        fc.position.copy(eye);
        const moved = [];
        if (nf) {
          const far = 1.2, face = eye.clone().addScaledVector(look, far).addScaledVector(cup, far * 0.2).addScaledVector(side, it.k * 0.16);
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
    dispose() { for (const it of items) it.F.dispose(); } };
}
