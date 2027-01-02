// Scripted effects for the finale's set pieces, driven by per-beat state in g.fin (see ../lib/stage.js).
//   F.rounds  [{pos, dir, from, trail, s, hand}]   oversized rounds with ripple trails; `hand` pins one to an actor's fingertips
//   F.rings   [{pos, r, k, color}]           waypoint rings
//   F.bursts  [{pos, t, kind}]               expanding flashes
//   F.beam    {a, b, color}                  laser
//   F.code    0..1                           world seen as code (drawn here only when the renderer cannot)
import * as THREE from '../../../vendor/three.module.min.js';
import { sprite, canvasTex, envMap, bare } from './kit.js';
import { shell } from './atmos.js';

const Z = new THREE.Vector3(0, 0, 1), _v = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3();

function roundGeo() {
  const pts = [[0, -0.5], [0.16, -0.5], [0.17, -0.45], [0.17, 0.05], [0.15, 0.22], [0.1, 0.38], [0.04, 0.48], [0, 0.5]].map(([x, y]) => new THREE.Vector2(x, y));
  const g = new THREE.LatheGeometry(pts, 14); g.rotateX(Math.PI / 2); return g;
}
function trailMat() {
  return new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, k: { value: 1 } },
    vertexShader: 'varying vec2 vU; varying float vF; void main(){ vU=uv; vec4 mv=modelViewMatrix*instanceMatrix*vec4(position,1.); vec3 n=normalize(normalMatrix*mat3(instanceMatrix)*normal); vF=abs(dot(n,normalize(-mv.xyz))); gl_Position=projectionMatrix*mv; }',
    fragmentShader: 'uniform float t,k; varying vec2 vU; varying float vF; void main(){ float r=pow(.5+.5*sin(vU.y*90.-t*6.),6.); float e=pow(1.-vF,2.); float a=(e*.22+r*.2*(.3+e))*vU.y*vU.y*k; gl_FragColor=vec4(vec3(.75,.9,.85)*a,1.); }',
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: 2,
  });
}
let glyphTex = null;
export function glyphs() {
  if (glyphTex) return glyphTex;
  glyphTex = canvasTex(512, 512, (x, w, h) => {
    x.fillStyle = '#000'; x.fillRect(0, 0, w, h); let s = 9; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const N = 16, c = w / N; x.lineWidth = 2.2; x.lineCap = 'round';
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const v = 120 + r() * 135 | 0; x.strokeStyle = `rgb(${v},${v},${v})`; x.beginPath();
      const ox = i * c + 7, oy = j * c + 5, P = () => [ox + Math.floor(r() * 3) * 9, oy + Math.floor(r() * 4) * 7];
      for (let n = 0; n < 4; n++) { const a = P(), b = P(); x.moveTo(a[0], a[1]); x.lineTo(r() < 0.5 ? b[0] : a[0], b[1]); if (r() < 0.4) x.lineTo(b[0], b[1]); }
      x.stroke();
    }
  });
  glyphTex.wrapS = glyphTex.wrapT = THREE.RepeatWrapping; glyphTex.colorSpace = THREE.NoColorSpace; return glyphTex;
}
// World-space falling code, projected on every surface.
export function codeMaterial(o = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { map: { value: glyphs() }, t: { value: 0 }, k: { value: 1 }, scale: { value: o.scale ?? 0.9 }, gain: { value: o.gain ?? 1 } },
    vertexShader: `varying vec3 vW; varying vec3 vN;
      #include <common>
      #include <skinning_pars_vertex>
      void main(){ 
      #include <beginnormal_vertex>
      #include <skinbase_vertex>
      #include <skinnormal_vertex>
      #include <begin_vertex>
      #include <skinning_vertex>
      vec4 w=vec4(transformed,1.); vec3 n=objectNormal;
      #ifdef USE_INSTANCING
      w=instanceMatrix*w; n=mat3(instanceMatrix)*n;
      #endif
      w=modelMatrix*w; vW=w.xyz; vN=normalize(mat3(modelMatrix)*n); gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform sampler2D map; uniform float t,k,scale,gain; varying vec3 vW; varying vec3 vN;
      float h(float n){ return fract(sin(n*91.345)*47453.5453); }
      void main(){ vec3 a=abs(vN); vec2 uv = a.y>.7 ? vW.xz : a.x>a.z ? vW.zy : vW.xy; uv*=scale;
        float col=floor(uv.x*16.); float sp=.3+h(col)*.9; float head=fract(h(col+3.)+t*sp*.35);
        float y=fract(-uv.y*.25+h(col+7.)); float d=fract(head-y); float tail=pow(1.-d,5.);
        vec2 cell=floor(uv*16.); vec2 f=fract(uv*16.); float g=floor(h(cell.x*7.+cell.y*13.+floor(t*3.*h(cell.x+cell.y)))*256.);
        float m=texture2D(map,(vec2(mod(g,16.),floor(g/16.))+f)/16.).r;
        vec3 V=normalize(cameraPosition-vW); float rim=pow(1.-abs(dot(V,normalize(vN))),2.);
        float shade=.35+.65*abs(dot(normalize(vN),normalize(vec3(.4,.8,.3))));
        vec3 c=vec3(.1,1.,.35)*(m*(.12+tail*1.6)*shade+rim*.35+.015)+vec3(.7,1.,.8)*m*smoothstep(.97,1.,1.-d);
        gl_FragColor=vec4(c*gain*k,1.); }`,
  });
}

export function effects(ctx) {
  const { R, V, root } = ctx, grp = new THREE.Group(); grp.name = 'fin-fx'; root.add(grp);
  const MAX = 48;
  const rmat = new THREE.MeshStandardMaterial({ color: 0xd8dcd8, metalness: 1, roughness: 0.22, envMap: envMap(R), envMapIntensity: 1.6 }); rmat.userData.finish = false;
  const rounds = new THREE.InstancedMesh(roundGeo(), rmat, MAX); rounds.frustumCulled = false; rounds.count = 0; grp.add(rounds);
  const tg = new THREE.CylinderGeometry(0.5, 1, 1, 14, 1, true); tg.rotateX(Math.PI / 2); tg.translate(0, 0, -0.5);
  const trails = new THREE.InstancedMesh(tg, trailMat(), MAX); trails.frustumCulled = false; trails.count = 0; trails.renderOrder = 6; trails.userData.noAO = true; grp.add(trails);

  const rings = [], bursts = [];
  const ringGeo = new THREE.TorusGeometry(1, 0.022, 8, 72), ringGeo2 = new THREE.TorusGeometry(1, 0.008, 6, 72);
  let beam = null;
  // code vision fallback
  let code = null, saved = null, codeOn = false;
  const ownCode = bare(R);
  function setCode(on) {
    if (on === codeOn) return; codeOn = on;
    if (on) {
      code ||= codeMaterial(); saved = [];
      root.traverse(n => { if (n.isMesh && !n.userData.noAO && n.parent !== grp && n.material && !n.material.transparent && !n.material.isShaderMaterial) { saved.push([n, n.material]); n.material = code; } else if ((n.isMesh || n.isPoints) && n.parent !== grp && n.visible && n.material?.transparent) { saved.push([n, null]); n.visible = false; } });
    } else if (saved) { for (const [n, m] of saved) { if (m) n.material = m; else n.visible = true; } saved = null; }
  }

  let t = 0;
  return {
    group: grp,
    update(dt, rdt, g, F) {
      t += dt;
      const L = F.rounds || []; const n = Math.min(MAX, L.length); let nt = 0;
      for (let i = 0; i < n; i++) {
        const b = L[i], s = b.s ?? 0.06; _v.fromArray(b.dir).normalize(); _q.setFromUnitVectors(Z, _v); _p.fromArray(b.pos);
        if (b.hand) { const f = V.figure(b.hand), B = f?.bones; const tip = B?.index3R || B?.index2R || B?.handR; if (tip) { tip.getWorldPosition(_p); const th = B.thumb3R || B.thumb2R; if (th) _p.lerp(th.getWorldPosition(_s), 0.5); _p.y += s * 0.3; } }
        rounds.setMatrixAt(i, _m.compose(_p, _q, _s.setScalar(s)));
        if (b.trail > 0.01) { const w = s * 1.3; trails.setMatrixAt(nt++, _m.compose(_p, _q, _s.set(w, w, b.trail))); }
      }
      rounds.count = n; trails.count = nt; rounds.visible = n > 0; trails.visible = nt > 0;
      if (n) { rounds.instanceMatrix.needsUpdate = true; trails.instanceMatrix.needsUpdate = true; trails.material.uniforms.t.value = t; }

      const RG = F.rings || [];
      while (rings.length < RG.length) {
        const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0x40ff80, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
        const inner = new THREE.Mesh(ringGeo2, m.material); inner.scale.setScalar(0.9); m.add(inner); m.userData.noAO = true; m.renderOrder = 6; grp.add(m); rings.push(m);
      }
      rings.forEach((m, i) => {
        const r = RG[i]; m.visible = !!r && r.k > 0.01; if (!m.visible) return;
        m.position.fromArray(r.pos); _q.setFromUnitVectors(Z, _v.fromArray(r.dir || [0, 0, 1]).normalize()); m.quaternion.copy(_q);
        m.scale.setScalar(r.r * (1 + 0.03 * Math.sin(t * 4 + i))); m.children[0].scale.setScalar(0.9 - ((t * 0.8) % 1) * 0.5);
        m.material.color.set(r.color ?? 0x40ff80).multiplyScalar(2 * r.k);
      });

      const B = F.bursts || [];
      while (bursts.length < B.length) {
        const s = shell(0x60ff90); const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: sprite('glow'), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
        sp.renderOrder = 7; grp.add(s, sp); bursts.push({ s, sp });
      }
      bursts.forEach((o, i) => {
        const b = B[i], u = b ? (g.time - b.t) / (b.dur || 1.2) : 2, on = u >= 0 && u < 1; o.s.visible = o.sp.visible = on; if (!on) return;
        const R0 = b.r || 4, k = (1 - u) ** 1.5;
        o.s.position.fromArray(b.pos); o.sp.position.fromArray(b.pos); o.s.scale.setScalar(0.2 + R0 * (1 - (1 - u) ** 3));
        o.s.material.uniforms.color.value.set(b.color ?? 0x60ff90); o.s.material.uniforms.k.value = 2.5 * k; o.s.material.uniforms.t.value = u * 3;
        o.sp.material.color.set(b.color ?? 0x60ff90).multiplyScalar(2 * k * (R.settings?.flash ?? 1)); o.sp.scale.setScalar(R0 * 1.6);
      });

      if (F.beam && !beam) { const bg = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true); bg.rotateX(Math.PI / 2); bg.translate(0, 0, 0.5); beam = new THREE.Mesh(bg, new THREE.MeshBasicMaterial({ color: 0xff3020, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); beam.userData.noAO = true; grp.add(beam); }
      if (beam) {
        beam.visible = !!F.beam;
        if (F.beam) { beam.position.fromArray(F.beam.a); _v.fromArray(F.beam.b).sub(beam.position); const l = _v.length(); beam.quaternion.setFromUnitVectors(Z, _v.normalize()); const w = (F.beam.w || 0.02) * (0.8 + 0.4 * Math.random()); beam.scale.set(w, w, l); beam.material.color.set(F.beam.color ?? 0xff3020).multiplyScalar(4); }
      }
      if (ownCode || F.ownCode) { setCode((F.code || 0) > 0.5); if (codeOn) code.uniforms.t.value = t; }
    },
    dispose() { setCode(false); },
  };
}
