import lines from './lines/dojo.js';
import { A, W, D, TUNE, WHITE, npc, hero, seat, stand, sit, shot, rshot, cut, talk, cover, reply, chatter, finish, go, use, to, black, shake, face, intercut, watchers, deckCam } from './lib.js';
import { timing, struggle } from './play.js';

const NEO = 'neo:dojo', MOR = 'morpheus:dojo';
const pair = (g, kit = 'trainee') => { const neo = hero(g, NEO, 'neo', { kit }); const mor = npc(g, MOR, 'morpheus'); return [neo, mor]; };
const wide = (g, dur = 4) => shot(g, [-9.5, 1.5, 0], [5, 2.0, 0], dur, [-8.5, 1.5, 0], 50);
const reset = (neo, mor, gap = 2.2) => { neo.stopAnim(); mor.stopAnim(); neo.mode = mor.mode = 'ground'; neo.place([0, 0, -gap / 2, 0]); mor.place([0, 0, gap / 2, Math.PI]); };

// One sparring lesson. `keys` are combat counters that advance it; weights per key.
async function lesson(g, mor, o) {
  const neo = g.player, need = o.need, real = !!g.combat.count;
  let got = 0, last = 0, hinted = false;
  const hp0 = 1500;
  g.hint(o.hint, 8);
  const off = real ? null : g.on('hit', e => { if (e.src === neo) got += 0.5; });
  await g.fight({
    text: o.text, music: 'dojo', keep: true, duel: true, nonlethal: true, playerFloor: 0.25, damageTaken: o.taken ?? 0.6, barks: false, drops: false,
    kit: o.kit || 'trainee', bot: o.bot || Object.keys(o.keys),
    foes: [{ type: o.type || 'sparring', actor: mor, id: 'morpheus', hp: hp0, floor: 0.05, boss: true, name: 'Morpheus', phases: false, bark: false, ...o.foe }],
    update(g, enc, dt) {
      if (real) { got = 0; for (const [k, w] of Object.entries(o.keys)) got += (enc.counts[k] || 0) * w; }
      else if (!g.auto) for (const a of o.fallback || []) if (g.input.hit[a]) got += 0.5;
      if (got !== last) { if (Math.floor(got) > Math.floor(last) && o.keys.hits === undefined) g.toast(`${o.word} ${Math.min(need, Math.floor(got))}/${need}`, 1.2); last = got; }
      g.meter(o.word, got / need);
      if (!hinted && TUNE.on.lateHint && enc.t > TUNE.lateHintSec * 1.5 && got < need / 2) { hinted = true; g.hint(o.hint, 8); }
      o.update?.(enc, got / need, dt);
    },
    until: (g, enc) => (got >= need && enc.t >= (o.min ?? TUNE.lessonMinSec)) || enc.t > (g.quick ? 3 : o.max || TUNE.lessonMaxSec) || (!real && mor.hp <= hp0 * 0.06),
  });
  off?.(); g.meter(null); g.hint('');
  neo.hp = neo.maxHp; neo.alive = true; mor.alive = true; mor.hpFloor = 0; mor.stopAnim(); mor.pose(null); mor.team = 'neutral'; mor.ctrl = null;
  g.score(200, 'lesson'); g.sfx('success');
  return got >= need;
}

// Scripted clinch, used when combat has no grab of its own or none landed.
async function clinch(g, neo, mor) {
  await cut(g, async () => {
    reset(neo, mor, 0.8); mor.anim('grab', { hold: true }); neo.pose('choked'); g.sfx('punch_heavy'); shake(g, 0.4);
    shot(g, [-2.4, 1.5, 0], [0, 1.4, 0], 0, null, 42);
  }, { keepCamera: true });
  g.control('none');
  await struggle(g, { title: 'Break free of his hold', onPress: () => shake(g, 0.1) });
  mor.stopAnim(); neo.pose(null); neo.anim('shove'); mor.anim('stagger'); g.sfx('punch');
  await W(g, 0.6);
}

// Scripted exchange: Morpheus overwhelms Neo and puts him down.
async function overpower(g, neo, mor) {
  reset(neo, mor, 1.3); neo.pose('fight_idle'); mor.pose('fight_idle_b');
  shot(g, [-3.2, 1.2, -0.4], [0, 1.1, 0], 3, [-2.6, 1.0, 0.6], 45);
  for (const [m, r] of [['jab', 'hit_head_l'], ['cross', 'hit_face'], ['kick_round', 'hit_body']]) { mor.anim(m, { speed: 1.4 }); await W(g, 0.2); neo.anim(r); g.sfx('punch'); g.fx('hit', { pos: neo.chest }); await W(g, 0.25); }
  mor.anim('kick_spin'); g.slowmo(0.35, 0.8); await W(g, 0.3);
  g.sfx('kick_heavy'); g.fx('hit_heavy', { pos: neo.chest }); shake(g, 0.5);
  neo.anim('knockdown', { hold: true }); await g.leap(neo, [0, 0, -3], 0.5, { arc: 0.3, face: false });
  g.sfx('body_fall'); g.fx('dust', { pos: neo.pos }); neo.stopAnim(); neo.pose('down'); mor.pose(null);
  await W(g, 0.6);
}

const PROGRAMS = ['Ju-jitsu', 'Drunken boxing', 'Savate', 'Karate', 'Escrima', 'Tae kwon do', 'Kenpo', 'Kung fu'];
function loadScreen(c, w, h, s, g) {
  const wideS = w > h * 1.2, pw = Math.min(460, w * (wideS ? 0.4 : 0.8)), ph = pw * 0.62, x = wideS ? w * 0.05 : w / 2 - pw / 2, y = wideS ? h * 0.3 : h * 0.2, u = pw / 26;
  c.fillStyle = 'rgba(4,18,34,.88)'; c.fillRect(x, y, pw, ph); c.strokeStyle = '#5cf'; c.lineWidth = 2; c.strokeRect(x, y, pw, ph);
  c.fillStyle = '#5cf'; c.fillRect(x, y, pw, u * 1.6); c.fillStyle = '#04121f'; c.font = `bold ${u}px monospace`; c.textAlign = 'left'; c.textBaseline = 'middle';
  c.fillText('COMBAT UPLOAD // OPERATOR', x + u * 0.6, y + u * 0.85);
  c.font = `${u * 0.8}px monospace`;
  PROGRAMS.forEach((p, i) => { const on = i === s.i, done = i < s.i; c.fillStyle = on ? '#fff' : done ? '#4a8' : '#58a'; c.fillText(`${done ? '+' : on ? '>' : ' '} ${p.toUpperCase()}`, x + u, y + u * (3 + i * 1.25)); });
  // wire figure
  const cx = x + pw * 0.72, cy = y + ph * 0.45, t = g.realTime * (s.loading ? 9 : 2), k = Math.sin(t);
  c.strokeStyle = s.loading ? '#fff' : '#5cf'; c.lineWidth = 2; c.beginPath(); c.arc(cx, cy - u * 3, u * 0.8, 0, 7);
  c.moveTo(cx, cy - u * 2.2); c.lineTo(cx, cy + u); c.lineTo(cx - u * 1.6, cy + u * 3.6); c.moveTo(cx, cy + u); c.lineTo(cx + u * (1.4 + k), cy + u * (3.4 - k));
  c.moveTo(cx - u * 2 - k * u, cy - u); c.lineTo(cx, cy - u * 1.5); c.lineTo(cx + u * 2.4 + k * u, cy - u * 1.8); c.stroke();
  c.strokeStyle = '#5cf'; c.strokeRect(x + u, y + ph - u * 2.4, pw - u * 2, u * 1.3); c.fillStyle = '#5cf'; c.fillRect(x + u * 1.2, y + ph - u * 2.2, (pw - u * 2.4) * s.p, u * 0.9);
  c.fillStyle = '#cde'; c.textAlign = 'center'; c.fillText(`${Math.floor(s.hours)} H ELAPSED`, cx, y + ph - u * 3.6);
}

export default {
  id: 'dojo', lines, sets: ['neb-quarters', 'neb-core', 'dojo', 'neb-mess'], cast: ['neo:ship', 'tank:ship', 'morpheus:ship', NEO, MOR, 'mouse:ship', 'apoc:ship', 'switch:ship', 'trinity:ship', 'cypher:ship'],
  beats: [
    { id: 'tank', title: 'Your operator', film: [2798, 2874], set: 'neb-quarters', async run(g) {
      const neo = hero(g, 'neo:ship', [-0.3, 0, -0.5, 0.6], { walkOnly: true, cam: TUNE.tightCam });
      const tank = npc(g, 'tank:ship', [2.5, 0, 3.2, -Math.PI / 2]);
      g.music('ship', { level: 0.4 });
      await cut(g, async () => {
        shot(g, [-1.6, 1.5, -1.5], [0.8, 1.3, 2], 4, [-1.4, 1.5, -1.3], 48);
        await tank.walk([[0.8, 0, 3], [0.7, 0, 0.8]], { speed: 2.2 }); face(neo, tank);
        await talk(g, 'morning', { kinds: ['medium', 'close', 'ots', 'close'] });
      }, { keepCamera: true });
      await reply(g, [['holes.1', ['holes.2', 'holes.3']]], { keepCamera: true });
      await reply(g, [['zion.1', ['zion.2', 'zion.3']]], { keepCamera: true });
      tank.walk([[0.8, 0, 3.2], [6.5, 0, 3.2]], { speed: 1.5 });
      const c = chatter(g, 'excite', { look: false });
      await go(g, [5.5, 0, 3.2], 'Follow Tank to the core', 2); await finish(g, c);
      await g.fadeOut(0.4);
    } },

    { id: 'load', title: 'Uploading', film: [2874, 2954], set: 'neb-core', async run(g) {
      const neo = hero(g, 'neo:ship', [4.5, 0, 5, -2.4], { walkOnly: true, cam: TUNE.deckCam });
      const tank = npc(g, 'tank:ship', [3.0, 0, 5.4, 1.2], { held: { handR: 'disk' } });
      await cut(g, () => talk(g, ['load.1', 'load.2'], { kinds: ['medium', 'close'] }));
      await use(g, 'beside0', 'Jack in', 'Get in the chair');
      g.control('none'); seat(neo, A(g, 'chair0'), 'lie_chair'); g.sfx('jack_in');
      tank.hold(null); tank.place([0, 0, -5.75, Math.PI]); tank.pose('operate');
      await cut(g, () => talk(g, 'load.3', { kind: 'close' }), { keepCamera: true });
      const scr = g.screen({ kind: 'upload', paint: loadScreen, i: 0, p: 0, hours: 0, loading: false });
      const upload = async (i, dur = 1.6) => {
        scr.i = i; scr.loading = true; g.sfx('download');
        await g.tween(D(g, dur), u => { scr.p = u; neo.emote('effort', u); g.grade({ code: u * 0.25 }, true); });
        scr.loading = false; g.flash(0.4); g.grade({ code: 0 }); neo.anim('gasp'); neo.emote('awe'); g.fx('code_burst', { pos: neo.eye }); shake(g, 0.2);
      };
      rshot(g, neo, [1.5, 1.9, 1.6], [0, 1.3, -0.4], 0, null, 50);
      await g.interact(null, 'Accept the upload');
      await upload(0);
      g.screen(null);
      await cut(g, () => talk(g, ['load.4', 'load.5'], { kind: 'close' }), { keepCamera: true });
      await reply(g, [['load.6', ['more.1']]], { keepCamera: true, kind: 'close' });
      g.screen(scr); rshot(g, neo, [-1.5, 1.9, 1.6], [0, 1.3, -0.4], 0, null, 50);
      g.music('training', { level: 0.6 });
      // Absorb each program on the beat; the hours roll by.
      await timing(g, { n: 5, title: 'Absorb the programs', label: 'Sync', sweep: 1.2,
        update: (s, dt) => { scr.loading = true; scr.p = (scr.p + dt * 0.8) % 1; },
        onHit: k => { scr.i = Math.min(7, k + (k > 2 ? 2 : 0)); scr.hours = k * 2; scr.p = 0; g.sfx('download'); g.flash(0.25); neo.anim('spasm', { speed: 1.5 });
          if (k === 1) g.say('more.2', { wait: false }); if (k === 3) g.say('more.3', { wait: false }); } });
      g.screen(null); await g.until(() => !g.line, 3);
      const mor = npc(g, 'morpheus:ship', [1.4, 0, -4.6, -2.2]);
      await cut(g, async () => {
        tank.pose(null); face(tank, mor);
        await talk(g, ['ten.1', 'ten.2'], { kinds: ['medium', 'close'] });
        mor.place(A(g, 'beside0')); mor.turn(neo, true);
        await talk(g, ['ten.3', 'ten.4'], { kinds: ['close', 'low'] });
        await g.fadeOut(0.4, WHITE);
      }, { keepCamera: true });
    } },

    { id: 'show', title: 'The dojo', film: [2954, 2987], set: 'dojo', async run(g) {
      const [neo, mor] = pair(g); g.music('dojo', { level: 0.4 });
      black(g, WHITE); g.fadeIn(1);
      await cut(g, async () => {
        shot(g, [-8, 5.5, -3], [4, 1.5, 0], D(g, 5), [-6, 2, -1], 55);
        await talk(g, 'rules.1', { cam: false });
        await talk(g, 'rules.2', { kind: 'medium', with: 'neo' });
      });
      await go(g, [0, 0, 0.6], 'Step onto the mat', 1.2);
      await cut(g, async () => {
        reset(neo, mor, 4);
        await talk(g, 'rules.3', { kind: 'close', with: 'neo' });
        mor.pose('fight_idle_b'); neo.pose('fight_idle');
        await wide(g, D(g, 2.5));
      });
    } },

    { id: 'strike', title: 'Strike', film: [2987, 3033], set: 'dojo', async run(g) {
      let [neo, mor] = pair(g);
      await lesson(g, mor, { text: 'Strike Morpheus', word: 'Hits landed', need: TUNE.lessonHits, keys: { hits: 1 }, hint: '{attack} to strike, {heavy} for a heavy blow', foe: { block: 0.25, gap: 2.2, dmg: 4 } });
      await cut(g, async () => { reset(neo, mor, 2.5); await talk(g, 'good', { kinds: ['medium', 'close'], with: 'neo' }); });
      await cut(g, async () => {
        await to(g, 'neb-mess', { fade: 0, in: 0.15, setup: () => {
          ['apoc', 'switch', 'trinity', 'cypher', 'dozer'].forEach((c, i) => sit(g, c + ':ship', 's' + [0, 2, 4, 6, 7][i], 'sit_eat'));
          const m = npc(g, 'mouse:ship', 'door'); m.run(A(g, 'order'));
          shot(g, [-4, 1.8, 3], [2, 1.2, 0.5], 4, [-3.5, 1.7, 2.6], 55);
        } });
        await W(g, 0.6); await g.say('news.1');
        for (const a of g.actors.values()) if (a.id !== 'mouse') { stand(a, [a.pos[0], 0, a.pos[2] * 1.8]); a.run(A(g, 'door')); }
        await W(g, 1.2);
        await to(g, 'dojo', { fade: 0, in: 0.15, setup: () => { [neo, mor] = pair(g); wide(g, 0); } });
      });
    } },

    { id: 'block', title: 'Defend', film: [3033, 3068], set: 'dojo', async run(g) {
      let [neo, mor] = pair(g);
      await cut(g, async () => { reset(neo, mor, 3); await talk(g, 'again.1', { kind: 'low', with: 'neo' }); });
      await lesson(g, mor, { text: 'Block or dodge his attacks', word: 'Defended', need: TUNE.lessonBlocks, keys: { block: 1, dodge: 1, counter: 1 }, bot: ['block'], fallback: ['counter', 'dodge', 'aim'],
        hint: 'Hold {counter} to block, or press {dodge} to slip aside', foe: { gap: 1.0, windupMul: 1.4, block: 0.7, aggressive: true, heavyChance: 0.1 } });
      await intercut(g, 'watch.1', { who: ['tank', 'mouse', 'apoc', 'switch', 'cypher'], back: () => { [neo, mor] = pair(g); wide(g, 0); } });
    } },

    { id: 'counter', title: 'Answer', film: [3068, 3141], set: 'dojo', async run(g) {
      const [neo, mor] = pair(g);
      await cut(g, async () => { reset(neo, mor, 3); await talk(g, 'counter.1', { kind: 'close', with: 'neo' }); });
      await lesson(g, mor, { text: 'Counter his attacks', word: 'Counters', need: TUNE.lessonCounters, keys: { counter: 1, perfectDodge: 0.5, block: 0.25 }, bot: ['counter'], fallback: ['counter'],
        hint: 'Tap {counter} just as he strikes', foe: { gap: 1.1, windupMul: 1.3, block: 0.7, aggressive: true, heavyChance: 0 } });
      // Clinch: break free. Uses combat's own grab when available.
      let freed = false;
      if (g.combat.command) {
        reset(neo, mor, 1.2); let next = 0.5;
        freed = await lesson(g, mor, { text: 'Break free when he grabs you', word: 'Escapes', need: TUNE.lessonBreaks, min: 0, max: 40, keys: { breakFree: 1 }, bot: ['breakFree'],
          hint: 'When Morpheus grabs you, tap {attack} rapidly to break free', foe: { gap: 2.5, heavies: ['grab'], heavyChance: 1, moves: ['jab', 'palm'] },
          update: (e, p, dt) => { next -= dt; if (next <= 0 && mor.f?.state === 'idle' && neo.f?.state !== 'grabbed' && mor.distTo(neo) < 2.2) { next = TUNE.grabEverySec; g.combat.command(mor, 'grab', neo); } } });
      }
      if (!freed) await clinch(g, neo, mor);
      await cut(g, async () => { await overpower(g, neo, mor); neo.pose('kneel'); neo.effect('sweat', 1); mor.place([0, 0, -1.2, Math.PI]); await talk(g, 'how.1', { kind: 'low', with: 'neo' }); }, { keepCamera: true });
      await reply(g, [['fast.1', ['air.1']], ['strong.1', ['air.1']]], { keepCamera: true, kinds: ['high', 'low'] });
      await cut(g, async () => {
        await talk(g, 'air.2', { kind: 'close', with: 'neo' });
        neo.pose(null); neo.anim('get_up'); g.sfx('breath'); await W(g, 1);
        await talk(g, 'air.3', { kind: 'medium', with: 'neo' });
      });
    } },

    { id: 'free', title: 'Know it', film: [3141, 3200], set: 'dojo', async run(g) {
      let [neo, mor] = pair(g);
      neo.effect('sweat', 1);
      const said = new Set(), bark = (id, at, p) => { if (p >= at && !said.has(id)) { said.add(id); g.say(id, { wait: false }); } };
      g.say('know.1', { wait: false });
      await lesson(g, mor, { text: 'Press the attack', word: 'Pressure', need: TUNE.lessonPressure, keys: { hits: 1, counter: 3 }, type: 'master', max: 60, taken: 0.5,
        hint: 'Chain {attack} into {heavy}. Counter with {counter}', foe: { block: 0.4, heavies: ['grab', 'sweep', 'kick_spin'] }, update: (e, p) => bark('know.2', 0.5, p) });
      await intercut(g, 'crowd', { alt: 1, back: () => { [neo, mor] = pair(g); reset(neo, mor, 2); } });
      g.say('know.3', { wait: false });
      await lesson(g, mor, { text: 'Land a decisive blow', word: 'Heavy blows', need: TUNE.lessonHeavy, keys: { heavy: 0.5, counter: 1, hits: 0.1 }, fallback: ['heavy'], type: 'master', max: 45, taken: 0.5,
        hint: '{heavy} lands a heavy blow', foe: { block: 0.3 } });
      await cut(g, async () => {
        reset(neo, mor, 1.1); neo.pose('fight_idle'); mor.pose('fight_idle_b');
        g.cam.orbit([0, 0, 0], { from: -1.2, to: -2.0, radius: 2.4, height: 1.5, up: 1.5, dur: 2.5, abs: true, fov: 40 });
        g.slowmo(0.25, 1.6); neo.anim('cross', { hold: true });
        await W(g, 0.3); g.sfx('whoosh_heavy'); g.fx('shockwave', { pos: mor.eye, scale: 0.5 }); g.freeze(0.1);
        await W(g, 0.5);
      }, { keepCamera: true });
      await intercut(g, 'wow.1', { back: () => { [neo, mor] = pair(g); reset(neo, mor, 1.5); } });
    } },

    { id: 'door', title: 'The door', film: [3200, 3220], set: 'dojo', async run(g) {
      const [neo, mor] = pair(g, 'civilian'); reset(neo, mor, 1.8); g.music('resolve', { level: 0.5 });
      g.control('none'); cover(g, neo, mor, 'close');
      await reply(g, [['door.1', ['door.2']]], { keepCamera: true, kinds: ['close', 'ots'] });
      await cut(g, async () => {
        neo.anim('salute_bow'); mor.anim('salute_bow'); await wide(g, D(g, 2));
        await talk(g, 'door.3', { kind: 'medium', with: 'neo' });
        await to(g, 'neb-core', { fade: 0, in: 0.15, setup: () => { const C = watchers(g); C.apoc.look(C.switch); C.switch.look(C.apoc); C.tank.hold('disk'); deckCam(g, 3); } });
        await W(g, 2); await g.fadeOut(0.4, WHITE);
      }, { keepCamera: true });
    } },
  ],
};
