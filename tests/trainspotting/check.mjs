// node tests/trainspotting/check.mjs [chapter|act ...]   Plays chapters headlessly and reports problems.
import { readdirSync } from 'node:fs';
import { mod, play, packHead, root } from './harness.mjs';
const { CHAPTERS } = await mod('campaign.js');
const cues = await mod('core/cues.js');
const { MODELS } = await mod('core/roster.js');
const { allLines } = await mod('core/lines.js');
const { modelsIn } = await mod('core/script.js');
const { LOOKS, INSIDE } = await mod('gfx/looks.js');
const props = new Set();
for (const f of readdirSync(new URL('assets/props/', root))) { const h = packHead('props/' + f); for (const k in h.props) props.add(k); for (const k in h.cars) props.add(k + '_s'); }

// Words that have no place in this adaptation.
export const BANNED = /\bdiane\b|\bsyringe|\bneedle|\binject|\btourniquet|\bsuppositor|\bveins?\b|\bcook(ing)? up\b|\bshoot(ing)? up\b|\bjagg|\bmainlin|\bsuicid|\btop (my|him|your)self|\bkill (my|him|your)self|\bporn|\bshag|\borgasm|\bnipple|\bnaked\b|\bnude\b/i;

export async function check(C) {
  const out = { id: C.id, errors: [], warnings: [] };
  let ch; try { ch = (await C.load()).default; } catch (e) { out.errors.push(e.stack || String(e)); return out; }
  if (ch.id !== C.id) out.errors.push(`id is ${ch.id}`);
  const lines = allLines(ch.lines); out.lines = lines.length; out.words = lines.reduce((n, l) => n + l.text.split(/\s+/).length, 0);
  for (const l of lines) { if (BANNED.test(l.text)) out.errors.push(`banned wording in ${l.id}: ${l.text}`); if (l.text.length > 420) out.warnings.push(`${l.id} is ${l.text.length} chars; split it`); }
  const ids = new Set();
  for (const s of ch.scenes) {
    if (ids.has(s.id)) out.errors.push(`duplicate scene ${s.id}`); ids.add(s.id);
    if (!packHead(`sets/${s.set}.bin`)) out.errors.push(`${s.id}: no set ${s.set}`);
    if (!LOOKS[s.look]) out.errors.push(`${s.id}: unknown look ${s.look}`);
    if (s.inside && !INSIDE[s.inside]) out.errors.push(`${s.id}: unknown inside ${s.inside}`);
    if (s.amb && !cues.AMBIENCE.includes(s.amb)) out.warnings.push(`${s.id}: unknown ambience ${s.amb}`);
    for (const m of modelsIn(s)) if (!MODELS.includes(m)) out.errors.push(`${s.id}: unknown model ${m}`);
  }
  if (out.errors.length) return out;
  try {
    const log = await play(ch); out.sec = log.sec; out.scenes = log.scenes; out.games = [...new Set(log.games)];
    for (const f of log.fails) out.warnings.push('autopilot failed ' + f);
    for (const s of log.sfx) if (!cues.SFX.includes(s)) out.warnings.push(`unknown sfx ${s}`);
    for (const s of log.music) if (!cues.MUSIC.includes(s)) out.warnings.push(`unknown music ${s}`);
    for (const s of log.models) if (!MODELS.includes(s)) out.errors.push(`unknown model ${s}`);
    for (const s of log.anims) if (!cues.ANIMS.includes(s) && !cues.ONCE.includes(s)) out.warnings.push(`unknown anim ${s}`);
    for (const s of log.props) if (!props.has(s)) out.warnings.push(`missing prop ${s}`);
    const unused = Object.values(ch.lines).flat().filter(l => !log.d.used.has(l.id));
    if (unused.length) out.warnings.push(`${unused.length} lines never reached: ${unused.slice(0, 8).map(l => l.id).join(' ')}`);
  } catch (e) { out.errors.push(e.stack || String(e)); }
  return out;
}

if (process.argv[1]?.endsWith('check.mjs')) {
  const want = process.argv.slice(2); let bad = 0;
  for (const C of CHAPTERS) {
    if (want.length && !want.includes(C.id) && !want.includes(C.act)) continue;
    const r = await check(C); bad += r.errors.length;
    console.log(`${r.errors.length ? 'FAIL' : 'ok  '} ${C.id}: ${r.lines ?? 0} lines, ${r.words ?? 0} words, ${r.scenes?.length ?? 0} scenes, ${Math.round(r.sec || 0)}s, games: ${(r.games || []).join(' ')}`);
    for (const e of r.errors) console.log('  ERROR', e); for (const w of r.warnings) console.log('  warn ', w);
  }
  process.exit(bad ? 1 : 0);
}
