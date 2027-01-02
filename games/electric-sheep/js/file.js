// The case file: sheet, perks, codex, Sidney's catalogue and the transcript.
import { $, h, fill, money } from './ui.js';
import * as G from '../core/rpg.js';
import { knows } from '../core/script.js';
import { CODEX, GROUPS } from '../story/codex.js';

const TABS = [['sheet', 'Dossier'], ['perks', 'Perks'], ['codex', 'Archive'], ['shop', "Sidney's"], ['log', 'Transcript']];

export function openFile(app, tab) {
  app.tab = tab || app.tab || 'sheet';
  const draw = () => {
    const s = app.sheet, lvl = G.levelOf(s.xp), free = G.perkSlots(s) - G.perksTaken(s);
    const edit = (op, id, snd = 'select') => { if (app.edit(op, id)) { app.sound.play(snd); draw(); app.refreshHud(); } else app.sound.play('deny'); };
    fill($('tabs'), TABS.map(([id, n]) => h('button', { role: 'tab', 'data-tab': id, 'aria-selected': String(app.tab === id), onclick: () => { app.tab = id; app.sound.play('tick'); draw(); $('filebody').scrollTop = 0; } },
      n + (id === 'sheet' && s.pts ? ` (${s.pts})` : id === 'perks' && free > 0 ? ` (${free})` : ''))));
    const fact = (v, l) => h('div', {}, h('div', { class: 'big' }, v), h('div', { class: 'lbl' }, l));
    let body;
    if (app.tab === 'sheet') {
      const m = G.moodOf(s), next = G.xpFor(lvl + 1), cur = G.xpFor(lvl);
      body = [h('div', { class: 'facts' }, fact(lvl, 'Level'), fact(money(s.cash), 'Savings'), fact(s.kills, 'Retired'), fact(`${s.right}/${s.judged}`, 'Verdicts right'), fact(G.conscience(s.emp), 'Conscience')),
        lvl < G.MAX_LEVEL ? [h('div', { class: 'meter' }, h('i', { style: `width:${(s.xp - cur) / (next - cur) * 100}%` })), h('p', { class: 'note' }, `${s.xp} / ${next} XP`)] : null,
        h('p', { class: 'note' }, m ? `Mood organ ${m.code}: ${m.name}. ${m.desc}` : 'No mood dialled.'),
        h('h3', {}, s.pts ? `Aptitudes · ${s.pts} point${s.pts > 1 ? 's' : ''} to spend` : 'Aptitudes'),
        h('div', { class: 'grid' }, G.STAT_IDS.map((id, i) => h('div', { class: 'item' }, h('h4', {}, G.STATS[id].name, h('span', { class: 'pips' }, '■'.repeat(s.st[i]) + (G.stat(s, id) > s.st[i] ? '+' : '') + '□'.repeat(Math.max(0, 8 - s.st[i])))),
          h('p', {}, G.STATS[id].desc), h('button', { 'data-raise': id, disabled: !s.pts || s.st[i] >= 8 || !app.canEdit(), onclick: () => edit('raise', id) }, `Raise ${G.STATS[id].name}`)))),
        h('p', { class: 'note' }, 'Checks in conversation compare against these numbers. There are no dice.')];
    } else if (app.tab === 'perks') {
      body = [h('p', { class: 'note' }, `One perk every two levels. ${free > 0 ? `${free} available.` : 'None available right now.'}`),
        h('div', { class: 'grid' }, G.PERKS.map(p => { const on = G.hasPerk(s, p.id); return h('div', { class: `item ${on ? 'on' : lvl < p.lvl ? 'off' : ''}` }, h('h4', {}, p.name, h('span', { class: 'note' }, `Lv ${p.lvl}`)), h('p', {}, p.desc),
          h('button', { disabled: on || free <= 0 || lvl < p.lvl || !app.canEdit(), onclick: () => edit('perk', p.id, 'level') }, on ? 'Learned' : 'Learn')); }))];
    } else if (app.tab === 'codex') {
      const all = Object.entries(CODEX).map(([id, e], i) => ({ id, e, k: knows(s, i) }));
      body = [h('p', { class: 'note' }, `${all.filter(x => x.k).length} of ${all.length} entries recovered. Look around each scene to find more.`),
        Object.entries(GROUPS).map(([g, name]) => { const es = all.filter(x => x.e[1] === g && x.k); return es.length ? [h('h3', {}, name), es.map(x => h('div', { class: 'entry' }, h('h4', {}, x.e[0]), h('p', {}, x.e[2])))] : null; })];
    } else if (app.tab === 'shop') {
      body = [h('div', { class: 'facts' }, fact(money(s.cash), 'Savings')), h('p', { class: 'note' }, "Sidney's Animal & Fowl Catalogue. Purchases are delivered to your roof pasture."),
        h('div', { class: 'grid' }, G.ANIMALS.map(a => { const own = G.owns(s, a.id), pr = G.price(s, a); return h('div', { class: `item ${own ? 'on' : ''}` }, h('h4', {}, a.name, h('span', {}, money(pr))), h('p', {}, a.note),
          h('button', { 'data-buy': a.id, disabled: own || s.cash < pr || !app.canEdit(), onclick: () => edit('buy', a.id, 'cash') }, own ? 'Yours' : s.cash < pr ? 'Beyond your means' : 'Buy')); }))];
    } else {
      const L = app.dir.history;
      body = L.length ? L.map(l => h('p', { class: 'logline' }, l.who ? h('b', {}, l.who) : null, l.who ? l.text : h('i', {}, l.text))) : h('p', { class: 'note' }, 'Nothing said yet.');
    }
    fill($('filebody'), body);
    if (app.tab === 'log') requestAnimationFrame(() => { $('filebody').scrollTop = 1e6; });
  };
  draw(); app.dialog('dlg-file');
}

export const MANUAL = `
<h3>The work</h3>
<p>You are Rick Deckard, a bounty hunter for the San Francisco police, on a single long day. Some chapters follow J. R. Isidore, who lives alone in the empty suburbs. Progress saves automatically at every line.</p>
<p>Every line is performed aloud and the story moves on by itself. Turn off <b>Auto</b> to read at your own pace. Voice volume is in Settings.</p>
<h3>Reading the Voigt-Kampff</h3>
<p>The apparatus records two involuntary responses: capillary blush in the cheek (solid line) and fluctuation of the eye (dashed). Words can lie. Watch <b>when</b> the trace rises after the question lands.</p>
<table>
<tr><td>⚡ <b>Reflex</b></td><td>The rise begins inside the shaded band, within about three quarters of a second.</td></tr>
<tr><td>◷ <b>Late</b></td><td>The rise comes after the band. The subject worked out what they ought to feel.</td></tr>
<tr><td>— <b>Flat</b></td><td>No meaningful rise above the resting level.</td></tr>
</table>
<table>
<tr><td>○ Baseline</td><td>Shows the resting level. Expect Flat.</td></tr>
<tr><td>♥ Empathy</td><td>Harm to a creature. Humans show a Reflex. Androids are Late or Flat.</td></tr>
<tr><td>◇ Decoy</td><td>Grim-sounding but harmless. Any response suggests a performance.</td></tr>
<tr><td>◆ Indignity</td><td>Both kinds may react. Confirms the apparatus works.</td></tr>
<tr><td>▲ Threat</td><td>Androids protect themselves. A Flat answer leans slightly human.</td></tr>
<tr><td>✕ Snare</td><td>A cue only an android catches. Costly and provocative, but decisive.</td></tr>
<tr><td>? Evidence</td><td>Unlocked by what you find. A spike means a lie. Humans lie too, now and then.</td></tr>
</table>
<p>Size is not the test. A guarded human reacts faintly but at once. Some androids fake a reflex to everything, decoys included, with identical curves. Select any note to review its trace and revise your mark.</p>
<p><b>Reassure</b> calms the subject and buys a question. <b>Press</b> amplifies the next response but angers. <b>Steady</b> clears noise. Push agitation too far and the subject breaks off.</p>
<h3>Controls</h3>
<table>
<tr><td><kbd>Space</kbd> <kbd>Enter</kbd> click</td><td>Continue, or cut a spoken question short</td></tr>
<tr><td><kbd>1</kbd>–<kbd>9</kbd></td><td>Choose, ask, or mark a reading</td></tr>
<tr><td><kbd>H</kbd> / <kbd>R</kbd></td><td>Verdict: human / retire. Press twice.</td></tr>
<tr><td><kbd>Z</kbd></td><td>Look into the eye</td></tr>
<tr><td>Drag, <kbd>←</kbd> <kbd>→</kbd></td><td>Look around a scene</td></tr>
<tr><td><kbd>WASD</kbd> <kbd>Space</kbd></td><td>Fly, climb, search and fire. On touch, drag or use the pads.</td></tr>
<tr><td><kbd>Tab</kbd> <kbd>Esc</kbd></td><td>Case file, pause</td></tr>
</table>
<h3>Flying Wedge</h3>
<p>A police cordon that stops passers-by for testing. Up to eight hunters question the same traveller from a shared budget of six questions. Each marks and votes privately; the hub reveals the truth and keeps score. A department partner joins you when you work alone. During the story you can see which chapter other hunters have reached, and meet them on Mercer's hill.</p>
<h3>Credits</h3>
<p class="note">An unofficial, non-commercial adaptation inspired by Philip K. Dick's 1968 novel <i>Do Androids Dream of Electric Sheep?</i> All text is newly written. Some scenes are abridged or altered.</p>
<p class="note">Sets, props and lighting built and path-traced in Blender. People adapted from the Microsoft Rocketbox Avatar Library (MIT licence, © Microsoft). Scanned furniture, surfaces and skies from Poly Haven (CC0). Animals from Grab3D and Mint (CC0). Paintings by Edvard Munch (public domain). Type: Barlow, Barlow Condensed, Courier Prime, Instrument Serif (SIL OFL). three.js (MIT). Voices: Built with Fish Audio. Original synthetic voices designed with Qwen3-TTS (Apache 2.0) and performed with Fish Audio Drama 3 (Fish Audio Community License). Music and sound synthesized in your browser. <a href="CREDITS.txt" target="_blank" rel="noopener" style="color:inherit">Full notices</a>.</p>`;
