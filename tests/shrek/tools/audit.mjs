// Hunts for trouble the plain playthrough misses: unknown ids, branches, skipping, unreachable keepsakes,
// speakers without a body, black screens, long dead waits and actors popping about in view.
// node tests/shrek/tools/audit.mjs [chapter|realm|all] [--fast]
import { autoplay } from '../../../games/shrek/engine/autoplay.js';
import { CHAPTERS } from '../../../games/shrek/engine/chapters.js';
import { loadChapter, MODELS } from '../../../games/shrek/engine/registry.js';
import * as V from '../../../games/shrek/engine/vocab.js';
import { flat, dist } from '../../../games/shrek/engine/math.js';
import { project } from '../../../games/shrek/engine/layout.js';

const GROUP = /^(narrator|crowd|guards|merrymen|puppets|whispers)$/;
const known = list => new Set(list);
const IDS = { sound: known(V.SFX), music: known(V.MUSIC), ambience: known(V.AMBIENCE), light: known(V.LIGHTS), fx: known(V.FX), emit: known(V.EMITTERS) };
const MODELOK = known([...V.PROPS, ...V.HAND_PROPS, 'keepsake', 'ball']), FACES = known(V.FACES), BODY = known(V.BODY_FX);

export async function audit(id, { fast = false } = {}) {
  const ch = await loadChapter(id), out = new Set(), said = new Set();
  let at = id; const note = m => out.add(`${at}: ${m}`);
  const run = async (tag, o, watch) => {
    const r = await autoplay(ch, { limit: 600, dt: 1 / 20, ...o, before(g) { g.tap = e => { at = `${id}/${g.scene?.id}`; if (e.type === 'line' || e.type === 'skipped') said.add(e.line.id); watch?.event?.(g, e); }; watch?.before?.(g); } });
    for (const w of r.warnings) out.add(`${id}: ${w}`);
    if (r.state !== 'done') out.add(`${id}/${r.scene}: ${tag} ${r.state} ${r.error?.stack || r.why || JSON.stringify(r.stuck)}`);
    return r;
  };
  const secrets = [];
  let dead = 0, dark = 0, seen = new Map(), cuts = 0, n = 0;
  const inView = (g, p) => { const [x, y, z] = project(g, p, 160, 90); return z > 0 && x > 0 && x < 160 && y > 0 && y < 90; };
  await run('playthrough', { quick: fast, each(g) {
    at = `${id}/${g.scene?.id}`; n++;
    const busy = g.jobs.some(j => j.bot);
    if (!g.cine && !busy && g.state === 'play') { dead += 0.05; if (dead > 12 && g.control === 'walk') note('over 12 s of waiting with nothing to do'); } else dead = 0;
    if (g.post.fade > 0.9 && busy && !g.cine) { dark += 0.05; if (dark > 2) note('player has control on a black screen'); } else dark = 0;
    const cut = g.cam.cuts !== cuts || g.post.fade > 0.5; cuts = g.cam.cuts;
    if (![...g.cam.pos, ...g.cam.look, g.cam.fov].every(Number.isFinite)) note('camera is not finite');
    for (const a of g.actors.values()) {
      if (![...a.pos, a.yaw].every(Number.isFinite)) { note(`${a.id} position is not finite`); continue; }
      const s = seen.get(a);
      if (s && s.w !== a.warps && !cut && a.visible && s.v && dist(s.p, a.pos) > 1 && (inView(g, s.p) || inView(g, a.pos)) && g.sceneT > 0.2) note(`${a.id} teleports in view`);
      if (!s && g.sceneT > 0.5 && !cut && a.visible && !a.f && inView(g, a.chest) && dist(a.pos, g.cam.pos) < 40) note(`${a.id} pops into view`);
      seen.set(a, { w: a.warps, p: [...a.pos], v: a.visible });
      if (n % 10 === 0) {
        for (const h of Object.values(a.held)) if (!MODELOK.has(h) && !MODELS[h]) note(`unknown hand prop ${h}`);
        for (const f in a.effects) if (!BODY.has(f)) note(`unknown body effect ${f}`);
        if (!FACES.has(a.face)) note(`unknown face ${a.face}`);
      }
    }
    if (n % 10 === 0) for (const p of g.props.values()) if (p.model && !MODELOK.has(p.model) && !MODELS[p.model] && !p.model.startsWith('c_')) note(`unknown model ${p.model}`);
    for (const s of secrets) if (!s.done && s.gen === g.gen && g.free && g.player.mode === 'walk') {
      s.done = true; const p = g.pos(s.at), r = g.world.route(g.player.pos, p, g.player.r), e = r.at(-1);
      if (flat(e, p) > 1.2 && !g.world.walkable(e, p, 0.3)) note(`${s.what} at ${p.map(Math.round)} looks unreachable`);
      else if (Math.abs(e[1] - p[1]) > 2.5) note(`${s.what} is ${Math.round(p[1] - e[1])} m off the ground`);
    }
    for (const s of secrets) if (!s.done && s.gen !== g.gen) { s.done = true; out.add(`${s.where}: ${s.what} is never available`); }
  } }, {
    before(g) {
      const sec = g.secret.bind(g), ex = g.extra.bind(g), snd = g.sound.bind(g);
      g.secret = (k, t, ...r) => { secrets.push({ at: t, what: `keepsake ${k}`, gen: g.gen, where: `${id}/${g.scene.id}` }); return sec(k, t, ...r); };
      g.extra = (t, l, fn, ...r) => { secrets.push({ at: t, what: `extra "${l}"`, gen: g.gen, where: `${id}/${g.scene.id}` }); if (t != null) g.after(1, () => g.also(fn)); return ex(t, l, fn, ...r); };
      g.sound = (s, o) => { if (!IDS.sound.has(s)) note(`unknown sound ${s}`); return snd(s, o); };
    },
    event(g, e) {
      const v = e.name || e.id; if (IDS[e.type] && e.type !== 'sound' && !IDS[e.type].has(v)) note(`unknown ${e.type} ${v}`);
      if (e.type === 'line' && !e.line.bark && !e.line.by && !e.line.vo && !GROUP.test(e.line.who)) note(`${e.line.id}: no actor for ${e.line.actor || e.line.who}`);
      if (e.type === 'line' && e.line.to && typeof e.line.to === 'string' && !g.actor(e.line.to) && !g.set?.marks?.[e.line.to] && !g.props.has(e.line.to)) note(`${e.line.id}: speaks to missing ${e.line.to}`);
    },
  });
  await run('skipping cutscenes', { quick: true, skipAll: true });
  for (const pick of [1, 2]) await run(`choice ${pick + 1}`, { quick: true, pick });
  // Try the other things on offer before the one the autopilot prefers.
  await run('exploring', { quick: true }, { before(g) { const pick = g.pick.bind(g); g.pick = (items, o = {}) => pick(items, { ...o, auto: Object.keys(items).find(k => k !== o.auto) || o.auto }); } });
  if (!fast) await run('tough', { quick: true, level: 2, miss: true });
  const unsaid = Object.keys(ch.lines || {}).filter(k => !said.has(k));
  if (unsaid.length) out.add(`${id}: never said: ${unsaid.join(' ')}`);
  return [...out];
}

if (process.argv[1] === import.meta.filename) {
  const a = process.argv.slice(2), sel = a[0] && !a[0].startsWith('--') ? a[0] : 'all'; let n = 0;
  for (const c of CHAPTERS.filter(c => sel === 'all' || c.realm === sel || sel.split(',').includes(c.id))) {
    const f = await audit(c.id, { fast: a.includes('--fast') }); n += f.length;
    console.log(f.length ? f.join('\n') : `ok ${c.id}`);
  }
  process.exit(n ? 1 : 0);
}
