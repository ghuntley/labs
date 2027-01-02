import { THREE, view, canvasTex, halo, rng, damp } from './kit.js';

// 8x8 atlas of invented glyphs built from strokes, so no font is needed.
function glyphs() {
  const t = canvasTex(512, 512, (c) => {
    const r = rng(64); c.fillStyle = '#000'; c.fillRect(0, 0, 512, 512); c.strokeStyle = '#fff'; c.lineWidth = 5; c.lineCap = 'square';
    for (let i = 0; i < 64; i++) {
      const ox = (i % 8) * 64 + 14, oy = ((i / 8) | 0) * 64 + 10, P = () => [ox + ((r() * 3) | 0) * 18, oy + ((r() * 4) | 0) * 14.5];
      c.beginPath();
      if (i < 10) { c.font = 'bold 54px monospace'; c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(i), ox + 18, oy + 24); continue; }
      let [x, y] = P(); c.moveTo(x, y);
      for (let k = 0; k < 4; k++) { const [a, b] = P(); if (r() < 0.3) c.moveTo(a, b); else if (r() < 0.5) { c.lineTo(a, y); c.lineTo(a, b); } else c.lineTo(a, b); x = a; y = b; }
      c.stroke();
    }
  }, 'glyphs');
  t.colorSpace = THREE.NoColorSpace; return t;
}

function codeMat(cols, rows, o = {}) {
  return new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: !!o.add, blending: o.add ? THREE.AdditiveBlending : THREE.NormalBlending, depthWrite: !o.add,
    uniforms: { map: { value: glyphs() }, t: { value: 0 }, grid: { value: new THREE.Vector2(cols, rows) }, k: { value: o.k ?? 1 }, digits: { value: o.digits ? 1 : 0 }, seed: { value: o.seed || 0 }, add: { value: o.add ? 1 : 0 } },
    vertexShader: 'varying vec2 v; varying float d; void main(){ v=uv; vec4 mv=modelViewMatrix*vec4(position,1.); d=-mv.z; gl_Position=projectionMatrix*mv; }',
    fragmentShader: `uniform sampler2D map; uniform float t,k,digits,seed,add; uniform vec2 grid; varying vec2 v; varying float d;
      float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7))+seed)*43758.5453); }
      void main(){ vec2 g=v*grid; vec2 id=floor(g), f=fract(g); float sp=8.+h(vec2(id.x,1.))*14.; float len=10.+h(vec2(id.x,2.))*18.; float per=len+4.+h(vec2(id.x,4.))*14.;
        float dist=mod(t*sp+h(vec2(id.x,3.))*100.-(grid.y-id.y), per);
        float b=max(0.,1.-dist/len); b=max(b*b*1.3,.12*step(.4,h(id)));
        float n=floor(h(id+floor(t*(2.+h(id)*6.)))*(digits>.5?10.:64.));
        vec2 cell=vec2(mod(n,8.),7.-floor(n/8.)); float m=texture2D(map,(cell+f)/8.).r;
        vec3 col=mix(vec3(.1,1.,.45)*b, vec3(.8,1.,.9)*1.6, step(dist,1.));
        col*=m*k*exp(-d*.012); gl_FragColor=vec4(col,1.); }` });
}

export async function build(ctx) {
  const { root, def, q } = ctx, { w, len } = def.layout.tunnel, cy = 4.5, mats = [];
  const wall = (W, H, cols, rows, o) => { const m = codeMat(cols, rows, o); mats.push(m); const p = new THREE.Mesh(new THREE.PlaneGeometry(W, H), m); root.add(p); return p; };
  const L = len + 80, zc = L / 2;
  // Walls carry glyphs streaming along the tunnel.
  for (let i = 0; i < 4; i++) {
    const p = wall(w, L, 16, Math.round(L / (w / 16)), { seed: i * 7, k: 1.4 });
    const a = i * Math.PI / 2; p.position.set(Math.cos(a) * w / 2, cy + Math.sin(a) * w / 2, zc);
    // plane Y axis along the tunnel, normal toward the axis
    const n = new THREE.Vector3(-Math.cos(a), -Math.sin(a), 0), y = new THREE.Vector3(0, 0, 1), x = new THREE.Vector3().crossVectors(y, n);
    p.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, n));
  }
  // Hanging curtains of code inside.
  const r = rng(3);
  for (let i = 0; i < (q.detail ? 40 : 12); i++) {
    const p = wall(1.6, w, 5, 18, { seed: i * 3.1, add: true, k: 0.8 }); const s = i % 2 ? 1 : -1;
    p.position.set(s * (1.2 + r() * 1.2), cy, 6 + i * (L / 40)); p.rotation.y = (r() - 0.5) * 1.2;
  }
  // The giant zero the camera dives through.
  const zero = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.35, 12, 64), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.1, 1.1, 0.45), fog: false })); zero.scale.set(0.85, 1.15, 0.4); zero.position.set(0, cy, -0.2); root.add(zero);
  const face = wall(40, 24, 80, 48, { digits: true, k: 0.7, seed: 2 }); face.position.set(0, cy, 0.3);
  face.material.fragmentShader = face.material.fragmentShader.replace('void main(){', 'void main(){ if(length((v-.5)*vec2(40.,24.)/vec2(2.9,3.9))<1.) discard;');
  const end = halo(0xd8fff0, 10, 1, [0, cy, len + 30]); root.add(end);
  const black = new THREE.Mesh(new THREE.SphereGeometry(600, 12, 8), new THREE.MeshBasicMaterial({ color: 0, side: THREE.BackSide, fog: false, depthWrite: false })); black.renderOrder = -10; root.add(black);
  let k = 1;
  return view(ctx, { tick(dt, rdt, g, s, t) {
    k = damp(k, s.mode === 'tunnel' || !s.mode ? 1 : 0.2, 5, rdt || 1);
    for (const m of mats) m.uniforms.t.value = t * 1.5;
    const z = ctx.V.camera.position.z; end.scale.setScalar(6 + Math.max(0, z) * 0.5); end.material.opacity = k;
  } });
}
