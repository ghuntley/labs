// 3D dressing and overlays for activities, keyed by id: { view(V, s, g, root), draw(ctx, w, h, s, g, V) }.
import { flyView } from './view/fly.js';
import * as A from './view/action.js';
import * as K from './view/skill.js';
import * as T from './view/trek.js';
import * as P from './view/panel.js';
import { skin, overlay } from './view/hud.js';

// Panels get their drawing here, since the simulation cannot draw.
const entry = (view, draw) => ({
  view: view && ((V, s, g, root) => { skin(s.panel); const out = view(V, s, g, root); return { update: (dt, gg) => { skin(s.panel); out.update?.(dt, gg); }, dispose: () => out.dispose?.() }; }),
  draw: ((d) => (c, w, h, s, g, V) => { if (s.panel && !s.panel.draw) skin(s.panel); d(c, w, h, s, g, V); })(draw || overlay()),
});

export const views = {
  fly: entry(flyView, A.flyDraw),
  aim: entry(A.aimView, A.aimDraw),
  shoot: entry(A.shootView, A.shootDraw),
  brawl: entry(A.brawlView, A.shootDraw),
  duel: entry(A.duelView, A.duelDraw),
  dodge: entry(A.dodgeView),
  tug: entry(A.tugView, A.tugDraw),
  rhythm: entry(K.rhythmView, K.rhythmDraw),
  focus: entry(K.focusView, K.focusDraw),
  balance: entry(T.balanceView, T.balanceDraw),
  run: entry(T.runView, T.runDraw),
  sneak: entry(T.sneakView, T.sneakDraw),
  search: entry(T.searchView, T.searchDraw),
  stash: entry(T.stashView, T.stashDraw),
  herd: entry(T.herdView, T.herdDraw),
  scrub: entry(null, P.scrubDraw),
  keypad: entry(P.keypadView),
  steps: entry(P.stepsView, P.stepsDraw),
  scan: entry(P.scanView, P.scanDraw),
  mash: entry(P.mashView, P.mashDraw),
};
