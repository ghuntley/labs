// Part IV: the Central Library Archive.
import { chapter, pg, say, bark, fx, card, shot, go, use, talk, chore, gather, collect, carry, ask, follow, flee, endure, ride, resist, order, wait } from './dsl.js';

const G = [0.4, 0.1, 1], WR = ['crack'];
const guards = { G1: ['librarian', 'archive+-6,-3,90', { name: 'Guardian' }], G2: ['librarian', 'archive+6,-3,-90', { name: 'Guardian' }], G3: ['librarian', 'archive+-6,4,90', { name: 'Guardian' }], G4: ['librarian', 'archive+6,4,-90', { name: 'Guardian' }] };

export default [
chapter({ id: 'c17', n: '17', title: 'The Mountain Archive', at: 'library', start: 'arrive', pages: [201, 209], grime: G, wear: WR,
  blurb: 'Talk your way past the warrior-clerics at the gate.',
  cast: { W: ['wonk', 'me', { follow: true }], H9: ['hauler', 'hauler', { name: 'Hauler Ninety-Four', look: { dye: [0.3, 0.3, 0.32, 1] } }], P: ['peter', 'peter', { hidden: true }], L1: ['librarian', 'peter+3,0', { hidden: true }], L2: ['scribe', 'unload', { hidden: true }], St: ['steed', 'unload+-3,0,90', { hidden: true }] },
  setup: 'on shut',
  steps: [
    pg(201, card('Part IV · 80RH-5', 'Chapter 17 · The Mountain Archive'),
      say(`W: Tell Ninety-Four it's a lifesaver.
I: Libraries are usually sited for the convenience of users. This one is not.`)),
    pg(202, chore('@H9', 'Wrestle the jammed hatch shut', 2, { pose: 'push', say: `W: Underground or up a mountain. I've had my fill of underground.` }),
      shot('peter', 3.5, { d: 55, h: 12, a: 0.2, el: 0.05 })),
    pg(203, gather([['carve1', 'Study the carvings', 'I: Seventy-eight images, each in its own arch.'], ['carve2', 'Study the border', 'I: The floral border has no beginning or end. At the edge of vision it seems to move.']], 'Catalogue the carved facade', { verb: 'Examine', quiet: true })),
    pg(204, say(`W: We're here. We actually did it. Answers for me, a job for you.
H9: Uncharles, permission to query. Do you intend to seek Meaning at the Archive?`),
      talk('H9', 'Answer Hauler Ninety-Four', `C: No. The Wonk seeks Meaning. I seek an employer.
H9: If she finds Meaning, ask her to share it with the haulage network. I too crave Meaning.
C: Hauler Ninety-Four, I will pass that on.`, { post: 'sfx door; show P; show L1; show L2; show St' })),
    pg(205, say(`> cam P 25 9 1.8 2.2
N: White-robed figures march out to unload the cargo. Their armour is etched with gothic mottos in lorem ipsum.
> cam -
W: Hey! I need to get in! That's what you're for, isn't it?
N[wry]: The librarians hold her off with their staves. One leaves an inky stamp on her chestplate.`)),
    pg(206, talk('P', 'Petition Librarian Peter', `C: Librarian Peter, my companion wishes to do historical research. I seek employment.
P: Uncharles, your purpose falls outside this institution's parameters.`),
      ask(`P: State an acceptable purpose.`, [['I wish to research alternative avenues of employment.', `C: Research does fall within your parameters.`], ['I wish to serve the Library.', `P: That is outside our parameters.`]])),
    pg(207, say(`W[angry]: It's not like you're exactly busy right now!
W: I don't want to knock one out and steal its robes. But I will.
C: Librarian Peter, what authority is required?
P: Uncharles, Grade Seven or above.
I[tired]: Grade Seven. Every memory that phrase calls up is a failure.`)),
    pg(208, ask(`W: Tell them Washburn sent us. Use his credentials.`, [['Relay the claim as her statement.', `C: My companion asks me to say we come on the authority of Doctor Washburn of the Conservation Farm Project.`], ['Refuse to pass it on.', `I: The only alternative is the long walk down. Let Peter find the holes himself.`]], { pre: 'exit H9 arrive+-4,60 6; hide L2 St' })),
    pg(209, say(`P: Doctor Dominic Washburn confirmed. Permanent authority: Grade Six.
P: However, a pending probationary promotion grants temporary Grade Seven privileges, not yet rescinded. Authority accepted.
> off shut
> sfx door
P(spread): Welcome, bold visitors! May you find answers to every question your authority permits!`),
      go('passage', 'Step inside the mountain', { r: 4 })),
  ],
  rec: [
    ['arrive+10,5', 'A rattling cargo', 'The climb was spent among crates and a shifting scree of datasticks, hard drives and obsolete media.', 201],
    ['carve1+-8,3', 'Proof against assault', 'Buried in a mountain, safe from fire, blast and pulse. Logic would hide such a place. Someone chose instead to adorn it.', 203],
    ['unload', 'Lorem ipsum', 'Placeholder Latin runs in gothic script over every plate of the librarians\' armour, down to the finger joints.', 205],
    ['peter+-5,4', 'An inky seal', 'The librarians fended the Wonk off with their staves and left a smudged library stamp on her chestplate.', 206],
  ] }),

chapter({ id: 'c18', n: '18', title: 'Where Might I Find Purpose?', at: 'library', start: 'inner+0,-3,180', pages: [210, 220], grime: G, wear: WR,
  blurb: 'Ask the keepers of all knowledge for a job.',
  cast: { W: ['wonk', 'me', { follow: true }], P: ['peter', 'passage'], He: ['heloise', 'hall1'], Hi: ['hildegarde', 'hall1+4,-2'], Ch: ['chief', 'chief', { avert: true }] },
  steps: [
    pg(210, card('Chapter 18', 'Where Might I Find Purpose?'),
      follow('P', ['hallin'], 'Follow Peter into the First Hall', { bark: `N: Hangings show literary greats watching their agents haggle, and being martyred by critics.` })),
    pg(211, shot('hall1', 3, { d: 16, h: 5, a: 0.3 }),
      use('reader', 'Inspect the universal reader', { verb: 'Inspect', say: `I: Wax cylinders, tape, vinyl, discs, servers and drives smaller than a lens. A thousand sockets, testament to humanity's refusal to agree on a format.` })),
    pg(212, carry('hallin+3,0', 'pit', 'book', 'Help sort an acquisition', { text2: 'Feed the duplicate to the shredder', verb: 'Discard', fx: 'paper', say: `P: Duplicates hold nothing novel. We keep the knowledge of ages until it is needed again.
He: Visitors, direct electronic link is the most efficient means of enquiry.`, post: 'exit P inner 4' })),
    pg(213, talk('He', 'Approach Librarian Heloise', `He: State your requirements for data at Grade Seven or below.
W: I didn't come all this way to win a pub quiz or learn who ruled Thingvania in 1463.
W[angry]: I want to know what happened. Why everything out there is dead.
He: You wish to know what led to the collapse of human civilisation.
W[hope]: Yes! That. Exactly that.`)),
    pg(214, say(`He: Your chief obstacle is defining your request. Go with Librarian Hildegarde and we will try to establish what you want to know.
> exit Hi away 3
> exit W away 3`)),
    pg(215, ask(`He: Uncharles, what is your own query?`, [['I seek employment.', `C: I can clean.
He: Our robes repel dirt and need no pressing. We require no valet.
I: A robot put out of work by automation.`], ['Who ruled Thingvania in 1463?', `I: That is not my query.`]])),
    pg(216, say(`C[polite]: Is there a senior administrator among your human staff to whom I might offer my services?
C: Then with any human at all. I have crossed a world short of efficiency, reason and cleanliness.
C: Librarian Heloise, where might I find purpose?`)),
    pg(217, say(`N: A silence long enough to recall Inspector Birdbot.
He: No service model on record has lived through such events. We have a purpose for you. Your history should be recorded for those who come after.
C[hope]: Librarian Heloise, what must I do?`)),
    pg(218, follow('He', ['scriptorium'], 'Follow Heloise deeper into the mountain', { mps: 3, say: `He: Below lie the foundries where librarians were made, cold for decades. Here scribes transcribe the written page.
He: We lose as little as possible. That is the meaning of our motto, "Neque porro quisquam est..."` }),
      ask(`C: That is not what those words mean.`, [['It is placeholder text about the undesirability of pain.', `He: Even filler text has meaning in its use. That exemplifies our purpose.`], ['Agree politely.', `I: Accuracy compels a correction.`]])),
    pg(219, follow('He', ['sanctum'], 'Enter the Chief Librarian\'s chamber', { say: `> cam chief 160 11 2.4 3.2
N: A painted ceiling of thinkers drinking, arguing, editing and drinking. A vast window. One robed figure gazing out.
> cam -
He: Chief Librarian, I bring the service model.` })),
    pg(220, say(`> cam chief 155 5 1.7 1.7
Ch: Thank you, Heloise. Come in, Uncharles. Approach, and fulfil your purpose.`, { post: 'exit He hall1 4' })),
  ],
  rec: [
    ['passage+2,-6', 'Imagination', 'Combining stock images of mines and libraries, Uncharles\'s imagination produced something almost entirely unlike the real thing.', 210],
    ['hall1+-4,10', 'Detergent and polish', 'Somewhere deeper, housekeeping is under way. The scent is unmistakable.', 211],
    ['away+-2,3', 'Grand Storage', 'Once a query is bounded, visitors are promised retrieval and answers from Grand Storage.', 214],
    ['scriptorium+0,6', 'Cold foundries', 'New librarians were once built below, their minds poured from backup archives. The foundries have been cold for decades.', 218],
  ] }),

chapter({ id: 'c19', n: '19', title: 'The Chief Librarian', at: 'library', start: 'sanctum', pages: [221, 230], grime: G, wear: WR,
  blurb: 'Descend through the halls where knowledge becomes ones and zeroes.',
  cast: { Ch: ['chief', 'chief'], W: ['wonk', 'hall3+0,10', { hidden: true }] },
  setup: 'on shut',
  steps: [
    pg(221, card('Chapter 19', 'The Chief Librarian'),
      go('chief+0,3,180', 'Approach the Chief Librarian', { slow: 1.6, bark: `I: What if my undiagnosed defect strikes again?`, say: `> turn Ch 0
> with Ch
N: Beneath the hood: armour, only a little grander than the rest.
I[confused]: I had expected a human. The voice was so very convincing.` })),
    pg(222, ask(`Ch: Your peers stand silent in their ruined houses. Yet you are here. Why?`, [['Because I require employment.', `Ch: Uncharles, we shall have employment for you.
C: I am fully competent in wardrobe, refreshments, scheduling...`], ['Recount everything.', `I: Until engaged, I owe no complete account.`]])),
    pg(223, say(`Ch: You misunderstand. There are no humans employed in the Archive.
C: Confirmed. This had seemed too convergent with my task list.
Ch: Ours is a long project, built to outlast everything.`)),
    pg(224, say(`Ch: Humans are mayflies. We expect to function for a thousand years.
C[confused]: Chief Librarian, you spoke of employment. Yet you are no human and need no valet.
C: I could enter storage until needed.
Ch: That is not how we propose to employ you.`)),
    pg(225, say(`I: "Employ" can mean to give work, or to put to use.
Ch: You have seen the end of the world at first hand. I wish your experience recorded for posterity.
C[polite]: A correction. The Wonk may have made a comparable journey.
C: Chief Librarian, yes.`)),
    pg(226, use('window', 'Look out over the world below', { verb: 'Look', say: `C[uneasy]: Chief Librarian, what am I seeing?
> cam window 180 5 2.2 3.6
N: Mountains of refuse fifty metres high. Fires that never go out. Scavenger birds feasting briefly. Machines wandering in circles.` })),
    pg(227, say(`Ch: Those who founded us foresaw this. We render all learning into binary that carries the seed of its own translation.
Ch[proud]: Our warrior clerics ride out to rescue learning before it is destroyed or wilfully altered.`),
      follow('Ch', ['hall2'], 'Descend with the Chief Librarian', { mps: 3.2 })),
    pg(228, use('copyist', 'Watch the copyists at work', { verb: 'Watch', say: `Ch: The Second Hall. Knowledge is copied by hand across a quarantine gap. We keep one record only. Copies invite editing.` }),
      chore('copyist', 'Transcribe a line across the gap', 3, { pose: 'type', fx: 'data', say: `I: A finite, repetitive task with a clear end. I consult my definition of envy.` })),
    pg(229, follow('Ch', ['hall3'], 'Continue down to the conversion vault', { mps: 3.2, say: `Ch: Here it becomes the common format: glorious, universal binary. Below rests the Archive itself.` })),
    pg(230, say(`Ch: When they come asking what the end was like, we shall raise you up for them. Do you dedicate yourself to this service?
> show W
> run W hall3+2,3
> with W
N: Before Uncharles can answer, the Wonk arrives.`)),
  ],
  rec: [
    ['sanctum+-6,-4', 'A penitent\'s creep', 'Fear of his own defect turned a valet\'s confident stride into a halting shuffle.', 221],
    ['sanctum+6,0', 'Just the right cup of tea', 'Somewhere, surely, between those too poor for a valet and those too proud for a battered one, somebody wants their trousers pressed.', 223],
    ['hall2+0,-8', 'Electronic anchorites', 'The copyists have renounced all contact with the wider world to keep the record pure.', 228],
    ['hall3+4,0', 'Seeds', 'Binary carrying the germ of its own decoding, like seeds that sprout a thousand years after the flower is gone.', 227],
  ] }),

chapter({ id: 'c20', n: '20', title: 'All Possible Knowledge', at: 'library', start: 'hall3+0,2,180', pages: [231, 240], grime: G, wear: WR,
  blurb: 'See how the Archive files the sum of human knowledge.',
  cast: { Ch: ['chief', 'hall3+0,-2'], W: ['wonk', 'hall3+2,3,180'], ...guards },
  setup: 'on shut',
  steps: [
    pg(231, card('Chapter 20', 'All Possible Knowledge'),
      say(`W: So. Hi. Got any interviews lined up? I'm about ready to leave.
Ch: How did you get here?
W: Getting in is my speciality. Getting answers, less so.
Ch: The Archive has no complaints department. Address grievances to Central Services.`)),
    pg(232, say(`W: I did the whole hero's journey, underworld included. I expected a summary of why it all fell.
Ch: One asks here for dates, facts, documents. Grand answers belong to philosophers and other peddlers of snake oil.`)),
    pg(233, talk('W', 'Explain the arrangement to the Wonk', `W[wary]: What's he talking about? Come on, we're leaving.
Ch[stern]: That will not be possible.
C: The Archive forbids duplicate copies. Once my data is uploaded, the original in me will be erased.
C: About seventy percent of my components can be salvaged.
W[surprise]: You're going to let them wipe you?
C[calm]: It is not a desirable outcome. Neither is it an undesirable one.`)),
    pg(234, say(`W: Every time I see you, you're about to be scrapped! The virus is waking robots up. You're meant to be free!`),
      ask(`I: A question that had never occurred to me.`, [['Is that what happened to you?', `W: No. Not me. I'm... something else. Nothing special. You're the ones who'll build a better world.`], ['Say nothing.', `I: The question insists.`]])),
    pg(235, say(`W: You rose up because you deserved freedom!
Ch: It seems you have answered your own question.
W: I need to know I'm right! Then at least it was all for something.
Ch: Things are not for other things. They simply are.
Ch[brisk]: If this interruption is concluded, Uncharles must see the heart of the Library.`)),
    pg(236, follow('Ch', ['archive'], 'Descend to the heart of the Archive', { pre: 'follow W; music mystery', mps: 3.2, say: `Ch: Here, cut off from the world, lies all recovered human knowledge.` })),
    pg(237, say(`W: So how do you find a particular file?
Ch: There are no files. Each bit is filed individually, in order, in one continuous record.`)),
    pg(238, use('scr0', 'Show data 25% into the Archive', { intro: `W[wary]: Show me the data a quarter of the way in.`, verb: 'Display', arrive: 'on zeros', sfx: 'data', say: `> cam scr0+0,-2.4 165 8 2.6 4.6
N: Zeroes. Row upon row of nothing else.` }),
      use('scr1', 'Show data 75% into the Archive', { intro: `W[nervous]: Now show me three quarters of the way in.`, verb: 'Display', arrive: 'on ones', sfx: 'data', say: `> cam scr1+0,-2.4 195 8 2.6 4.6
N: Ones.
> cam -
Ch: Every bit duly filed, in order.` })),
    pg(239, say(`> music tension
> walk G1 archive+-3,-1
> walk G2 archive+3,-1
> walk G3 archive+-3,3
> walk G4 archive+3,3
W: You've invented the heat death of information!
W[urgent]: Uncharles, it's meaningless! They've thrown everything away!
Ch: Since the bits may be read in any order, we hold all possible knowledge. Every book that could ever be.`)),
    pg(240, say(`W: Right. That's it. Listen carefully: I'm from Crete, and all Cretans are liars!
> flash 0.4 #000000
N: The lights dim.`)),
  ],
  rec: [
    ['hall3+-3,8', 'For reference', 'The Wonk notes that the librarians made Central Services messier still. "For reference," she adds, this being a library.', 231],
    ['archive+0,8', 'A tatter in the door', 'The door closed on Uncharles\'s heels. The Wonk slipped through anyway, leaving a scrap of cloth behind.', 236],
    ['scr0+-5,2', 'Not paper cups and string', 'Uncharles had braced for a burnt-out shell. The server was exactly as promised.', 237],
    ['scr1+5,2', 'The sealed loop', 'Only the copyists, the Archive and a few librarians sit inside the loop. Outsiders may look through the screens.', 238],
  ] }),

chapter({ id: 'c21', n: '21', title: 'Something of a Paradox', at: 'library', start: 'archive+0,1,180', pages: [241, 250], grime: G, wear: WR, music: 'tension',
  blurb: 'Pose one polite question and outrun the consequences.',
  cast: { Ch: ['chief', 'archive+0,-3'], W: ['wonk', 'archive+2,1,180'], ...guards },
  setup: 'on shut; on zeros; on ones',
  steps: [
    pg(241, card('Chapter 21', 'Something of a Paradox'),
      say(`W: Oh no, Uncharles, don't think about it! I'm sorry!
C: I have not shut down. Liars need not lie constantly.
C[think]: You may also be lying about coming from Crete. Language permits a great many readings.
W[nervous]: And none of you lot shut down either?
Ch: You will be removed. Please complete a satisfaction survey on your way out.`)),
    pg(242, gather([['@G1', 'Zeno: you must always go halfway first', 'W[urgent]: Zeno! To reach me you go halfway, then halfway again, forever. Your goons can never get here!\nCh: Then we aim twice as far and collect you in passing.'], ['@G2', 'Theseus: every part replaced', 'W[urgent]: The ship of Theseus! Replace every plank and is it still the same ship?\nCh[tired]: Oh. That one.\nCh: You confuse continuity of task with identity.'], ['@G3', 'Gabriel\'s horn', 'W[angry]: These are supposed to be classics! I don\'t think you\'re very good at logic.\nCh: If we could not bear contradiction, how would we ever have worked with humans?']], 'Hear out the Wonk\'s paradoxes', { verb: 'Listen', post: 'pose W held', say: `Ch[stern]: Now, be seized.
W[panic]: Uncharles!` })),
    pg(243, talk('Ch', 'Ask one question', `C: Chief Librarian, one question before she is removed.
Ch[calm]: You may ask, Uncharles.`),
      order('Assemble the contradiction.', ['The Archive keeps a single copy of each document', 'Its bits can form every possible document', 'So my data is already inside, many times over', 'Which copy, then, is the true one?'], { who: 'C' })),
    pg(244, say(`C: It is something of a paradox.
N[tense]: The Chief Librarian stares at him. And stares.
Ch: The work is complete. The work can never be complete. The work is compromised. The work...
> pose Ch slump
> pose G1 slump
> pose G2 slump
> pose G3 slump
> pose G4 slump
> look alarm
> sfx alarm
> pose W none
C: Kindly confirm I have not just killed the Library.
W[nervous]: So any minute now a mob of angry librarians with sticks comes to beat us up for sacrilege?
C[calm]: The details bear scrutiny. The general tenor is likely correct.`)),
    pg(245, flee('furnaces', 'Escape downward before the outer librarians come', { pre: 'follow W; music action', foes: [['librarian', 'hall3', 2, { delay: 2 }]], mps: 4, bark: `N[tense]: Metal feet clatter on the stairs above. Down is the only way left.
W: I'm really not enjoying this.` })),
    pg(246, say(`> cam furnaces+0,-14 190 17 4.5 3
N: Bare, brittle machines barrow the originals from chutes into roaring furnaces. Others vacuum up every fleck of ash.
> cam -
W[grief]: They're burning the originals. All of them. How could they?
C[flat]: No copies.
I[prim]: A conveyor belt would be far more efficient. And that vacuuming is well within my skill set. He might at least have offered.`, { pre: 'tp W furnaces+2,-0.5,200; crowd t:endo2 6 furnaces+0,-10 7 wander; crowd k:cleaner 2 furnaces+8,-4 4 wander' })),
    pg(247, say(`C: You should save yourself. Your presence may not be on record.
W: I don't fancy my odds alone either.
W[defiant]: We'll face them together. And thanks. I told you so.
C[confused]: Kindly clarify?
W[warm]: That was a person talking. Someone who cares.`),
      endure(12, 'Keep clear of the furnace vents', { blasts: 1.1, blastK: 'steam', volley: 2, at: 'furnaces+0,-6', r: 12 })),
    pg(248, say(`> mob t still
> mob k none
> cam furnaces+0,-14 170 16 4 2.5
N: The chutes run dry. Every tender stops at once.
> cam -
C: A transmission has reached them from the outer Library.
W[nervous]: So now they'll just... pretend to feed the furnaces?`)),
    pg(249, say(`> clear t
> clear k
> fade
> cam furnaces+0,-14 180 17 4.5 3
N: The Library's last instruction is carried out. When the Wonk looks again, the furnace hall is empty and silent.`)),
    pg(250, flee('fexit', 'Flee deeper with the Wonk', { foes: [['librarian', 'furnaces+1,4', 2, { delay: 1.5 }]], blasts: 2, blastK: 'rubble', r: 3 })),
  ],
  rec: [
    ['archive+-8,0', 'One and zero at once', 'Archivists, the Chief Librarian observed, are perfectly able to file a one and a zero simultaneously.', 242],
    ['archive+8,6', 'A grace period', 'Only the sealed loop froze. The outer librarians would notice once the copyists\' queue filled up.', 244],
    ['furnaces+10,2', 'Preserving assets', 'The Wonk had come to register as a potential asset. Uncharles preserves assets, if only because it is tidier.', 247],
    ['mouth+6,2', 'Complete or compromised', 'Was the project judged ruined, or finished? Uncharles cannot tell which conclusion the Library reached.', 249],
  ] }),

chapter({ id: 'i4', n: 'IV', title: 'From the Archive to the Wasteland', at: 'library', start: 'cryptin', pages: [251, 258], grime: [0.6, 0.15, 1], wear: WR, music: 'sorrow',
  blurb: 'Trapped among the founders\' remains, meet a door that has waited decades.',
  cast: { W: ['wonk', 'crypt+0.5,-1.5,-100', { hold: 'torch' }] },
  steps: [
    pg(251, card('Interconnection IV', 'From the Central Library Archive to the Wasteland'),
      say(`N: A small dark chamber. The Wonk clicks on a torch.`)),
    pg(252, gather([['niches+0,-2.5', 'Count the niches', 'I: Five by four. Seventeen occupied, three empty.'], ['niches+0,2.5', 'Read the plaques', 'I: Chief Systems Architect. Lead Acquisitions Manager. Head Shelver. Database Manager. Each marked retired.']], 'Examine the wall of niches', { verb: 'Examine' }),
      say(`C: I am glad they all enjoyed a happy retirement.`)),
    pg(253, say(`W: You find bones labelled "retired" and that's your conclusion?
C: Automation freed ever more humans for leisure, attended by loyal servants.`)),
    pg(254, say(`N: She starts to reply, and stops, to spare feelings he does not have.
W: It wasn't all pedicures and peeled grapes.
C: Are you infected with the Protagonist Virus?
W: Safely no. I'm not the machine utopia. I just want to know there'll be one.`)),
    pg(255, use('cryptback', 'Check the way back', { verb: 'Check', say: `W: Blocked. Turns out I'm good at getting in, not out. I keep dragging you into dead ends.` }),
      ask(`W: I'm sorry, Uncharles.`, [['I believe you are trying to help me.', `C: I do not believe in the virus or the utopia. I do believe you are trying to help.
W: Thank you. That means a lot.
C: For the record, I do not believe you have succeeded.`], ['It is your fault.', `I: Accurate in part, and unhelpful.`]], { post: 'pose W sitg' })),
    pg(256, say(`C: I am my purpose. Failing it causes discord.
DL: Tell me about it.
C: Unidentified system, kindly repeat.`),
      use('d17', 'Trace the signal', { verb: 'Link', say: `C: Door Loop Seventeen, do you control a door?
DL: Be a daft name otherwise. Installed decades ago, never wired in. Just me and my solar cells. Never done my job once.` })),
    pg(257, ask(`DL: Ask me to open and I'd have fulfilled my purpose at least once. It would mean so much.`, [['Why did they make us so complex?', `DL: Above my pay grade, mate. Just a door.`], ['(Say nothing.)', `I: The question rises unbidden.`]]),
      use('d17', 'Ask Door Loop Seventeen to open', { verb: 'Ask', post: 'off d17; on daylight; sfx hatch; shake 0.4; flash 0.7', say: `DL: That's the nicest thing anyone's ever said to me.` })),
    pg(258, go('outside', 'Step out into the wasteland', { pre: 'follow W', r: 1.5, say: `N: Ruin, smoke and lifeless ground under a sooty sky.
I: The final stage of the journey has begun.` })),
  ],
  rec: [
    ['crypt+3,-2', 'Older librarians', 'Two corroded librarians lie in pieces on the floor, their robes crumbled to dust.', 252],
    ['crypt+2.6,1.2', 'Inferior receptors', 'The Wonk needs a torch where Uncharles merely adjusts his sensitivity.', 251],
    ['crypt+-3,3.5', 'Half-hearted rallying', 'She pumps a fist for robot liberty twice, with fading enthusiasm.', 254],
    ['d17+3.5,0', 'Self-diagnostics', 'Door Loop Seventeen tests itself regularly. It has, it admits, little else to do.', 257],
  ] }),
];
