// The kit's studio tools, when they can be had: image metrics, ranking, reference frames and review sheets.
// RC_STUDIO=0 turns them off and the simpler measures in sheet.mjs take over.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { REPO } from './lib.mjs';

export const OVERHAUL = '/cursor/stores/bc-3568e6c9-0de3-49ef-ba17-02c1c6a96bc1/internal/visual-overhaul';
const KIT = process.env.KIT_HOME || '/tmp/kit';
let found;

export function studioHome() {
  if (process.env.RC_STUDIO === '0') return null;
  const places = [path.join(REPO, 'tests/book-kit/tools/studio'), path.join(KIT, 'lib/studio')], at = () => places.find(d => fs.existsSync(path.join(d, 'lib/survey.mjs')));
  const install = path.join(OVERHAUL, 'library/studio/install.sh');
  if (!at() && fs.existsSync(install)) try { execFileSync('sh', [install], { stdio: 'ignore' }); } catch {}
  return at() || null;
}

// -> { survey, metrics, loops, refs, sheet } or null
export const studio = () => (found ||= (async () => {
  const home = studioHome();
  if (!home || spawnSync('ffmpeg', ['-version']).status !== 0) return null;
  process.env.STUDIO_QUIET = '1';
  const out = { home };
  for (const m of ['survey', 'metrics', 'loops', 'refs', 'sheet']) try { out[m] = await import(pathToFileURL(path.join(home, 'lib', m + '.mjs')).href); } catch { return null; }
  return out;
})());

// Reference frames for the games named in shots.json. They are for private comparison only.
export async function references(S, names = []) {
  const dirs = [];
  for (const n of names) try { dirs.push((await S.refs.fetchRefs(n, { n: 8 })).dir); } catch {}
  return dirs;
}
