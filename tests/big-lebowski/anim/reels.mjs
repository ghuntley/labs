// The fixed set of motion strips reviewed in each loop (see reel.mjs).
const RANT = 'furious | jabbing a finger, outraged: This is not some backyard game, pal. There are rules here, and you crossed the line!';
const EASY = 'mellow | rambling, unhurried: Well, you know, I figured we would just roll a few frames and let the whole thing sort itself out.';
const ASK = 'incredulous | baffled: Wait a minute. You are telling me the whole thing was made up from the start?';
const SMUG = 'pompous | lecturing from on high: I have built an empire on discipline, young man, and I will not be lectured in my own house.';
const NERVY = 'anxious | wringing his hands: Oh dear, oh no, I really think we should all calm down and talk this over quietly.';
const WARM = 'amused | chuckling along: Now that is the funniest thing I have heard all week, and I have heard plenty.';

export default [
  { name: 'talk-rant', who: 'walter', say: RANT },
  { name: 'talk-easy', who: 'dude', say: EASY },
  { name: 'talk-ask', who: 'donny', say: ASK },
  { name: 'talk-nervy', who: 'brandt', say: NERVY },
  { name: 'talk-maude', who: 'maude', say: SMUG },
  { name: 'talk-drink', who: 'dude', say: WARM, hold: 'drink' },
  { name: 'hear', who: 'donny', with: 'walter', hear: true, say: RANT },
  { name: 'sit-rant', who: 'walter', pose: 'sit', say: RANT },
  { name: 'sit-easy', who: 'dude', pose: 'sit', say: EASY },
  { name: 'sit-ask', who: 'donny', pose: 'sit', say: ASK },
  { name: 'slouch-talk', who: 'dude', pose: 'sitSlouch', say: WARM },
  { name: 'fwd-talk', who: 'walter', pose: 'sitForward', say: ASK },
  { name: 'stool-talk', who: 'stranger', pose: 'sitStool', say: EASY, table: 1.07 },
  { name: 'chair-talk', who: 'lebowski', pose: 'sitChair', say: SMUG },
  { name: 'car-talk', who: 'walter', pose: 'sitCar', say: RANT },
  { name: 'table-talk', who: 'donny', pose: 'sitTable', say: WARM, table: 0.76 },
  { name: 'sit-idle', who: 'dude', pose: 'sit' },
  { name: 'sit-idle2', who: 'maude', pose: 'sit' },
  { name: 'idle', who: 'walter', pose: 'idle' },
  { name: 'g-shrug', who: 'dude', act: 'shrug' },
  { name: 'g-sitshrug', who: 'dude', pose: 'sit', act: 'shrug' },
  { name: 'g-laugh', who: 'donny', act: 'laughOnce' },
  { name: 'g-nod', who: 'walter', act: 'nod', dist: 2.2, y: 1.4 },
  { name: 'g-fist', who: 'walter', act: 'fist' },
  { name: 'g-point', who: 'walter', act: 'point', with: 'dude' },
  { name: 'g-clap', who: 'donny', act: 'clap' },
];
