import { actions, always, eventually } from '@antithesishq/bombadil';
import { registerCustomAction } from '@antithesishq/bombadil/browser';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?debug&q=min: leave partway through a conversation and again partway through an
// investigation, reloading the page each time, and come back to the same place.
const leave = registerCustomAction('leave', async (d, w: any) => {
  const prev = JSON.parse(w.sessionStorage.getItem('eh-left') || '{"n":0}');
  w.sessionStorage.setItem('eh-left', JSON.stringify({ n: prev.n + 1, at: d.getElementById('hud')!.dataset.at, line: d.getElementById('line')!.textContent, found: w.EH.sim.found, back: false }));
  w.location.reload(); await new Promise(r => setTimeout(r, 3000));
});
const hold = registerCustomAction('hold', async (_d, w: any) => {
  const p = { autoVoice: false, textSpeed: 3 };
  Object.assign(w.EH.prefs, p); w.localStorage.setItem('eisenhorn.prefs-v1', JSON.stringify(p)); w.sessionStorage.setItem('eh-left', '{"n":0}');
});
const returned = registerCustomAction('returned', async (_d, w: any) => {
  const l = JSON.parse(w.sessionStorage.getItem('eh-left')); l.back = true; w.sessionStorage.setItem('eh-left', JSON.stringify(l));
});
const examine = registerCustomAction('examine', async (_d, w: any) => {
  const s = w.EH.sim, c = s.clues.find((c: any) => !c.h && !c.got);
  if (c) { s.p.x = c.x + 0.8; s.p.z = c.z; s.p.vx = s.p.vz = 0; }
});

export const leave_and_return = actions(() => {
  const u = ui.current, c = u.clicks, n = u.left?.n ?? 0, away = n > 0 && !u.left.back;
  const go = (a: any) => [a || 'Wait'];
  if (!u.ready || u.loading) return ['Wait'];
  if (u.dialog) return go(u.close);
  if (u.screen === 'title') return u.left ? go(c.play) : [hold()];
  if (u.screen === 'card') return go(c.cgo);
  if (u.screen === 'paused') return go(c.resume);
  if (u.screen !== 'play') return ['Wait'];
  if (away) return u.ui || (u.phase === 'act' && u.live) ? [returned()] : ['Wait'];
  const line = Number(u.at.split('.')[3]);
  if (n === 0) return u.ui === 'talk' && line >= 1 ? [leave()] : go(c.next);
  if (n === 1) {
    if (u.step === 'act') {
      if (u.found >= 1) return u.ui ? go(c.next) : [leave()];
      return [c.prompt || examine()];
    }
    return go(c.skip || c.next);
  }
  return ['Wait'];
});

export const comes_back_to_the_same_place = always(() => {
  const u = ui.current;
  if (!u.ready || !u.left?.n || u.left.back) return true;
  if (u.screen === 'title') return u.savedAt === u.left.at && u.playLabel.startsWith('Continue');
  if (u.screen === 'card') return u.goLabel === 'Resume' && u.at === u.left.at;
  if (u.screen === 'play' && (u.ui || (u.phase === 'act' && u.live))) {
    return u.at === u.left.at && (u.left.n > 1 ? u.found === u.left.found : u.line === u.left.line);
  }
  return true;
});
export const resumes_the_same_line = eventually(() => ui.current.left?.n === 1 && ui.current.left.back && ui.current.ui === 'talk').within(50, 'seconds');
export const resumes_with_evidence_kept = eventually(() => ui.current.left?.n === 2 && ui.current.left.back && ui.current.found >= 1 && ui.current.phase === 'act').within(100, 'seconds');
