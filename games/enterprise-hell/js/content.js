// Words, departments, backgrounds and perks. Pure data.

export const TITLE = 'Circle Back';
export const COMPANY = 'Mammoth Global';

export const RANKS = ['Intern', 'Associate', 'Senior', 'Manager', 'Director', 'Chief'];
export const SALARY = [24, 68, 105, 150, 230, 480];

export const DEPTS = [
  {
    id: 'eng', name: 'Engineering', short: 'ENG', floor: 0, color: '#3fb8af', dark: '#1d6f73', icon: 'gear',
    blurb: 'In the basement, between the servers and the furnace. Mostly the furnace.',
    perk: 'Desk work goes 25% faster and cross-checking a doc takes half the time.', perkName: 'Reads the Source',
    titles: ['Code Intern', 'Junior Engineer', 'Senior Engineer', 'Engineering Manager', 'Director of Engineering', 'Chief Technology Officer'],
    silo: 'Prod Replica', room: 'Segfault',
    topics: ['API error rates', 'the deploy calendar', 'server inventory', 'uptime figures', 'the on-call rota', 'license key usage'],
    tasks: ['Rename a button', 'Fix the login bug from 2017', 'Migrate off the migration tool', 'Add dark mode to the invoices', 'Make the dashboard load', 'Retire spreadsheet-prod-FINAL', 'Build an internal chatbot', 'Untangle the billing cron', 'Ship single sign-on (again)', 'Replace the fax gateway'],
    chatter: ['It works on my machine.', 'Who has prod access?', 'That’s a feature now.', 'Is staging down or is that prod?', 'I’ll just add a TODO.'],
  },
  {
    id: 'fin', name: 'Finance', short: 'FIN', floor: 2, color: '#7cc35a', dark: '#3f7a35', icon: 'coin',
    blurb: 'Every number lives in one workbook. Nobody may touch cell C4.',
    perk: 'Spots SaaS vendors with 60% more warning. Access tickets clear twice as fast.', perkName: 'Follows the Money',
    titles: ['Ledger Intern', 'Junior Analyst', 'Senior Analyst', 'Finance Manager', 'Director of FP&A', 'Chief Financial Officer'],
    silo: 'Ledger Vault', room: 'Overhead',
    topics: ['Q3 actuals', 'the headcount budget', 'vendor spend', 'travel expenses', 'the revenue forecast', 'cost centre codes'],
    tasks: ['Reconcile the reconciliation', 'Find $2M in “misc”', 'Build a five-year forecast by noon', 'Explain the yacht to auditors', 'Consolidate 40 spreadsheets', 'Model three scenarios, pick the nice one', 'Close the books (they reopen)', 'Accrue some synergies', 'Re-forecast the re-forecast'],
    chatter: ['Do not touch C4.', 'Is this GAAP? It’s GAAPish.', 'The formula is circular. Like us.', 'Receipts. I need receipts.', 'We’re calling it an investment.'],
  },
  {
    id: 'hr', name: 'People & Culture', short: 'P&C', floor: 3, color: '#f2a541', dark: '#a8621a', icon: 'heart',
    blurb: 'Your family. Families also have performance improvement plans.',
    perk: 'Relationships grow 40% faster. Hears about layoffs a day early.', perkName: 'Culture Carrier',
    titles: ['Culture Intern', 'People Partner', 'Senior People Partner', 'HR Manager', 'Director of People', 'Chief People Officer'],
    silo: 'Personnel Silo', room: 'Empathy',
    topics: ['the engagement survey', 'the real org chart', 'salary bands', 'attrition numbers', 'training completion', 'the leave calendar'],
    tasks: ['Launch mandatory fun', 'Rebrand layoffs as “graduation”', 'Survey why survey replies are low', 'Write a 60-page hybrid policy', 'Find out who manages whom', 'Plan a trust fall with Legal', 'Refresh the corporate values', 'Roll out unlimited (zero) leave', 'Build a mentorship pyramid'],
    chatter: ['My door is always open. It’s locked.', 'Have you tried a webinar?', 'We’re a family here.', 'Let’s put a pin in that feeling.', 'Bring your whole self. Not that part.'],
  },
  {
    id: 'mkt', name: 'Marketing', short: 'MKT', floor: 4, color: '#ef6f9b', dark: '#a33563', icon: 'mega',
    blurb: 'Four rebrands this year. The mammoth is now teal.',
    perk: 'Earns 35% more Visibility from everything.', perkName: 'Personal Brand',
    titles: ['Intern (Exposure)', 'Brand Associate', 'Senior Brand Strategist', 'Marketing Manager', 'Director of Growth', 'Chief Marketing Officer'],
    silo: 'Brand Silo', room: 'Ideate',
    topics: ['campaign metrics', 'the brand guidelines', 'lead attribution', 'customer personas', 'the content calendar', 'social sentiment'],
    tasks: ['Make the logo pop', 'Launch a podcast nobody sought', 'Growth-hack the newsletter', 'Write thought leadership', 'A/B test the A/B test', 'Go viral (budget: $40)', 'Name the new synergy', 'Rebrand the rebrand', 'Put the mammoth on billboards'],
    chatter: ['Can the logo be bigger?', 'Gen Z loves compliance.', 'It’s giving Q3.', 'What’s our why? No, our WHY why.', 'Let’s make it pop. Subtly.'],
  },
  {
    id: 'sales', name: 'Sales', short: 'SALES', floor: 5, color: '#6c8cff', dark: '#3448a8', icon: 'chart',
    blurb: 'A gong is struck for every closed deal and most opened emails.',
    perk: 'Starts each day with a Favor. Pulling rank costs half.', perkName: 'Expense Account',
    titles: ['Sales Intern', 'Account Rep', 'Senior Account Exec', 'Sales Manager', 'Director of Sales', 'Chief Revenue Officer'],
    silo: 'CRM Silo', room: 'Closing Time',
    topics: ['the sales pipeline', 'churned accounts', 'discount approvals', 'territory maps', 'the commission table', 'renewal dates'],
    tasks: ['Un-promise a promised feature', 'Clean the CRM with a toothbrush', 'Prepare the big pitch deck', 'Win back the client we sued', 'Explain the discount to Finance', 'Quarterly pipeline massage', 'Upsell sand to a desert', 'Write a case study from vibes', 'Get legal to approve “unlimited”'],
    chatter: ['Always be closing.', 'I told them it does that. Does it?', 'Circle of trust, baby!', 'That lead was mine in 2019.', 'Steak dinner. For alignment.'],
  },
];
export const DEPT = Object.fromEntries(DEPTS.map((d, i) => [d.id, i]));

export const STARTS = [
  {
    id: 'intern', name: 'The Intern', rank: 0, mult: 1.0, spawn: 'You start in the basement beside the furnace, where they keep the interns.',
    blurb: 'Paid in exposure and lanyards. Five promotions from the top.',
    pros: ['Fastest walker in the building', 'Eager learner: +20% Impact', 'Biggest climb, most promotion points'], cons: ['Starts at the very bottom', 'Nobody knows your name'],
    speed: 1.15, impact: 1.2, cost: 0.95, meet: 0.42, aff: -5,
  },
  {
    id: 'contractor', name: 'The Contractor', rank: 1, mult: 1.1, spawn: 'You start at reception, holding a visitor badge and a grudge.',
    blurb: 'Here for six weeks. That was three years ago.',
    pros: ['Works 35% faster', 'Invited to fewer meetings', 'Score ×1.1'], cons: ['Outsider: silo owners want more trust', 'Less Visibility from meetings'],
    work: 1.35, meet: 0.36, ask: 10, vis: 0.8,
  },
  {
    id: 'boomerang', name: 'The Boomerang', rank: 2, mult: 1.3, spawn: 'You start in the cafeteria, where someone kept your mug.',
    blurb: 'Left for a competitor. Came back. Remembers where things are buried.',
    pros: ['Three old friends', 'Remembers the old org: sees through outdated docs', 'Score ×1.3'], cons: ['An old nemesis guards a silo'],
    friends: 3, nemesis: true, insight: true,
  },
  {
    id: 'founder', name: 'The Acqui-hire', rank: 2, mult: 1.3, spawn: 'You start on your new floor in a hoodie worth more than the floor.',
    blurb: 'Mammoth bought your startup. Then it bought your calendar.',
    pros: ['Sneaks into silos safely', 'Works 20% faster, two Favors banked', 'Score ×1.3'], cons: ['SaaS vendors smell blood', 'Starts with shaky job security'],
    sneak: true, favors: 2, vendor: 1.2, standing: -10, work: 1.2,
  },
  {
    id: 'nepo', name: 'The Nepo Hire', rank: 3, mult: 1.6, spawn: 'You start in the executive suite. Someone peels you a grape.',
    blurb: 'The CEO is your uncle. The CEO would like that kept quiet. Everyone knows.',
    pros: ['Starts as a Manager', 'Executive floor access and a VP backer', 'Score ×1.6'], cons: ['Coworkers start cold', 'A calendar packed with meetings'],
    aff: -15, meet: 0.6, exec: true,
  },
];

export const PERKS = [
  { id: 'shoes', name: 'Loafers of Urgency', desc: 'Walk 20% faster. Power walks cost no energy.', icon: 'bolt' },
  { id: 'delegate', name: 'Delegate Down', desc: 'Your team does a trickle of desk work for you all day.', icon: 'people' },
  { id: 'decline', name: 'Decline Without Comment', desc: 'Declining meetings is free.', icon: 'cal' },
  { id: 'wiki', name: 'Wiki Archaeologist', desc: 'Cross-checking docs is instant, and fixing a page pays triple.', icon: 'doc' },
  { id: 'jargon', name: 'Fluent in Synergy', desc: 'Speaking up in meetings earns 60% more Visibility.', icon: 'mega' },
  { id: 'thermos', name: 'Bottomless Thermos', desc: 'Carry four coffees. Each restores more.', icon: 'cup' },
  { id: 'shadow', name: 'Shadow IT', desc: 'Sneaking into silos is never caught.', icon: 'key' },
  { id: 'hedge', name: 'Portfolio Mindset', desc: 'Carry three projects. Salvage twice as much from cancelled ones.', icon: 'stack' },
  { id: 'champion', name: 'Executive Cheerleader', desc: 'Vendors take twice as long, and you can always out-pitch them.', icon: 'shield' },
  { id: 'lunch', name: 'Power Lunch', desc: 'Chatting and coffee build 50% more rapport.', icon: 'heart' },
  { id: 'focus', name: 'Noise-Cancelling', desc: 'Wider focus zone at your desk. Hallway ambushers ignore you.', icon: 'target' },
  { id: 'fasttrack', name: 'Ticket Whisperer', desc: 'Access tickets clear in a third of the time and are never rejected.', icon: 'ticket' },
  { id: 'skip', name: 'Camera Off', desc: 'Multitask in meetings at full speed without being caught.', icon: 'laptop' },
  { id: 'golden', name: 'Golden Handcuffs', desc: '+30 job security now, and mistakes cost half.', icon: 'coin' },
];

export const FIRST = ['Priya', 'Doug', 'Mei', 'Tobias', 'Aisha', 'Greg', 'Lucía', 'Kenji', 'Brenda', 'Omar', 'Sven', 'Chloe', 'Raj', 'Niamh', 'Marcus', 'Yuki', 'Fatima', 'Dwayne', 'Ingrid', 'Kofi', 'Tanya', 'Hugo', 'Zara', 'Walt', 'Beatriz', 'Arjun', 'Gwen', 'Mateo', 'Siobhan', 'Dev', 'Olga', 'Trevor', 'Amara', 'Felix', 'Joan', 'Ravi', 'Esme', 'Clive', 'Noor', 'Hank', 'Imani', 'Lars', 'Pia', 'Winston', 'Rosa', 'Tariq', 'Deb', 'Jules'];
export const LAST = ['Pemberton', 'Okafor', 'Nguyen', 'Schuster', 'Kowalski', 'Reyes', 'Haddad', 'Lindqvist', 'Brennan', 'Tanaka', 'Moreau', 'Castillo', 'Fitzgerald', 'Banerjee', 'Achebe', 'Novak', 'Grimsby', 'Delgado', 'Whitlock', 'Sato', 'Rossi', 'Mbeki', 'Hargrove', 'Iqbal', 'Dubois', 'Kowal', 'Fairweather', 'Mendoza', 'Byrne', 'Crump'];

export const TRAITS = {
  early: { name: 'Early bird', arrive: -30, leave: 420, lunch: 165 },
  owl: { name: 'Night owl', arrive: 60, leave: 480, lunch: 240 },
  regular: { name: 'Nine-to-fiver', arrive: 0, leave: 470, lunch: 195 },
  grazer: { name: 'Long luncher', arrive: 10, leave: 465, lunch: 180, lunchLen: 75 },
  hermit: { name: 'Heads-down', arrive: 0, leave: 470, lunch: 210, focus: 2 },
  social: { name: 'Coffee regular', arrive: 15, leave: 460, lunch: 200, coffee: 3 },
};

export const MEETINGS = ['Alignment on Alignment', 'Pre-Meeting Sync', 'Sync About the Sync', 'Quick Touchbase', 'Circle Back', 'Stakeholder Calibration', 'Deep Dive (Shallow End)', 'Ideation Huddle', 'Bandwidth Check-in', 'Learnings Retro', 'Post-Mortem Pre-Read', 'North Star Recalibration', 'Paradigm Workshop', 'Bi-Weekly Weekly', 'Tiger Team Standdown', 'Holistic Check-In', 'Cross-Functional Mixer', 'Roadmap Roadmapping', 'Action Item Review', 'Meeting Debrief', 'Low-Hanging Fruit Summit', 'Cadence Cadence'];
export const SURPRISE = ['Got a sec? (60 min)', 'URGENT: Quick Sync', 'Mandatory Optional Fun', 'Fire Drill (Metaphorical)', 'Pick Your Brain', 'Emergency Pivot Huddle'];
export const AGENDA = ['Who owns the agenda?', 'Slide 74 of 212', 'Can everyone see my screen?', 'You’re on mute', 'Let’s take this offline', 'Parking lot review', 'Is this a quick win?', 'We need to boil the ocean', 'Per my last email…', 'Let’s double-click on that', 'Moving the needle', 'Hard stop in 25 minutes'];
export const BUZZ = ['Let’s operationalize our synergies!', 'What if we 10x’d the learnings?', 'I want to lean in and circle back.', 'Think outside the box. Inside the deck.', 'This is a paradigm shift. Probably.', 'Let’s run it up the flagpole!', 'We should be AI-first about lunch.', 'Have we considered blockchain? Again?'];
export const CALLED = ['Sorry, I was on mute.', 'Could you repeat the question?', 'I agree with everything said.', 'My connection is unstable.'];

export const SAAS = [
  ['Synergize.ai', 'AI-powered synergy, as a service'], ['Workbrite', 'One platform. Zero migrations. (Nine migrations.)'], ['Cloudfettle', 'Uber for internal tooling'], ['Nimbloo', 'Your workflow, but rented'], ['Quantiqa', 'Dashboards for your dashboards'], ['Zappio 365', 'Now with 365 invoices'], ['Hyperloft', 'Blockchain-adjacent spreadsheets'], ['Synrgy', 'We removed the “e” and added a fee'], ['Cortexly', 'Agentic agents for agile agents'], ['Slidewind', 'It’s just a spreadsheet inside'], ['Peoplefluss', 'Holistic headcount harmony'], ['Groo VR', 'Meetings, but in a worse dimension'], ['Ledgerlyne', 'Disrupting the concept of totals'],
];
export const VENDORS = ['Chad', 'Bryce', 'Tiffani', 'Skyler', 'Jaxon', 'Blake'];
export const SAAS_WHY = ['The CEO sat next to their founder on a flight.', 'An analyst put them in the top-right of a square.', 'The demo had a really nice gradient.', 'A VP got a free Patagonia vest.', 'It was described as “best of breed”. Nobody asked which breed.', 'Procurement had budget left and 48 hours to spend it.', 'The board asked if we “have an AI story”.'];

export const FIRED_WHY = ['Role eliminated in a “rightsizing”.', 'Asked what the strategy was. Twice.', 'Replaced by a SaaS product that does 40% of the job.', 'Replied-all with candour.', 'Lost a fight with the return-to-office badge reader.', 'Was “transitioned to alumni”.', 'Expensed a single honest lunch.', 'An algorithm found them redundant. The algorithm was also let go.'];
export const QUIT_WHY = ['Left to open a pottery studio.', 'Joined a competitor for a 60% raise and the same meetings.', 'Retired to “spend more time with fewer stakeholders”.', 'Finally read the employee handbook.'];
export const HIRE_WHY = ['Ex-consultant. Owns four frameworks.', 'Hired to replace the person hired to replace Doug.', '“Rockstar ninja guru”, per the listing.', 'Boomeranged back after eleven days.', 'Referred by the CEO’s dentist.', 'Starts today. Laptop arrives in March.'];

export const CHAT = ['How about that reorg, huh?', 'Living the dream. Someone’s dream.', 'Can’t complain. Contractually.', 'Another day in paradise-adjacent.', 'Did you see the all-hands? I aged.', 'I’m just here for the free bananas.', 'My calendar has a calendar now.', 'They moved my desk into a “collaboration zone”.'];
export const CHAT_COLD = ['Do I know you?', 'Is this about the printer?', 'Make it quick.', '…Hi.'];
export const CHAT_WARM = ['My favourite coworker! Don’t tell the others.', 'Saved you a seat at the offsite.', 'If this place burns down, we leave together.', 'You get it. Nobody else gets it.'];
export const COFFEE_LINES = ['Oat flat white? Marry me. Professionally.', 'You are a lifesaver and a witness.', 'Nectar of the middle managers.', 'I’d sign anything for this.'];
export const REFUSE = ['Have you raised a ticket?', 'That data is on a need-to-know basis. You don’t.', 'I’d need written approval. In triplicate. On vellum.', 'Our data is like family. Estranged.', 'Not without a RACI matrix.', 'Who’s your manager? Who’s THEIR manager?'];
export const GRANT = ['For you? Take it. Don’t tell Governance.', 'Fine. But cite me in the footnotes.', 'Here. Guard it with your career.', 'I never gave you this. Enjoy.'];
export const WRONG_SILO = ['We haven’t owned that since the 2019 reorg.', 'That wiki page? Ha. Classic.', 'Not ours. Never was. Well, once, in 2016.', 'Whoever wrote that doc left in a hurry.'];
export const NO_CLUE = ['No idea. Have you tried asking in a channel nobody reads?', 'The one person who knew that got restructured.', 'I thought YOU knew.', 'There’s a doc for that? There’s no doc for that.'];
export const GOSSIP = ['I hear {x} is on the list.', 'Watch out, a vendor is circling {x}.', 'Between us, {x} loves a flat white.', 'Leadership is “exploring options” for {x}.'];
export const AMBUSH = ['Got a sec?', 'Quick question!', 'Can I borrow you?', 'You’re the spreadsheet person!'];
export const FAVORS_FETCH = ['grab the signed form from {d}', 'pick up my deck from {d}', 'collect a dongle from {d}', 'rescue my stapler from {d}'];
export const FAVORS_HELP = ['help me unjam a pivot table', 'look at this formula. Why is it angry?', 'hold this ladder of escalation', 'proofread my passive-aggressive email'];

export const DOC_TITLES = ['How to get {t}', '{t}: Runbook', 'Accessing {t} (NEW)', '{t} – READ ME FIRST', 'Guide to {t} v2 FINAL (2)'];
export const DOC_BODY = ['{t} is owned by {d}. Go to the {s} on {f} and ask nicely.', 'Per the operating model, all requests for {t} go through {d} ({s}, {f}).', 'Step 1: locate {d}. Step 2: request {t} from the {s}. Step 3: profit.', 'The single source of truth for {t} is the {s}, maintained by {d}.'];
export const DOC_FLAGS = ['Comment: “Is this still right?” — 3 years ago', 'Banner: DRAFT – DO NOT DISTRIBUTE', 'Comment: “This moved after the reorg I think”', 'Footer: Best viewed in Internet Explorer', 'Comment: “pls update” “pls update” “pls??”', 'Tagged: deprecated, legacy, do-not-use, final'];
export const DOC_GOOD = ['Badge: Verified by the owner', 'Comment: “Followed this today, works!”', 'Reviewed this quarter'];
export const DOC_MISSING = ['TODO: write this page.', 'This page intentionally left blank. And this one.', 'Content coming soon! (Posted 2018)', 'See attached. [Attachment not found]', '404 — Knowledge not found. The author has left the building.', 'Lorem ipsum dolor sit amet. (Placeholder since launch.)'];

// Company timeline. Each fires on its day and bends the rules.
export const EVENTS = {
  onboard: { name: 'Onboarding Day', short: 'Onboarding', desc: 'A gentle first day. Fewer surprises, kinder colleagues.', icon: 'door' },
  townhall: { name: 'Town Hall', short: 'Town Hall', desc: 'Mandatory all-hands at 14:00 in the lobby. Big Visibility on offer.', icon: 'mega' },
  reorg: { name: 'The Reorg', short: 'Reorg', desc: 'Teams swap ownership of data overnight. Yesterday’s docs may now be wrong.', icon: 'shuffle' },
  expo: { name: 'Vendor Expo', short: 'Vendor Expo', desc: 'SaaS reps swarm the building. Guard your projects.', icon: 'cloud' },
  layoffs: { name: 'Rightsizing Day', short: 'Layoffs', desc: 'Cuts are coming this afternoon. Say your goodbyes and grab their notes.', icon: 'box' },
  hiring: { name: 'Hiring Blitz', short: 'Hiring Blitz', desc: 'A wave of new starters. Befriend them while they’re grateful.', icon: 'people' },
  audit: { name: 'Compliance Audit', short: 'Audit', desc: 'Auditors everywhere. Sneaking is riskier and tickets are slower. Delivered work counts extra.', icon: 'shield' },
  outage: { name: 'Elevator Outage', short: 'Lift Outage', desc: 'The lift is stuck “between mindsets”. Stairs only today.', icon: 'lift' },
  launch: { name: 'Launch Crunch', short: 'Launch', desc: 'Deadlines are tighter and Impact is up 40%.', icon: 'bolt' },
  freeze: { name: 'Budget Freeze', short: 'Freeze', desc: 'No SaaS purchases today. Also no free coffee refills after noon.', icon: 'lock' },
  offsite: { name: 'Leadership Offsite', short: 'Offsite', desc: 'Executives are at a ropes course. Half your meetings are cancelled.', icon: 'sun' },
  review: { name: 'Annual Review', short: 'Review', desc: 'The last day. Every promotion you can claim, claim before 17:00.', icon: 'star' },
};

export const PITCH = [
  ['I moved the needle.', 'Which needle?', 'All of them. Cross-functionally.'],
  ['I delivered measurable impact.', 'Can you quantify that?', 'It’s up and to the right.'],
  ['I’d like to discuss my growth.', 'Have you considered a lateral move?', 'I have considered a vertical one.'],
  ['My contributions speak for themselves.', 'They’d need to book a meeting.', 'This is that meeting.'],
];
export const PROMO_QUIPS = ['More responsibility! The pay rise is in a separate, slower process.', 'Your new title has been added to the org chart, pending legal.', 'Congratulations. You now own the problem.', 'With great power comes great calendar density.', 'Please update your email signature immediately.'];

export const EMOTES = ['Per my last email…', 'Let’s circle back!', 'Synergy!', 'Send help.', 'Nice work!', 'Is this meeting necessary?', 'Coffee?', 'I’m on mute.'];

export const CANDIDATES = [
  { id: 'grinder', name: 'The 10x Grinder', desc: 'Quietly does a slice of your desk work all day.', icon: 'laptop' },
  { id: 'loyal', name: 'The True Believer', desc: 'Starts as a Friend and backs your next promotion.', icon: 'heart' },
  { id: 'networker', name: 'The Networker', desc: 'Knows everyone. Brings 2 Favors on day one.', icon: 'hand2' },
  { id: 'scribe', name: 'The Documentarian', desc: 'Actually reads. Reveals where a handful of datasets live.', icon: 'doc' },
  { id: 'star', name: 'The Thought Leader', desc: 'Has 80,000 followers. +20 Visibility for hiring them.', icon: 'mega' },
];
