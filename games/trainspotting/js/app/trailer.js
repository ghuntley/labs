// ?trailer=1: deterministic capture. window.trailer.load(chapter, scene), then frame(dt) advances and draws one frame.
import { layoutsFor } from '../core/layouts.js';
import { autopilot } from '../core/director.js';

export async function installTrailer(api) {
  let g = null;
  const size = (new URLSearchParams(location.search).get('size') || '1920x1080').split('x').map(Number);
  api.view.fixed = size; api.view.resize(size[0], size[1]);
  window.trailer = {
    ready: true, api, get game() { return g; },
    async load(id, si = 0, skip = 0) {
      const C = api.CHAPTERS.find(c => c.id === id) || api.CHAPTERS[+id - 1]; const ch = (await C.load()).default, L = await layoutsFor(ch);
      await api.voices.load(C.id);
      let go; g = new api.Director(ch, { load: (sc, f) => { go = f; }, dur: l => api.voices.dur(l), on: (e, x) => { api.stage.handle(e, x); if (e === 'card') api.hud.card(x); } }, { games: api.GAMES, layouts: L });
      g.start(typeof si === 'string' ? Math.max(0, ch.scenes.findIndex(s => s.id === si)) : si);
      await api.stage.load(g); api.stage.fadeIn = 0; api.hud.clear(); document.getElementById('hud').hidden = false; go();
      for (let t = 0; t < skip; t += 1 / 60) { g.update(1 / 60, autopilot(g, { talk: true })); if (g.mode === 'fail') g.pass(); }
      api.stage.camN = -1; return g;
    },
    frame(dt = 1 / 60, cam) {
      api.stage.cine = cam || null; api.stage.autoFollow = true;
      g.update(dt, autopilot(g, { talk: true })); if (g.mode === 'fail') g.pass();
      api.stage.update(dt); api.draw(dt); api.hud.update(g, dt, { voiced: true, controls: null, stage: api.stage });
      return g.mode;
    },
  };
}
