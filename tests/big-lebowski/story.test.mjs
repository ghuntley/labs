// Every chapter parses, uses known things, plays through to the end and resumes from each checkpoint.
// ONLY=early or ONLY=loft narrows the run.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CHAPTERS } from '../../games/big-lebowski/js/core/chapters.js';
import { loadChapter, loadLayout, needs, knownModel } from '../../games/big-lebowski/js/core/load.js';
import { Director } from '../../games/big-lebowski/js/core/director.js';
import { playOut, pilot } from '../../games/big-lebowski/js/core/pilot.js';
import { allLines } from '../../games/big-lebowski/js/core/lines.js';
import { hasProp } from '../../games/big-lebowski/js/core/ext.js';
import { MOVES, GAITS, ANIMAL_MOVES } from '../../games/big-lebowski/js/core/moves.js';
import { MUSIC, AMBIENCE, LOOPS, SFX } from '../../games/big-lebowski/js/core/cues.js';
import { LOOKS, INSIDE } from '../../games/big-lebowski/js/gfx/looks.js';

const only = process.env.ONLY;
const BURSTS = 'dust splash spark smoke leaves earth paper petals glass muzzle glint ash milk coffee paint confetti firework bubbles breath'.split(' ');
const EFFECTS = 'torch fire bonfire blaze smoke steam incense leaves petals motes snow ash mist glow shaft light'.split(' ');
const MODES = 'walk move tap hold drag drive none talk choose read'.split(' ');
const list = CHAPTERS.filter(c => !only || only.split(',').some(o => o === c.by || o === c.act || o === c.id));

for (const meta of list) test(`${meta.n} ${meta.id}`, async () => {
  const ch = await loadChapter(meta.i);
  assert.ok(ch.scenes.length > 0 && ch.scenes.length < 64);
  for (const l of allLines(ch.blocks)) {
    assert.ok(l.note.length >= 6, `no direction for: ${l.text}`);
    assert.ok(l.text.length <= 320, `line too long, split it: ${l.text.slice(0, 50)}`);
  }
  const used = new Set(), ids = new Set();
  let flags = {};
  for (let si = 0; si < ch.scenes.length; si++) {
    const sc = ch.scenes[si], at = `${meta.id}/${sc.id}`;
    assert.ok(!ids.has(sc.id), `${at}: duplicate scene id`); ids.add(sc.id);
    assert.ok(LOOKS[sc.look || 'day'], `${at}: unknown look ${sc.look}`);
    if (sc.inside) assert.ok(INSIDE[sc.inside], `${at}: unknown inside ${sc.inside}`);
    assert.ok(sc.title, `${at}: no title`);
    const n = needs(sc);
    for (const m of n.models) assert.ok(knownModel(m), `${at}: unknown model ${m}`);
    for (const p of n.props) assert.ok(hasProp(p), `${at}: unknown prop ${p}`);
    const layout = await loadLayout(sc.set), bad = new Set();
    const check = g => {
      for (const id in g.cast) {
        const a = g.cast[id];
        if (!knownModel(a.model)) bad.add(`model ${a.model}`);
        if (a.animal) { for (const m of [a.anim, a.once?.anim]) if (m && !ANIMAL_MOVES.includes(m)) bad.add(`animal move ${m}`); }
        if (!a.animal) { for (const m of [a.anim, a.once?.anim, a.over]) if (m && !MOVES[m] && !sc.moves?.includes(m)) bad.add(`move ${m}`); if (!GAITS.includes(a.gait)) bad.add(`gait ${a.gait}`); }
        if (a.held && !hasProp(a.held)) bad.add(`prop ${a.held}`);
        if (!Number.isFinite(a.x + a.y + a.z + a.ry)) bad.add(`${id} has a broken position`);
      }
      for (const id in g.props) { const p = g.props[id]; if (p.model[0] !== '@' && !hasProp(p.model)) bad.add(`prop ${p.model}`); if (!Number.isFinite(p.x + p.y + p.z + p.ry)) bad.add(`${id} has a broken position`); }
      for (const k in g.loops) if (!LOOPS.includes(k)) bad.add(`loop ${k}`);
      if (g.music && !MUSIC[g.music]) bad.add(`music ${g.music}`);
      if (g.amb && !AMBIENCE.includes(g.amb)) bad.add(`ambience ${g.amb}`);
      if (!LOOKS[g.look]) bad.add(`look ${g.look}`);
      if (typeof g.inside === 'string' && !INSIDE[g.inside]) bad.add(`inside ${g.inside}`);
      for (const id in g.fx) if (!EFFECTS.includes(g.fx[id].k)) bad.add(`effect ${g.fx[id].k}`);
      if (g.ctl && !MODES.includes(g.ctl)) bad.add(`mode ${g.ctl}`);
      if (typeof g.cam === 'function') { const c = g.cam(1 / 30, g, null); if (!c?.pos || !c?.at) bad.add('camera function returned nothing'); }
    };
    const hooks = { on(e, x) {
      if (e === 'sfx' && !SFX.includes(x.n)) bad.add(`sound ${x.n}`);
      if (e === 'line') used.add(x.line.block);
      if (e === 'burst' && !BURSTS.includes(x.kind)) bad.add(`burst ${x.kind}`);
    } };
    let k = 0;
    const g = new Director(ch, si, layout, hooks, { flags: { ...flags } });
    const orig = g.block.bind(g); g.block = id => { if (typeof id === 'string') used.add(id); return orig(id); };
    const choose = g.choose.bind(g); g.choose = (opts, o) => { for (const c of opts) { const s = typeof c === 'string' ? c : c.say; if (s) used.add(s); } return choose(opts, o); };
    playOut(g, { wander: true, each: g => { if (k++ % 5 === 0) check(g); } });
    check(g);
    assert.deepEqual([...bad], [], `${at}: unknown or broken`);
    assert.equal(g.mode, 'end', `${at}: did not finish (${g.mode} ${g.why || ''} ctl=${g.ctl} game=${g.game?.kind} goal=${g.hud.goal})`);
    assert.ok(!g.stuckN, `${at}: the autopilot got stuck walking`);
    const before = flags; flags = g.flags;
    // the other replies, and a player who lets every timed line lapse
    if (g.pickN || !ch.standin) {
      const alt = new Director(ch, si, layout, hooks, { flags: { ...before } });
      const c2 = alt.choose.bind(alt); alt.choose = (opts, o) => { alt.forced = opts.length - 1; return c2(opts, o); };
      playOut(alt, { pace: Infinity, limit: 1500, each: a => { if (k++ % 7 === 0) check(a); } , pick: a => a.forced ?? 0, lapse: true });
      assert.deepEqual([...bad], [], `${at}: unknown or broken on another path`);
      assert.equal(alt.mode, 'end', `${at}: did not finish on another path (${alt.mode} ${alt.why || ''} ctl=${alt.ctl} game=${alt.game?.kind})`);
    }
    // resume from checkpoints
    const marks = g.marks.length, stepN = Math.max(1, Math.ceil(marks / 6));
    for (let m = 0; m < marks; m += stepN) {
      const r = new Director(ch, si, layout, {}, { until: m, picks: g.picks }).start();
      assert.ok(r.markAt >= m || r.mode === 'end', `${at}: cannot resume at ${g.marks[m]}`);
      for (let i = 0; i < 90 && r.mode === 'play'; i++) r.update(1 / 30, pilot(r));
    }
  }
  if (!ch.standin) { const unused = Object.keys(ch.blocks).filter(b => !used.has(b) && !ch.spare?.includes(b)); assert.deepEqual(unused, [], `${meta.id}: blocks never played (list alternates in \`spare\`)`); }
});
