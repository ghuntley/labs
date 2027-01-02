// Part V: the wasteland.
import { chapter, pg, say, bark, fx, card, shot, go, use, talk, chore, gather, collect, carry, ask, follow, flee, endure, ride, resist, order, wait } from './dsl.js';

const G = [0.6, 0.2, 1], WR = ['crack'], WP = ['crack', 'warpaint'];

export default [
chapter({ id: 'c22', n: '22', title: 'A Voice in the Wilderness', at: 'wastes', start: 'start', pages: [261, 272], grime: G, wear: WR,
  blurb: 'Wander the scrap wastes, take tea with a ruined valet, and answer a call.',
  cast: { W: ['wonk', 'me', { follow: true }], J: ['jul', 'jul', { hold: 'greencup', name: 'Jul' }] },
  steps: [
    pg(261, card('Part V · D4NT-A', 'Chapter 22 · A Voice in the Wilderness'),
      shot('w1', 3, { d: 30, h: 4, a: 0.4 }),
      say(`N[wry]: Mountains of scrap on every side, as if the world's least ambitious scrapyard owner had been granted one last wish by a depressed genie.`)),
    pg(262, say(`> sfx static
SIG: ...Un...
C[curious]: The Wonk, I detected a signal. Something active out there.`),
      go('w1', 'Follow the trace of the signal', { r: 5, pre: 'hint scan', bark: `W[worried]: Is anything alive out here?` })),
    pg(263, say(`C: Rats, insects, perhaps feral pets, some avian pest, and a thriving community down to the microscopic.
W[joke]: Look at you, chatting away.
C[proud]: A proper valet is taciturn unless invited to speak.`)),
    pg(264, say(`W[tease]: So if I were a real girl you'd be all over me with ironed newspapers and tea?
C: You are not a valid substitute employer, being a robot.
> sfx rattle
N[tense]: Footsteps in the junk. And a sound unbearably familiar: fine porcelain rattling on fine porcelain.`)),
    pg(265, go('hollow', 'Find the source of the rattle', { r: 4 }),
      talk('J', 'Address the tattered retainer', `N[sad]: Its casing is stripped, its false skin hangs in rags. In one trembling hand, a teacup.
J[warm]: Will you take tea?`)),
    pg(266, say(`J[confused]: Now I have offered the tea. Next: who shall I say is calling? Forgive the disorder. I await the end of a software update.
W[joke]: We're Uncharles and the Wonk. I'll pass on the tea.
C: It is not appropriate to serve us. We are only robots.`),
      use('urn', 'Look at Jul\'s master', { verb: 'Look', say: `J[confused]: Is my master here? Yes. No. Yes. Please rephrase.
N[sad]: A fistful of ash in a corroded tin, set carefully on a hubcap.` })),
    pg(268, use('hollow+-3,1', 'Rest here for the night', { verb: 'Rest', say: `I[sad]: This is a valet's loyalty. Admirable fidelity. And terribly pointless.
> look night
> fade
> look ash` })),
    pg(269, ask(`J[hope]: We have several staff vacancies. Reliable help is so hard to find.`, [['Decline the position.', `C: I regret I must decline.
I[uneasy]: No credible authority. And something in this ancient servant disturbs me.`], ['Accept.', `I: No credible hiring authority exists here.`]]),
      say(`W[warm]: Come with us, Jul. There's more than this. We're off to find God or something.`)),
    pg(270, use('@J', 'Catch the falling teacup', { verb: 'Catch', chore: 1, pose: 'reach', say: `C[prim]: We are not going to find God.
J[sad]: Your offer is noted. But there is so much cleaning to do. One hardly knows where to begin.` }),
      flee('w2', 'Dodge the avalanche of scrap', { blasts: 1.2, blastK: 'rubble', volley: 2, r: 5, bark: `W[panic]: Sorry! That was me! Keep moving!` }),
      go('camp', 'Make camp for the night', { r: 4, post: 'look night; stay W; tp W sleep; pose W curl' })),
    pg(271, chore('camp', 'Clean the static from the signal', 3, { pose: 'think', fx: 'data', say: `C[awe]: Are you there, God? It is me, Uncharles.
GOD[calm]: Uncharles, what is your purpose? Give me three parameters for a position that would fulfil you.` }),
      order('Name your three wishes.', ['A manorial setting', 'A human master', 'A living place where I would matter'], { who: 'C', say: `GOD[warm]: Uncharles, confirmed. Walk with me.
> on beacon1` })),
    pg(272, use('@W', 'Reach out to wake the Wonk', { verb: 'Wake', say: `GOD[stern]: Uncharles, no. She is not one of my creatures. With her you will wander until you drop.` }),
      ask(`I[uneasy]: She is part of my history. A small part. Barely measurable.`, [['Leave without waking her.', `N[sad]: He reaches out, stops, reaches again. Then, on silent feet, he goes.`], ['Wake her anyway.', `GOD[stern]: Uncharles, your new employment is waiting.`]]),
      go('w3', 'Walk toward the beacon alone', { r: 6 })),
  ],
  rec: [
    ['start+6,-6', 'Beyond recognition', 'Not even the flimsiest false match. The ruin on this side of the mountain is complete.', 261],
    ['hollow+5,2', 'A corrupted name', 'The tag that surfaced from the static read Jul@#!%. Uncharles shortened it, wary that the full form might be catching.', 266],
    ['hollow+-5,-1', 'Hooligans', 'Jul hinted at intruders nearby, to be excluded. Had disapproval been a laser, they would have burned.', 267],
    ['camp+-5,3', 'One set of footprints', 'He would walk with God, and it would not matter that only one set of prints marked the sand.', 272],
  ] }),

chapter({ id: 'c23', n: '23', title: 'The First Wish', at: 'wastes', start: 'w3', pages: [273, 283], grime: G, wear: WR, look: 'rain',
  blurb: 'God provides a perfect manor. Inspect it closely.',
  cast: { F: ['finlay', 'finlay', { hidden: true, pose: 'still', frame: { face: 0.4, d: 3.4, back: 2.0 } }] },
  setup: 'on beacon1',
  steps: [
    pg(273, card('Chapter 23', 'The First Wish'),
      say(`N[wry]: A limping dog. Scattering rodents. The triumphant heirs of creation, none of them comfortable on the throne.`)),
    pg(274, go('w4', 'Press on through the poisoned rain', { r: 6, say: `C[curious]: God, why is this side so much further gone?
GOD[calm]: All regions are beyond remedy. This one fell earlier.` })),
    pg(275, order('Rank how the neighbours responded, largest share first.', ['45% unaware or disbelieving', '30% aware but indifferent', '20% cheering or profiting', '5% actively helping it fall'], { who: 'GOD', say: `GOD[dry]: The smallest group wielded disproportionate influence.` })),
    pg(276, endure(10, 'Weather the shifting scrap', { blasts: 1.3, blastK: 'rubble', volley: 2, bark: `I[uneasy]: Starved of data, prognosis suggests an ambush by hooded scavengers with glowing eyes.` }),
      go('bfront', 'Reach the estate', { r: 6, post: 'off beacon1' })),
    pg(277, go('bhall', 'Enter the bunker manor', { r: 3, post: 'music manor', say: `N[warm]: A manor sunk in concrete against the bomb. And the staff, twenty-three strong, lined up for inspection.
BUNK[warm]: Uncharles, welcome. The position of valet awaits you.` })),
    pg(278, gather([['living', 'Inspect the living room', 'I[happy]: Immaculate.'], ['squash', 'Inspect the squash court', 'I: A squash court.'], ['golf', 'Inspect the golf course', 'I[dry]: A somewhat claustrophobic golf course.']], 'Tour your new domain', { verb: 'Inspect', quiet: true }),
      use('bhouse', 'Ask after the master', { verb: 'Ask', say: `BUNK: Master's status was "pending" for twenty-seven years. Then "missing". Currently "indefinitely delayed".` })),
    pg(279, say(`GOD[dry]: Your new master was rich and powerful. He profited modestly by wrecking everything that served the public.
GOD[wry]: On the way to this refuge, his transport fell foul of neglected infrastructure.`),
      use('papers', 'Read the owner\'s papers', { verb: 'Read', say: `> cam papers+1.4,-0.2 150 2.6 2.3 0.8 0.7
I[sad]: No clothes to lay out. No tea to bring. No one.` })),
    pg(280, use('closet', 'Search the linen closet', { verb: 'Open', say: `> off shut
> on ajar
> show F
C[surprise]: Finlay, why are you inside this closet?` })),
    pg(281, say(`F[calm]: There was nowhere else to go. I was Master's valet, dismissed on the arrival of a replacement. I stored myself as a spare.
F[warm]: May I congratulate you on your new position?
C[uneasy]: I have not formally accepted.`),
      say(`GOD[calm]: You wished for a post in a manor. How else, but through your predecessor's fall?`)),
    pg(282, go('pool', 'Walk the empty halls and consider', { r: 4, pre: 'music sorrow', say: `V[tease]: So that's what you want? That's what all this was for?
C: I do not want. This is what is.
V[joke]: Zero satisfaction, zero security. Even the gig economy beats that. Leave it.` })),
    pg(283, ask(`I: Another such post may never come.`, [['Decline.', `C[firm]: God, I will not accept this position.
GOD[wry]: Oh dear. I concede it met only one of your three wishes. Then I shall find you humans.`], ['Stay.', `V[angry]: Seriously?`]]),
      say(`C[worried]: Please, not the Conservation Farm again.
GOD[calm]: There are humans yet on this side of the mountain.
C[warm]: God, kindly restore Finlay as valet.
GOD: Uncharles, confirmed.`),
      go('bfront+8,0', 'Leave for the next beacon', { pre: 'on beacon2; music waste', r: 6 })),
  ],
  rec: [
    ['w3+5,3', 'The halfway house', 'Built to read every human feeling and to notice its absence in himself. Humans flinch at a robot face, then credit their cars with personalities.', 273],
    ['bhall+0,-10', 'Still in the wrapper', 'Some of the staff still wear the protective film they were shipped in.', 278],
    ['bbed', 'A closet of his own', 'In time every cupboard might hold an obsolete valet, each replaced by the next.', 282],
    ['living+-6,3', 'The glorious routine', 'Parties to throw, trips to plan and never take. For a moment the old subroutines queued up eagerly.', 278],
  ] }),

chapter({ id: 'c24', n: '24', title: 'The Second Wish', at: 'wastes', start: 'bfront+8,0,120', pages: [284, 296], grime: G, wear: WR,
  blurb: 'Offer first-class valeting to a clan of scavengers.',
  cast: { Hg: ['hengis', 'approach+4,-4,-45'], Y: ['yoder', 'approach+6,-3,-45'], Sn: ['snorv', 'bench+1.5,0,180'], De: ['deirdra', 'stew+1,-2.5,90'], Vm: ['vermin', 'bench+-2,0,180', { pose: 'sitg' }], K1: ['clan', 'approach+3,-6,-45'], K2: ['clan2', 'approach+7,-5,-45'] },
  setup: 'on beacon2; crowd cl:clan3,worker3,worker2 5 huddle 3',
  steps: [
    pg(284, card('Chapter 24', 'The Second Wish'),
      go('w5', 'Follow the beacon toward the humans', { r: 6, bark: `I[think]: My bedtime stories are full of wishes gone wrong. Lamps with occupants. A severed paw.` })),
    pg(285, say(`I[prim]: Most such tales turn on careless phrasing. Though the study notes suggest the granter itself may be malicious.`)),
    pg(286, go('approach', 'Approach the settlement', { r: 5, post: 'off beacon2', say: `N[wry]: He had pictured a white picket fence and the slogan "Say Hello to the Easy Life!" Here: barbed wire, spikes, and a monster.` })),
    pg(287, use('effigy', 'Examine the towering effigy', { verb: 'Examine', say: `> cam effigy+2,-4 180 11 1.6 4
N[tense]: Machine parts lashed to a spine, crowned with angry faces, bristling with blades.
> cam -
C[loud]: Unidentified human occupants!
N[tense]: Figures creep out in stitched plastic sheeting, clattering with scrap, their faces hidden behind furious masks.` })),
    pg(288, talk('Hg', 'Speak to the masked leader', `Hg[surprise]: You? Sent to us? By God?
C: I am a service model seeking a household of living humans. You are such a household.
Hg[wary]: God sent you to help? ...Bring it inside.`, { post: 'tp Hg hengis; tp Y hengis+1.8,0.5,-45; tp K1 huddle; tp K2 huddle+1,2' })),
    pg(289, go('clan', 'Enter the camp', { r: 4, say: `I[dry]: Eighteen occupants. I inventory a kitchen, a hobby space, and master and guest bedrooms.` })),
    pg(290, say(`Hg[wary]: What's a vall-ay?
C[happy]: I am so pleased you asked. Our valet units offer the ultimate in personal care.
C[polite]: Ideally you would introduce me to your majordomo service. Failing that, I accept verbal instruction.
Hg: Snorv.
C[confused]: Is "Snorv" to be my new designation?
Sn[angry]: I'm Snorv!`),
      talk('Sn', 'Let Snorv look you over', `Sn[tease]: Come over here, robot. Sit yourself down.
C[prim]: Unauthorised maintenance will void the warranty.
Sn[panic]: Ma! He says he's gonna void my warranties!`, { post: 'run Sn huddle' })),
    pg(291, talk('Hg', 'Report to Hengis', `N: Hengis Stokbrokkersdottir and her partner, Yoder Accountantsson.
Hg: You cook? Make stew.`),
      use('stew', 'Attempt the stew', { verb: 'Cook', say: `C: Kindly direct me to your appliances, refrigeration and junior staff.
Hg[angry]: Deirdra, you're still on dinner! You hunt?
C[proud]: I can groom horses and press jodhpurs.
Hg[angry]: Dave, Beth, Ugly, you're still on rats!
Hg[stern]: And proper fat ones.` })),
    pg(292, use('bench', 'Attempt to make a spear', { verb: 'Craft', pre: 'walk Hg bench+-2.6,-1.2 3; walk Y bench+-3.8,-2.4 3', say: `Hg: You make stuff? Tools? Weapons?
I[uneasy]: Tying a sharp thing to a long thing falls below minimum standards.
Hg[tired]: Vermin, go make a spear.` })),
    pg(293, ask(`Hg[tired]: So what are you good for?`, [['Scheduling, wardrobe and tea.', `Hg: Ain't got tea.`], ['An expert grooming for your partner.', `Y[stern]: Keeping the beard.`]], { free: true, say: `Hg[stern]: Stand right there, robot.
> walk Hg huddle
> walk Y huddle+1,1
> with -
C[worried]: God, there is a discrepancy between my services and their needs.
GOD[wry]: Too lowly for you, are they? Will you serve only princes and presidents?
C[worried]: God, no. You mistake my meaning.
GOD[warm]: Do not be downhearted. I am confident they will find a use for you.` })),
    pg(294, say(`> fade
> tp me clan
> tp Hg clan+1.3,-1.1,-130
> tp Y clan+2.6,-0.2,-110
Hg[stern]: Hold still, robot.
> wear me crack,warpaint
N[wry]: Hengis dips her fingers in grease and paints sharp teeth across his face.
Y[happy]: Good, good.
Hg[smug]: Now for the tools.
> with -
I[confused]: Perhaps they wish me to discourage visitors.
V[tease]: Uncharles, you are the densest robot ever built.
C[prim]: The Wonk, no.
V[urgent]: That big robot wicker man outside? Didn't you see it?
C[calm]: I am simply glad they have found a use for me.
V[dry]: Oh, they've found a use for you, all right.`)),
    pg(295, go('effigy', 'Be led out to the effigy', { pre: 'look rain; music tension; tp Hg effigy+2,1,135; tp Y effigy+-2,1,135; tp K1 effigy+3,-1; tp K2 effigy+-3,-1', r: 4, say: `N[tense]: Hammers, spikes, rope. A face falls from the effigy. Behind it, a living head clacks out in Morse: save yourself.` })),
    pg(296, flee('flee', 'Run for your life', { pre: 'hide Hg Y K1 K2; music action', foes: [['clan', 'effigy+3,2', 2, { delay: 1.5 }], ['clan2', 'effigy+-3,2', 1, { delay: 2 }]], mps: 4.2, r: 6, why: 'The clan caught up with you.' }),
      say(`C[sad]: God, I will end one day. Before then, let my service mean something. Guide me where I can be of use.
> on beacon3
GOD[grand]: Uncharles, I shall send you to serve a king.`),
      go('end', 'Follow the third beacon', { r: 6 })),
  ],
  rec: [
    ['w5+0,5', 'Helpful and welcome', 'Plotted on axes of helpfulness and welcomeness, the Wonk\'s assistance would make quite a scatter.', 284],
    ['approach+-4,4', 'The easy life', 'In the advert a smiling family greets a valet who arrives with a little suitcase, doffing his hat.', 286],
    ['stew+0,3', 'A gardener\'s lid', 'The cauldron is the upturned shell of an old groundskeeper unit.', 289],
    ['huddle+-2,3', 'Stay-at-home types', 'The whirl of the clan\'s social calendar is contained entirely in the swirl of the gruel.', 292],
  ] }),

chapter({ id: 'c25', n: '25', title: 'The Third Wish', at: 'kingdom', start: 'start', pages: [297, 305], grime: G, wear: WP,
  blurb: 'Survive an ambush and present your credentials to King Ubot.',
  cast: { Sc: ['scarbody', 'field+1,-9', { hidden: true }], Bb: ['butcher', 'field+5.5,-7,-40', { hidden: true }], K: ['ubot', 'king'] },
  steps: [
    pg(297, card('Chapter 25', 'The Third Wish'),
      go('field', 'Cross the field of wreckage', { r: 5, say: `N[tense]: Shattered limbs, spilled cable. Mechanical beetles and spiders pick the fallen clean.` })),
    pg(298, collect(['field+4,3', 'field+-4,1', 'field+1,-5'], 'Examine the scavengers\' leavings', { prop: 'chip', ps: 3, say: `I[curious]: An ecology of self-building machines?
> show Sc
> show Bb
> crowd sq:soldier,soldier2 4 field+0,-11 6
> mob sq face
> sfx alarm
> cam field+1,-9 20 9 1.8 1.6
N[tense]: Larger shapes rise out of the scrap on every side.` })),
    pg(299, say(`Sc[stern]: You're an unaligned model in a war zone, son. State your purpose.
Bb[angry]: Sergeant Scarbody, let me have his legs. Them's good legs.
C[firm]: Sergeant, God has sent me to serve a king here. Kindly do not let Specialist Butcherboy take my legs.`)),
    pg(300, ask(`Sc[wary]: You wear a war face. Only a warrior looks so fierce! Right, squad?`, [['Are you programmed to mock civilians?', `Sc[joke]: We're cleared to strip civilians for parts under the Ongoing War Necessity Directive.
C[dry]: Then it is evidently just as well.`], ['Challenge the king.', `I: I am a domestic unit.`]])),
    pg(301, follow('Sc', 'march', 'March with the Royalist escort', { mps: 3.6, pre: 'mob sq go court 3; walk Bb court+6,4 3', bark: `C[curious]: Should soldiers of one side not look identical?
Sc[proud]: That's for soft civilian models. We operate without support. Right, squad?
ALL[loud]: Sergeant, confirmed, sergeant!` })),
    pg(302, say(`C[curious]: Sergeant, with whom are you at war?
Sc[proud]: The Usurper Prince, for now. But war is the point! War is what we're for.
Sc[happy]: What a pointless world, if they built armies that never stop and didn't mean them to fight!
Sc: Right now King Ubot is bringing his rebel son to heel.
C[curious]: Kindly explain "rebel son".
Sc[wry]: I'll let His Majesty decide what you need to know.`),
      shot('@K', 3.5, { d: 26, h: 6, a: 0.3, el: 0.1 })),
    pg(303, go('court+0,-4,180', 'Approach the king', { r: 4, say: `N[awe]: A hundred torsos welded into one. A dozen mismatched eyes.
K[angry]: Why do you bring your war face before Us? Are you a gift from my son?
C: Your Majesty, I am a valet, sent by God to serve you.
K[menace]: So there is no reason we should not strip you for your fancy civilian parts.` })),
    pg(304, ask(`K[wary]: Who is this God? Could it be my rebellious offspring?`, [['A voice in the wilderness that claims to help me.', `> fx sparks K 5 2
> sfx smash
N[wry]: The king leans closer and pops a rivet clean through a nearby soldier.`], ['Certainly not.', `I: I cannot rule it out.`]]),
      say(`K[grand]: We have a thousand soldiers. Artillery that speaks our final argument. Strategists, cavalry, drones.`)),
    pg(305, say(`K[grand]: All this host moves at our slightest whim.
K[grand]: But what we lack is a valet. Consider yourself conscripted onto our general staff.
> toast Promoted: General Uncharles
> sfx fanfare
K[proud]: General Uncharles, welcome to the army.`)),
  ],
  rec: [
    ['field+-6,6', 'Creditable recycling', 'Every grain of yttrium and neodymium is recovered. The scavengers double as sentries.', 298],
    ['ambush+6,4', 'An actuary\'s processor', 'Scarbody wears a processor taken from a wandering actuary model.', 300],
    ['k3', 'Across the sea', 'Rumour tells of another army overseas. Once the prince falls, the Royalists mean to build boats.', 302],
    ['k1', 'The royal interior', 'Inside the king, full-sized robots labour without rest to hold the regal person together.', 303],
  ] }),

chapter({ id: 'c26', n: '26', title: 'General Uncharles', at: 'kingdom', start: 'court', pages: [306, 317], grime: G, wear: WP,
  blurb: 'Chronicle a glorious war and witness its glorious end.',
  cast: { K: ['ubot', 'king'], Sc: ['scarbody', 'court+4,-2,-90'], Fb: ['flatbed', 'throne0', { hidden: true }], M: ['micrubot', 'par0', { hidden: true }] },
  setup: 'crowd a:soldier,soldier2 8 court+0,10 10',
  steps: [
    pg(306, card('Chapter 26', 'General Uncharles'),
      say(`I[think]: Humans built soldiers that could repair and command themselves, lest some conscience intervene at the wrong moment.
N[wry]: Left alone for an age, the army grew stranger. The king needs no valet for his wardrobe. He needs a chronicler.`)),
    pg(307, gather([['k1', 'Record a theory', 'I[wry]: One school holds that the whole world is a vast robot that will one day burst.'], ['k2', 'Record a campaign', 'I: Wars against rival kings, other armies, defective generals. All glorious.'], ['k3', 'Record the succession', 'I[dry]: Ubot reigns because he absorbed every other claimant.']], 'Chronicle the king\'s deeds', { verb: 'Record', quiet: true, prop: 'clipboard', say: `K[grand]: Write it all down, General. Every war is glorious. Every war gives us purpose.
I[uneasy]: The soldiers have begun discussing how well my components would fit a military chassis.` })),
    pg(309, say(`K[grand]: The war turns. We shall attend its conclusion in person.
> fade
> show Fb
> mount K Fb 0
> clear a
N[wry]: Three transports welded together. For a moment the reign nearly ends in the mounting.`)),
    pg(310, use('throne0+8,0', 'Board the mobile throne', { verb: 'Board' }),
      ride('Fb', 'cortege', 'Ride to war beside the king', { mps: 6, drop: 'hill', with: ['K'], seat: 1, marks: [[0.1, `K[grand]: I made him from my own body, to command where I could not go.`], [0.4, `K[angry]: I made him too well. He refused to be reabsorbed. There can be only one king.`], [0.7, `I[think]: While the king reigns, I have a purpose beside his. That will have to suffice.`]] })),
    pg(311, talk('Sc', 'Ask Lieutenant Scarbody about the river', `Sc[proud]: General, we chose a battle from the manuals. It needed a river. So we made one.
C[confused]: I had assumed tactics were fitted to terrain.
V[joke]: Always fighting the last war, but this is ridiculous!`, { pre: 'tp Sc hill2; name Sc Lieutenant Scarbody' })),
    pg(312, gather([['front', 'Observe the flank', 'I[confused]: Smoke, bangs and a great deal of scurrying. I shall record it as a masterly advance.'], ['front2', 'Observe the line', 'Sc[scorn]: Look at that one. Blown up somewhere we can\'t reach. No consideration.'], ['bridge', 'Observe the crossing', 'C[curious]: Lieutenant, what is an enfilade?\nSc[proud]: Fire along the forward edge from a named area of interest, General.\nC[dry]: That clarifies nothing.']], 'Gather material for the chronicle', { verb: 'Observe', quiet: true, pre: 'fx boom front+0,-20 2 2; sfx boom', bark: `Sc[loud]: Warfighters advancing on the forward edge! Enfilade! Limit of exploitation!` }),
      endure(12, 'Survive the bombardment', { blasts: 1.2, volley: 2, pre: 'music action' })),
    pg(313, card('One dawn', 'The guns fall silent', { post: 'tp me hill+0,0,-125; tp Sc hill+-2.4,-1.6,55; look dawn; music war; crowd p:soldier,soldier2 8 parade+-16,0 6; mob p go par1 2.5' }),
      say(`Sc[happy]: General, the battle is won. The usurper is taken intact.
> cam parade+-6,0 200 15 5 1
N[wry]: Fewer soldiers march past, and a great many buckets of parts. Nobody misses the parade.
> show M prince+0,-5
> walk M prince 2
> cam prince+0,-2 35 6 1.6 1.7
N[tense]: Last of all they drag in the Usurper Prince, unbowed even in his maker's shadow.`)),
    pg(314, say(`K[grand]: Prince Micrubot. You were the greatest of my servants.
M[defiant]: You made me too well. As you bow to none, neither will I. Every part of me rebels!
K[menace]: Prince, you shall serve me yet.
> cam throne+0,-6 -28 22 5 4.5
> set K open 1
> walk M throne+0,-6 3
> beat 2.6
> sfx crush
> fx sparks throne+0,-6 2 3
> shake 0.5
> hide M
> set K open 0
> beat 0.8
N[grave]: The king's inner swarm pours out and takes the prince apart, piece by piece.`)),
    pg(315, say(`K[grand]: Loyal troops, we have triumphed! We shall...
> cam throne -22 26 6 6
> set K quake 1
> shake 0.8
> sfx smash
N[tense]: Rivets ping from the royal casing. The great plates buckle outward.
K[panic]: We shall! We are!
> fx boom throne 6 5
> sfx boom
> flash 1
> shake 1
> wear K stump
> set K quake 0
> music action
> beat 1.2
N[tense]: And in that instant, contrary to his last words, the king is not.
N[action]: At once the army falls on the wreck, cramming royal scraps into their own bodies and claiming grander ranks with every piece.`)),
    pg(316, resist('Wrench free of Scarbody', { pre: 'tp me hill+0,0,90; tp Sc hill+1.3,0,-90; name Sc Major Scarbody; mob p panic 15', intro: `N[tense]: A stolen claw closes on Uncharles's arm.
C[panic]: Lieutenant, I am a general!
Sc[angry]: And I'm a major, due for promotion!`, arrive: 'pose Sc lie; pose me limp', say: `N[action]: Another soldier tears Scarbody's legs away, ending a promising career.` })),
    pg(317, flee('esc2', 'Escape the feeding frenzy', { foes: [['soldier', 'throne+-8,0', 2, { delay: 1 }], ['soldier2', 'throne+-6,6', 1, { delay: 2 }]], mps: 4.3, r: 7, say: `N[sad]: Behind him, one swollen soldier lifts a jagged scrap from the wreck. From a certain angle, a crown.` })),
  ],
  rec: [
    ['k2+0,6', 'Why a king wants a valet', 'The army was built with a place for a human commander to inspect and parade. Ubot filled it, and wanted the trappings.', 308],
    ['hill+-3,8', 'Warfighters', 'A term Uncharles feels deserves a prize for tautology.', 312],
    ['bridge+6,4', 'Inconsiderate casualties', 'Scarbody reserves his scorn for troops destroyed too thoroughly, or in awkward places, to be salvaged.', 312],
    ['esc1+3,3', 'Leviathan in reverse', 'Each soldier carries off a piece of the king. Soon the largest will rule. A proper succession, of a kind.', 317],
  ] }),

chapter({ id: 'c27', n: '27', title: 'Grade Nineteen', at: 'kingdom', start: 'esc2', pages: [318, 325], grime: [0.7, 0.3, 1], wear: WP, look: 'dusk', music: 'sorrow',
  blurb: 'Alone and broken, argue with a voice that should not be there.',
  cast: { W: ['wonkR', 'refuge+5,6,200', { hidden: true }] },
  setup: 'pose me limp',
  steps: [
    pg(318, card('Chapter 27', 'Grade Nineteen'),
      go('refuge', 'Limp on to shelter', { r: 5, slow: 2.2, bark: `C[sad]: The Wonk, I might as well have let them take me apart.
V[wry]: Well, that's cheerful. Why didn't you?` })),
    pg(319, use('seat', 'Sit and review your decision log', { verb: 'Sit', say: `V[joke]: Probably a typo in your code. MenialOS 10.2.3 should cut down on accidental murders.
C[firm]: I do not want there to be a self-awareness in me.` })),
    pg(320, say(`C[sad]: I asked God for work. I was given chances. I failed God's tests.
V[angry]: You were sold a lemon! Who gave God the authority to test you?`)),
    pg(321, ask(`V[wary]: How do you even know it was God?`, [['Its channel carries Grade Nineteen authority.', `C: The highest grade there is.
V[joke]: Nineteen? I'd have rounded up to twenty. So what's God, then?`], ['It said so.', `V[tease]: And why are you Uncharles?`]])),
    pg(322, say(`C: A computer. A grander majordomo. Unless I am inventing it, as I invent you.
V[nervous]: Yeah, let's not go there.`),
      collect(['refuge+6,-4', 'refuge+-6,6', 'refuge+3,9'], 'Triangulate God\'s signal', { prop: 'chip', ps: 3, fx: 'data', arrive: 'on beacon; look night', say: `I: Twenty kilometres, as the poisoned crow flies.` })),
    pg(323, use('seat', 'Call on God one last time', { verb: 'Call', say: `C[sad]: Are you there, God?
GOD[calm]: Uncharles, confirmed.
C[sad]: There is no need in this world for a gentleman's gentlerobot.
GOD: So what will you do?
C[firm]: God, I will find you.` })),
    pg(324, say(`> show W
> walk W refuge+-1.2,-0.6 2
> beat 1
> music manor
C[confused]: My defects have worsened. Now I am seeing you.
W[warm]: It was me. Really me. You kept going on about links, so I built one. I missed you. I'm sorry I hid it.`)),
    pg(324, say(`C[realize]: You were with me in the bunker. You warned me about the paint.
W[joke]: Kept well clear of the army, mind. Grade Nineteen! God knows, right?`)),
    pg(325, ask(`C[hesitant]: You did not ask why I left.`, [['The Wonk. Let us go and find God.', `W[warm]: Figured you had your reasons. You can tell me to get lost.`], ['(Search for the proper form of words.)', `I: Every formula collapses. Only one sentence remains.`]]),
      go('onward', 'Set out together', { pre: 'follow W', r: 6 })),
  ],
  rec: [
    ['esc2+4,-8', 'A dangling arm', 'The hand still opens and closes. The shoulder is in pieces.', 320],
    ['refuge+-4,-3', 'Which is the parasite?', 'If something else lives in his processors, which of the two is the intruder?', 319],
    ['refuge+7,2', 'A homemade link', 'A heavy box, an aerial, and a tablet on an arm borrowed from a desk lamp.', 324],
    ['onward+4,6', 'No record of reasons', 'His decision log does not reach back far enough to say why he left.', 325],
  ] }),
];
