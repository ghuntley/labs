import lines from './lines/cypher.js';
import { ch, A, W, D, TUNE, npc, hero, posed, seat, stand, sit, shot, cut, talk, cover, reply, chatter, explore, go, to, black, shake, clamp, diff, blur, eyeOf, aimAt, mix3, hold, single, yawTo } from './lib.js';
import { act, hit, buffered, keyName, moveName, steerName, say, timing, steady, RED } from './play.js';
import { glyphs } from '../../core/layout.js';

const GLYPHS = 'ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃ0123456789Z:.=*+-<>';
const HAIR = [['Blonde', '#ffe9a0'], ['Brunette', '#c08850'], ['Redhead', '#ff5a3a']];

// Pick the odd column out of the falling code.
function readCode(g) {
  const cols = 14, rounds = g.quick ? 1 : TUNE.readRounds;
  const deal = s => { s.odd = g.rand.int(1, cols - 2); s.who = g.rand.int(0, 2); s.cool = 0.4; };
  return act(g, { kind: 'readcode', max: 60, timeout: { miss: 3 },
    state: { sel: 7, k: 0, title: 'Read the code', sub: g => `Find the odd column with ${g.input.device === 'keys' ? 'the mouse or ' + moveName(g) : g.input.device === 'touch' ? steerName(g) : moveName(g)}, choose with ${keyName(g)}`, pips: [0, rounds],
      paint(c, w, h, s, g, px, F) {
        // The board fills the open middle; only single glyphs are drawn on it.
        const Z = F.stage, pw = Math.min(Z.w - 16, w * (F.tall ? 0.92 : 0.8), 640), ph = Math.min(Z.h - 16, F.tall ? h * 0.42 : Math.max(h * 0.4, 150), 420);
        const x0 = clamp(w / 2 - pw / 2, Z.x + 8, Math.max(Z.x + 8, Z.r - 8 - pw)), y0 = clamp(h / 2 - ph / 2, Z.y + 8, Math.max(Z.y + 8, Z.b - 8 - ph)), cw = pw / cols, fs = Math.round(clamp(cw * 0.8, 12, 22)); s.span = [x0 / w, pw / w];
        c.fillStyle = 'rgba(0,8,2,.92)'; c.fillRect(x0 - 8, y0 - 8, pw + 16, ph + 16); c.strokeStyle = '#3a6'; c.strokeRect(x0 - 8, y0 - 8, pw + 16, ph + 16);
        c.save(); c.beginPath(); c.rect(x0, y0, pw, ph); c.clip(); c.font = `${fs}px monospace`; c.shadowBlur = 0;
        const rows = Math.ceil(ph / fs), strength = clamp(0.35 + s.k * -0.08 + (s.idle || 0) * 0.05, 0.2, 1) * diff(g);
        glyphs(c, () => { for (let i = 0; i < cols; i++) {
          const head = ((s.t * TUNE.readSpeed * (0.7 + ((i * 7) % 5) * 0.15) + i * 0.37) % 1.4) * rows;
          for (let j = 0; j < rows; j++) {
            let d = head - j; if (d < 0) d += rows * 1.4; const a = clamp(1 - d / (rows * 0.8), 0.08, 1);
            const odd = i === s.odd && (j + Math.floor(s.t * 3)) % 3 === 0;
            c.globalAlpha = odd ? Math.max(a, Math.min(1, strength)) : a; c.fillStyle = odd ? HAIR[s.who][1] : d < 1 ? '#dfd' : '#3f7';
            c.fillText(GLYPHS[(i * 31 + j * 17 + Math.floor(s.t * 4 + i)) % GLYPHS.length], x0 + (i + 0.5) * cw, y0 + (j + 0.5) * fs);
          }
        } });
        c.restore(); c.globalAlpha = 1; const sx = x0 + Math.round(s.sel) * cw; c.fillStyle = 'rgba(255,255,255,.1)'; c.fillRect(sx, y0, cw, ph); c.strokeStyle = '#fff'; c.lineWidth = 2; c.strokeRect(sx, y0, cw, ph);
        c.fillStyle = '#fff'; c.beginPath(); c.moveTo(sx + cw / 2 - 6, y0 - 8); c.lineTo(sx + cw / 2 + 6, y0 - 8); c.lineTo(sx + cw / 2, y0); c.fill();
      } },
    init: deal,
    update(s, dt, g, inp) {
      s.idle = (s.idle || 0) + dt; s.cool -= dt; s.rep = (s.rep || 0) - dt;
      if (Math.abs(inp.mx) > 0.4) { if (s.rep <= 0) { s.sel = clamp(s.sel + Math.sign(inp.mx), 0, cols - 1); s.rep = inp.device !== 'keys' && !s.stepped ? TUNE.readFirstSec : TUNE.readRepeatSec; s.stepped = true; g.sfx('ui_move', { vol: 0.4 }); } }
      else {
        s.rep = 0; s.stepped = false; let to = s.sel;
        // The free mouse picks the column under it; a drag or the right stick steps across.
        if (inp.lookX && inp.device === 'keys' && s.span) to = Math.floor(((inp.ax + 1) / 2 - s.span[0]) / s.span[1] * cols);
        else if (inp.lookX) { s.drag = (s.drag || 0) + inp.lookX; const n = Math.trunc(s.drag / TUNE.readDragRad); to += n; s.drag -= n * TUNE.readDragRad; }
        to = clamp(to, 0, cols - 1); if (to !== s.sel) { s.sel = to; g.sfx('ui_move', { vol: 0.3 }); }
      }
      if (buffered(s, inp, s.cool <= 0)) {
        if (s.sel === s.odd) { s.k++; s.pips[0] = s.k; g.sfx('qte_hit'); g.score(100, 'read'); say(s, HAIR[s.who][0], HAIR[s.who][1]); s.idle = 0; if (s.k >= rounds) return { miss: s.miss }; deal(s); }
        else { s.miss++; s.cool = 0.5; s.idle += 4; g.sfx('qte_miss'); say(s, 'Just noise', RED); }
      }
    },
    bot(s, inp) { if (s.sel !== s.odd) inp.mx = Math.sign(s.odd - s.sel); else if (s.cool <= 0) inp.tap('attack'); } });
}

const console2 = g => {
  const cy = sit(g, 'cypher:ship', [0, 0, -5.55, Math.PI], 'sit_type', { seat: 0.55 });
  g.addProp('opchair', { kind: 'opchair', model: 'tr_stool', pos: [0, 0, -5.55], yaw: Math.PI, size: [0.5, 0.55, 0.5] });
  ch(g, { screens: 1.1 });
  return cy;
};

function dinner(g) {
  const cy = posed(g, 'cypher:dinner', 'cypher', 'sit_eat'), sm = sit(g, 'smith', 'smith', 'sit');
  ['d1', 'd2', 'd3', 'd4', 'd5'].forEach((d, i) => { const p = A(g, d); for (const s of [-1, 1]) sit(g, (i + s) % 2 ? 'civilian:suit' : 'civilianf:suit', [p[0] + s * 1.0, 0, p[2], -s * Math.PI / 2], 'sit_eat', { id: d + s, seed: i * 2 + s + 5, data: { lod: 1 } }); });
  sit(g, 'civilianf:suit', 'harp', 'sit', { id: 'harpist', seed: 21 });
  return [cy, sm];
}

// Coverage across the dinner table, all from its east side: tight singles off centre on a long
// lens, and over-the-shoulder shots past the glassware.
function dine(g, a, other, kind = 'close', o = {}) {
  const s = Math.sign(a.pos[2]) || 1, cy = s < 0, dur = o.dur || 4;
  const base = { world: true, dur, aperture: 0.75, light: o.light };
  if (kind === 'ots' || kind === 'two') return single(g, a, [0.75, 1.2, -s * 1.8], 0.8, { ...base, eyes: 0.2, x: cy ? 0.25 : -0.25, aperture: 0.7 });
  if (kind === 'medium') return single(g, a, [0.95, 1.25, -s * 0.9], 0.62, { ...base, eyes: 0.16, x: cy ? 0.3 : -0.3 });
  const tight = kind === 'ecu';
  return single(g, a, [tight ? 0.6 : 0.72, 1.3, s * (tight ? 0.55 : 0.75) * -1], tight ? 0.29 : 0.36, { ...base, eyes: 0.1, x: cy ? 0.38 : -0.32 });
}
const DINE = { frame: dine, keepCamera: true };

const TABLE = { neo: 's1', mouse: 's2', switch: 's5', apoc: 's6', tank: 's0', dozer: 's8', cypher: 's7', trinity: 's4' };
function breakfast(g, skip = []) {
  const C = {};
  for (const [id, s] of Object.entries(TABLE)) { if (skip.includes(id)) continue; C[id] = id === 'neo' ? posed(g, 'neo:ship', s, 'sit_eat') : sit(g, id + ':ship', s, 'sit_eat'); }
  return C;
}
const messWide = (g, dur = 5) => shot(g, [-3.9, 1.4, 0.3], [1.0, 1.15, 0], dur, [-3.6, 1.38, 0.28], 32, { aperture: 0.5, tall: false });
// Coverage at the table looks down its length on a long lens, so neighbours overlap at the edges of the frame.
function across(g, a, other, kind = 'close', o = {}) {
  const e = eyeOf(a), end = Math.abs(a.pos[2]) < 0.1, s = Math.sign(a.pos[2]) || 1, far = kind === 'medium' || kind === 'two';
  let toward = other && Math.abs(other.pos[0] - a.pos[0]) > 0.2 ? Math.sign(other.pos[0] - a.pos[0]) : -Math.sign(a.pos[0]) || 1;
  if (Math.abs(e[0] + toward * 1.6) > 2.2) toward = -toward;
  const pos = end ? [e[0] - 2.4, 1.42, 0.3] : [e[0] + toward * (far ? 1.7 : 1.3), far ? 1.42 : 1.36, -s * (far ? 0.45 : 0.4)];
  const right = end ? 0.15 : -toward * s * 0.22;
  return single(g, a, pos, far ? 0.62 : kind === 'ecu' ? 0.3 : 0.44, { world: true, dur: o.dur || 4, eyes: far ? 0.16 : 0.1, x: right, aperture: 0.8, light: o.light });
}
const AT_TABLE = { frame: across, kinds: ['close', 'medium', 'close'], keepCamera: true };

export default {
  id: 'cypher', lines, sets: ['neb-core', 'tr-restaurant', 'neb-mess'], cast: ['neo:ship', 'cypher:ship', 'cypher:dinner', 'smith', 'morpheus:ship', ...Object.keys(TABLE).map(k => k + ':ship'), 'civilian:suit', 'civilianf:suit'],
  beats: [
    { id: 'night', title: 'Night watch', film: [3668, 3716], set: 'neb-core', stage: { variant: 'night' }, async run(g) {
      const neo = hero(g, 'neo:ship', 'start', { walkOnly: true, cam: TUNE.deckCam });
      const cy = console2(g); g.music('noir', { level: 0.3 });
      black(g); g.fadeIn(1.5);
      await cut(g, () => shot(g, [0, 1.7, -2.3], [0, 1.5, -6.5], D(g, 3.5), [0, 1.6, -2.9], 40, { light: false }));
      await explore(g, {
        chair: { at: 'beside3', label: "Cypher's empty jack chair", fn: () => g.toast('The padding is still warm.', 3) },
        stash: { at: 'stash', label: 'A locker left ajar', fn: () => { g.vars.locker = 1; g.stats.secrets++; g.toast('Something long, wrapped in oilcloth. You leave it be.', 3.5); } },
        cy: { at: [1.0, 0, -4.9], label: 'Approach Cypher', exit: true, r: 2 },
      }, { text: 'See who is still awake', bot: 1 });
      neo.place([1.1, 0, -4.9, -2.2]);
      await cut(g, async () => {
        cy.pose('sit_talk'); cy.anim('startle', { upper: true }); ch(g, { screens: 0.2 }); g.sfx('click'); g.sfx('sting', { vol: 0.5 });
        await talk(g, 'scare', { kinds: ['close', 'medium'] });
        ch(g, { screens: 1 }); cy.turn(2.2);
      }, { keepCamera: true });
      g.control('none');
      await reply(g, [['code.1', ['code.2']]], { keepCamera: true, kind: 'close' });
      await reply(g, [['code.3', ['code.4', 'code.5', 'read.1']]], { keepCamera: true, kinds: ['close', 'medium', 'close'] });
      shot(g, [0.6, 1.8, -5.2], [0, 1.9, -7], 0, null, 50, { tall: false });
      await readCode(g);
      await cut(g, () => talk(g, 'read.2', { kind: 'close', with: 'neo' }), { keepCamera: true });
    } },

    { id: 'drink', title: "Dozer's brew", film: [3716, 3823], set: 'neb-core', stage: { variant: 'night' }, async run(g) {
      const cy = console2(g); cy.pose('sit_talk'); cy.turn(2.0, true);
      const neo = posed(g, 'neo:ship', [1.2, 0, -4.8, -2.1], 'idle');
      g.music('noir', { level: 0.35 }); cy.hold('bottle');
      await cut(g, () => talk(g, 'drink.1', { kind: 'medium', with: 'neo' }), { keepCamera: true });
      await reply(g, [['drink.2', []]], { keepCamera: true, kind: 'close' });
      cy.hold(null); neo.hold('bottle');
      await cut(g, () => talk(g, 'blue', { kinds: ['medium', 'close'], with: 'neo' }), { keepCamera: true });
      cover(g, neo, cy, 'medium');
      await g.qte({ kind: 'hold', label: "Take a swig of Dozer's brew", holdSec: 1 });
      neo.anim('drink'); g.sfx('gulp'); await W(g, 1); neo.anim('gasp'); g.grade({ blur: blur(0.6), aberration: 0.4 }); shake(g, 0.3);
      g.after(2, () => g.grade({ blur: 0, aberration: 0 }));
      neo.hold(null); cy.hold('bottle');
      await cut(g, () => talk(g, ['brew.1', 'why.1'], { kinds: ['close'], cant: 0.08 }), { keepCamera: true });
      const v = await g.choose([{ text: 'Nod', value: 'nod' }, { text: 'Say nothing and look away', value: 'silent' }], { key: 'confide' });
      neo.anim(v === 'nod' ? 'nod' : 'sigh');
      await cut(g, async () => { cover(g, neo, cy, 'close', { dur: 1.5 }); await W(g, 1.2); await talk(g, ['told.1', 'save.1', 'advice'], { kind: 'close', cant: 0.1, with: 'neo' }); }, { keepCamera: true });
      await reply(g, [['thanks.1', ['thanks.2']]], { keepCamera: true, kind: 'close' });
      stand(neo); g.control('walk'); g.combat.walkOnly = true; g.cam.follow({ ...TUNE.deckCam, snap: true });
      cy.hold(null); cy.turn(Math.PI); cy.pose('sit_type');
      await go(g, [5.5, 0, 1], 'Head back to your bunk', 2);
      await cut(g, async () => { g.music('betrayal', { level: 0.5 }); await shot(g, [0.8, 1.6, -4.6], [0, 1.9, -7], D(g, 2.5), [0.2, 1.9, -6.4], 40, { tall: false }); g.grade({ code: 1 }); await g.fadeOut(0.5); }, { keepCamera: true });
    } },

    { id: 'steak', title: 'Mr. Reagan', film: [3823, 3860], set: 'tr-restaurant', async run(g) {
      const [cy, sm] = dinner(g); g.music('betrayal', { level: 0.4 });
      g.banner('Cypher', 'Elsewhere, inside the Matrix');
      await cut(g, async () => { shot(g, [0.5, 1.0, -0.66], [-0.03, 0.825, -0.44], 4, [0.46, 0.99, -0.64], 19, { tall: false, aperture: 0.5, light: false }); await talk(g, 'deal.1', { cam: false }); }, { keepCamera: true });
      const tbl = () => single(g, cy, [1.9, 1.35, 0.35], 0.85, { world: true, dur: 0, to: [1.9, 1.35, 0.35], eyes: 0.22, x: 0.1, aperture: 0.7 }); tbl();
      const lines3 = ['steak.1', 'steak.2', 'steak.3'];
      for (let i = 0; i < 3; i++) {
        await timing(g, { n: 1, title: ['Cut into the steak', 'Savour the bite', 'Raise your glass'][i], label: 'Indulgence', sweep: 1.5, window: 0.3 });
        cy.anim(i === 2 ? 'drink' : 'eat', { upper: true }); g.sfx(i === 2 ? 'glass_clink' : 'gulp', { vol: 0.5 });
        // He finishes the mouthful before he speaks.
        await cut(g, async () => { dine(g, cy, sm, 'medium'); await W(g, i === 2 ? TUNE.sipSec : TUNE.biteSec); await talk(g, lines3[i], { ...DINE, kind: i === 1 ? 'ecu' : 'close', with: 'smith' }); }, { keepCamera: true });
        tbl();
      }
      await reply(g, [['bliss.1', []]], { ...DINE, kind: 'close' });
    } },

    { id: 'deal', title: 'The deal', film: [3860, 3917], set: 'tr-restaurant', async run(g) {
      const [cy, sm] = dinner(g); cy.pose('sit_talk'); g.music('betrayal', { level: 0.6 });
      // Past Cypher's shoulder, across the room to the harp.
      await cut(g, async () => { await shot(g, [2.6, 1.45, -1.75], [-4.6, 1.2, -1.85], D(g, 2.5), [2.4, 1.44, -1.7], 28, { aperture: 0.5, tall: { keep: [cy, sm], swing: 0.8, pull: 2 } }); await talk(g, 'deal.2', { ...DINE, kind: 'close', with: 'cypher' }); }, { keepCamera: true });
      await reply(g, [['terms.1', ['terms.2']]], { ...DINE, kinds: ['close', 'ots'] });
      await reply(g, [['rich.1', ['terms.3'], 'actor'], ['rich.2', ['terms.3'], 'senator']], { ...DINE, kind: 'close', prompt: 'Name your price', key: 'price' });
      cy.hold('cigarette');
      dine(g, sm, cy, 'close');
      await steady(g, { title: "Hold the Agent's gaze", label: 'Nerve', goal: 'Leverage', sec: 3.5, band: 0.3 });
      await reply(g, [['trade.1', ['trade.2', 'trade.3']]], { ...DINE, kinds: ['ots', 'close', 'ots'] });
      await reply(g, [['trade.4', [0.8, 'trade.5']]], { ...DINE, kinds: ['close', 'ecu'] });
      g.sfx('boom_low'); await g.fadeOut(1);
    } },

    { id: 'breakfast', title: 'Breakfast', film: [3917, 3978], set: 'neb-mess', async run(g) {
      const C = breakfast(g, ['neo', 'tank']);
      const neo = hero(g, 'neo:ship', [3.2, 0, 1.9, -1.9], { walkOnly: true, cam: { dist: 1.9, shoulder: 0.45, height: 1.6 } });
      const tank = C.tank = npc(g, 'tank:ship', [-0.6, 0, -2.3, 0.8]);
      g.prop('bowl').show(false); g.music('ship', { level: 0.4 });
      await explore(g, {
        cy: { at: [1.8, 0, -2.0], label: 'Glance at Cypher', fn: () => { C.cypher.look(neo); g.toast('Cypher does not meet your eye for long.', 3); g.after(1, () => C.cypher.look(null)); } },
        vat: { at: [-2.9, 0, -2.1], label: 'Peer into the protein vat', fn: () => g.toast('Something pale turns slowly under the lid.', 3) },
        seat: { at: [-0.5, 0, 1.9], label: 'Sit down for breakfast', exit: true },
      }, { text: 'Join the crew for breakfast', bot: 1 });
      g.control('none'); seat(neo, A(g, 's1'), 'sit');
      // Tank leans in between the stools and sets the bowl down.
      const bowl = g.prop('bowl'); tank.place([-1.0, 0, 1.15, yawTo([-1.0, 0, 1.15], bowl.pos)]);
      await cut(g, async () => {
        tank.anim('interact'); g.after(0.5, () => { bowl.show(true); g.sfx('glass_clink', { vol: 0.4 }); });
        shot(g, [0.6, 1.5, -0.3], [-0.8, 1.35, 1.0], 4, [0.5, 1.5, -0.25], 40, { linear: true, aperture: 0.5, tall: { keep: [tank, neo], swing: 0.5, pull: 1 } }); await talk(g, 'grub.1', { cam: false, with: 'neo' });
        bowl.show(true);
        seat(tank, A(g, 's0'), 'sit_eat');
        messWide(g, 6); await talk(g, ['grub.2', 'grub.3'], { cam: false });
      }, { keepCamera: true });
      await g.interact(null, 'Taste the gruel');
      neo.anim('eat', { upper: true }); await W(g, 0.8);
      await reply(g, [['taste.1', []], ['taste.2', []]], { ...AT_TABLE, kind: 'close' });
      neo.pose('sit_eat');
      await cut(g, () => talk(g, ['wheat.1', 'wheat.2', 'wheat.3'], { ...AT_TABLE, kinds: ['close', 'medium', 'close'] }), { keepCamera: true });
      // Let the table talk run while the player keeps eating or looks around.
      const c = chatter(g, ['wheat.4', 'wheat.5', 'protein']);
      let bites = 0;
      await act(g, { kind: 'table', max: 180, state: { i: 0, title: '', sub: g => `Look around the table with ${g.input.device === 'touch' ? steerName(g) : moveName(g)}, eat with ${keyName(g)}`, gauges: [] },
        init(s) { neo.show(false); s.who = ['mouse', 'dozer', 'cypher', 'apoc', 'switch', 'trinity', 'tank']; /* left to right from Neo's seat */ g.cam.drive((cm, dt) => { const t = eyeOf(s.manual > 0 ? C[s.who[s.i]] : g.line?.actorRef && g.line.actorRef !== neo ? g.line.actorRef : C[s.who[s.i]]); cm.pos = [-0.5, 1.3, 1.15]; s.l = s.l && dt ? s.l.map((v, k) => v + (t[k] - v) * Math.min(1, dt * 4)) : [...t]; cm.look = s.l; cm.fov = 46; cm.aperture = 0.4; }); hold(g, { pos: () => [-0.5 - (s.l[0] + 0.5) * 0.25, 1.4, 1.25 - (s.l[2] - 1.15) * 0.15], look: () => [s.l[0], s.l[1] - 0.15, s.l[2]], fov: 50 }); },
        end() { neo.show(true); },
        update(s, dt, g, inp) {
          s.manual = (s.manual || 0) - dt; s.cd = (s.cd || 0) - dt;
          s.drag = (s.drag || 0) * Math.exp(-2 * dt) + inp.lookX;
          const turn = Math.abs(inp.mx) > 0.5 ? inp.mx : Math.abs(s.drag) > 0.5 ? s.drag : 0;
          if (turn && s.cd <= 0) { s.drag = 0; s.i = (s.i + Math.sign(turn) + s.who.length) % s.who.length; s.cd = 0.3; s.manual = 4; s.title = C[s.who[s.i]].name; neo.look(C[s.who[s.i]]); }
          if (s.manual <= 0) s.title = '';
          if (hit(inp) && (s.eat || 0) <= 0) { s.eat = 1.2; bites++; neo.anim('eat', { upper: true }); g.score(10, 'eat'); say(s, ['Gritty', 'Somehow warm and cold', 'Filling, at least'][Math.min(2, bites - 1)]); }
          s.eat = (s.eat || 0) - dt;
          if (c.done) return 'done';
        }, bot() {} });
      neo.look(null);
    } },

    { id: 'mouse', title: "Mouse's design", film: [3978, 4011], set: 'neb-mess', async run(g) {
      const C = breakfast(g); C.mouse.pose('sit_talk'); C.neo.pose('sit');
      await cut(g, () => talk(g, ['design.1', 'design.2', 'design.3'], AT_TABLE), { keepCamera: true });
      await reply(g, [['design.4', ['design.5']]], { ...AT_TABLE, kind: 'close' });
      await reply(g, [['praise.1', ['design.6'], 'praise'], ['pass.1', [], 'pass']], { ...AT_TABLE, kind: 'close', key: 'mouse' });
      await cut(g, () => talk(g, ['design.7', 'design.8'], { ...AT_TABLE, kinds: ['medium', 'close'] }), { keepCamera: true });
    } },

    { id: 'order', title: 'Broadcast depth', film: [4011, 4028], set: 'neb-mess', async run(g) {
      const C = breakfast(g); const mor = npc(g, 'morpheus:ship', 'door');
      g.music('resolve', { level: 0.5 });
      await cut(g, async () => {
        g.sfx('door_open'); shot(g, [-1.4, 1.6, 2.6], [3.6, 1.35, 1.7], 5, [-1.1, 1.6, 2.55], 32, { aperture: 0.4, tall: { keep: [mor], pull: 0 } });
        for (const a of Object.values(C)) { a.pose('sit'); a.look(mor); }
        await mor.walk([3.1, 0, 1.75, -1.9], { speed: 0.8 }); await W(g, 0.6);
        single(g, mor, [1.9, 1.55, 0.75], 0.6, { world: true, dur: 5, eyes: 0.16, x: 0.2 }); await talk(g, 'order.1', { cam: false, with: 'dozer' });
        single(g, mor, [1.3, 1.62, 1.6], 0.4, { world: true, dur: 5, x: 0.2 }); await talk(g, 'order.2', { cam: false, with: 'neo' });
        for (const id of ['trinity', 'cypher']) { across(g, C[id], mor, 'close', { dur: 1.2 }); await W(g, 1); }
        for (const a of Object.values(C)) a.look(null);
        mor.walk(A(g, 'door'));
      }, { keepCamera: true });
      await reply(g, [['order.3', ['order.4']]], { ...AT_TABLE, kind: 'close' });
      await g.fadeOut(1.2);
    } },
  ],
};
