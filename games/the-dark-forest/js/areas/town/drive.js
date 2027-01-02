// Vehicles on the road and under sail.
// Methods mixed into View.
import { V3, rnd, makeGate } from '../../gfx/props.js';
import { craft } from '../../gfx/space.js';
import { clamp } from '../../util.js';
const BLUE = 0x70c8ff, GOLD = 0xffc060;

export const DRIVE = {
  makeDrive() {
    const m = this.g.m;
    this.car = craft(this, m.V.m, 1); this.escort = m.escort.map(() => craft(this, m.V.m, 1, !this.lite));
    const R = m.V.sail ? 14 : 6;
    this.dgates = m.gates.map(q => { const o = makeGate(BLUE, R); o.position.set(q.x, q.y + R * 0.45, q.z); o.rotation.y = m.C.heading(q.d); this.root.add(o); return o; });
    this.dgoal = makeGate(GOLD, R * 1.3); this.root.add(this.dgoal);
  },
  driveUpdate(dt, t) {
    const g = this.g, m = g.m, p = m.p, sail = m.V.sail;
    const put = (o, q, pitch, roll) => { o.position.set(q.x, q.y + (sail ? Math.sin(t * 1.3) * 0.08 : 0.05), q.z); o.rotation.set(-pitch, q.yaw + Math.PI, roll, 'YXZ'); o.updateMatrixWorld(); };
    put(this.car, p, sail ? Math.sin(t) * 0.03 : p.pitch, m.roll);
    m.escort.forEach((e, i) => put(this.escort[i], e, Math.atan((m.C.y(-e.z + 3) - m.C.y(-e.z - 3)) / 6), 0));
    const night = (this.sc.env.lamp ?? 0) > 0.5;
    if (!sail) for (const o of [this.car, ...this.escort]) {
      const b = o.userData.model.box;
      for (const s of [-0.7, 0.7]) {
        const f = o.localToWorld(V3(s * b.max.x, 0.8, b.max.z)), r = o.localToWorld(V3(s * b.max.x, 0.9, b.min.z));
        if (night) this.glows.add(f.x, f.y, f.z, 1.2, 0xfff0d0, 2);
        this.glows.add(r.x, r.y, r.z, m.thr < 0 ? 0.7 : 0.35, 0xff2010, m.thr < 0 ? 3 : 1.2);
      }
      if (m.V.escort) { const c = Math.sin(t * 12) > 0; const q = o.localToWorld(V3(c ? 0.5 : -0.5, 2.6, 0)); this.glows.add(q.x, q.y, q.z, 1.5, c ? 0xff2020 : 0x2040ff, 3); }
    }
    if (dt > 0 && m.v > 4) {
      const back = this.car.localToWorld(V3(rnd(0.8), 0.2, -2.5));
      if (sail) { if (Math.random() < dt * 20) this.fx.emit(back.x, 0.1, back.z, { soft: true, k: 1, color: 0xe0e8f0, a: 0.35, life: 2.5, s0: 0.6, s1: 2.5, vx: rnd(0.5), vz: rnd(0.5) }); }
      else if ((m.rough || /desert|forest|snow/.test(this.L.id)) && Math.random() < dt * 15) this.fx.puff(back, { n: 1, size: 1, speed: 1, life: 1.5, a: 0.25, color: this.L.id === 'snowroad' ? 0xd8e0f0 : 0xa08868 });
    }
    const show = !this.noMarks && g.phase === 'play', next = m.gates.find(q => !q.got);
    m.gates.forEach((q, i) => { const o = this.dgates[i]; o.visible = show && !q.got && q.d - m.d < 400; if (o.visible) o.material.uniforms.uA.value = (q === next ? 0.9 : 0.3) * clamp((q.d - m.d) / 15, 0.1, 1); });
    const tg = g.next; this.dgoal.visible = show && !!tg;
    if (this.dgoal.visible) { this.dgoal.position.set(tg.x, tg.y + 2, tg.z); this.dgoal.rotation.y = m.C.heading(tg.d); }
  },
};
