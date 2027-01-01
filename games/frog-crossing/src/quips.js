// Words that pop out of the action. Shared by play and capture.
import { ordinal, fmt } from './ui.js';
import { BIOMES } from './course.js';

const pick = (list, r = Math.random) => list[Math.floor(r() * list.length)];
export const QUIPS = {
  near: ['Close one!', 'Phew!', 'Whoosh!', 'Cheeky!', 'Missed me!', 'Snip!'],
  close: ['TOO CLOSE!', 'YIKES!', 'Whisker close!', 'Felt that!', 'Not today!'],
  vault: ['Hup!', 'Over!', 'Boing!', 'Cleared!'],
  leapfrog: ['Leapfrog!', 'Pardon me!', 'Hoppity skip!', 'Over you go!'],
  grab: ['Yoink!', 'Zip!', 'Thwip!'],
  perfect: ['Stuck it!', 'Perfect!', 'Bullseye!'],
  bowl: ['BONK!', 'Kaboom!', 'Outta my way!', 'Strike!'],
  driver: ['HONK!', 'BEEP BEEP!', 'Oi, frog!', 'HONNNK!', 'Watch it!'],
  sorry: ['Oof!', 'Rude.', 'Hey, wait up!', 'My head!', 'Show-off!'],
  croak: ['Ribbit!', 'Croak!', 'Hello!', 'Race you!', 'Beep beep!'],
  idle: ['Nice day for it.', 'Is it far?', 'Hop faster!', 'Smell that? Tarmac.', 'Last one there is a tadpole!'],
  ouch: ['Tell my mum…', 'I meant that.', 'Ow.', 'Worth it.', 'Not again!'],
};
export const DEATHS = {
  car: ['Flattened!', 'Road pancake!', 'Splat!'],
  water: ['Glub glub!', 'Sleeping with the fishes', 'Frog overboard!'],
  swept: ['Swept away!', 'Gone with the flow'],
  train: ['Express to nowhere!', 'Trainspotting: failed'],
  heron: ['Heron food!', 'Gertrude got you'],
  quit: ['Hung up the scarf', 'Called it a day'],
};
export function causeText(f) {
  switch (f.cause) {
    case 'car': return `Bumped by ${f.causeName ?? 'traffic'}`;
    case 'water': return 'That was not a lily pad';
    case 'swept': return 'The current carried you off';
    case 'train': return 'The train had right of way';
    case 'heron': return 'Gertrude the heron caught up';
    default: return 'Run ended early';
  }
}
export const BIOME_COLORS = ['#9be86a', '#ffab4a', '#ff7ad0', '#bfe4ff', '#ffd27a'];

// Turns sim events into overlay text. `r` is a random source.
export function narrate(e, me, ov, r = Math.random) {
  const f = e.frog;
  if (!f) return;
  const mine = f === me;
  if (!mine) {
    if (Math.abs(f.y - me.y) > 9) return;
    if (e.type === 'leapfrogged' && e.by === me) ov.say(f, pick(QUIPS.sorry, r));
    else if (e.type === 'die' && !f.remote && r() < 0.6) ov.say(f, pick(QUIPS.ouch, r), 1);
    else if (e.type === 'score' && e.kind === 'leapfrog' && e.rival === me) ov.say(f, 'Leapfrog!', 1);
    return;
  }
  const pts = e.n ? `+${fmt(e.n)}${e.mult > 1 ? ` ×${e.mult}` : ''}` : '';
  switch (e.type) {
    case 'score':
      if (e.kind === 'fly') ov.pop(e.x, 1.1, e.row, `+${e.n}`, '', 'fly', 0.7);
      else if (e.kind === 'gold') ov.pop(e.x, 1.6, e.row, 'Golden dragonfly!', pts, 'gold', 1.6);
      else {
        ov.pop(f.x, 1.5, f.y, pick(QUIPS[e.kind] ?? QUIPS.near, r), pts, e.kind, e.kind === 'close' || e.kind === 'leapfrog' ? 1.3 : 1.05);
        if ((e.kind === 'near' || e.kind === 'close') && e.item?.kind !== 'train' && r() < 0.55) {
          ov.pop(f.x + (e.dir || 1) * 2.6, 1.3, e.lane, pick(QUIPS.driver, r), '', 'bad', 0.8);
        }
      }
      break;
    case 'bonk': ov.pop(f.x, 1.6, f.y, 'Too tall!', 'Bonk', 'bad'); break;
    case 'rescued': ov.pop(f.x, 1.5, f.y, 'Saved it!', '', 'perfect'); break;
    case 'nospring': ov.pop(f.x, 1.3, f.y, 'Legs need a rest', '', 'bad', 0.8); break;
    case 'pop': ov.pop(f.x, 1.5, f.y, 'Pop! Shield gone', '', 'near'); break;
    case 'chainlost': if (f.alive) ov.pop(f.x, 1.3, f.y, `${e.chain} chain lost`, '', 'bad', 0.9); break;
    case 'die': {
      const why = e.cause === 'car' && f.causeName ? `Hit by ${f.causeName}` : { train: 'Hit by a train', water: 'Missed your footing', swept: 'Carried off by the current', heron: 'Too slow for Gertrude' }[e.cause] ?? '';
      const left = e.left > 0 && !f.endless ? ` · ${e.left} ♥ left` : '';
      ov.pop(f.x, 1.6, f.y, { car: 'SPLAT!', train: 'WHOOSH!', water: 'SPLOOSH!', swept: 'Byeee!', heron: 'CHOMP!' }[e.cause], why + left, 'bad', 1.3);
      break;
    }
  }
}
export function gateBanner(e) {
  const b = BIOMES[e.next];
  const bits = [e.place ? `${ordinal(e.place)} through the gate` : 'Gate cleared', `+${fmt(e.n)}`];
  if (e.healed) bits.push('+1 heart');
  return { small: `Stage ${e.stage + 2}`, title: b.name, sub: bits.join(' · '), color: BIOME_COLORS[e.next] };
}
export { pick };
