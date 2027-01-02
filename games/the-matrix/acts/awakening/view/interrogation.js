import { mergeGeometries } from '../../../vendor/addons/utils/BufferGeometryUtils.js';
import { THREE, load, take, lights, view, door, halo, clamp, lerp } from './kit.js';
import { makeBug } from './bug.js';

// Wall of identical monitors fed by a live camera in the corner of the room.
function monitorWall(ctx, [cx, cy, cz], camPos) {
  const { R, q } = ctx, geos = [];
  for (let i = -6; i <= 6; i++) for (let j = -4; j <= 4; j++) {
    const g = new THREE.PlaneGeometry(0.56, 0.43, 8, 6), p = g.attributes.position;
    for (let k = 0; k < p.count; k++) { const u = p.getX(k) / 0.28, v = p.getY(k) / 0.215; p.setZ(k, 0.03 * (1 - 0.5 * (u * u + v * v))); }
    g.translate(cx + i * 0.72, cy + j * 0.58, cz + 0.005); geos.push(g);
  }
  const rt = new THREE.WebGLRenderTarget(q.detail ? 512 : 256, q.detail ? 384 : 192, { type: THREE.HalfFloatType });
  const cam = new THREE.PerspectiveCamera(70, 4 / 3, 0.05, 20); cam.position.fromArray(camPos); cam.lookAt(0.3, 0.6, -0.2);
  const mat = new THREE.ShaderMaterial({ uniforms: { map: { value: rt.texture }, t: { value: 0 }, gain: { value: 1 } },
    vertexShader: 'varying vec2 v; varying float s; void main(){ v=uv; s=fract(sin(dot(floor(position.xy/vec2(.72,.58)+.5),vec2(12.9,78.2)))*437.5); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform sampler2D map; uniform float t, gain; varying vec2 v; varying float s;
      void main(){ vec2 c=v-.5; float r=dot(c,c); vec2 uv=.5+c*(1.+r*.25); vec3 col=texture2D(map,uv).rgb*gain; float l=dot(col,vec3(.3,.59,.11));
        col=mix(vec3(l),col,.4)*vec3(.75,1.05,.85)*1.5; col*=.82+.18*sin(v.y*600.); col*=max(0.,1.-r*1.8); col*=.9+.1*s+.04*sin(t*20.+s*50.);
        col+=.05*smoothstep(.1,0.,abs(fract(v.y-t*.2+s)-.5));
        vec2 e=abs(c)*2.; float m=1.-smoothstep(.9,1.,pow(pow(e.x,6.)+pow(e.y,6.)+1e-6,1./6.)); gl_FragColor=vec4(min(col,vec3(3.))*m/gain,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const mesh = new THREE.Mesh(mergeGeometries(geos), mat);
  let acc = 1;
  return { mesh,
    update(rdt, t) {
      mat.uniforms.t.value = t; mat.uniforms.gain.value = R.fxLight?.sceneExposure || 1; acc += rdt; if (acc < 1 / 15) return; acc = 0;
      const r = R.renderer, prev = r.getRenderTarget(), ac = r.autoClear; r.autoClear = true; mesh.visible = false;
      r.setRenderTarget(rt); r.render(R.scene, cam); r.setRenderTarget(prev); r.autoClear = ac; mesh.visible = true;
    },
    dispose() { rt.dispose(); mesh.geometry.dispose(); mat.dispose(); } };
}

export async function build(ctx) {
  const { root, def, V, R } = ctx, LY = def.layout;
  const M = await load(ctx, 'interrogation');
  const chair = take(M, 'chair'), bug = makeBug(M);
  const props = { chair_n: chair, chair_s: chair.clone(), door: door(M, 'door', 1.6), dossier: take(M, 'dossier'), bug, case: take(M, 'case') };
  const lid = props.dossier.getObjectByName('dossier_lid');
  const wall = monitorWall(ctx, LY.cctv, LY.cam); root.add(wall.mesh);
  const [cx, cy, cz] = LY.cctv;
  root.add(halo(0x80c0a0, 14, 0.12, [cx, cy, cz + 0.5]));
  lights(ctx, [
    { pos: [0, 2.8, 0], target: [0, 0, 0], color: 0xeaffea, intensity: 16, range: 8, angle: 1.2, shadow: true },
    { pos: [0, 1.6, 1.8], color: 0xd8f0d8, intensity: 2.5, range: 5 },
    { pos: [0, 1.6, -1.8], color: 0xd8f0d8, intensity: 2.5, range: 5 },
    { pos: [4, 2.6, 1.2], color: 0xd8f0d8, intensity: 4, range: 5 }
  ]);
  // Ripple in the skin where the bug goes in.
  const dent = new THREE.Mesh(new THREE.RingGeometry(0.005, 0.05, 24), new THREE.MeshBasicMaterial({ color: 0x3a1a10, transparent: true, opacity: 0.4, depthWrite: false })); dent.rotation.x = -Math.PI / 2; dent.visible = false; root.add(dent);

  const a = new THREE.Vector3(), b = new THREE.Vector3();
  return view(ctx, { props,
    sync(p, o) { if (p.id === 'dossier' && lid) lid.rotation.z = p.state * 3.0; },
    tick(dt, rdt, g, s, t) {
      if (R.camera.position.x > 15) wall.update(rdt || 1, t);
      const p = g.props.get('bug');
      dent.visible = false;
      if (!p?.visible) return;
      bug.userData.pose(t, p.state, s.burrow !== undefined ? 1 : 0.2);
      // Settle onto the real belly of whatever body the cast supplies.
      const f = s.onBelly && V.figure('neo');
      if (f?.bones?.spine && f.bones.hips) {
        f.bones.spine.getWorldPosition(a); f.bones.hips.getWorldPosition(b); a.lerp(b, 0.4); a.y += 0.13;
        const k = clamp(s.onBelly, 0, 1), u = s.burrow || 0;
        bug.position.set(lerp(p.pos[0], a.x, k), lerp(p.pos[1], a.y + 0.02 - u * 0.2, k), lerp(p.pos[2], a.z, k));
        if (s.burrow !== undefined) { dent.visible = true; dent.position.set(a.x, a.y + 0.005, a.z); dent.scale.setScalar(0.6 + 0.4 * Math.sin(t * 20)); }
      }
    },
    dispose() { wall.dispose(); } });
}
