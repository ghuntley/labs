// Things muttered by a 46-year-old man coming to terms with topology.
export const LINES = {
  clean: ['Ohhh. There it is.', 'I can see the back of my own head.', 'Everything is connected. Mostly by carpet.', 'Whoa. Colours have elbows.', 'I’m a Möbius strip now, Mum.', 'That one had corners.', 'My third eye needs glasses.', 'Reality’s just a suggestion, mate.'],
  full: ['Right. Dimensions.', 'Okay. Okay okay okay.', 'The universe is breathing. Rude.', 'I get it. I don’t. But I get it.', 'Big if true.', 'So that’s where the remote went.'],
  puff: ['Just a sip.', 'A modest toke.', 'Economical.'],
  cough: ['*HACK* …I’m fine!', '*cough* Wrong pipe. Wrong dimension.', 'That one fought back.', '*wheeze* Smooth. Very smooth.', 'Me lungs! Me beautiful lungs!'],
  sober: ['Sober again. Disgusting.', 'Back to boring old flatland.', 'Hang on, where’d everything go?', 'I appear to be perceiving responsibly.'],
  needRip: ['Can’t find the fourth dimension sober.', 'Need a rip to see the way.', 'Sober brain says that’s a wall.', 'No lift, no shift.'],
  blocked: ['Nothing that way.', 'Solid reality. Gross.', 'Can’t go there from here.', 'That’s load-bearing spacetime.'],
  bonk: ['Ow! Narc!', 'Not the fun police!', 'I pay rates, you know!', 'My snacks! My beautiful snacks!', 'Alright, Kevin, relax.', 'Bonked in a direction I can’t pronounce.'],
  shove: ['Rack off, dimples.', 'Have some of that, stickybeak.', 'Smell ya later.'],
  donut: ['Golden donut! Breakfast of champions.', 'Oh, you glorious torus.', 'A donut is just a coffee cup. Look it up.', 'Secret donut. Don’t tell Bev.'],
  shift: ['Sideways through forever.', 'Wheee. Mathematically.', 'Mind the gap between realities.', 'Legs feel theoretical.', 'Ana? Kata? Whatever.', 'I’m beside myself. Literally.'],
  deep: ['This many dimensions should be illegal.', 'I’ve got a left, a right, and a somehow.', 'Descartes would be spewing.', 'Which way is Tuesday?', 'My mortgage can’t find me here.'],
  idle: ['Is the couch… looking at me?', 'Could really go a pie.', 'Do fish know they’re wet? Do I know I’m 3D?', 'Should water that plant. In some timeline.'],
  contact: ['Cheers for the cloud, mate.', 'Contact high! Community!', 'Sharing is caring. Pass it on.'],
  dawdle: ['Hang on, look at that.', 'Is that cloud a dog?', 'Forgot why I came here.', 'One sec. Vibes.', 'Bev, is this my hand?'],
  hotbox: ['HOTBOX! Everybody breathe in!', 'The whole room’s lifted!'],
};
const lastPick = {};
export function line(kind, r = Math.random) {
  const a = LINES[kind]; if (!a) return '';
  let i = Math.floor(r() * a.length); if (i === lastPick[kind]) i = (i + 1) % a.length;
  lastPick[kind] = i; return a[i];
}
