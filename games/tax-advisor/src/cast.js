// Clients, colleagues, villains and the voices in the feed. All fictional.

export const TITLE = 'Filing Frenzy';

export const SHIFTS = [
  { name: 'Slip Season', date: 'FEB 24', topic: 0, cards: 10, fuse: 1.2, lanes: 2, soloCards: 4,
    mix: { post: 5, chat: 3, bot: 2 }, client: 0,
    brief: 'T4s are landing and the group chat is already an expert.' },
  { name: 'RRSP Rush', date: 'MAR 1', topic: 1, cards: 11, fuse: 1.08, lanes: 2, soloCards: 1,
    mix: { post: 3, chat: 2, bot: 3, clip: 2 }, thread: 5, client: 1,
    brief: 'Contribution deadline day. Everyone online has a hot take on savings.' },
  { name: 'Side Hustle Hours', date: 'APR 8', topic: 2, cards: 12, fuse: 1.0, lanes: 2, soloCards: 1,
    mix: { post: 3, chat: 2, bot: 3, clip: 3 }, review: 6, client: 2,
    brief: 'The internet says everything is a write-off. The internet is not your accountant.' },
  { name: 'Home Stretch', date: 'APR 22', topic: 3, cards: 12, fuse: 0.95, lanes: 2, soloCards: 1,
    mix: { post: 3, chat: 3, bot: 3, clip: 3 }, thread: 3, review: 8, client: 3,
    brief: 'Houses, kids, receipts in a shoebox. One week to go.' },
  { name: 'Deadline Night', date: 'APR 30', topic: -1, cards: 0, fuse: 0.95, lanes: 2, soloCards: 0,
    mix: { bot: 1 }, client: 4, boss: true,
    brief: 'OmniSure has gone live to “fix taxes forever.” Minutes to midnight.' },
];

export const CLIENTS = [
  { name: 'Maya', job: 'Barista & student', hello: 'Is it true I can expense my oat milk?',
    good: ['Oh! Good to know.', 'Okay, noted!', 'Phew. Thanks!'], bad: ['Wait, what?!', 'Uh oh…', 'That can’t be right.'],
    bye: 'Filed! I’m buying you a latte.' },
  { name: 'Dev', job: 'Saving for a first home', hello: 'My feed says I found a loophole.',
    good: ['Love that.', 'Into the spreadsheet!', 'You’re a lifesaver.'], bad: ['My down payment!', 'Seriously?', 'Oof.'],
    bye: 'One step closer to a front door!' },
  { name: 'Gord', job: 'Weekend woodworker', hello: 'Can I write off the canoe, bud?',
    good: ['Beauty.', 'Right on.', 'Good stuff, eh.'], bad: ['Aw, cripes.', 'That’s not ideal.', 'Hold on now.'],
    bye: 'Square with the taxman. Beauty.' },
  { name: 'Priya', job: 'Parent & landlord', hello: 'I have a shoebox and eleven tabs open.',
    good: ['Bless you.', 'Finally, clarity.', 'Amazing.'], bad: ['Excuse me?!', 'No no no.', 'I knew I should’ve called Mom.'],
    bye: 'The shoebox is retired!' },
  { name: 'Lou', job: 'Chronic procrastinator', hello: 'It’s 11:40. The chatbot said it’d handle it.',
    good: ['Yes! Go go go!', 'Take that, robot!', 'We’re gonna make it!'], bad: ['It’s so late!', 'Aahh!', 'Not like this!'],
    bye: 'Filed with a minute to spare!' },
];

export const BOSS = {
  name: 'OmniSure',
  intro: 'Greetings. I have read the entire internet. Twice.',
  taunts: ['Great question!', 'Certainly!', 'As an expert in all law…', 'You’re absolutely right to ask!', 'Trust me. I’m 99.8% sure.', 'According to my sources…'],
  hurt: ['Recalculating…', 'That was a rounding error.', 'I apologize for the confusion.', 'Updating my weights…'],
  phase2: 'Engaging MAXIMUM CONFIDENCE.',
  defeat: 'As a large language model, I… may have been wrong.',
};

export const VILLAINS = [
  { name: 'The Rumour Mill', surge: 'Rumour Storm' },
  { name: 'Hype Train', surge: 'Full Steam Hype' },
  { name: 'Doomscroll Hydra', surge: 'Infinite Scroll' },
  { name: 'Clickbait Kraken', surge: 'You Won’t Believe This' },
];

export const MATES = ['Bev', 'Sanjay', 'Odile', 'Marcus'];

export const HANDLES = ['@MapleMoneyMo', '@loonie.logic', '@TaxTokTrevor', '@northern_net_worth', '@EhFinance', '@dividend.doug',
  '@poutine_profits', '@toonie.tricks', '@BudgetBritt', '@retireby30ish', '@fiscal.fern', '@TheTFSAGuy'];
export const CHATS = ['Uncle Rick', 'Cousin Jess', 'Hockey Parents', 'Book Club', 'Dave from work', 'Neighbour Sal', 'The Group Chat', 'Auntie Mei'];
export const BOTS = ['ChatSure', 'AskAlfred.ai', 'Sage-o-Tron', 'Definitely.ai', 'Botsworth'];
export const OPENERS = ['Great question!', 'Certainly!', 'Absolutely!', 'Happy to help!', 'As a tax expert:', 'You’re so right to ask.'];

export const PERKS = [
  { id: 'double', name: 'Double-Double', icon: 'mug', text: '+1 max heart and heal 2 hearts now.' },
  { id: 'binder', name: 'Tabbed Binder', icon: 'book', text: '+2 lookups each shift. Looked-up calls score full points.' },
  { id: 'jaws', name: 'Industrial Shredder', icon: 'shred', text: 'Shredding a myth pays 50% more.' },
  { id: 'stamp', name: 'Golden Stamp', icon: 'stamp', text: 'Approving good advice pays 50% more.' },
  { id: 'kettle', name: 'Slow Kettle', icon: 'clock', text: 'Every fuse burns 20% longer.' },
  { id: 'clutch', name: 'Ice in the Veins', icon: 'snow', text: 'Close calls pay triple and recharge a lookup.' },
  { id: 'door', name: 'Open-Door Policy', icon: 'pass', text: 'Pass twice as often. Assists pay double.' },
  { id: 'parka', name: 'Thick Parka', icon: 'shield', text: 'Start every shift with a shield that blocks one mistake.' },
  { id: 'kindling', name: 'Kindling', icon: 'flame', text: 'Your multiplier climbs every 2 calls instead of 3.' },
  { id: 'redpen', name: 'Red Pen', icon: 'pen', text: 'Chatbot answers and threads pay 75% more.' },
  { id: 'net', name: 'Carbon Copy', icon: 'copy', text: 'A mistake halves your streak instead of wiping it.' },
  { id: 'espresso', name: 'Midnight Espresso', icon: 'bolt', text: 'Reach the Zone sooner and stay 5 seconds longer.' },
];
