// Character sheet, journal, codex, settings and help.
import { $, el, GLYPH, chLabel, bookName, CARE } from './hud.js';
import { HERO, HEROES, STATS, VIRTUES, TALENTS, SLOT_NAMES, BOOKS } from '../core/data.js';
import * as R from '../core/rpg.js';
import { T, F, DIFFICULTY } from '../core/tuning.js';
import { ACTIONS, DEFAULT_KEYS, keyName } from './input.js';
import { QUALITY, TIERS } from './gfx.js';

const gearText = g => [g.might && `+${Math.round(g.might)}% damage`, g.health && `+${Math.round(g.health)}% health`, g.light && `+${Math.round(g.light)} Light`, g.power && `+${Math.round(g.power)}% power`].filter(Boolean).join(' · ') || 'Restores a tonic';
export { gearText };

export class Panels {
  constructor(app) {
    this.app = app; this.root = $('panel'); this.body = $('panel-body'); this.tabs = $('panel-tabs');
    $('panel-close').onclick = () => this.close();
    this.root.addEventListener('pointerdown', e => { if (e.target === this.root) this.close(); });
  }
  get open() { return !this.root.hidden; }
  show(kind, title, tabs, tab) {
    if (!this.open) this.prevFocus = document.activeElement;
    this.kind = kind; this.defs = tabs; $('panel-title').textContent = title; this.root.hidden = false; this.root.dataset.kind = kind;
    this.tabs.replaceChildren(...(tabs.length > 1 ? tabs.map(([id, name]) => el('button', { role: 'tab', id: 'tab-' + id, text: name, onclick: () => { this.app.sfx('ui'); this.tab(id); } })) : []));
    this.tab(tab && tabs.some(t => t[0] === tab) ? tab : tabs[0][0]); $('panel-close').focus({ preventScroll: true });
  }
  tab(id, keep) {
    this.cur = id; const st = this.body.scrollTop; for (const b of this.tabs.children) b.setAttribute('aria-selected', b.id === 'tab-' + id);
    const fid = document.activeElement?.id; this.body.replaceChildren(...[this.defs.find(t => t[0] === id)[2]()].flat(3).filter(Boolean));
    this.body.scrollTop = keep ? st : 0; if (keep && fid) $(fid)?.focus({ preventScroll: true });
  }
  again() { this.tab(this.cur, true); }
  close() { if (!this.open) return; this.root.hidden = true; this.body.replaceChildren(); this.kind = null; this.capture = null; this.app.sfx('back'); this.app.panelClosed?.(); this.prevFocus?.focus?.({ preventScroll: true }); }

  // ------------------------------------------------------------ character
  sheet(hero, at, tab) {
    const app = this.app, C = app.C, d = () => app.save; this.hero = hero;
    const H = () => HERO[this.hero];
    const act = f => () => { if (f()) { app.sfx('confirm'); app.commit(); app.respec?.(); } else app.sfx('refuse'); this.again(); };
    const head = () => {
      const s = R.heroState(d(), C, this.hero, at);
      return el('div', { class: 'filters' }, app.m ? null : el('select', { 'aria-label': 'Character', onchange: e => { this.hero = e.target.value; this.again(); } }, HEROES.map(h => el('option', { value: h.id, selected: h.id === this.hero, text: h.name }))),
        el('div', { style: 'flex:1;align-self:center' }, el('b', { text: `${H().name} · Level ${s.level}` }), el('span', { class: 'dim', text: `  ${s.xp - s.prev} / ${s.next - s.prev} experience · ` }), el('span', { id: 'spheres', text: `◈ ${d().spheres} spheres` })));
    };
    this.show('sheet', 'Character', [
      ['stats', 'Attributes', () => {
        const s = R.heroState(d(), C, this.hero, at), S = R.derive(d(), C, this.hero, at);
        return [head(), el('div', { class: 'cols' },
          el('div', {}, el('h3', { text: `Attributes · ${s.points} to spend` }), STATS.map((st, i) => el('div', { class: 'stat' }, el('div', {}, st.name, el('small', { text: st.desc })), el('b', { text: S.stats[i] }), el('button', { id: 'sp' + i, disabled: !s.points, 'aria-label': `Raise ${st.name}`, text: '+', onclick: act(() => R.spend(d(), C, this.hero, at, i)) }))),
            el('p', { class: 'dim', text: 'Unspent points are shared out by the character’s nature until you assign them.' }),
            el('div', { class: 'actions', style: 'justify-content:flex-start' }, el('button', { id: 'auto', disabled: !s.points && !s.tPoints, text: 'Assign for me', onclick: act(() => (R.autoSpend(d(), C, this.hero, at), true)) }), el('button', { id: 'respec', text: 'Reset points', onclick: act(() => (R.respec(d(), this.hero), true)) }))),
          el('div', {}, el('h3', { text: 'In battle' }), el('dl', {}, [['Health', S.hp], ['Stormlight', S.light], ['Weapon damage', Math.round(S.dmg * 100) + '%'], ['Ability power', Math.round(S.power * 100) + '%'], ['Critical chance', Math.round(S.crit * 100) + '%'], ['Speed', Math.round(S.speed * 100) + '%']].flatMap(([k, v]) => [el('dt', { text: k }), el('dd', { text: v })])),
            el('h3', { text: 'Virtues' }), el('p', { class: 'dim', text: 'Earned by how you answer people, and shared by every character.' }),
            VIRTUES.map((v, i) => el('div', { class: 'stat' }, el('div', {}, v.name, el('small', { text: v.desc + ' each, up to 30' })), el('b', { text: d().v[i] }), el('span')))))];
      }],
      ['talents', 'Talents', () => { const s = R.heroState(d(), C, this.hero, at); return [head(), el('h3', { text: `Talents · ${s.tPoints} to spend` }), el('p', { class: 'dim', text: 'One talent every three levels.' }),
        el('div', { class: 'talents' }, TALENTS.map((t, i) => { const own = s.row[5] & (1 << i), ok = s.tPoints > 0 && (t.req < 0 || s.row[5] & (1 << t.req)); return el('button', { id: 'tal' + i, class: own ? 'own' : '', disabled: !own && !ok, onclick: own ? null : act(() => R.learn(d(), C, this.hero, at, i)) }, (own ? '✓ ' : '') + t.name, el('small', { text: t.desc })); }))]; }],
      ['oaths', 'Oaths & Surges', () => {
        const h = H(), id = Math.max(C.idealAt(this.hero, at), app.m?.sworn?.[this.hero] || 0), S = R.derive(d(), C, this.hero, at, { ideal: id, pov: app.m?.who });
        return [head(), el('div', { class: 'cols' }, el('div', {}, el('h3', { text: h.order }), el('p', { class: 'dim', text: h.surges + (h.spren ? ` · ${h.spren}` : '') }),
          h.ideals.length ? el('ul', { class: 'oaths' }, h.ideals.map(([cid, lv, words]) => { const own = id >= lv, c = C.index[C.at[cid]]; return el('li', { class: own ? 'own' : '' }, el('b', { text: `${h.idealName || 'Ideal'} ${lv}` }), el('br'), own ? el('q', { text: words }) : el('span', { text: `Sworn in ${bookName(c?.book)}, ${c ? chLabel(c) : ''}` })); })) : el('p', { text: 'These wanderers walk their own roads.' }),
          el('p', { class: 'dim', text: 'Oaths follow the story. Each one strengthens you and may change your abilities.' })),
        el('div', {}, el('h3', { text: 'Abilities' }), kitList(S.kit, true)))];
      }],
      ['gear', 'Equipment', () => {
        const s = R.heroState(d(), C, this.hero, at), r = s.row;
        return [head(), el('div', { class: 'cols' }, SLOT_NAMES.map((n, k) => { const own = R.owned(d(), C, k).sort((a, b) => b.i - a.i); return el('div', {}, el('h3', { text: n }), own.length ? el('div', { class: 'gear scroll' }, own.map(g => el('button', { 'aria-pressed': String(r[6 + k] === g.i + 1), onclick: act(() => R.equip(d(), C, this.hero, g.i)) }, el('span', { text: g.name }), el('small', { text: gearText(g) })))) : el('p', { class: 'dim', text: 'Nothing yet. Finish chapters to earn equipment.' })); })),
          el('h3', { text: 'Quartermaster' }), el('div', { class: 'actions', style: 'justify-content:flex-start' },
            el('button', { id: 'temper', disabled: d().spheres < R.temperCost(r[9]) || r[9] >= 20, text: `Temper gear +${r[9]} → +${r[9] + 1} (◈ ${R.temperCost(r[9])})`, title: '+3% damage and health', onclick: act(() => R.temper(d(), this.hero)) }),
            el('button', { id: 'buy', disabled: d().spheres < R.TONIC_COST || d().tonics >= T.maxTonics, text: `Buy tonic (${d().tonics}/${T.maxTonics}) · ◈ ${R.TONIC_COST}`, onclick: act(() => { const ok = R.buyTonic(d()); if (ok && app.m && !app.m.isArena) app.m.w.p.tonics++; return ok; }) }))];
      }],
    ], tab);
  }

  // ------------------------------------------------------------ journal
  journal(m) {
    const ch = m.ch;
    this.show('journal', ch.title, [
      ['now', 'Objectives', () => [el('p', { class: 'eyebrow', text: ch.place }), m.beats.map((b, i) => i > m.i ? null : el('div', { class: 'entry' }, el('b', { text: (i < m.i ? '✓ ' : '◆ ') + b.obj }), el('small', { text: b.pov }))), el('p', { class: 'dim', text: `${Math.max(0, m.beats.length - m.i - 1)} more to come in this chapter.` }),
        ch.epigraph ? el('blockquote', {}, el('p', { text: ch.epigraph }), el('cite', { text: ch.source })) : null]],
      ['lore', `Lore ${m.found.size}/${ch.details.length}`, () => [el('p', { class: 'dim', text: 'Details of this chapter are scattered through its scenes. Everything is recorded in the codex once the chapter ends.' }), ch.details.map((d, k) => m.found.has(k) ? entry(d.title, d.text, d.cat) : el('div', { class: 'entry dim', text: '◇ Undiscovered' }))]],
      ['cast', 'People', () => ch.cast.map(c => entry(c.name, c.note))],
      ['log', 'Dialogue', () => el('div', { class: 'log' }, this.app.hud.log.length ? this.app.hud.log.map(([w, t]) => el('p', {}, w ? el('b', { text: w + ': ' }) : null, w ? t : el('i', { text: t }))) : el('p', { class: 'dim', text: 'Nothing said yet.' }))],
    ]);
  }

  // ------------------------------------------------------------ codex
  codex(book = 'wok') {
    const app = this.app, st = { book, q: '', cat: '', all: !!app.prefs.spoilers };
    const list = el('div'), info = el('p', { class: 'dim' }); let data = [], extra = [], tok = 0;
    const fill = () => {
      const q = st.q.toLowerCase(), out = []; let n = 0, hidden = 0;
      const match = (t, x, c) => (!st.cat || c === st.cat) && (!q || (t + ' ' + x).toLowerCase().includes(q));
      for (const ch of data) {
        const i = app.C.at[ch.id]; if (!st.all && !R.isDone(app.save, i)) { hidden += ch.details.length; continue; }
        const es = ch.details.filter(d => match(d.title, d.text, d.cat)); const sum = !st.cat && match(ch.title, ch.summary, '');
        if (!es.length && !sum) continue; n += es.length; if (out.length > 400) continue;
        out.push(el('h3', { text: `${chLabel(ch)} · ${ch.title}` })); if (sum) out.push(el('p', {}, el('i', { text: ch.summary })));
        for (const d of es) out.push(entry(d.title, d.text, d.cat));
      }
      for (const s of extra) { const es = s.items.filter(e => match(...e)); if (!es.length) continue; n += es.length; out.push(el('h3', { text: s.title })); for (const e of es.slice(0, 80)) out.push(entry(...e)); }
      info.textContent = `${n} entries` + (hidden ? ` · ${hidden} more unlock as you finish chapters` : '') + (out.length > 400 ? ' · refine your search to see more' : '');
      list.replaceChildren(...out);
    };
    const load = async () => { const t = ++tok; info.textContent = 'Opening the archive…'; list.replaceChildren(); try { const [chs, cx] = await Promise.all([app.book(st.book), app.codex()]); if (t !== tok) return; data = chs; extra = cx.filter(c => c.book === st.book); fill(); } catch { info.textContent = 'The archive could not be loaded.'; } };
    let deb; const cats = ['lore', 'person', 'place', 'spren', 'magic', 'culture', 'item', 'event', 'art'];
    this.show('codex', 'Codex', [['c', 'Codex', () => [el('div', { class: 'filters' },
      el('select', { id: 'cx-book', 'aria-label': 'Book', onchange: e => { st.book = e.target.value; load(); } }, BOOKS.map(b => el('option', { value: b.id, selected: b.id === book, text: b.name }))),
      el('select', { 'aria-label': 'Category', onchange: e => { st.cat = e.target.value; fill(); } }, el('option', { value: '', text: 'All kinds' }), cats.map(c => el('option', { value: c, text: c[0].toUpperCase() + c.slice(1) }))),
      el('input', { id: 'cx-find', type: 'search', placeholder: 'Search the codex', 'aria-label': 'Search the codex', oninput: e => { st.q = e.target.value; clearTimeout(deb); deb = setTimeout(fill, 150); } }),
      el('label', { style: 'display:flex;gap:6px;align-items:center' }, el('input', { type: 'checkbox', id: 'cx-all', checked: st.all, onchange: e => { st.all = e.target.checked; fill(); } }), 'Reveal all')), info, list]]]);
    load();
  }

  // ------------------------------------------------------------ settings
  settings(tab) {
    const app = this.app, P = app.prefs, ch = () => app.applyPrefs();
    const row = (label, c) => el('label', { class: 'set' }, el('span', { text: label }), c);
    const range = (k, label, min = 0, max = 1, step = 0.05) => row(label, el('input', { type: 'range', id: 'o-' + k, min, max, step, value: P[k], oninput: e => { P[k] = +e.target.value; ch(); } }));
    const check = (k, label) => row(label, el('input', { type: 'checkbox', id: 'o-' + k, checked: !!P[k], onchange: e => { P[k] = e.target.checked; ch(); } }));
    const sel = (k, label, opts, num) => row(label, el('select', { id: 'o-' + k, onchange: e => { P[k] = num ? +e.target.value : e.target.value; ch(); } }, opts.map(([v, n]) => el('option', { value: v, selected: P[k] == v, text: n }))));
    this.show('settings', 'Settings', [
      ['game', 'Game', () => [sel('diff', 'Difficulty', DIFFICULTY.map((d, i) => [i, d.name]), true), range('speed', 'Game speed', 0.5, 1, 0.1), check('god', 'Cannot be defeated (story only)'), check('tapHold', 'Tap instead of hold'), check('autoGame', 'Complete skill challenges automatically'),
        sel('textSpeed', 'Text speed', [[0, 'Slow'], [1, 'Normal'], [2, 'Fast'], [3, 'Instant']], true), check('autoText', 'Advance dialogue automatically'), check('hints', 'Show hints'), check('numbers', 'Damage totals'), check('online', 'Join the live world'), check('intro', 'Show chapter title cards')]],
      ['sound', 'Sound & voice', () => [check('muted', 'Mute all sound'), range('voice', 'Voices'), range('music', 'Music'), range('sfx', 'Effects'),
        check('subs', 'Subtitles for spoken lines'), check('autoVoice', 'Continue automatically after each spoken line'), check('voiceChoices', 'Hear your chosen answers spoken'),
        check('captions', 'Caption important sounds'), check('haptics', 'Vibration'), el('p', { class: 'dim', text: 'Press R during dialogue to hear a line again. Choices and arguments always keep their text.' })]],
      ['video', 'Display', () => [sel('quality', 'Graphics quality', [['auto', 'Automatic'], ...TIERS.map(t => [t, QUALITY[t].name])]), range('scale', 'Interface size', 0.8, 1.5, 0.05), range('shake', 'Screen shake'), range('flash', 'Flashes'), range('fov', 'Speed lens effect'), range('dof', 'Depth of field')]],
      ['keys', 'Controls', () => [range('sens', 'Camera sensitivity', 0.3, 2.5, 0.1), check('invert', 'Invert camera'), check('autoCam', 'Camera follows automatically'), check('toggleSprint', 'Toggle sprint'), check('toggleBlock', 'Toggle block'), check('holdAttack', 'Hold to keep attacking'),
        el('h3', { text: 'Keys' }), el('div', { class: 'keys' }, ACTIONS.map(([a, n]) => el('div', {}, el('span', { text: n }), el('button', { text: keyName(P.keys[a]), 'aria-label': `Rebind ${n}`, onclick: e => { e.target.textContent = 'Press a key'; this.capture = code => { this.capture = null; if (code !== 'Escape') { for (const o in P.keys) if (P.keys[o] === code && o !== a && [o, a].sort().join() !== 'interact,rise') P.keys[o] = P.keys[a]; P.keys[a] = code; ch(); } this.again(); }; } })))),
        el('div', { class: 'actions' }, el('button', { text: 'Restore default keys', onclick: () => { P.keys = { ...DEFAULT_KEYS }; ch(); this.again(); } }))]],
      ['tune', 'Tuning', () => [el('p', { class: 'dim', text: 'Live feel tuning for this session.' }), el('div', { class: 'keys' }, Object.keys(F).map(k => row(k, el('input', { type: 'checkbox', checked: F[k], onchange: e => { F[k] = e.target.checked; } })))),
        el('div', { class: 'keys' }, Object.keys(T).filter(k => !['stepSec', 'maxCatchUpSteps'].includes(k)).map(k => row(k, el('input', { type: 'number', step: 'any', value: T[k], style: 'width:110px;justify-self:end', onchange: e => { const v = +e.target.value; if (Number.isFinite(v) && v >= 0) T[k] = v; } }))))]],
    ], tab);
  }

  help() {
    const k = a => el('kbd', { text: keyName(this.app.prefs.keys[a]) });
    const tbl = rows => el('table', { class: 'help' }, rows.map(([a, ...b]) => el('tr', {}, el('td', { text: a }), el('td', {}, ...b))));
    this.show('help', 'How to play', [
      ['play', 'Playing', () => [el('p', { text: 'Choose a character and live their story across The Way of Kings, Words of Radiance, Edgedancer, Oathbringer, Dawnshard and Rhythm of War, or follow the Whole Chronicle in reading order. Any chapter can be played at any time; your character arrives with the experience and oaths they would have earned.' }),
        el('h3', { text: 'The journey' }), tbl([['Talk and debate', 'Answers earn virtues shared by all characters. In debates, find the argument that holds. The story keeps to its course.'], ['Explore', 'Follow the gold marker; its distance shows under your objective. Chevrons mark turns along a longer road. Small pale diamonds mark lore hidden in each scene.'], ['Craft', 'Surgery, research, sketching, fabrials and more are short skill challenges. Any step can be skipped.'], ['Oaths', 'Hold to speak the Words. Each Ideal strengthens you and unlocks new Surges.'], ['Combat', 'A gold chevron warns of a blow you can block or parry. Red ground and a red burst must be dodged. Block just before impact to parry; dodge at the last instant for Stormlight. Strike straight after either to counter. Champions fight harder once pressed.'], ['Stealth and escape', 'Keep out of a watcher’s sight and use cover. Interact near a watcher to distract them. When escaping, sprint and sidestep the marked ground.'], ['Growth', 'Spend points on attributes and talents, equip rewards and temper them with spheres. Press ', k('sheet'), '.'], ['Voices', 'Dialogue and narration are performed aloud. Press ', el('kbd', { text: 'R' }), ' to hear a line again. Volume, subtitles and automatic advance are under Settings, Sound & voice.'], ['Stuck?', 'Skip any objective from the pause menu. Rewards are kept.']]),
        el('h3', { text: 'Together' }), tbl([['Live world', 'Up to eight travellers share a world. Others in the same place walk beside you; those elsewhere in the same kind of place appear as echoes.'], ['Unity', 'Deeds and victories fill a shared meter. When full, everyone surges with power for 30 seconds.'], ['Lend Light', 'Press ', k('aid'), ' to heal and recharge every other traveller.'], ['Oathgate', 'Defend the Oathgate together against endless waves.']])]],
      ['ctl', 'Controls', () => [el('div', { class: 'cols' }, el('div', {}, el('h3', { text: 'Keyboard and mouse' }), tbl([['Move', k('up'), k('left'), k('down'), k('right')], ['Camera', 'Drag the mouse · wheel zooms'], ['Attack', 'Left click or ', k('light')], ['Heavy attack', 'Right click or ', k('heavy')], ['Dodge', k('dodge')], ['Block / parry', k('block')], ['Sprint', k('sprint')], ['Abilities', k('a0'), ' ', k('a1'), ' ', k('a2')], ['Interact', k('interact')], ['Tonic', k('tonic')], ['Lend Light', k('aid')], ['Character · Journal', k('sheet'), ' ', k('journal')], ['Pause', el('kbd', { text: 'Esc' })]])),
        el('div', {}, el('h3', { text: 'Touch' }), el('p', { text: 'Left thumb moves; push far to sprint. Drag anywhere else to turn the camera. Buttons appear when they are needed.' }),
          el('h3', { text: 'Gamepad' }), tbl([['A', 'Dodge / continue'], ['X · Y', 'Attack · heavy'], ['B', 'Interact'], ['LB', 'Block'], ['RB · RT · LT', 'Abilities'], ['D-pad', 'Up: tonic · Down: lend Light'], ['L3', 'Sprint']])))]],
      ['about', 'About', () => [el('p', { text: 'Stormlight is an unofficial, non-commercial fan adaptation of The Stormlight Archive by Brandon Sanderson. The world, characters and story belong to their author. Scenes are condensed, and dialogue and epigraphs are paraphrased.' }),
        el('h3', { text: 'Credits' }), el('p', { text: 'Characters, creatures and props were modelled in Blender for this game. Music and sound are original.' }),
        el('p', { text: 'Voices: Built with Fish Audio. Synthetic performances were made for this game with Fish Audio Drama 3, from character voices designed with Qwen3-TTS VoiceDesign (Qwen, Apache 2.0).' }),
        el('p', { text: 'Base bodies, skins and hair: MakeHuman and MPFB2 (CC0). Animation: Universal Animation Library 1 & 2 by Quaternius (CC0). Surface scans and skies: Poly Haven (CC0). Rendering: three.js (MIT). Type: Cinzel and Alegreya Sans (SIL OFL). Score rendered with the FluidR3 GM soundfont.' }),
        el('p', {}, el('a', { href: 'CREDITS.md', target: '_blank', rel: 'noopener', text: 'Full credits' })), el('div', { class: 'care' }, CARE()[1])]],
    ]);
  }
}
const entry = (t, x, c) => el('div', { class: 'entry' }, el('b', { text: t }), c ? el('small', { text: c }) : null, el('p', { text: x }));
export const kitList = (kit, full) => el('ul', { class: 'kit' }, kit.map(A => el('li', { style: `--c:${A.color}` }, `${GLYPH[A.kind] || '✦'} ${A.name}`, A.surge ? el('span', { class: 'dim', text: ` · ${A.surge}` }) : null, el('small', { text: A.desc + (full ? ` (${A.cost} Light, ${A.cd}s)` : '') }))));
