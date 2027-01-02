// Contact sheets of clips. Driven by tools/anim/sheet.mjs.
import { install } from '../runtime/anim/index.js';
import { body } from './anim-body.js';
import { stage, prop, chair } from './anim-stage.js';

export default async (engine, P, { THREE }) => {
  const st = stage(engine);
  const anim = await install(engine, { packs: [P.get('pack') || 'anim/clips.bin'] });
  const figs = {};
  const get = async id => { if (!figs[id]) { const f = figs[id] = await body(id); engine.scene.add(f.root); f.a = anim.animator(f, { perform: false, fidget: false, vary: false, rootMotion: 'ignore', seed: 1 }); } return figs[id]; };
  const seat = chair(); seat.visible = false; engine.scene.add(seat);
  const cam = engine.camera; cam.fov = 30; cam.updateProjectionMatrix();

  async function sheet({ clips, n = 6, view = 35, cell = [240, 320], who, zoom = 1, focus, hand, at, prop: pk }) {
    const [w, h] = cell, out = document.createElement('canvas'); out.width = w * n; out.height = h * clips.length;
    const g = out.getContext('2d');
    engine.resize(w, h, 1);
    for (let r = 0; r < clips.length; r++) {
      const name = clips[r], info = anim.info(name) || {};
      const id = who || (info.sex === 'f' ? 'f1' : 'm1'), f = await get(id);
      for (const o of Object.values(figs)) o.root.visible = o === f;
      f.a.hold(null, { hand: 'L' }); f.a.hold(null, { hand: 'R' });
      const props = pk ? { R: pk } : info.props || {};
      for (const s of ['L', 'R']) if (props[s]) f.a.hold(prop(props[s]), { kind: props[s], hand: s, stance: false });
      seat.visible = info.posture === 'sit' && !info.from;
      for (let i = 0; i < n; i++) {
        const dur = info.dur || 1, t = at != null ? at : info.loop ? (i / n) * dur : (i / Math.max(1, n - 1)) * dur;
        f.a.pose(name, t, { hand });
        f.update(0);
        const v = (view * Math.PI) / 180, d = (4.3 / zoom) * (f.height / 1.75);
        const c = new THREE.Vector3(f.bones[0].position.x, 0.9 * f.height / 1.75, f.bones[0].position.z);
        if (focus) f.worldOf(focus, c);
        cam.position.set(c.x + Math.sin(v) * d, c.y + d * 0.08, c.z + Math.cos(v) * d); cam.lookAt(c);
        st.follow(new THREE.Vector3(c.x, 0, c.z));
        engine.render(0);
        g.drawImage(engine.renderer.domElement, i * w, r * h, w, h);
        g.fillStyle = '#fff'; g.font = '12px sans-serif'; g.fillText(t.toFixed(2), i * w + 4, r * h + h - 5);
      }
      g.fillStyle = '#ffe680'; g.font = 'bold 14px sans-serif'; g.fillText(name, 5, r * h + 16);
    }
    return out.toDataURL('image/jpeg', 0.9);
  }
  return { sheet, list: () => anim.list() };
};
