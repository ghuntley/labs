// Drives the kit harness (tests/book-kit/harness) so kit owners can use capture, compare and loops.
//   studio capture my-shots.json /tmp/out      with "game": "kit-harness" and shots like
//   { "id": "front", "query": "scene=./cast.js", "scene": "front" }
export default {
  slug: 'kit-harness', title: 'book-kit harness', path: '/tests/book-kit/harness/index.html', query: 'fixed', tierParam: 'tier', hook: 'KIT',
  ready: ctx => { if (window.KIT?.error) throw new Error(window.KIT.error); return !!window.KIT?.ready; },
  engine: () => window.KIT.engine,
  async load(shot) { if (shot.scene !== undefined) await window.KIT.shot(shot.scene, shot.opts); },
  step(dt, { speed, draw }) { const { demo, engine } = window.KIT; demo.update?.(dt * speed); if (draw) engine.render(dt * speed); else engine.update(dt * speed); },
  camera: () => false,
};
