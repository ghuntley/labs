// Casino tables. Outcomes the story needs are always reachable; skill decides how cleanly.
import { P, ease, begin, done, lose, good, bad, actor, keepCam, rr, ring, money, track, windUp, windUpBot } from './kit.js';
import { clamp } from '../core/math.js';

const SUITS = ['♠', '♥', '♦', '♣'], RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
export const card = (r, s = 0) => ({ r, s, v: r === 0 ? 11 : Math.min(10, r + 1) });
export const total = hand => { let t = 0, aces = 0; for (const c of hand) { t += c.v; if (c.r === 0) aces++; } while (t > 21 && aces) { t -= 10; aces--; } return { t, soft: aces > 0 }; };
export const countOf = c => (c.v >= 2 && c.v <= 6 ? 1 : c.v >= 10 ? -1 : 0);
export const isBJ = h => h.length === 2 && total(h).t === 21;

// A simplified basic strategy.
export function advise(hand, up, canDouble = true, canSplit = true) {
  const { t, soft } = total(hand), d = up.v;
  if (canSplit && hand.length === 2 && hand[0].v === hand[1].v && (hand[0].r === 0 || t === 16 || (t < 16 && t !== 10 && t !== 8 && d < 8))) return 'split';
  if (canDouble && hand.length === 2 && !soft && (t === 11 || (t === 10 && d < 10) || (t === 9 && d >= 3 && d <= 6))) return 'double';
  if (soft) return t >= 19 || (t === 18 && d <= 8) ? 'stand' : 'hit';
  if (t >= 17) return 'stand';
  if (t <= 11) return 'hit';
  if (t === 12) return d >= 4 && d <= 6 ? 'stand' : 'hit';
  return d <= 6 ? 'stand' : 'hit';
}

export class Shoe {
  constructor(rand, decks = 4) { this.rand = rand; this.decks = decks; this.fill(); }
  fill() { this.cards = []; for (let d = 0; d < this.decks; d++) for (let s = 0; s < 4; s++) for (let r = 0; r < 13; r++) this.cards.push(card(r, s)); this.cards = this.rand.shuffle(this.cards); this.count = 0; }
  draw(want) {
    if (this.cards.length < 15) this.fill();
    let i = this.cards.length - 1;
    if (want) for (let k = i; k >= Math.max(0, i - 40); k--) if (want(this.cards[k])) { i = k; break; }
    const [c] = this.cards.splice(i, 1); this.count += countOf(c); return c;
  }
}

function drawCard(c, x, y, w, k, hidden, lift = 0) {
  const h = w * 1.4; y -= lift;
  rr(c, x + 2, y + 3, w, h, w * 0.1, 'rgba(0,0,0,.35)');
  if (hidden) { rr(c, x, y, w, h, w * 0.1, '#f4efe6'); rr(c, x + w * 0.08, y + w * 0.08, w * 0.84, h - w * 0.16, w * 0.06, '#9c2b2b'); c.strokeStyle = 'rgba(255,220,180,.5)'; c.lineWidth = 1; c.strokeRect(x + w * 0.18, y + w * 0.18, w * 0.64, h - w * 0.36); return; }
  rr(c, x, y, w, h, w * 0.1, '#fbf8f1', 'rgba(0,0,0,.25)', 1);
  c.fillStyle = k.s === 1 || k.s === 2 ? '#c8281e' : '#1b1b1f'; c.textAlign = 'center'; c.textBaseline = 'middle';
  // card faces are part of the table, drawn as pips and indices
  c.font = `700 ${Math.max(12, Math.round(w * 0.36))}px Georgia, serif`; c.fillText(RANKS[k.r], x + w * 0.3, y + h * 0.2);
  c.font = `${Math.round(w * 0.55)}px "DejaVu Sans", Arial, sans-serif`; c.fillText(SUITS[k.s], x + w * 0.55, y + h * 0.62);
}
function chips(c, x, y, n, r = 12) {
  const cols = ['#c8281e', '#1f6f4a', '#222', '#6b3fa0', '#d9a520'];
  for (let i = 0; i < Math.min(n, 10); i++) { const cx = x + Math.floor(i / 5) * r * 2.2, cy = y - (i % 5) * 4; c.beginPath(); c.ellipse ? c.ellipse(cx, cy, r, r * 0.5, 0, 0, 7) : c.arc(cx, cy, r, 0, 7); c.fillStyle = cols[(i + n) % 5]; c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.setLineDash?.([4, 4]); c.stroke(); c.setLineDash?.([]); }
}
function tableCam(g, spec) {
  if (spec.cam === false) return;
  const at = spec.table !== undefined ? g.where(spec.table) : g.placeDef?.marks?.dealer && g.me && g.me.distTo('dealer') < 8 ? { pos: [g.spot('dealer')[0], 0, g.spot('dealer')[2] + 1.3] } : null;
  if (!at || !g.me) return;
  const p = [at.pos[0], at.pos[1] + 0.95, at.pos[2]], dx = g.me.pos[0] - p[0], dz = g.me.pos[2] - p[2], d = Math.hypot(dx, dz) || 1;
  g.cam.shot({ from: [p[0] + dx / d * 2.4 - dz / d * 1.6, p[1] + 1.7, p[2] + dz / d * 2.4 + dx / d * 1.6], at: [p[0], p[1] + 0.1, p[2]], fov: 50, blend: 0.6, blur: 0.2 });
}

// ---------------------------------------------------------------- blackjack
// { stake = 10000, target = 82400, hands, scripted = true, count = true, heat = true, events: [{ at: 0..1, run }] }
export async function blackjack(g, spec) {
  const stake = spec.stake || 10000, target = spec.target || (spec.stake ? spec.stake * 3 : 82400), scripted = spec.scripted !== false;
  const maxHands = g.quick ? 1 : spec.hands || (scripted ? 8 : P.bjMaxHands), counting = spec.count !== false, useHeat = spec.heat !== false;
  const back = keepCam(g); tableCam(g, spec);
  const shoe = new Shoe(g.rand), dealer = actor(g, spec.dealer || 'dealer');
  const T = { cash: stake, hands: [], dealer: [], hide: true, heat: 0.1, n: 0, msg: '', bet: 0, right: 0, asked: 0, sharp: 0, moves: 0, streak: 0, shown: 0 };
  const evs = [...(spec.events || [])].sort((a, b) => a.at - b.at);
  const prog = () => clamp((T.cash - stake) / Math.max(1, target - stake));
  const pause = s => g.wait(g.quick ? 0.01 : s);
  const end = begin(g, { text: spec.text ?? `Win ${money(target)}` }, '', counting ? 'Low cards raise the count. Bet big when the count is high' : 'Get closer to 21 than the dealer');

  const draw = (c, w, h, s, ui) => {
    const tall = ui.tall, cw = clamp(Math.min(w, h) / (tall ? 7.5 : 11), 34, 62);
    // In wide layouts the table readout sits in the left dock; on tall screens above the choices.
    const bw = tall ? w - 24 : Math.min(ui.zone.x0 - 20, 330), bh = cw * 1.4 * 2 + ui.px * 5.4;
    const dealt = T.dealer.length > 0;
    const b = !dealt ? null : tall ? ui.dock('top', bw, cw * 1.4 + ui.px * 3.2) : ui.dock('left', Math.max(bw, 200), bh);
    if (b) { ui.panel(b, 'rgba(14,58,40,.92)', 14); rr(c, b.x + 3, b.y + 3, b.w - 6, b.h - 6, 11, null, 'rgba(242,193,78,.6)', 1.5); }
    const row = (hand, x, y, label, hide, on) => {
      ui.font(0.85, 700); c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillStyle = on ? ui.ink.gold : ui.ink.dim;
      const v = hide ? (hand[0]?.v ?? '') : hand.length ? total(hand).t : '';
      c.fillText(`${label} ${v}`, x, y + ui.px * 0.6);
      const step = Math.min(cw * 0.55, (b.w / (tall ? 2 : 1) - cw - 24) / Math.max(1, hand.length - 1));
      hand.forEach((k, i) => drawCard(c, x + i * step, y + ui.px * 1.3, cw, k, hide && i === 1));
    };
    const cur = T.hands[T.cur || 0] || T.hands[0];
    if (b && tall) { row(T.dealer, b.x + 12, b.y + 6, 'Dealer', T.hide); if (cur) row(cur.cards, b.x + b.w / 2, b.y + 6, T.hands.length > 1 ? `Hand ${T.cur + 1}` : 'You', false, true); }
    else if (b) { row(T.dealer, b.x + 14, b.y + 8, 'Dealer', T.hide); if (cur) row(cur.cards, b.x + 14, b.y + 14 + cw * 1.4 + ui.px * 1.6, T.hands.length > 1 ? `Hand ${T.cur + 1}` : 'You', false, true); }
    if (tall) {
      const k = shoe.count, m = ui.dock('bottom', w - 24, ui.px * 3.6); ui.panel(m);
      ui.font(0.95, 700); c.textBaseline = 'middle'; c.textAlign = 'left'; c.fillStyle = ui.ink.gold; c.fillText(T.msg || `${money(T.cash)} / ${money(target)}`, m.x + 10, m.y + ui.px, m.w * 0.6);
      c.textAlign = 'right'; c.fillStyle = k >= 3 ? ui.ink.cool : k <= -2 ? ui.ink.hot : ui.ink.text; if (counting) c.fillText(`Count ${k > 0 ? '+' : ''}${k} ${k >= 3 ? '▲' : k <= -2 ? '▼' : '■'}`, m.x + m.w - 10, m.y + ui.px);
      rr(c, m.x + 10, m.y + ui.px * 1.9, m.w - 20, 6, 3, 'rgba(255,255,255,.15)'); rr(c, m.x + 10, m.y + ui.px * 1.9, Math.max(6, (m.w - 20) * prog()), 6, 3, ui.ink.gold);
      if (useHeat) { ui.font(0.85); c.textAlign = 'left'; c.fillStyle = ui.ink.dim; c.fillText(T.heat > 0.7 ? 'Watched!' : 'Heat', m.x + 10, m.y + ui.px * 2.95); rr(c, m.x + 80, m.y + ui.px * 2.95 - 3, Math.max(6, (m.w - 90) * T.heat), 6, 3, ui.ink.hot); }
      return;
    }
    ui.bar('right', money(T.cash), prog(), { text: `of ${money(target)}`, w: 260 });
    if (counting) {
      const k = shoe.count, side = 'right';
      ui.text(side, `Count ${k > 0 ? '+' : ''}${k} ${k >= 3 ? '▲ hot' : k <= -2 ? '▼ cold' : '■ even'}`, { color: k >= 3 ? ui.ink.cool : k <= -2 ? ui.ink.hot : ui.ink.text });
    }
    if (useHeat) ui.bar('right', 'Casino heat', T.heat, { color: ui.ink.hot, text: T.heat > 0.7 ? 'Watched!' : '' });
    if (h > 500) {
      const z = ui.dock('right', 220, 70); chips(c, z.x + 20, z.y + 56, Math.ceil(prog() * 9) + 1);
      if (counting) { // Alan's drifting arithmetic
        c.save(); ui.font(1, 600); c.textAlign = 'center'; c.fillStyle = 'rgb(170,225,255)'; c.shadowColor = '#000'; c.shadowBlur = 4;
        for (let i = 0; i < 6; i++) { const a = s.t * 0.4 + i * 1.7; c.globalAlpha = 0.55 + 0.3 * Math.sin(a * 1.3); c.fillText(['+1', '−1', '∑', `${(i * 7 + T.n) % 10}`, '÷', '×2'][i], z.x + 140 + Math.cos(a) * 60, z.cy + Math.sin(a * 1.7) * 22); }
        c.restore();
      }
    }
    if (T.msg) ui.text('bottom', T.msg, { color: ui.ink.gold, size: 1.15 });
  };
  // Ask inside a minigame so the table stays drawn.
  const ask = (items, auto, title) => g.minigame({
    kind: 'blackjack', stick: false, buttons: [], draw, state: { T },
    setup() { g.offer(items, { title, kind: 'cards' }); },
    step(s, dt, g, inp) { if (inp.pick >= 0 && items[inp.pick] && !items[inp.pick].off && (s.t > 0.2 || g.auto)) return inp.pick; },
    bot(s, inp) { if (s.t > (g.quick ? 0 : 0.5)) inp.pick = auto; },
    end() { g.offer(null); },
  });
  const show = sec => g.minigame({ kind: 'blackjack', stick: false, buttons: [], draw, tap: false, state: { T }, step: s => (s.t >= (g.quick ? 0.01 : sec) ? true : undefined), bot() {} });
  const deal = (hand, want) => { const k = shoe.draw(want); hand.push(k); g.sound('cards_deal', { vol: 0.6 }); return k; };

  // Seed a believable count.
  const warm = () => { shoe.count = clamp(shoe.count + g.rand.int(-1, 3), -4, 8); };
  shoe.count = 2;
  while (T.cash < target && T.n < maxHands) {
    while (evs.length && prog() >= evs[0].at) await evs.shift().run(g, T);
    T.n++; T.msg = ''; T.hands = []; T.dealer = []; T.hide = true; T.cur = 0;
    const left = maxHands - T.n + 1, need = target - T.cash;
    // ---- bet
    const unit = Math.max(100, Math.round(stake / 10 / 100) * 100);
    const base = scripted ? Math.max(unit, Math.ceil(need / Math.max(1, Math.min(left, 4)) / unit) * unit) : Math.max(unit, T.cash * P.bjFreeBet);
    const sizes = [0.5, 1, 2].map(k => Math.min(T.cash, Math.max(unit, Math.round(base * k / unit) * unit)));
    const hot = shoe.count >= 3, cold = shoe.count <= -1, smart = !counting ? 1 : hot ? (T.heat > 0.75 ? 1 : 2) : cold ? 0 : 1;
    const bi = await ask(sizes.map((v, i) => ({ text: `${['Play it small', 'Steady bet', 'Go big'][i]} · ${money(v)}`, tag: counting && (g.easy || T.n <= 2) && i === smart ? 'Count says' : '' })), smart, `Hand ${T.n}${counting ? ` · count ${shoe.count > 0 ? '+' : ''}${shoe.count}` : ''}`);
    T.bet = sizes[bi]; T.asked++; if (bi === smart) T.right++;
    g.sound('chips_clack');
    const watch = scripted ? 1 : P.bjFreeHeat;
    if (useHeat) T.heat = clamp(T.heat + (bi === 2 ? 0.1 * watch : bi === 0 ? -0.1 : 0.01 * watch));
    // ---- deal. In the story the cards lean the player's way when they follow the count.
    // In free play a hot count is a real edge, and nothing is guaranteed.
    const favour = scripted ? g.quick || left <= 2 || g.rand() < (bi === smart ? 0.85 : 0.6) + (g.assist || 0) * 0.1 : g.rand() < P.bjFreeEdge[hot ? 2 : cold ? 0 : 1] + (g.assist || 0) * 0.1 + (g.easy ? 0.15 : 0);
    if (scripted && left <= 2) T.bet = Math.max(T.bet, Math.ceil(need / left));
    const hand = { cards: [], bet: T.bet }; T.hands = [hand];
    deal(hand.cards, favour ? k => k.v >= 9 : null); deal(T.dealer, favour ? k => k.v >= 4 && k.v <= 6 : null);
    deal(hand.cards, favour ? k => k.v >= 9 || (k.v === 11) : null); deal(T.dealer);
    dealer?.play('deal', { loop: false, sec: 0.8 });
    await show(0.5);
    // ---- play
    for (T.cur = 0; T.cur < T.hands.length; T.cur++) {
      const H = T.hands[T.cur];
      while (total(H.cards).t < 21 && !isBJ(T.dealer)) {
        const canD = H.cards.length === 2 && (scripted || T.cash >= H.bet * 2), canS = canD && T.hands.length === 1 && H.cards[0].v === H.cards[1].v;
        const acts = ['hit', 'stand', ...(canD ? ['double'] : []), ...(canS ? ['split'] : [])], tip = advise(H.cards, T.dealer[0], canD, canS);
        const names = { hit: 'Hit', stand: 'Stand', double: 'Double down', split: 'Split' };
        const a = acts[await ask(acts.map(a => ({ text: names[a], tag: a === tip && P.bjCountHint && (g.easy || spec.tips || T.n === 1) ? 'Alan’s hunch' : '' })), Math.max(0, acts.indexOf(tip)), `You have ${total(H.cards).t} · dealer shows ${RANKS[T.dealer[0].r]}`)];
        T.moves++; if (a === tip) T.sharp++;
        const room = 21 - total(H.cards).t, kind = favour ? k => k.v <= room && k.v >= Math.min(room, 21 - total(H.cards).t - 3) || (k.v === 11) : null;
        if (a === 'stand') break;
        if (a === 'hit') { deal(H.cards, kind); await show(0.3); }
        if (a === 'double') { H.bet *= 2; g.sound('chips_clack'); deal(H.cards, kind); await show(0.4); break; }
        if (a === 'split') { const o = { cards: [H.cards.pop()], bet: H.bet }; T.hands.push(o); deal(H.cards, favour ? k => k.v === 10 : null); deal(o.cards, favour ? k => k.v >= 9 : null); g.sound('chips_clack'); await show(0.3); }
      }
    }
    T.cur = 0; T.hide = false; g.sound('card_flip'); await show(0.4);
    const live = T.hands.some(H => total(H.cards).t <= 21) && !(T.hands.length === 1 && isBJ(T.hands[0].cards));
    if (live) while (total(T.dealer).t < 17) { const t = total(T.dealer).t; deal(T.dealer, favour ? k => t + k.v > 21 || (t < 12 && k.v >= 5 && k.v <= 6) || (t >= 12 && t + k.v < 17) : null); await show(0.35); }
    // ---- settle
    const D = total(T.dealer).t; let net = 0;
    for (const H of T.hands) {
      const t = total(H.cards).t, bj = isBJ(H.cards) && T.hands.length === 1;
      net += t > 21 ? -H.bet : bj && !isBJ(T.dealer) ? Math.round(H.bet * 1.5) : isBJ(T.dealer) && !bj ? -H.bet : bj ? 0 : D > 21 || t > D ? H.bet : t < D ? -H.bet : 0;
    }
    let bonus = false; if (scripted && T.n >= maxHands && T.cash + net < target) { bonus = net <= 0; net = target - T.cash; }
    if (scripted && net > 0 && T.cash + net > target) net = target - T.cash;
    T.cash = Math.max(0, T.cash + net);
    T.msg = net > 0 ? `${bonus ? 'Side bet pays! ' : isBJ(T.hands[0].cards) ? 'Blackjack! ' : 'Won '}+${money(net)}` : net < 0 ? `${total(T.hands[0].cards).t > 21 ? 'Bust ' : 'Lost '}−${money(-net)}` : 'Push';
    if (net > 0) { T.streak++; g.sound('chips_win'); if (T.streak > 1 || net >= base * 2) { g.sound('crowd_cheer', { vol: 0.5 }); g.me?.play('fist_pump', { upper: true }); g.emit('feat', { kind: 'cards', n: 1 }); } if (useHeat) T.heat = clamp(T.heat + P.bjHeatPerWin * watch * (bi === 2 ? 1.3 : 0.6) / ease(g, spec)); }
    else if (net < 0) { T.streak = 0; bad(g); T.heat = clamp(T.heat - 0.1); }
    spec.onHand?.(g, T, net);
    await show(1.1);
    if (useHeat && T.heat >= 1) {
      if (!scripted) { end(); back(); return lose(g, spec, 'The pit boss backs you off the table.', { cash: T.cash, hands: T.n, heat: T.heat, caught: true }); }
      if (spec.onHeat) await spec.onHeat(g, T); else g.note('The pit boss is staring. Cool it down.', 2.4);
      T.heat = 0.6; T.cooled = (T.cooled || 0) + 1;
    }
    if (T.cash < unit && !scripted) { end(); back(); return lose(g, spec, 'You went broke at the table.', { cash: T.cash, hands: T.n, heat: T.heat }); }
    if (scripted) T.cash = Math.max(T.cash, unit * 2);
    warm();
  }
  for (const e of evs) await e.run(g, T);
  await pause(0.2); end(); back();
  if (!scripted && T.cash < target && spec.mustWin) return lose(g, spec, 'Not enough to cover it.', { cash: T.cash });
  const skill = (T.right + T.sharp) / Math.max(1, T.asked + T.moves);
  return done(g, clamp(skill - (T.cooled || 0) * 0.1 + 0.1), { cash: T.cash, hands: T.n, heat: T.heat });
}

// ---------------------------------------------------------------- craps
const PIPS = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] };
function die(c, x, y, s, n, a) {
  c.save(); c.translate(x, y); c.rotate(a); rr(c, -s / 2, -s / 2, s, s, s * 0.18, '#c8202a', '#fff', 2);
  for (const [i, j] of PIPS[n]) ring(c, i * s * 0.26, j * s * 0.26, s * 0.09, null, 0, '#fff'); c.restore();
}
const pairFor = (g, n) => { const a = g.rand.int(Math.max(1, n - 6), Math.min(6, n - 1)); return [a, n - a]; };

// { stake = 500, target, rolls, scripted = true }
export async function craps(g, spec) {
  const stake = spec.stake || 500, scripted = spec.scripted !== false, rolls = g.quick ? 1 : spec.rolls || spec.hands || P.crapsRolls;
  const target = spec.target || stake * 4, back = keepCam(g); tableCam(g, spec);
  const end = begin(g, { text: spec.text ?? 'Roll the dice' }, '', g.holdToMash || g.easy ? 'Press {use} in the zone to throw' : 'Hold {use} to shake, release in the zone to throw');
  const S = { won: 0, point: 0, dice: [3, 4], n: 0, msg: 'Place your bets', sweet: 0, streak: 0 };
  const who = actor(g, spec.actor) || g.me;
  while (S.n < rolls) {
    const r = await g.minigame({
      kind: 'craps', stick: false, labels: { use: 'Roll' }, state: { p: 0, dir: 1, on: false, fly: -1, S, half: Math.min(0.3, 0.14 * ease(g, spec)) },
      step(s, dt, g, inp) {
        if (s.fly >= 0) {
          s.fly += dt; if (s.fly < 0.8 && !g.quick) { if (Math.floor(s.fly * 14) !== s.f) { s.f = Math.floor(s.fly * 14); S.dice = [g.rand.int(1, 6), g.rand.int(1, 6)]; } return; }
          S.dice = s.res; return s.fly > 1.0 || g.quick ? s : undefined;
        }
        const was = s.on, go = windUp(s, inp, dt, g.holdToMash || g.easy);
        if (s.on && !was) g.sound('dice_shake');
        if (s.on) { s.p += s.dir * dt * 1.1; if (s.p > 1) { s.p = 1; s.dir = -1; } if (s.p < 0) { s.p = 0; s.dir = 1; } }
        if (!go) return;
        s.sweet = Math.abs(s.p - 0.7) <= s.half; s.fly = 0; g.sound('dice_roll'); who?.play('toss_dice', { upper: !!who.fixed });
        let n = g.rand.int(1, 6) + g.rand.int(1, 6);
        const lucky = g.rand() < (scripted ? (s.sweet ? 0.95 : 0.7) : s.sweet ? 0.6 : 0.4) || g.quick;
        if (lucky) n = S.point ? (S.n >= rolls - 1 || g.rand() < 0.6 ? S.point : g.rand.pick([5, 6, 8, 9].filter(v => v !== S.point))) : g.rand.pick(S.n % 2 && !g.quick ? [6, 8, 5, 9] : [7, 11, 7]);
        else if (scripted && n === 7 && S.point && S.n < 2) n = 5 === S.point ? 9 : 5;
        s.res = pairFor(g, n); S.msg = '';
      },
      bot(s, inp) { if (s.fly >= 0) return; if (g.quick && s.on) { s.p = 0.7; s.latch = true; } windUpBot(s, inp, s.on && Math.abs(s.p - 0.7) < 0.05, g.holdToMash || g.easy); },
      draw(c, w, h, s, ui) {
        if (s.fly < 0) track(c, ui, 'Throw', s.p, 0.7 - s.half, 0.7 + s.half, { w: 360 });
        const side = !ui.tall, b = side ? ui.dock('left', 240, 150) : ui.dock('top', Math.min(360, w * 0.92), 96); ui.panel(b, 'rgba(14,58,40,.92)', 14);
        const k = s.fly >= 0 && s.fly < 0.8 ? 1 - s.fly / 0.8 : 0, dx = side ? b.cx - 29 : b.x + 50, dy = side ? b.y + 44 : b.cy;
        S.dice.forEach((d, i) => die(c, dx + i * 58 - k * 20, dy - Math.abs(Math.sin(s.fly * 12 + i)) * 18 * k, 42, d, k * 9 * (i ? 1 : -1) + (i ? 0.12 : -0.1)));
        const tx = side ? b.cx : b.x + 146, ty = side ? b.y + 100 : b.cy, tw = side ? b.w - 16 : b.w - 156;
        ui.font(1.05, 700); c.textAlign = side ? 'center' : 'left'; c.textBaseline = 'middle'; c.fillStyle = ui.ink.gold; c.fillText(S.msg || 'Rolling…', tx, ty - 12, tw);
        ui.font(0.85); c.fillStyle = ui.ink.dim; c.fillText(`${S.point ? `Point ${S.point}` : 'Come-out'} · roll ${Math.min(rolls, S.n + 1)}/${rolls}`, tx, ty + 14, tw);
        ui.bar('top', `Winnings ${money(S.won)}`, S.won / target, { w: 260 });
      },
    });
    S.n++; if (r.sweet) S.sweet++;
    const n = S.dice[0] + S.dice[1], share = Math.round(target / Math.max(1, rolls * 0.55) / 50) * 50 || 50;
    let res = 0;
    if (!S.point) { if (n === 7 || n === 11) { res = 1; S.msg = `${n}! Winner`; } else if ([2, 3, 12].includes(n)) { res = -1; S.msg = `${n}. Craps`; } else { S.point = n; S.msg = `Point is ${n}`; } }
    else if (n === S.point) { res = 1; S.msg = `${n}! Hit the point`; S.point = 0; } else if (n === 7) { res = -1; S.msg = 'Seven out'; S.point = 0; } else { S.msg = `${n}. Roll again`; if (scripted) { S.won += Math.round(share / 4); } }
    if (res > 0) { S.won += Math.round(share * (r.sweet ? 1.25 : 1) * (S.streak ? 1.2 : 1)); S.streak++; g.sound('chips_win'); g.sound('crowd_cheer', { vol: 0.6 }); who?.play('fist_pump', { upper: true }); good(g, r.sweet); g.effect('confetti', { at: who || undefined, scale: 0.5 }); }
    if (res < 0) { S.won = Math.max(scripted ? 0 : -stake, S.won - Math.round(share / 2)); S.streak = 0; bad(g); g.sound('crowd_gasp', { vol: 0.4 }); }
    if (scripted && S.n === rolls) { S.won = spec.target || Math.max(S.won, share); if (res <= 0) { S.msg = 'The table erupts!'; g.sound('crowd_cheer'); } }
    g.note(`${S.msg}${S.won ? ` · ${money(S.won)}` : ''}`, 1.6);
    if (spec.onRoll) await spec.onRoll(g, S, n);
    await g.wait(g.quick ? 0.01 : 1.1);
    if (!scripted && (S.won >= target || S.won <= -stake)) break;
  }
  end(); back();
  if (!scripted && S.won <= 0) return lose(g, spec, 'The dice went cold.', { winnings: S.won });
  return done(g, 0.5 + 0.5 * S.sweet / Math.max(1, S.n), { winnings: S.won });
}
