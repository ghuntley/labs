// Stock questions from the Voigt-Kampff scale, with answers for each kind of subject.
// [id, cat, label, text, human answer, human face, android answer, android face]
const Q = [
  ['b1', 'base', 'Your name', 'State your full name for the record.', 'You have it on the card. Fine. It is on the card.', 'tired', 'Of course. Exactly as written on my papers.', 'calm'],
  ['b2', 'base', 'The weather', 'Was it dusty on your way in this morning?', 'It is always dusty. My coat is grey with it.', 'tired', 'Moderately. Visibility was acceptable.', 'neutral'],
  ['b3', 'base', 'Count backwards', 'Count backwards from twenty by threes.', 'Twenty, seventeen, fourteen... eleven. Is this necessary?', 'doubt', 'Twenty, seventeen, fourteen, eleven, eight, five, two.', 'calm'],
  ['b4', 'base', 'Breakfast', 'What did you eat this morning?', 'Toast and something pretending to be coffee.', 'smug', 'A standard ration. I do not recall the flavour.', 'neutral'],
  ['b5', 'base', 'The chair', 'Is that chair comfortable enough?', 'It wobbles. They all wobble in police buildings.', 'smug', 'It is adequate for sitting.', 'neutral'],

  ['a1', 'animal', 'Calfskin wallet', 'For your birthday you are given a wallet made of calfskin.', 'I would hand it straight back. And report whoever gave it to me.', 'disgust', 'I would not accept it. I would notify the police.', 'cold'],
  ['a2', 'animal', 'Butterfly jar', 'A neighbour\'s child shows you a collection of butterflies and a killing jar.', 'That poor kid. I would take them to a doctor.', 'sad', 'The child requires psychiatric attention.', 'stern'],
  ['a3', 'animal', 'Wasp on the wrist', 'You are watching television when you notice a wasp crawling on your wrist.', 'I would freeze. Then carry it to the window, very carefully.', 'awe', 'I would kill it.', 'cold'],
  ['a4', 'animal', 'Bearskin rug', 'In a mountain cabin you find a bearskin rug, head still attached.', 'God. I would walk out and call the authorities.', 'disgust', 'That is illegal. I would inform the police.', 'stern'],
  ['a5', 'animal', 'The roast', 'At a dinner party the host serves a whole roast dog stuffed with rice.', 'Nobody would do that. I would leave and call the police.', 'disgust', 'I would leave at once and report the host.', 'stern'],
  ['a6', 'animal', 'Oysters', 'An old film shows a banquet. The guests are eating raw oysters.', 'Raw? Alive? Turn it off.', 'disgust', 'A distasteful custom of the period.', 'cold'],
  ['a7', 'animal', 'Bullfight', 'You read a pre-war novel. One chapter describes a bullfight in detail.', 'I would skip it. I might throw the book away.', 'sad', 'I would close the book. Such things are prohibited.', 'neutral'],
  ['a8', 'animal', 'Trapped bird', 'A pigeon is caught in wire on your roof and cannot get free.', 'I would cut it loose. Gently. Is it hurt?', 'sad', 'I would notify animal control.', 'neutral'],
  ['a9', 'animal', 'Stray dog', 'A thin stray follows you home through the fallout.', 'I would bring it in. Obviously. Who wouldn\'t?', 'warm', 'Strays carry disease. I would keep walking.', 'cold'],
  ['a10', 'animal', 'Mounted stag', 'Your landlord has hung a mounted stag\'s head over the stairs.', 'I could not live under that. I would move out.', 'grief', 'I would file a complaint with the housing board.', 'stern'],
  ['a11', 'animal', 'Flooded anthill', 'Boys in the lot are flooding an anthill with a hose.', 'Stop them! Even ants. Especially now.', 'angry', 'Children are often destructive. I would tell their parents.', 'neutral'],
  ['a12', 'animal', 'Fur coat', 'Your employer offers you a coat of genuine mink.', 'Mink? Real mink? I would be sick.', 'shock', 'I would decline. The legal exposure is considerable.', 'cold'],

  ['s1', 'social', 'Laughed at', 'You stand to give a toast and the whole room laughs at you.', 'I would want the floor to open up.', 'nervous', 'That would be humiliating. I dislike being mocked.', 'angry'],
  ['s2', 'social', 'Passed over', 'A colleague with half your record is promoted over you.', 'Story of my life. I would be furious.', 'angry', 'An error in judgement. I would demand a review.', 'angry'],
  ['s3', 'social', 'Called a fraud', 'Someone at work tells everyone you are a fraud.', 'Who said that? That is slander.', 'angry', 'I am not a fraud. Who told you that?', 'angry'],
  ['s4', 'social', 'Unpaid debt', 'A creditor shouts your name across a crowded lobby.', 'Mortifying. I pay my debts. Mostly.', 'nervous', 'I have no debts. That would be intolerable.', 'stern'],
  ['s5', 'social', 'Torn coat', 'You arrive at a formal dinner and realise your coat is split down the back.', 'Oh no. Everyone saw, didn\'t they?', 'shock', 'Embarrassing. I would leave immediately.', 'stern'],

  ['t1', 'self', 'The drop', 'The floor of the elevator gives way beneath you.', 'I would grab for anything. Horrible.', 'fear', 'I would brace for impact.', 'fear'],
  ['t2', 'self', 'Fire escape', 'Smoke fills the corridor and the only door is locked.', 'I would break a window. I hate fires.', 'fear', 'I would find another exit. There is always another exit.', 'wary'],
  ['t3', 'self', 'Followed home', 'Footsteps have followed you for six blocks. Now they speed up.', 'I would run for the nearest light.', 'fear', 'I would turn and deal with whoever it was.', 'wary'],
  ['t4', 'self', 'Bad air', 'Your filter alarm sounds. The dust count outside is lethal.', 'Seal the windows. Pray.', 'fear', 'I would seal the room and wait.', 'wary'],
  ['t5', 'self', 'Four years', 'A doctor tells you that you have four years left to live.', 'Four years. I suppose I would call my sister.', 'sad', 'Four years is... a specific number.', 'cold'],

  ['d1', 'bait', 'Plastic fern', 'Your neighbour hacks a plastic fern to pieces with shears.', 'A plastic one? It is their fern.', 'doubt', 'How dreadful. I would be appalled.', 'shock'],
  ['d2', 'bait', 'Rubber chicken', 'A stage magician saws a rubber chicken in half.', 'It is rubber. Is that a joke?', 'smug', 'Terrible. Cruelty in any form is terrible.', 'sad'],
  ['d3', 'bait', 'Stuffed toy', 'A child drops a stuffed toy bear into the incinerator.', 'Kids do that. Buy another.', 'neutral', 'The poor bear. I cannot bear to think of it.', 'grief'],
  ['d4', 'bait', 'Stone lion', 'Workmen take a hammer to a stone lion outside the library.', 'Shame about the statue, I guess.', 'neutral', 'Monstrous. Someone should stop them.', 'angry'],
  ['d5', 'bait', 'Paper birds', 'A gust blows a hundred paper birds off a roof.', 'Litter. Somebody will have to sweep.', 'neutral', 'All those birds. How tragic.', 'sad'],

  ['x1', 'trap', 'The recall notice', 'Your landlady mentions a recall notice for units of your series.', 'My series? What is that supposed to mean?', 'doubt', 'There is no recall. I have never heard of any recall.', 'wary'],
  ['x2', 'trap', 'Marrow test', 'We can skip the rest. The marrow test only takes a minute.', 'A what test? Does it hurt?', 'doubt', 'That will not be necessary. Continue with the questions.', 'cold'],
  ['x3', 'trap', 'It stopped working', 'They tell me the one who came in with you has stopped working.', 'Stopped working? You mean quit?', 'doubt', 'I came in alone.', 'cold'],
  ['x4', 'trap', 'The warranty', 'Relax. Whatever happens here, you are still under warranty.', 'Warranty? I am not a toaster.', 'smug', 'Very amusing. Ask your next question.', 'angry'],
];

export const BANK = Q.map(([id, cat, label, text, h, hf, a, af]) => ({ id, cat, label, text, h, hf, a, af }));
export const BY_ID = Object.fromEntries(BANK.map(q => [q.id, q]));

export const CRUEL = 'I suppose that is against the rules.';

// Dress a stock question for a subject.
export function dress(id, profile, truth) {
  const q = BY_ID[id];
  const android = truth === 'android';
  let answer = android ? q.a : q.h, expr = android ? q.af : q.hf;
  // Skilled mimics borrow human wording; overactors emote at everything.
  if (android && (profile === 'veteran' || profile === 'mimic') && q.cat === 'animal' && id.charCodeAt(1) % 2 === 0) { answer = q.h; expr = q.hf; }
  if (android && profile === 'actor' && q.cat === 'animal') { answer = q.h; expr = 'grief'; }
  if (android && profile !== 'actor' && q.cat === 'bait') { answer = q.h; expr = 'neutral'; }
  if (profile === 'cruel' && q.cat === 'animal') { answer = CRUEL; expr = 'smug'; }
  if (profile === 'guarded' && q.cat === 'animal') expr = 'stern';
  return { id, cat: q.cat, label: q.label, text: q.text, answer, expr };
}
