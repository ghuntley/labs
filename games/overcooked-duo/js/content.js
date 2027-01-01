// Words. All dialogue is invented for this parody.

export const TITLE = 'Overclocked Kitchen';
export const TAGLINE = 'Two chefs. One kitchen. Ship it hot.';

// poteto writes in lowercase; Elon is Elon.
export const QUIPS = [
  {
    start: ['ok. let\'s cook.', 'going deep on this onion first.', 'poteto-mode: on'],
    serve: ['shipped it.', 'merged.', 'lgtm. delicious.', 'verified in prod.', 'one more PR for the pile.'],
    combo: ['auto-memoized that one.', 'no re-renders. only re-orders.', 'this is a clean diff.'],
    assist: ['pair cooking works.', 'nice teamwork!', 'great handoff.'],
    catch: ['caught it. no exceptions.', 'nice throw!'],
    fire: ['prod is down!', 'incident! where\'s the extinguisher?', 'that\'s a sev 1.'],
    warn: ['something\'s about to burn!', 'check the stove!'],
    doused: ['rolled back.', 'root cause: fire.'],
    fail: ['we missed the deadline.', 'that ticket timed out.'],
    wash: ['/unslop', 'deleting legacy grime.', 'cleaning up tech debt.'],
    bin: ['subtract before you add.', 'reverted.'],
    idle: ['is it sweet potato o\'clock?', 'i could parallelize this.', 'fewer steps, better soup.'],
    bonk: ['unexpected race condition.', 'ow. needs a repro.'],
    fall: ['stack underflow!', 'brb, redeploying.'],
    win: ['prove it works: proven.', 'shipped with confidence.'],
    lose: ['we go again. deeper this time.', 'postmortem later. lunch now.'],
  },
  {
    start: ['Let\'s make lunch multiplanetary!', 'First principles. Start with the onion.', 'Raptor engines? No. Stove. Right.'],
    serve: ['Order delivered to orbit!', 'Nominal!', 'The best wait is no wait.', 'Shipped. Literally.'],
    combo: ['Ludicrous mode!', 'Production hell? Production heaven!', 'Rapid iteration, baby.'],
    assist: ['Docking successful!', 'Great teamwork!', 'Two-stage delivery!'],
    catch: ['Caught it like a booster!', 'Chopsticks! Well, hands.'],
    fire: ['Rapid unscheduled flambé!', 'That\'s a lot of thrust for a pan!', 'Extinguisher! Now!'],
    warn: ['Thermal limits!', 'Check engine two. I mean pot two.'],
    doused: ['Static fire complete.', 'Anomaly resolved.'],
    fail: ['Customer churn. Concerning.', 'We slipped the launch window.'],
    wash: ['Fully reusable plates!', 'Refurbishing flight hardware.'],
    bin: ['The best part is no part.', 'Delete. Delete. Delete.'],
    idle: ['What if the kitchen had a tunnel?', 'Mars in two weeks. Probably.', 'I should check my phone.'],
    bonk: ['That taxi was in beta.', 'Full self driving. Mostly.'],
    fall: ['Unscheduled splashdown!', 'I meant to do that.'],
    win: ['Next stop: Mars!', 'Ad astra. And a snack.'],
    lose: ['Failure is an option here. Again!', 'We learn. We iterate. We reheat.'],
  },
];

export const EMOTES = [
  ['need a plate!', 'on it!', 'thanks!', 'behind you!', 'fire!!', 'let\'s go!'],
  ['Plate me!', 'On it!', 'Thanks!', 'Coming through!', 'Fire!!', 'To Mars!'],
];

export const WHY = [
  '', 'It\'s on fire! Grab the extinguisher.', 'No clean plates. Wash some!', 'Nobody ordered that yet.', 'Put it on a plate first.',
  'Chop it first!', 'Still cooking…', 'Burnt! Tip it in the bin.', 'Dirty plates go in the sink.', 'Those don\'t go together.',
];

export const CAPTIONS = {
  warn: 'Burn alarm beeping', fire: 'Fire roaring', cooked: 'Ding! Food is ready', honk: 'Taxi horn', gateWarn: 'Gate alarm',
  gustWarn: 'Wind rising', fail: 'Order expired', rush: 'Final rush!', returned: 'Plates clatter back', serve: 'Service bell',
};

const A = ['Crispy', 'Saucy', 'Zesty', 'Toasty', 'Spicy', 'Golden', 'Buttery', 'Smoky', 'Fizzy', 'Mighty', 'Cosmic', 'Turbo'];
const B = ['Waffle', 'Noodle', 'Pickle', 'Muffin', 'Taco', 'Bagel', 'Sprout', 'Dumpling', 'Pretzel', 'Mango', 'Biscuit', 'Pepper'];
export function callsign(id = '') {
  let h = 7; for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return `${A[h % 12]} ${B[(h >>> 8) % 12]}`;
}

export const VERDICT = ['Kitchen needs a hotfix', 'It compiles!', 'Tasty release!', 'Michelin-grade merge!'];
