// Menus: title, chapters, case board, settings, pause and results.
import { el } from './hud.js';
import { ACTS, CHAPTERS } from '../core/chapters.js';
import { KEYS, PAD, ACTION_NAMES } from '../core/input.js';
import { KNACKS, PEOPLE } from '../core/catalog.js';
import { isDone, countDone, countPhotos, rank } from '../core/save.js';
import { INDEX, THUMBS, CREDITS, BACKDROP } from './index-data.js';
import { pretty, BTN } from './controls.js';
import { rebind, rebindPad } from './prefs.js';

const fmt = n => Math.round(n).toLocaleString('en-US');
export const totalPhotos = () => CHAPTERS.reduce((n, c) => n + (INDEX[c.id]?.photos.length || 0), 0);

export function h(tag, props, ...kids) {
  const e = el(tag, props?.cls || '');
  if (props) for (const [k, v] of Object.entries(props)) {
    if (k === 'cls' || v == null || v === false) continue;
    if (k === 'text') e.textContent = v; else if (k === 'on') e.addEventListener('click', v); else if (k === 'style') e.style.cssText = v; else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(Infinity)) if (c != null && c !== false) e.append(c);
  return e;
}

export class Screens {
  constructor(app) { this.app = app; this.root = document.getElementById('screens'); this.stack = []; this.name = ''; }
  btn(id, label, fn, cls = '', sub) {
    const b = h('button', { id, cls: 'btn ' + cls, type: 'button', on: () => { this.app.sfx('ui_ok'); fn(); } }, h('span', { text: label }), sub && h('small', { text: sub }));
    b.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') this.app.sfx('ui_move', 0.3); });
    return b;
  }
  mount(name, node, back) {
    const host = document.getElementById('host');
    if (this.root.contains(host)) this.stash();
    this.name = name; this.back = back; this.root.replaceChildren(node); this.root.dataset.name = name;
    const to = node.querySelector('[data-host]'); if (to) this.unhide(to);
    const f = node.querySelector('[autofocus]') || node.querySelector('button');
    if (f && this.app.controls.device !== 'touch') f.focus({ preventScroll: true });
  }
  stash() { const host = document.getElementById('host'), next = host.nextElementSibling, s = document.getElementById('stash'); s.append(host); if (next) s.append(next); }
  unhide(to) { const host = document.getElementById('host'), next = host.nextElementSibling; to.append(host); if (next) to.append(next); }
  clear() { if (this.root.contains(document.getElementById('host'))) this.stash(); this.root.replaceChildren(); this.name = ''; this.back = null; delete this.root.dataset.name; this.capture = null; }

  page(name, title, body, back, extra) {
    const node = h('section', { cls: 'page page-' + name, 'aria-label': title },
      h('header', {}, this.btn('back', '‹ Back', back, 'ghost'), h('h2', { text: title }), extra),
      h('div', { cls: 'scroll' }, body));
    this.mount(name, node, back); return node;
  }

  // ------------------------------------------------------------ title
  title() {
    const A = this.app, d = A.save, c = CHAPTERS[d.at], mark = A.mark();
    const bg = h('div', { cls: 'backdrop' }); if (BACKDROP) { bg.style.backgroundImage = `url(${A.url('assets/ui/backdrop.webp')})`; bg.classList.add('photo'); }
    const mode = h('div', { cls: 'seg', role: 'group', 'aria-label': 'Company' },
      ...[[true, 'modeOnline', 'With a pack', 'Live co-op'], [false, 'modeSolo', 'Solo', 'Offline']].map(([v, id, t, s]) =>
        h('button', { id, type: 'button', 'aria-pressed': String(A.prefs.online === v), on: () => { A.sfx('ui_ok'); A.setPref('online', v); this.title(); document.getElementById(id)?.focus({ preventScroll: true }); } }, h('b', { text: t }), h('small', { text: s }))));
    const sides = Object.keys(A.modes);
    const node = h('section', { cls: 'title', 'aria-label': 'The Hangover' }, bg, h('div', { cls: 'shade' }),
      h('div', { cls: 'title-in scroll' },
        h('div', { cls: 'logo' }, h('em', { text: 'What happened last night?' }), h('h1', {}, h('span', { text: 'The' }), 'Hangover')),
        h('nav', {},
          d.begun ? this.btn('play', 'Continue', () => A.resume(), 'main', `${c.title}${INDEX[c.id]?.scenes[d.scene] && d.scene ? ' · ' + INDEX[c.id].scenes[d.scene] : ''}`)
            : this.btn('play', 'Play', () => A.play(CHAPTERS[0].id), 'main', 'Start the weekend'),
          mark?.goal && d.begun ? h('p', { cls: 'recap', text: mark.goal }) : null,
          mode,
          h('div', { cls: 'row' },
            this.btn('chapters', 'Chapters', () => this.chapters(() => this.title())),
            this.btn('board', 'Case board', () => this.board(() => this.title())),
            sides.length ? this.btn('sides', 'Side bets', () => this.sides(() => this.title())) : null,
            this.btn('settings', 'Settings', () => this.settings(() => this.title())),
            this.btn('help', 'How to play', () => this.help(() => this.title())),
            d.begun ? this.btn('restartAll', 'New game', () => A.play(CHAPTERS[0].id, 0, { fresh: true })) : null),
          h('div', { cls: 'row foot' }, h('span', { 'data-host': true }), this.btn('credits', 'Credits', () => this.credits(() => this.title()), 'ghost'))),
        h('p', { cls: 'record', id: 'record', text: d.begun ? `${countDone(d)} of ${CHAPTERS.length} chapters · ${countPhotos(d)} of ${totalPhotos()} lost photos` : 'An unofficial fan adaptation. Every chapter is open.' })));
    this.mount('title', node, null);
  }

  // ------------------------------------------------------------ chapters
  chapters(back, pick) {
    const A = this.app, d = A.save, cur = pick ?? (A.ci >= 0 ? A.ci : d.at);
    const detail = h('aside', { cls: 'detail' });
    const show = i => {
      const c = CHAPTERS[i], ix = INDEX[c.id] || { scenes: [], photos: [] };
      for (const b of list.querySelectorAll('.chap')) b.setAttribute('aria-current', String(+b.dataset.i === i));
      const got = ix.photos.filter((_, k) => d.photos[i] & (1 << k)).length;
      detail.replaceChildren(...[
        THUMBS.includes(c.id) ? h('img', { src: A.url(`assets/ui/thumbs/${c.id}.webp`), alt: '' }) : null,
        h('small', { text: `Chapter ${i + 1} · ${c.lead}` }), h('h3', { text: c.title }), h('p', { text: c.blurb }),
        h('p', { cls: 'meta', text: [isDone(d, i) ? `Best ${fmt(d.best[i])}` : 'Not finished', ix.photos.length ? `Photos ${got}/${ix.photos.length}` : ''].filter(Boolean).join(' · ') }),
        this.btn('startChapter', isDone(d, i) ? 'Play again' : 'Play chapter', () => A.play(c.id), 'main'),
        h('ol', { cls: 'scenes' }, ix.scenes.map((t, k) => h('li', {}, h('button', { type: 'button', cls: 'scene', 'data-k': k, on: () => { A.sfx('ui_ok'); A.play(c.id, k); } }, h('i', { text: String(k + 1) }), h('span', { text: t }))))),
      ].filter(Boolean));
    };
    const list = h('div', { cls: 'acts' }, ACTS.map(a => h('div', { cls: 'act' }, h('h3', {}, a.title, h('small', { text: a.sub })),
      h('div', { cls: 'grid' }, CHAPTERS.map((c, i) => c.act !== a.id ? null : h('button', { type: 'button', cls: 'chap' + (isDone(d, i) ? ' done' : ''), 'data-i': i, 'data-id': c.id, on: () => { A.sfx('ui_move'); show(i); if (innerWidth < 760) detail.scrollIntoView({ block: 'start', behavior: 'smooth' }); } },
        THUMBS.includes(c.id) ? h('img', { src: A.url(`assets/ui/thumbs/${c.id}.webp`), alt: '', loading: 'lazy' }) : null,
        h('i', { text: isDone(d, i) ? '✓' : String(i + 1) }), h('span', { text: c.title })))))));
    show(cur);
    this.page('chapters', 'Chapters', h('div', { cls: 'split' }, list, detail), back);
    list.querySelector('[aria-current=true]')?.scrollIntoView({ block: 'nearest' });
  }

  sides(back) {
    const A = this.app;
    this.page('sides', 'Side bets', h('div', { cls: 'cards' },
      h('p', { cls: 'lede', text: `Quick replays outside the story.${A.save.side ? ` Your best: ${fmt(A.save.side)}.` : ''}` }),
      Object.entries(A.modes).map(([id, m]) => h('button', { type: 'button', cls: 'side', 'data-id': id, on: () => { A.sfx('ui_ok'); A.play(id); } }, h('b', { text: m.title }), h('span', { text: m.blurb })))), back);
  }

  // ------------------------------------------------------------ case board
  board(back, tab = 'clues') {
    const A = this.app, d = A.save, g = A.g;
    const tabs = h('div', { cls: 'tabs', role: 'tablist' }, [['clues', 'Clues'], ['photos', 'Lost photos'], ['said', 'What was said']].filter(([k]) => k !== 'said' || g).map(([k, t]) =>
      h('button', { type: 'button', role: 'tab', id: 'tab-' + k, 'aria-selected': String(k === tab), text: t, on: () => { A.sfx('ui_move'); this.board(back, k); } })));
    let body;
    if (tab === 'clues') {
      const groups = CHAPTERS.map((c, i) => {
        const all = INDEX[c.id]?.clues || [];
        const got = g && A.ci === i ? g.clues : isDone(d, i) ? all : d.begun && d.at === i ? all.filter(k => k.scene < d.scene) : [];
        return got.length ? { c, got, i } : null;
      }).filter(Boolean).reverse();
      body = groups.length ? h('div', { cls: 'cork' }, groups.map(({ c, got }) => h('div', { cls: 'group' }, h('h3', { text: c.title }),
        h('div', { cls: 'notes' }, got.map((k, n) => h('article', { cls: 'clue', style: `--r:${((n * 7) % 5 - 2) * 0.7}deg` }, k.time && h('time', { text: k.time }), h('b', { text: k.title }), h('p', { text: k.text || '' })))))))
        : h('p', { cls: 'empty', text: 'No clues yet. Whatever happened last night, the evidence will end up here.' });
      if (g?.ui.goal) body = h('div', {}, h('p', { cls: 'now' }, h('small', { text: 'Right now' }), g.ui.goal), body);
    } else if (tab === 'photos') {
      const all = CHAPTERS.flatMap((c, i) => (INDEX[c.id]?.photos || []).map((p, k) => ({ ...p, c, got: !!(d.photos[i] & (1 << k)) })));
      body = all.length ? h('div', {}, h('p', { cls: 'lede', text: `${countPhotos(d)} of ${all.length} found. Look for a glint off the beaten path, or use a knack.` }),
        h('div', { cls: 'album' }, all.map(p => p.got ? h('figure', { cls: 'snap' }, p.art ? h('img', { src: A.url(p.art), alt: p.title, loading: 'lazy' }) : h('div', { cls: 'blank' }), h('figcaption', {}, h('b', { text: p.title }), h('span', { text: p.text })))
          : h('figure', { cls: 'snap lost' }, h('div', { cls: 'blank', text: '?' }), h('figcaption', {}, h('span', { text: p.c.title }))))))
        : h('p', { cls: 'empty', text: 'No photos yet.' });
    } else {
      body = A.said.length ? h('ol', { cls: 'said' }, A.said.slice(-80).map(l => h('li', {}, h('b', { text: l.name || '', style: `color:${PEOPLE[l.who]?.color || '#e8dcc8'}` }), h('span', { text: l.text })))) : h('p', { cls: 'empty', text: 'Nobody has said anything yet.' });
    }
    const node = this.page('board', 'Case board', h('div', {}, tabs, body), back);
    if (tab === 'said') { const s = node.querySelector('.scroll'); s.scrollTop = s.scrollHeight; }
  }

  // ------------------------------------------------------------ settings
  settings(back, tab = 'game') {
    const A = this.app, p = A.prefs; this.capture = null;
    const set = (k, v) => A.setPref(k, v);
    const slider = (k, label, lo = 0, hi = 1, step = 0.05) => {
      const out = h('output', { text: Math.round(p[k] * 100) + '%' });
      const i = h('input', { type: 'range', id: 'set-' + k, min: lo, max: hi, step, value: p[k] });
      i.addEventListener('input', () => { set(k, +i.value); out.textContent = Math.round(i.value * 100) + '%'; });
      return h('label', { cls: 'set' }, h('span', { text: label }), i, out);
    };
    const toggle = (k, label, sub) => {
      const b = h('button', { type: 'button', cls: 'switch', id: 'set-' + k, role: 'switch', 'aria-checked': String(p[k]), on: () => { set(k, !p[k]); b.setAttribute('aria-checked', String(p[k])); A.sfx('ui_move'); } }, h('span', {}, label, sub && h('small', { text: sub })), h('i'));
      return b;
    };
    const choice = (k, label, opts) => {
      const s = h('select', { id: 'set-' + k }, opts.map(([v, t]) => h('option', { value: v, text: t, selected: p[k] === v })));
      s.addEventListener('change', () => set(k, s.value));
      return h('label', { cls: 'set' }, h('span', { text: label }), s);
    };
    const tabs = h('div', { cls: 'tabs', role: 'tablist' }, [['game', 'Game'], ['sound', 'Sound'], ['picture', 'Picture'], ['keys', 'Controls']].map(([k, t]) =>
      h('button', { type: 'button', role: 'tab', id: 'tab-' + k, 'aria-selected': String(k === tab), text: t, on: () => { A.sfx('ui_move'); this.settings(back, k); } })));
    let rows;
    if (tab === 'game') rows = [
      toggle('easy', 'Relaxed play', 'Wider timing windows, gentler set pieces and extra lives. Scores stay off the leaderboard.'),
      slider('speed', 'Game speed', 0.5, 1, 0.1),
      toggle('hold', 'Hold instead of tapping', 'Repeated tapping becomes a hold, and holds become a single press.'),
      toggle('toggleRun', 'Toggle hurry', 'Press once to hurry instead of holding.'),
      toggle('hints', 'Hints'), toggle('big', 'Larger text'),
      toggle('online', 'Play with a pack', 'Join other players live. Takes effect next time you start.'),
      !A.g && this.btn('resetSave', 'Reset progress', () => A.resetSave(), 'danger'),
    ];
    if (tab === 'sound') rows = [toggle('muted', 'Mute'), slider('master', 'Master volume'), slider('voice', 'Voices'), slider('music', 'Music'), slider('effects', 'Effects'), toggle('subs', 'Subtitles'), toggle('captions', 'Captions for sounds', 'Describes important sounds such as roars and sirens.')];
    if (tab === 'picture') rows = [
      choice('tier', 'Quality', [['auto', 'Automatic'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra'], ['min', 'Minimal']]),
      slider('bright', 'Brightness', 0.6, 1.5), toggle('dof', 'Depth of field'),
      slider('shake', 'Screen shake'), slider('flash', 'Flashes'), slider('motion', 'Camera motion', 0, 1), toggle('rumble', 'Vibration'),
    ];
    if (tab === 'keys') {
      const note = h('p', { cls: 'lede', text: 'Choose a control, then press the new key or button.' });
      rows = [slider('sens', 'Look sensitivity', 0.3, 2.5, 0.1), toggle('invert', 'Invert look'), note,
        h('div', { cls: 'binds' }, Object.keys(KEYS).map(a => {
          const kb = h('button', { type: 'button', cls: 'bind', 'data-a': a, text: pretty(A.controls.keys[a][0]), 'aria-label': `${ACTION_NAMES[a]} key` });
          kb.onclick = () => { kb.textContent = 'Press a key'; this.capture = { key: code => { this.capture = null; const lost = code === 'Escape' ? null : rebind(p.keys, a, code); A.applyPrefs(); this.settings(back, 'keys'); if (lost) this.root.querySelector('.lede').textContent = `${pretty(code)} moved from “${ACTION_NAMES[lost]}”.`; } }; };
          let pb = h('span');
          if (a in PAD) { pb = h('button', { type: 'button', cls: 'bind', text: BTN[A.controls.padMap[a]], 'aria-label': `${ACTION_NAMES[a]} controller button` }); pb.onclick = () => { pb.textContent = 'Press'; this.capture = { pad: b => { this.capture = null; rebindPad(p.pad, a, b); A.applyPrefs(); this.settings(back, 'keys'); }, key: () => { this.capture = null; this.settings(back, 'keys'); } }; }; }
          return h('div', { cls: 'bindrow' }, h('span', { text: ACTION_NAMES[a] }), kb, pb);
        })),
        this.btn('resetKeys', 'Restore default controls', () => { p.keys = {}; p.pad = {}; A.applyPrefs(); this.settings(back, 'keys'); })];
    }
    const old = this.name === 'settings' ? this.root.querySelector('.scroll').scrollTop : 0, same = this.tab === tab; this.tab = tab;
    const node = this.page('settings', 'Settings', h('div', { cls: 'narrow' }, tabs, h('div', { cls: 'sets' }, rows)), back);
    if (same) node.querySelector('.scroll').scrollTop = old;
  }

  help(back) {
    const k = a => h('kbd', { text: this.app.controls.name(a) });
    const rows = [['move', 'Move'], ['use', 'Use, talk, continue'], ['clue', 'Use the current friend’s knack to reveal clues'], ['swap', 'Switch to another friend'], ['run', 'Hurry'], ['alt', 'Second action in set pieces'], ['back', 'Dodge, brake or cancel in set pieces'], ['board', 'Case board'], ['skip', 'Hold to skip a cutscene'], ['cheer', 'Back up friends online']];
    this.page('help', 'How to play', h('div', { cls: 'narrow prose' },
      h('p', { text: 'Four friends went to Las Vegas. Three woke up. Search the wreckage, question strangers and piece the night together before the wedding.' }),
      h('div', { cls: 'knacks' }, Object.entries(KNACKS).map(([w, n]) => h('div', { style: `--c:${PEOPLE[w].color}` }, h('b', { text: `${PEOPLE[w].name} · ${n.label}` }), h('span', { text: n.blurb })))),
      h('dl', { cls: 'keys' }, rows.map(([a, t]) => [h('dt', {}, k(a)), h('dd', { text: t })])),
      h('p', { text: 'Drag to look around. On a touch screen, use the stick on the left and drag on the right. Every scene can be skipped from the pause menu, and progress saves automatically.' }),
      h('h3', { text: 'Playing with a pack' }),
      h('p', { text: 'Up to four players share a pack. Friends in the same scene walk beside you and point out whatever they find. Good play fills a shared luck pot that pays out a hot streak for everyone. Join side bets together, back each other up, or jump to a friend’s scene from the pause menu.' })), back);
  }

  async credits(back) {
    const A = this.app, body = h('div', { cls: 'narrow prose credits' },
      h('p', { text: 'The Hangover is an unofficial, non-commercial fan adaptation of the 2009 film. Dialogue is paraphrased, some material is changed or left out, and faces, voices and music are original.' }),
      h('p', { text: 'Built with Fish Audio. Rendered with three.js (MIT). Fonts: Bebas Neue and Barlow (SIL Open Font License), Yellowtail and Special Elite (Apache 2.0).' }));
    this.page('credits', 'Credits', body, back);
    for (const f of CREDITS) { try { const t = await (await fetch(A.url(f))).text(); body.append(h('pre', { text: t })); } catch {} }
  }

  // ------------------------------------------------------------ in play
  pause() {
    const A = this.app, g = A.g, c = CHAPTERS[A.ci], again = () => this.pause();
    const pals = A.pack && A.online ? A.pack.seen || [] : [];
    const node = h('section', { cls: 'sheet', 'aria-label': 'Paused' }, h('div', { cls: 'panel scroll' },
      h('small', { text: c ? c.title : A.modes[g.chapter.id]?.title || 'Paused' }), h('h2', { text: g.scene?.title || 'Paused' }),
      g.ui.goal && h('p', { cls: 'recap', text: g.ui.goal }),
      h('nav', {},
        this.btn('resume', 'Resume', () => A.unpause(), 'main'),
        this.btn('pauseBoard', 'Case board', () => this.board(again)),
        this.btn('retry', 'Restart scene', () => A.retry()),
        c && this.btn('skipScene', 'Skip scene', () => A.skipScene()),
        this.btn('pauseChapters', 'Chapters', () => this.chapters(again)),
        this.btn('pauseSettings', 'Settings', () => this.settings(again)),
        this.btn('quit', 'Save and quit', () => A.quit())),
      pals.length ? h('div', { cls: 'pals' }, h('h3', { text: 'Your pack' }), pals.map(p => { const w = A.pack.where(p); return h('div', {}, h('span', {}, h('b', { text: p.name }), h('small', { text: w ? w.title || A.modes[w.chapter]?.title || '' : '' })), w && this.btn('join' + p.id, 'Join', () => A.play(w.chapter, w.index))); })) : null));
    this.mount('pause', node, () => A.unpause());
  }
  failed() {
    const A = this.app, g = A.g;
    this.mount('failed', h('section', { cls: 'sheet low', 'aria-label': 'Try again' }, h('div', { cls: 'panel' },
      h('small', { text: 'That went sideways' }), h('h2', { id: 'why', text: g.why }),
      h('div', { cls: 'row' }, this.btn('again', 'Try again', () => A.retry(), 'main'),
        !A.prefs.easy && g.stats.fails >= 2 && this.btn('relax', 'Relax the difficulty', () => { A.setPref('easy', true); A.retry(); }),
        A.ci >= 0 && this.btn('skipScene', 'Skip scene', () => A.skipScene()), this.btn('quit', 'Quit', () => A.quit())))), null);
  }
  broken(msg) {
    const A = this.app;
    this.mount('broken', h('section', { cls: 'sheet low' }, h('div', { cls: 'panel' }, h('small', { text: 'Something broke in this scene' }), h('p', { text: msg }),
      h('div', { cls: 'row' }, this.btn('again', 'Try again', () => A.retry(), 'main'), A.ci >= 0 && this.btn('skipScene', 'Skip scene', () => A.skipScene()), this.btn('quit', 'Quit', () => A.quit())))), null);
  }
  results(r) {
    const A = this.app, s = r.stats, next = CHAPTERS[r.ci + 1], last = r.ci === CHAPTERS.length - 1;
    const num = h('b', { id: 'final', 'data-v': s.score, text: fmt(s.score) });
    const stat = (k, v) => h('div', {}, h('dt', { text: k }), h('dd', { text: String(v) }));
    const mins = Math.floor(s.time / 60), secs = Math.floor(s.time % 60);
    this.mount('results', h('section', { cls: 'sheet results', 'aria-label': 'Results' }, h('div', { cls: 'panel scroll' },
      h('small', { text: last ? 'That’s the whole weekend' : r.ci >= 0 ? `Chapter ${r.ci + 1} complete` : 'Side bet complete' }),
      h('h2', { text: r.title }),
      h('div', { cls: 'tally' }, num, h('span', { text: r.ci >= 0 ? rank(s, INDEX[r.id]?.par) : 'points' }), r.best && h('em', { text: 'New best' })),
      h('dl', { cls: 'stats' }, r.ci >= 0 && stat('Clues', s.clues), r.photos ? stat('Photos', `${r.found}/${r.photos}`) : null, stat('Perfect', s.perfect), stat('Time', `${mins}:${String(secs).padStart(2, '0')}`), s.helped ? stat('Teamwork', s.helped) : null),
      h('nav', {},
        r.ci >= 0 && next ? this.btn('next', 'Next chapter', () => A.play(next.id, 0, { carry: true }), 'main', next.title) : null,
        last ? this.btn('album', 'See the lost photos', () => this.roll(() => A.quit()), 'main') : null,
        h('div', { cls: 'row' }, this.btn('replay', 'Play again', () => A.play(r.id), r.ci < 0 ? 'main' : ''), this.btn('home', 'Main menu', () => A.quit()))))), null);
    if (!A.instant) { const t0 = performance.now(); const f = now => { const u = Math.min(1, (now - t0) / 700); num.textContent = fmt(s.score * (1 - (1 - u) ** 3)); if (u < 1 && num.isConnected) requestAnimationFrame(f); }; requestAnimationFrame(f); }
  }
  // The closing roll of photos the player collected.
  roll(after) {
    const A = this.app, d = A.save;
    const got = CHAPTERS.flatMap((c, i) => (INDEX[c.id]?.photos || []).filter((_, k) => d.photos[i] & (1 << k)));
    const stop = () => { clearInterval(timer); after(); };
    let i = 0; const stage = h('div', { cls: 'rollstage' });
    const put = () => {
      if (i >= got.length) { clearInterval(timer); stage.append(h('div', { cls: 'endcard' }, h('h2', { text: 'The Hangover' }), h('p', { text: `${got.length} of ${totalPhotos()} lost photos recovered. ${fmt(d.total)} points across the weekend.` }))); return; }
      const p = got[i++]; const f = h('figure', { cls: 'snap', style: `--r:${(i * 37) % 13 - 6}deg;--x:${(i * 53) % 30 - 15}%;--y:${(i * 29) % 16 - 8}%` }, p.art ? h('img', { src: A.url(p.art), alt: p.title }) : h('div', { cls: 'blank' }), h('figcaption', {}, h('b', { text: p.title })));
      stage.append(f); while (stage.children.length > 5) stage.firstChild.remove(); A.sfx('camera_shutter', 0.5);
    };
    const timer = setInterval(put, 1800); put();
    this.mount('roll', h('section', { cls: 'roll' }, stage, this.btn('rollDone', 'Done', stop, 'main')), stop);
  }

  // ------------------------------------------------------------ navigation by keys and pad
  nav(dir) {
    const items = [...this.root.querySelectorAll('button:not(:disabled), input, select')].filter(e => e.getClientRects().length);
    if (!items.length) return;
    const cur = document.activeElement;
    if (!items.includes(cur)) { items[0].focus(); return; }
    if (cur.type === 'range' && (dir === 'left' || dir === 'right')) { cur.stepUp(dir === 'right' ? 1 : -1); cur.dispatchEvent(new Event('input')); return; }
    const a = cur.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
    const [dx, dy] = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[dir];
    let best = null, bs = Infinity;
    for (const e of items) {
      if (e === cur) continue; const b = e.getBoundingClientRect(), x = b.left + b.width / 2 - ax, y = b.top + b.height / 2 - ay, along = x * dx + y * dy;
      if (along < 4) continue; const sc = along + Math.abs(x * dy + y * dx) * 2.5; if (sc < bs) { bs = sc; best = e; }
    }
    if (best) { best.focus({ preventScroll: true }); best.scrollIntoView({ block: 'nearest', inline: 'nearest' }); this.app.sfx('ui_move', 0.3); }
  }
}
