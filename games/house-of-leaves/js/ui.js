// Preferences, settings, help, contents and journal.
import { ACTIONS, defaultKeys, keyName } from './input.js';
import { PERKS } from './tuning.js';
import { TIERS, TIER_NAMES } from './gfx/quality.js';
import { CHAPTERS, PARTS, TOTAL_PAGES } from './story/index.js';
import { CAST } from './cast.js';
import { noteId, parseNote } from './lines.js';
import { el, ink } from './hud.js';
import { doneOf, pagesIn, pageCount, hasPage, perksOf, bookmark, cleared, placeOf } from './save.js';

const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
export const DEFAULTS = { voice: 1, music: 0.7, sfx: 0.85, muted: false, shake: calm ? 0 : 0.8, flash: calm ? 0.3 : 0.8, quality: 'auto', hints: true, captions: false, text: 1, bright: 1, dof: 1, sens: 1, invert: false, autoCam: true, cine: true, lock: true, vibrate: true, assist: 'normal', autoBeat: false, pace: true, runToggle: false, subs: true, ceiling: '', speed: 1, read: 1, seen: [] };

export function loadPrefs(raw) {
  const p = { ...DEFAULTS, keys: defaultKeys(), seen: [] };
  if (!raw || typeof raw !== 'object') return p;
  for (const k in DEFAULTS) if (typeof raw[k] === typeof DEFAULTS[k] && (typeof raw[k] !== 'number' || Number.isFinite(raw[k]))) p[k] = raw[k];
  const lim = (k, a, b) => { p[k] = Math.min(b, Math.max(a, p[k])); };
  for (const k of ['voice', 'music', 'sfx', 'shake', 'flash', 'dof']) lim(k, 0, 1);
  lim('text', 0.85, 1.3); lim('speed', 0.6, 1); lim('bright', 0.7, 1.8); lim('sens', 0.3, 2.5); lim('read', 0.7, 2);
  if (!Array.isArray(p.seen)) p.seen = [];
  if (p.quality !== 'auto' && !TIERS.includes(p.quality)) p.quality = 'auto';
  if (raw.keys) for (const [a] of ACTIONS) if (Array.isArray(raw.keys[a]) && typeof raw.keys[a][0] === 'string') p.keys[a] = raw.keys[a].slice(0, 2).filter(k => typeof k === 'string');
  return p;
}

export function buildSettings(body, prefs, input, changed, tier) {
  body.replaceChildren();
  const h = t => body.append(el('h3', { textContent: t }));
  const row = (label, i, sub) => { const s = el('span', { textContent: label }); if (sub) s.append(el('small', { textContent: sub })); body.append(el('label', { className: 'opt' }, s, i)); return i; };
  const range = (k, label, min = 0, max = 1, step = 0.05, sub) => { const i = row(label, el('input', { type: 'range', id: 'o-' + k, min, max, step, value: prefs[k] }), sub); i.oninput = () => { prefs[k] = +i.value; changed(k); }; };
  const check = (k, label, sub) => { const i = row(label, el('input', { type: 'checkbox', id: 'o-' + k, checked: prefs[k] }), sub); i.onchange = () => { prefs[k] = i.checked; changed(k); }; };
  const select = (k, label, opts, sub) => { const s = row(label, el('select', { id: 'o-' + k }), sub); for (const [v, t] of opts) s.add(new Option(t, v, false, prefs[k] === v)); s.onchange = () => { prefs[k] = s.value; changed(k); }; };
  h('Picture');
  select('quality', 'Graphics quality', ['auto', ...TIERS].map(q => [q, q === 'auto' && prefs.quality === 'auto' && tier ? `Auto (${TIER_NAMES[tier]})` : TIER_NAMES[q]]), 'Low suits phones. Medium and above add surface relief, light in the air and ambient occlusion.');
  range('bright', 'Brightness', 0.7, 1.8, 0.05);
  range('dof', 'Depth of field', 0, 1, 0.05, 'Softens what lies out of focus. Medium quality and above.');
  range('shake', 'Screen shake'); range('flash', 'Flashes'); range('text', 'Text size', 0.85, 1.3, 0.05);
  h('Sound');
  range('voice', 'Voices', 0, 1, 0.05, 'Narration and dialogue. At zero, lines are only shown.'); range('music', 'Music'); range('sfx', 'Effects'); check('subs', 'Subtitles', 'Lines without a voice are always shown'); check('muted', 'Mute everything', 'M toggles this'); check('captions', 'Captions for sounds');
  h('Play');
  select('assist', 'Difficulty', [['gentle', 'Gentle'], ['normal', 'Standard'], ['hard', 'Harsh'], ['story', 'Story (cannot fall)']], 'Only Standard and Harsh are ranked. Gentle eases off further after each fall. Applies from the next scene.');
  check('autoBeat', 'Timed tasks keep their own rhythm', 'Hauling, hammering and the like carry on without presses. Always on in Story.');
  check('pace', 'Let conversations finish', 'When much is left to say, the next objective waits a moment. Interact moves on sooner.');
  range('read', 'Time to read subtitles', 0.7, 2, 0.1, 'With voices on, this sets the pause between lines.');
  range('speed', 'Game speed when alone', 0.6, 1, 0.1, 'Slower play is not ranked');
  check('runToggle', 'Sprint toggles', 'Press once to sprint and again to walk, on keyboard and gamepad');
  check('hints', 'Hints'); check('vibrate', 'Vibration');
  const again = el('button', { className: 'btn', textContent: 'Show all hints again', id: 'o-rehint' }); again.onclick = () => { prefs.seen = []; changed('seen'); again.textContent = 'Hints will appear again'; }; body.append(again);
  h('Camera');
  range('sens', 'Look sensitivity', 0.3, 2.5, 0.1); check('invert', 'Invert vertical look'); check('autoCam', 'Camera follows behind you'); check('cine', 'Film conversations', 'The camera turns to whoever is speaking in key scenes'); check('lock', 'Capture the mouse', 'Off: drag to look, click to strike');
  h('Keyboard');
  body.append(el('p', { textContent: 'Left click strikes, right click flashes, middle click calls out. Esc pauses.' }));
  const grid = el('div', { className: 'keys' }), note = el('p'); body.append(grid);
  const paint = () => {
    grid.replaceChildren();
    for (const [a, name] of ACTIONS) {
      const b = el('button', { id: 'k-' + a, textContent: keyName(prefs.keys[a][0]) }); b.setAttribute('aria-label', `${name}: ${keyName(prefs.keys[a][0])}`);
      b.onclick = () => {
        b.textContent = 'Press a key'; b.classList.add('wait');
        input.capture = code => {
          if (code !== 'Escape') {
            const clash = ACTIONS.find(([o]) => o !== a && prefs.keys[o].includes(code)), old = prefs.keys[a][0];
            if (clash) { prefs.keys[clash[0]] = prefs.keys[clash[0]].map(k => (k === code ? old : k)); note.textContent = `${keyName(code)} was bound to ${clash[1]}. The two were swapped.`; } else note.textContent = '';
            prefs.keys[a] = [code, ...prefs.keys[a].slice(1).filter(k => k !== code)]; changed('keys');
          }
          paint(); document.getElementById('k-' + a)?.focus();
        };
      };
      grid.append(el('div', {}, el('span', { textContent: name }), b));
    }
  };
  paint(); body.append(note);
  const reset = el('button', { className: 'btn', textContent: 'Restore default keys' }); reset.onclick = () => { prefs.keys = defaultKeys(); changed('keys'); paint(); }; body.append(reset);
}

export function buildHelp(body, label) {
  const k = a => `<kbd>${label(a)}</kbd>`;
  body.innerHTML = `
  <h3>The descent</h3>
  <p>Walk through the whole book, chapter by chapter. Some scenes follow the Navidson family into the endless halls behind their living room. Others, set in typewriter type, follow Johnny Truant as he pieces the manuscript together. Any chapter can be opened from Contents. Your place is saved as you go, down to the objective you were on, so Continue picks up where you stopped.</p>
  <dl>
    <dt>Objectives</dt><dd>Follow the gold marker. Blue markers want a call, white ones a photograph, red ones a blow.</dd>
    <dt>Photographs</dt><dd>Get your subject in sight and press ${k('use')} or ${k('flash')}. Hold still while the shot is framed.</dd>
    <dt>Measuring</dt><dd>Anchor the tape or laser, then walk to the far side and read the distance.</dd>
    <dt>Work in rhythm</dt><dd>Haul, hammer, dig and burn by pressing ${k('use')} as the ring closes. Misses still count for a little. Walk away to stop. Settings can keep the rhythm for you.</dd>
    <dt>Searching</dt><dd>Some things have no marker. Follow the sound, which grows as you near it, or call out with ${k('call')}.</dd>
    <dt>Carrying and hiding</dt><dd>With full hands you move slowly and cannot fight. When something is searching for you, stay out of its sight and keep quiet.</dd>
    <dt>Loose pages</dt><dd>Blue pages hold footnotes and side stories. Some only show themselves when you call out nearby. Pages you have found can be heard again in the journal.</dd>
    <dt>Voices</dt><dd>Every line of narration and dialogue is spoken aloud, with subtitles. When several lines are waiting, the next objective holds until they catch up. Set the voice volume, or turn that wait off, in Settings.</dd>
    <dt>Growth</dt><dd>The first time you finish each chapter, choose one of three gifts to carry deeper.</dd>
  </dl>
  <h3>Controls</h3>
  <dl>
    <dt>${k('move')}</dt><dd>Walk. ${k('sprint')} sprints. ${k('look')} turns the camera.</dd>
    <dt>${k('use')}</dt><dd>Interact, talk, read. With nothing in reach it skips the current line.</dd>
    <dt>${k('strike')}</dt><dd>A three-blow combination. Strike out of a dodge to lunge.</dd>
    <dt>${k('dodge')}</dt><dd>Dodge. Dodging just before a blow lands slows time and recharges your flash. Strike at once afterward for a heavy counter that restores some resolve.</dd>
    <dt>${k('flash')}</dt><dd>Camera flash. Stuns foes ahead and leaves them taking half again as much damage. Stunned foes are open to a finishing blow.</dd>
    <dt>${k('call')}</dt><dd>Call out. The echo reveals hidden pages and foes and staggers those close by.</dd>
    <dt>${k('flare')}</dt><dd>Throw a flare. It burns and repels foes, and restores you while you stand in its light.</dd>
    <dt>${k('journal')}</dt><dd>Journal of pages and recent lines.</dd>
  </dl>
  <h3>What lives in the dark</h3>
  <dl>
    <dt>Shades and wisps</dt><dd>Close in and strike. Watch for the red mark on the floor.</dd>
    <dt>Stalkers</dt><dd>Lunge along a red lane. Step aside.</dd>
    <dt>Echoes</dt><dd>Hurl bolts from a distance and are hard to hit until exposed by a call or flash.</dd>
    <dt>Keepers</dt><dd>Armoured. Flash them before striking.</dd>
    <dt>Lurkers</dt><dd>Vanish and step out of the dark beside you.</dd>
    <dt>Maws</dt><dd>Hang back and bring the ceiling down where you stand.</dd>
    <dt>The Growl</dt><dd>Cannot be killed. Run, or flash it to buy a moment.</dd>
    <dt>Greater foes</dt><dd>Each fights its own way, changes below half health and leaves something restorative behind as it weakens. Dodge through rolling shockwaves, leave red lanes, and run outward when dragged in.</dd>
  </dl>
  <h3>Expeditions</h3>
  <p>Up to four readers share a live expedition. In the same scene you share objectives and damage, and can help each other up. Wherever you are, everyone's progress feeds one beacon; when it fills, all of you are restored and strengthened. ${label('ping') === '—' ? 'Join brings you to a companion in another chapter. Tap Signal beside the expedition count to call out to everyone.' : `${k('join')} joins a companion in another chapter and ${k('ping')} signals them.`}</p>
  <h3 id="credits">About</h3>
  <div class="credits">
    <p>An unofficial fan adaptation of <i>House of Leaves</i> by Mark Z. Danielewski. Every line here is a condensed retelling in new words. Contains themes of dread, grief and loss.</p>
    <p>Characters from the Microsoft Rocketbox Avatar Library, © 2020 Microsoft, MIT License. Animation by Quaternius (CC0) and from mocap.cs.cmu.edu, created with funding from NSF EIA-0196217. Textures, some models and skies from Poly Haven (CC0). Typefaces EB Garamond and Courier Prime, SIL Open Font License.</p>
    <p>Built with Fish Audio. The voices are original synthetic performances, designed with Qwen3-TTS VoiceDesign (Apache 2.0) and spoken by drama3-small, a derivative of Fish Audio Drama 3. None imitates a real person.</p>
    <details id="licences"><summary>Full credits and licences</summary><pre></pre></details>
  </div>`;
  const more = body.querySelector('#licences');
  more.ontoggle = async () => {
    const pre = more.querySelector('pre'); if (!more.open || pre.textContent) return;
    try { pre.textContent = (await Promise.all(['CREDITS.txt', 'MIT-rocketbox.txt'].map(n => fetch('assets/' + n).then(r => { if (!r.ok) throw new Error(n); return r.text(); })))).join('\n\n'); }
    catch { pre.textContent = 'The credits could not be loaded. See assets/CREDITS.txt.'; }
  };
}

export const numeral = c => (/^[IVX]+$/.test(c.num) ? c.num : c.num === '0' ? '—' : c.num === 'Ex' ? 'Ex.' : '§' + c.num.slice(1));

export function buildContents(list, detail, d, cur, go, live) {
  const toc = list.parentElement, here = bookmark(d);
  toc.classList.remove('open');
  const paint = (i, open) => {
    for (const r of list.querySelectorAll('.tocrow')) r.setAttribute('aria-current', +r.dataset.c === i);
    const c = CHAPTERS[i];
    const back = el('button', { id: 'tocback', className: 'chip', textContent: '‹ All chapters' }); back.onclick = () => toc.classList.remove('open');
    const nav = el('nav', { className: 'menu' });
    const place = placeOf(d), back2 = place && place.c === i;
    if (back2) { const b0 = el('button', { id: 'tocresume', className: 'primary' }, el('b', { textContent: 'Continue' }), el('small', { textContent: c.scenes[place.k].title })); b0.onclick = () => go(i, place.k, live, true); nav.append(b0); }
    const b1 = el('button', { id: 'tocgo', className: back2 ? '' : 'primary' }, el('b', { textContent: (back2 ? 'Start over' : 'Enter') + (live ? ' with the expedition' : '') })); b1.onclick = () => go(i, 0, live);
    const b2 = el('button', { id: 'tocgo2', textContent: live ? 'Enter alone' : 'Enter with a live expedition' }); b2.onclick = () => go(i, 0, !live);
    nav.append(b1, b2);
    const ol = el('ol', { className: 'scenes' });
    for (const s of c.scenes) {
      const got = s.notes.filter((_, j) => hasPage(d, i, s.page0 + j)).length;
      const b = el('button', {}, ink(el('span'), s.title), el('small', { textContent: CAST[s.who].name + (s.notes.length ? ` · ${got}/${s.notes.length}` : '') }));
      b.dataset.k = s.k; b.onclick = () => go(i, s.k, live); ol.append(el('li', {}, b));
    }
    detail.replaceChildren(back, el('p', { className: 'eyebrow', textContent: c.part }), ink(el('h2'), c.title), ink(el('p'), c.blurb), el('p', { className: 'src', textContent: `From the book: ${c.src}` }), nav, el('h3', { textContent: 'Scenes' }), ol);
    detail.scrollTop = 0; if (open) toc.classList.add('open');
  };
  list.replaceChildren();
  for (const part of PARTS) {
    list.append(el('h3', { textContent: part }));
    for (const c of CHAPTERS.filter(c => c.part === part)) {
      const r = el('button', { className: 'tocrow' + (c.i === here.c ? ' here' : '') }, el('i', { textContent: numeral(c) }), ink(el('span'), c.title), el('small', { textContent: c.pages ? `${pagesIn(d, c.i)}/${c.pages}` : '' }), el('em', { textContent: ['', '✓', '✦'][doneOf(d, c.i)] || '' }));
      r.dataset.c = c.i; r.onclick = () => paint(c.i, true); list.append(r);
    }
  }
  paint(cur, false);
}

export function buildJournal(body, d, cur, log, hear) {
  const listen = (ch, id, what) => {
    if (!hear) return '';
    const b = el('button', { className: 'hear', textContent: '▶' }); b.setAttribute('aria-label', `Listen: ${what}`); b.setAttribute('aria-pressed', 'false');
    b.onclick = async () => { for (const o of body.querySelectorAll('.hear')) { o.setAttribute('aria-pressed', 'false'); o.textContent = '▶'; } const on = await hear(ch, id, () => { b.setAttribute('aria-pressed', 'false'); b.textContent = '▶'; }); if (on) { b.setAttribute('aria-pressed', 'true'); b.textContent = '■'; } };
    return b;
  };
  body.replaceChildren();
  body.append(el('p', { textContent: `${cleared(d)} of ${CHAPTERS.length} chapters finished. ${pageCount(d)} of ${TOTAL_PAGES} loose pages found.` }));
  const entries = c => {
    const box = el('div');
    for (const s of c.scenes) {
      let lost = 0;
      s.notes.forEach((n, j) => { const { title: t, text: x } = parseNote(s, n); if (hasPage(d, c.i, s.page0 + j)) box.append(el('div', { className: 'entry' }, listen(c.i, noteId(s, n), t), ink(el('b'), t), ink(el('p'), x))); else lost++; });
      if (lost) box.append(el('div', { className: 'entry lost', textContent: `${lost} ${lost > 1 ? 'pages' : 'page'} still missing in “${s.title}”` }));
    }
    if (!c.pages) box.append(el('p', { textContent: 'No loose pages here.' }));
    return box;
  };
  if (cur != null) { body.append(ink(el('h3'), CHAPTERS[cur].title), entries(CHAPTERS[cur])); }
  const have = perksOf(d), owned = PERKS.filter(p => have[p.id]);
  if (owned.length) { body.append(el('h3', { textContent: 'Carried' })); const dl = el('dl'); for (const p of owned) dl.append(el('dt', { textContent: p.name + (have[p.id] > 1 ? ` ×${have[p.id]}` : '') }), el('dd', { textContent: p.text })); body.append(dl); }
  if (log?.length) { body.append(el('h3', { textContent: 'Recently heard' })); const L = el('div', { className: 'log' }); for (const l of log.slice(-24)) { const p = el('p'); if (hear && l.vid && cur != null) { p.className = 'said'; p.append(listen(cur, l.vid, l.text)); } if (l.who) { const b = el('b', { textContent: l.who }); b.style.color = l.col; p.append(b); } p.append(ink(el('span', { className: l.frame ? 'typed' : '' }), l.text)); L.append(p); } body.append(L); }
  const others = CHAPTERS.filter(c => c.i !== cur && pagesIn(d, c.i));
  if (others.length) { body.append(el('h3', { textContent: 'Other chapters' })); for (const c of others) body.append(el('details', {}, el('summary', {}, ink(el('span'), `${numeral(c)}  ${c.title}`), el('small', { textContent: `${pagesIn(d, c.i)}/${c.pages}` })), entries(c))); }
  else if (cur == null) body.append(el('p', { textContent: 'Pages you find along the way are kept here.' }));
}
