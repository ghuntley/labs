// The little television over the checkout, carrying a live picture of an unnamed statesman,
// the halo on the carton under consideration and the cheque as it is filled in.
import { chapter, THREE, glow, canvasTex, mesh, lit } from './common.js';
import { screenMaterial } from './loft.js';
import { hdrType } from './util.js';
import { cheque } from '../art.js';

export default chapter((S, g, B) => {
  let scr, rt, cam, n = 0, mark;
  const L = S.v.addLight([0, 0, 0], '#fff4e8', 0, 6, 'fill'); L.off = true;
  return {
    load() {
      const [x, y, z, ry, w, h] = g.x.tv;
      scr = B.add(new THREE.Mesh(new THREE.PlaneGeometry(w, h), screenMaterial(THREE))); scr.position.set(x, y, z); scr.rotation.y = ry;
      rt = new THREE.WebGLRenderTarget(256, 192, { type: hdrType(S.v) });
      const C = g.x.cams.news; cam = new THREE.PerspectiveCamera(C.fov, 4 / 3, 0.1, 12); cam.position.set(...C.pos); cam.lookAt(...C.at);
      scr.material.uniforms.tA.value = rt.texture; scr.material.uniforms.uGain.value = g.vars.tvGain || 1.3;
      L.p = [C.at[0] + 0.8, 2.3, C.at[2] + 1.4]; L.i = 0.5;
      mark = B.add(glow('#ffe080', 0.3, 0.5)); mark.visible = false;
    },
    build: {
      cheque() {
        const G = new THREE.Group();
        const book = B.box(0.2, 0.012, 0.11, '#2a3a5a', 0, 0.006, 0, { roughness: 0.5 });
        const tex = canvasTex(480, 320, (c, w, h) => cheque(c, w, h, 0));
        // only the printed slip of the drawing
        tex.repeat.set(1, 0.75); tex.offset.set(0, 0.125);
        const slip = mesh(new THREE.PlaneGeometry(0.18, 0.09).rotateX(-Math.PI / 2), lit('#ffffff', { map: tex, roughness: 0.8 }), 0, 0.013, 0);
        const pen = B.group(B.cyl(0.005, 0.005, 0.13, '#2050c0', 0, 0.075, 0, {}, 8), B.cyl(0.001, 0.005, 0.012, '#dddddd', 0, 0.006, 0, {}, 8));
        pen.rotation.set(0.35, 0, -0.3); pen.scale.setScalar(0.8);
        G.add(book, slip, pen); let seen = -1;
        G.userData.update = (dt, p) => {
          const v = Math.round((p.data.v || 0) * 40);
          if (v !== seen) { seen = v; tex.redraw((c, w, h) => cheque(c, w, h, v / 40)); }
          const u = p.data.v || 0, t = S.v.time;
          pen.visible = u < 1;
          const row = u < 0.3 ? [0.05, -0.03] : u < 0.5 ? [-0.03, 0] : u < 0.6 ? [-0.02, 0.012] : [0.005 + (u - 0.6) / 0.4 * 0.07, 0.028];
          pen.position.set(row[0] + Math.sin(t * 17) * 0.006, 0.014 + (p.data.on ? 0 : 0.01), row[1] + Math.cos(t * 13) * 0.004);
        };
        return B.keep(G);
      },
    },
    update(dt) {
      scr.material.uniforms.uTime.value += dt;
      const p = g.vars.pick && g.props[g.vars.pick]; mark.visible = !!p && !p.hidden;
      if (p) mark.position.set(p.x - 0.06, p.y + 0.14, p.z);
    },
    after() {
      const on = !!g.vars.tv; L.off = !on;
      scr.material.uniforms.uStatic.value = on ? 0.05 : 0.5;
      if (!on || (n++ % 2 && S.v.q.mat < 3)) return;
      const r = S.v.r, prev = r.getRenderTarget(), sh = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; scr.visible = false;
      const C = g.x.cams.news, t = S.v.time; cam.position.set(C.pos[0] + Math.sin(t * 1.3) * 0.02, C.pos[1] + Math.sin(t * 1.7) * 0.015, C.pos[2]);
      r.setRenderTarget(rt); r.clear(); r.render(S.v.scene, cam); r.setRenderTarget(prev); r.shadowMap.autoUpdate = sh; scr.visible = true;
    },
    dispose() { rt?.dispose(); },
  };
});
