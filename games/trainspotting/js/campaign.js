// The running order. Owned by the lead.
export const ACTS = [
  { id: 'leith', title: 'Choose Life', chapters: [
    { id: 'chase', title: 'Choose Life', blurb: 'Outrun the store detectives down Princes Street.', kind: 'Chase', load: () => import('./acts/leith/chase.js'), lines: () => import('./acts/leith/lines/chase.js') },
    { id: 'fives', title: 'Five-a-side', blurb: 'Meet the gang on a floodlit pitch.', kind: 'Football', load: () => import('./acts/leith/fives.js'), lines: () => import('./acts/leith/lines/fives.js') },
    { id: 'swanney', title: 'Mother Superior', blurb: 'Everyone has advice. Renton decides to quit.', kind: 'Story', load: () => import('./acts/leith/swanney.js'), lines: () => import('./acts/leith/lines/swanney.js') },
    { id: 'method', title: 'The Sick Boy Method', blurb: 'Prepare for the cure, then dive for what was lost.', kind: 'Dash · Dive', load: () => import('./acts/leith/method.js'), lines: () => import('./acts/leith/lines/method.js') },
    { id: 'park', title: 'Having It', blurb: 'Sick Boy explains his theory of life in the park.', kind: 'Quiz · Aim', load: () => import('./acts/leith/park.js'), lines: () => import('./acts/leith/lines/park.js') },
    { id: 'interview', title: 'Tightrope', blurb: 'Fail a job interview without looking like you tried.', kind: 'Interview', load: () => import('./acts/leith/interview.js'), lines: () => import('./acts/leith/lines/interview.js') },
  ] },
  { id: 'mates', title: 'Mates', chapters: [
    { id: 'begbie', title: 'Picture the Scene', blurb: 'Two versions of one game of pool.', kind: 'Pool · Brawl', load: () => import('./acts/mates/begbie.js'), lines: () => import('./acts/mates/lines/begbie.js') },
    { id: 'volcano', title: 'Volcano', blurb: 'A loud night out and a forgotten birthday.', kind: 'Dance', load: () => import('./acts/mates/volcano.js'), lines: () => import('./acts/mates/lines/volcano.js') },
    { id: 'morning', title: 'The Morning After', blurb: 'A missing tape and a disastrous breakfast.', kind: 'Search · Struggle', load: () => import('./acts/mates/morning.js'), lines: () => import('./acts/mates/lines/morning.js') },
    { id: 'outdoors', title: 'The Great Outdoors', blurb: 'Tommy takes the boys to the Highlands.', kind: 'Trek', load: () => import('./acts/mates/outdoors.js'), lines: () => import('./acts/mates/lines/outdoors.js') },
    { id: 'relapse', title: 'Full-time Business', blurb: 'The slide back down, and what it costs.', kind: 'Stealth', load: () => import('./acts/mates/relapse.js'), lines: () => import('./acts/mates/lines/relapse.js') },
  ] },
  { id: 'fall', title: 'Cold Turkey', chapters: [
    { id: 'caught', title: 'Caught', blurb: 'The chase ends where it began.', kind: 'Chase · Court', load: () => import('./acts/fall/caught.js'), lines: () => import('./acts/fall/lines/caught.js') },
    { id: 'overdose', title: 'Over the Wall', blurb: 'One visit too many to the Mother Superior.', kind: 'Climb · Endure', load: () => import('./acts/fall/overdose.js'), lines: () => import('./acts/fall/lines/overdose.js') },
    { id: 'withdrawal', title: 'Cold Turkey', blurb: 'Locked in a childhood bedroom with every ghost.', kind: 'Endure · Quiz', load: () => import('./acts/fall/withdrawal.js'), lines: () => import('./acts/fall/lines/withdrawal.js') },
    { id: 'lucky', title: 'The Luckiest Guy', blurb: 'A clean result, a full house and a friend left behind.', kind: 'Bingo', load: () => import('./acts/fall/lucky.js'), lines: () => import('./acts/fall/lines/lucky.js') },
  ] },
  { id: 'london', title: 'Boom Town', chapters: [
    { id: 'london', title: 'Boom Town', blurb: 'Renton sells London its own worst flats.', kind: 'Sales', load: () => import('./acts/london/london.js'), lines: () => import('./acts/london/lines/london.js') },
    { id: 'guests', title: 'House Guests', blurb: 'Begbie and Sick Boy come to stay.', kind: 'Errands', load: () => import('./acts/london/guests.js'), lines: () => import('./acts/london/lines/guests.js') },
    { id: 'funeral', title: 'Tommy', blurb: 'Back north for a funeral, and an offer.', kind: 'Story', load: () => import('./acts/london/funeral.js'), lines: () => import('./acts/london/lines/funeral.js') },
    { id: 'deal', title: 'Sixteen Grand', blurb: 'A night bus south and the deal of a lifetime.', kind: 'Haggle', load: () => import('./acts/london/deal.js'), lines: () => import('./acts/london/lines/deal.js') },
    { id: 'getaway', title: 'Going Straight', blurb: 'Take the money and walk away.', kind: 'Stealth', load: () => import('./acts/london/getaway.js'), lines: () => import('./acts/london/lines/getaway.js') },
  ] },
];
export const CHAPTERS = ACTS.flatMap((a, ai) => a.chapters.map(c => ({ ...c, act: a.id, ai })));
CHAPTERS.forEach((c, i) => { c.i = i; });
export const chapterIndex = id => CHAPTERS.findIndex(c => c.id === id || String(c.i + 1) === String(id));
