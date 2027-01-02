// Maude's loft: the trolley and lines of the flying rig follow whoever hangs in the sling,
// and the big screen can carry a live picture from the tape set hidden behind the wall.
// g.vars.sling = id of the person in the harness (found by pose when unset).
// g.vars.tv = 'tape' (live from the tape camera), 'card' (title in g.vars.tvText), 'static' or nothing.
import { hdrType, relight } from './util.js';

export function screenMaterial(THREE) {
  return new THREE.ShaderMaterial({
    uniforms: { tA: { value: null }, uTime: { value: 0 }, uGain: { value: 1 }, uStatic: { value: 0 }, uOn: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D tA; uniform float uTime, uGain, uStatic, uOn; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main(){
        vec2 c = vUv * 2.0 - 1.0; c *= 1.0 + 0.06 * dot(c, c); vec2 uv = c * 0.5 + 0.5;
        float line = floor(uv.y * 180.0), fr = floor(uTime * 24.0);
        float band = smoothstep(0.96, 1.0, sin(uv.y * 3.0 - uTime * 0.7) * 0.5 + 0.5);
        uv.x += (h(vec2(line, fr)) - 0.5) * 0.004 + band * 0.02;
        vec3 col = vec3(texture2D(tA, uv + vec2(0.004, 0.0)).r, texture2D(tA, uv).g, texture2D(tA, uv - vec2(0.004, 0.0)).b) * uGain;
        float n = h(floor(uv * vec2(240.0, 180.0)) + fr);
        col = mix(col, vec3(n * 0.6), uStatic) + (n - 0.5) * 0.04 + band * 0.05;
        col *= 0.82 + 0.18 * sin(uv.y * 560.0);
        float edge = step(abs(c.x), 1.0) * step(abs(c.y), 1.0) * (1.0 - 0.5 * dot(c, c) * 0.6);
        gl_FragColor = vec4(max(col, 0.0) * edge * uOn + 0.01, 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
      }`,
  });
}

export default function (S, g) {
  const { THREE, lit, mesh, canvasTex, dispose } = S.kit;
  const X = g.x; let rig, lines = [], scr, rt, cam, card, cardFor = null, n = 0;
  const A = new THREE.Vector3(), B = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);

  let seen = null;
  const light = () => {
    if (S.v.ins === seen) return;
    if (!g.sc.inside && !g.inside && !g.sc.opts?.ins) relight(S, ['night', 'sodium', 'dark', 'dusk'].includes(g.look)
      ? { bake: [1.0, 0.78, 0.5], bakeI: 0.9, lampI: 1.5, lamp: [1.0, 0.78, 0.55], amb: 0.1, sun: 0, exp: 1.3, lampsOn: 1, haze: 0.008 }
      : { bake: [1.0, 0.95, 0.88], bakeI: 1.5, lampI: 0.8, lamp: [1.0, 0.85, 0.68], amb: 0.18, sun: 0, exp: 1.2, lampsOn: 1, haze: 0.006 });
    seen = S.v.ins;
  };

  return {
    load() {
      light();
      if (X.rig) {
        rig = new THREE.Group(); const steel = lit('#3a3a3a', { metalness: 0.7, roughness: 0.45 }), rope = lit('#1a1a1a');
        rig.add(mesh(new THREE.BoxGeometry(0.4, 0.25, 0.6), steel, 0, -0.12, 0));
        rig.add(mesh(new THREE.BoxGeometry(0.5, 0.05, 0.9), steel, 0, -0.3, 0));
        S.add(rig); rig.position.set(0, X.rig.y, X.rig.z0);
        for (let i = 0; i < 4; i++) { const l = mesh(new THREE.CylinderGeometry(0.008, 0.008, 1, 4), rope); l.castShadow = false; lines.push(S.add(l)); }
        rig.userData.hook = S.add(mesh(new THREE.TorusGeometry(0.12, 0.02, 6, 12), steel));
      }
      if (X.screen) {
        const [x, y, z, ry, w, h] = X.screen;
        scr = new THREE.Mesh(new THREE.PlaneGeometry(w, h), screenMaterial(THREE)); scr.position.set(x, y, z); scr.rotation.y = ry; scr.visible = false; S.add(scr);
        card = canvasTex(320, 240, () => {});
      }
    },
    update(dt) {
      light();
      if (rig) {
        let who = g.vars.sling ? g.who(g.vars.sling) : null;
        if (!who) for (const id in g.cast) { const a = g.cast[id]; if (!a.hidden && (a.anim === 'sling' || a.anim === 'dangle') && Math.abs(a.x) < 2.5) { who = a; break; } }
        const z = who ? Math.max(X.rig.z0, Math.min(X.rig.z1, who.z)) : rig.position.z; rig.position.z = z;
        const f = who && S.fig(who.id);
        if (f) { f.root.updateMatrixWorld(true); f.bonePos('hips', B); } else if (who) B.set(who.x, who.y + 0.35, who.z); else B.set(0, 2.6, z);
        const ry = who ? who.ry : 0, fx = Math.sin(ry), fz = Math.cos(ry), hang = who && who.anim === 'sling';
        rig.userData.hook.position.copy(B); rig.userData.hook.visible = !who;
        lines.forEach((l, i) => {
          const sx = i & 1 ? 0.2 : -0.2, sz = i & 2 ? 0.35 : -0.35;
          A.set(sx, X.rig.y - 0.3, z + sz);
          const o = hang ? sz * 0.8 : 0, w = who ? sx * 0.6 : 0;
          const E = l.userData.e || (l.userData.e = new THREE.Vector3());
          E.set(B.x + fz * w + fx * o, B.y + 0.1, B.z - fx * w + fz * o);
          l.position.addVectors(A, E).multiplyScalar(0.5); l.scale.y = A.distanceTo(E); l.quaternion.setFromUnitVectors(up, E.sub(A).normalize());
        });
      }
      if (scr) {
        const t = g.vars.tv, u = scr.material.uniforms; scr.visible = !!t; u.uTime.value += dt;
        if (!t) return;
        u.uStatic.value = t === 'static' ? 1 : (g.vars.tvNoise || 0.03);
        if (t === 'tape') {
          if (!rt) { rt = new THREE.WebGLRenderTarget(320, 240, { type: hdrType(S.v) }); cam = new THREE.PerspectiveCamera(45, 4 / 3, 0.1, 30); }
          u.tA.value = rt.texture; u.uGain.value = g.vars.tvGain || 1.6;
        } else {
          const txt = g.vars.tvText || '';
          if (txt !== cardFor) { cardFor = txt; card.redraw((c, w, h) => {
            const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#1a2a6a'); gr.addColorStop(1, '#6a1a4a'); c.fillStyle = gr; c.fillRect(0, 0, w, h);
            c.fillStyle = 'rgba(255,255,255,.12)'; for (let i = 0; i < 8; i++) c.fillRect(0, i * 30, w, 12);
            const L = txt.split('\n'); c.textAlign = 'center'; c.textBaseline = 'middle';
            L.forEach((s, i) => { c.font = `italic bold ${i ? 22 : 40}px Georgia, serif`; const y = h / 2 + (i - (L.length - 1) / 2) * 46; c.fillStyle = '#000'; c.fillText(s, w / 2 + 3, y + 3, w - 30); c.fillStyle = i ? '#fff' : '#ffd040'; c.fillText(s, w / 2, y, w - 30); });
          }); }
          u.tA.value = card; u.uGain.value = 0.9;
        }
      }
    },
    after() {
      if (!scr || g.vars.tv !== 'tape' || !rt) return;
      if (n++ % 2 && S.v.q.mat < 3) return;
      const C = g.vars.tvCam || X.cams.tape; cam.position.set(...C.pos); cam.lookAt(...C.at); if (cam.fov !== C.fov) { cam.fov = C.fov; cam.updateProjectionMatrix(); }
      const r = S.v.r, prev = r.getRenderTarget(), sh = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; scr.visible = false;
      r.setRenderTarget(rt); r.clear(); r.render(S.v.scene, cam); r.setRenderTarget(prev); r.shadowMap.autoUpdate = sh; scr.visible = true;
    },
    dispose() {
      if (rig) { dispose(rig.userData.hook); dispose(rig, true); lines.forEach(l => dispose(l, true)); }
      if (scr) dispose(scr, true); rt?.dispose(); card?.dispose();
    },
  };
}
