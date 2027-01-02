// A plain outdoor stage for checking props. Loaded inside the capture page by tests/the-hangover/render/lookdev.mjs scripts.
//   await __show.open({ look }); __show.car('classic', { state: 'wrecked' });
const c = window.__capture;
let n = 0;
window.__show = {
  async open(o = {}) {
    const id = 'show-' + (o.ground || 'concrete');
    c.PLACES[id] = { id, look: o.look || 'vegas_day', ground: 'hard', bounds: [-60, -2, -60, 60, 30, 60], solids: [], marks: { start: [0, 0, 0, 0] }, env: o.env || {},
      view: async () => ({ build({ R, THREE, root }) {
        const f = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), R.surface(o.ground || 'concrete', { seams: false })); f.receiveShadow = true; root.add(f);
      } }) };
    await c.sandbox({ place: id, cast: '', look: o.look || 'vegas_day' });
    await c.step(1 / 30, 1);
    for (const a of [...c.g.actors.values()]) a.remove();
    c.g.me = null;
    return true;
  },
  thing(model, at = [0, 0, 0, 0], o = {}) { const t = c.g.thing(o.id || 'p' + n++, { model, at, solid: false, ...o }); Object.assign(t, o.set || {}); return t; },
  actor(who, at = [0, 0, 0, 0], o = {}) { return c.g.add(o.id || who + n++, who, at, o); },
  clear() { for (const t of [...c.g.things.values()]) t.remove(); for (const a of [...c.g.actors.values()]) a.remove(); },
};
