// Parts Three and Four: Machina Ex Machina, The Passed Pawn.
export const PART3 = [
{ id: 'klaff', title: 'The Fire Planet', pages: '227–238', src: `
@set space+planet=fire
# So far, so ordinary. Our player is a changed man, though. Does it matter who I am? I doubt it. You are what you do. Carry on, maestro.
@lore echronedal
> Twenty light years from Eä. Halfway there the dust clears and the whole armed spiral of the home galaxy stands in the dark.
> Echronedal wears a single unbroken ribbon of land around its equator, and around that ribbon walks a fire.
@lore cinderbud
> For eleven Great Months the cinderbuds close their heads and let the flames pass, growing to seventy metres. Then comes the Oxygen Season, and after it the Incandescence, when the fire no longer walks but runs.
@set klaff
@lore klaff
> Castle Klaff. A two-kilometre viaduct feeds the cisterns and sprinklers that will drench the fortress while the new Emperor waits out the flames within.
@set throneroom
@cast gurgeh flere=flerecase servant
gurgeh: I feel twice my weight. And do I really need a servant?
flere: Who needs two?
@act servant bow
servant: It is a great honour to serve, sir.
@exit servant
@enter nicosar hamin yomonul
flere: This time, get it right.
nicosar(smile): Our one-kneed friend. You haven't forgotten?
@pose gurgeh kneel2
@wait 2.2
@pose gurgeh idle
@exit nicosar hamin
@lore yomonul
gurgeh: Who is that in the frame?
flere: Star Marshal Yomonul. He wagered a Great Year in prison and lost. The Emperor commuted it to that walking cell. It rations his food and forbids him drink.
gurgeh: It's a mean old Empire, isn't it, drone?
flere: Mean enough. But if it ever picks a fight with the Culture, it'll learn what mean really is.
gurgeh: We're in a combative mood this evening.
flere: I am. You'd better be.
@set klaffhall
@cast gurgeh=gurgehPlay admiral minister colonel
@stage 4
> For once nobody gangs up on him. Two admirals, a star general and a minister invite him into an alliance.
minister: Five of us against five of them, Mr Gurgeh. The traditional arrangement. You have our word.
!prep klaff
!azad alliance
> He kept the spirit of the pact. They kept the letter. Long before the last enemy fell, his allies were quietly taking position against him.
!azad qualify
> Fifth of seven on the Board of Form. By the end of Becoming he has scraped through as Qualifier, 5,523 points to 5,522.
@set rampart+garden
@cast gurgeh flere=flerecase
flere: The gravity has thickened your wrists. That bracelet won't come off. Hold still.
> The drone cuts the little Orbital free. Its tiny day and night go on turning.
gurgeh: It felt meant to happen. As though the game wanted me here.
flere: You're talking dangerously like a man who believes in destiny. What's next? God? Ghosts?
gurgeh: The Empire.
> Flere-Imsaho tucks the bracelet inside its casing and hopes he is joking.
`},

{ id: 'krowo', title: 'Absent Friends', pages: '238–246', src: `
@set klaffhall
@cast gurgeh hamin
> From the gallery of the prow-hall he watches Nicosar play: patient, exact, and hiding something wilder underneath.
hamin: Congratulations on qualifying. Officially, of course, you came fourth.
gurgeh: How generous.
[fake] > He records the staged defeat and a suitably humble interview. The forgers have copied his style unnervingly well.
[!fake] > He records the staged defeat all the same, and watches the forgers copy his style.
hamin: They tell me you meet Lo Tenyos Krowo next. A formidable player.
@set rampart+garden
@cast gurgeh flere=flerecase
> Seventy days until the fire. The cinderbud pods overhead are swollen with alcohol.
flere: I've been watching flying fish. About Krowo: he heads Naval Intelligence. He knows what the Culture really is.
gurgeh(frown): I was told Contact found this place seventy-three years ago.
flere: For two hundred years eight people here have known the truth. The Emperor, the intelligence chief, six star marshals. Their choice to keep it quiet.
@lore secret krowo troshae
> A long, rising howl drifts over the canopy.
flere: Troshae. Penned for the hunt. They know the fire is coming.
!prep krowo
@set klaffhall
@cast gurgeh=gurgehPlay krowo
krowo(smile): The man from so very far away. I know rather more about your home than most, Mr Gurgeh.
!azad krowo
> It is a rout. Krowo's flamboyance meets appalling luck, and both players are glad when it ends.
@act krowo shake
krowo: I have lost before. Never like this. Please, let us not discuss it.
@lore eachic
# He'd been speaking Eächic for months by then. A language built for owning and obeying leaves its fingerprints on the one who thinks in it.
@set klaffhall+empty
@cast gurgeh
@music sorrow
chamlis: Hafflis is expecting. Yay has left Chiark and begun changing into a man. And look what was delivered to me.
chamlis: Our little friend Mawhrin-Skel. Quite dead. An empty shell.
> Gurgeh laughs without a sound and sends for wine.
@enter flere=flerecase
flere: You look pleased. What's the toast?
gurgeh(smile): Absent friends.
!draft any
`},

{ id: 'rivals', title: 'A Private War', pages: '246–250', src: `
@set klaffhall
@cast gurgeh=gurgehPlay yomonul traff
@stage 5
@lore traff
> A three-handed game. Yomonul in his cage, and Colonel Lo Frag Traff, scarred from brow to jaw, famous for sacking the great library of Urutypaig.
> He had promised to spare its contents. So he sorted every word into alphabetical order and handed it back.
traff: Keep to your corner, alien. The old man and I have business.
flere: I watched rain put out a stretch of the fire front. Two days later the tinderplants lit it again. This whole world is in on it.
~ Two soldiers. They ought to unite against me.
!prep rivals
> Instead they fall on each other and ignore him completely.
@exit yomonul traff
@enter hamin
hamin: On the news it is Krowo who plays this match. Krowo himself refused to take part in the deception.
hamin: Nicosar always wanted to beat Molsce. Molsce is dead. I think he sees him in you. I am not sure such a meeting is wise.
hamin: Refuse to play him. Let him keep one thing still to prove.
? The old rector waits.
- "Is that concern for him, or for the Empire?" {insight+2}
- Say nothing and rise to leave {focus+10}
@act gurgeh nod
gurgeh: Excuse me, rector. Duty calls.
hamin(frown): Obey.
@exit hamin
!azad rivals
@enter yomonul
yomonul: Does winning so easily please you? Do you want the victory or the challenge?
gurgeh: Both, ideally. But this looks like a private war.
yomonul(smile): It is. I'm having the time of my life.
gurgeh: Will Nicosar beat me?
yomonul: At his best, yes. At his best he beats anyone.
> Yomonul edges past Traff into second. Gurgeh will face the Emperor.
`},

{ id: 'hunt', title: 'The Hunt', pages: '251–261', src: `
@set huntrun
@cast gurgeh=gurgehPlay yomonul flere=flerecase troshae
@lore hunt
> A high wooden stand above an hourglass run. Bolt rifles on tripods. The smell of roasting meat drifts downwind toward the pens.
@fx horn
yomonul: Ever fired a gun, Gurgeh?
gurgeh: Once. A long time ago.
yomonul(smile): That'll madden them. You're not firing, Gurgeh!
!tac hunt
@act yomonul point
yomonul: Fetch!
> The marshal kicks the drone off the platform.
flere: I am going back to the castle.
@exit flere
> After lunch, and after Nicosar's palanquin has drifted on, something in Yomonul seems to snap. His rifle swings round, tearing free of its tripod.
yomonul(frown): It isn't— I can't—
@fx gun
@hold yomonul gun
@pose yomonul aim
@fx hit gurgeh
> A servo-driven kick hurls Gurgeh from the stand.
@exit yomonul troshae
@enter exo
> Gurgeh snatches up a guard's weapon and fires. Yomonul dies inside the frame. The frame keeps coming.
!tac exo
@enter troshae
@fx crash
> A striped weight slams into him from behind, and carries on into the machine.
@set rampart+garden+mood=dawn
@cast gurgeh flere=flerecase
flere: Cracked rib, mild concussion. A troshae saved your life by knocking you over on its way to the exo.
flere: Someone drove it remotely with a phased-pulse maser. I'm sorry I left you.
gurgeh: I killed him, didn't I?
flere: Yes. And whoever was steering that thing no longer had to fight him for it.
@set throneroom
@cast gurgeh nicosar guard
> Coloured light falls through tall raked windows onto the small black figure on the throne.
nicosar: Hamin Li Srilist, rector of Candsev, is condemned for his part in the plot against you. An Emperor needs no protection from unpleasant truths.
nicosar: We will gladly delay the final until you are recovered.
? Refuse, or accept the courtesy?
- "No delay is needed." {atk+1 focus-10}
- Accept a few days' grace {focus+25}
flere: Only four steps backward before you turn. Otherwise flawless. They've taken away Hamin's anti-ageing drugs. He'll age very quickly now.
`},

{ id: 'final', title: 'Empire and Net', pages: '261–270', src: `
@set klaffhall
@cast gurgeh=gurgehPlay nicosar adj
@stage 6
> A strange hush lies over the final. Officially it is not happening. The few who watch may never speak of it.
!prep final
!game strat3
> Nicosar plays cautiously, then erupts in sequences that look like madness until they land as mastery.
!azad final1
[lost] > The Board of Origin goes to the Emperor.
[won] > Gurgeh holds his own, yet feels he has missed the point of every exchange.
@set rampart+garden
@cast gurgeh flere=flerecase
@music mystery
flere: Good news. I've blinded the bugs. We can speak Marain again.
flere: Well? You might at least use it. It wasn't easy, you know.
gurgeh: Utterly and profoundly ecstatic.
@lore cosmology
gurgeh: What's that ring you're looking at?
flere: A model of Reality. Universes nested one inside another. Hyperspace lies on the inner side of ours, ultraspace on the outer.
> The sound of his own language loosens something. That night he sleeps, and in the morning he sees it.
@lore net
~ Nicosar isn't adapting to me as the others did. He has built the Empire itself on the board. And I have always played as the Culture: a net, with no centre to strike.
@set klaffhall
@cast gurgeh=gurgehPlay nicosar
> Beneath the black horns of the screening gear, in the ribbed prow-hall, the second board begins.
? To survive the Empire, the net must learn to burn.
- Become the Culture at war {atk+1} [militant]
    ~ Abandon ground. Scorch what can't be held. Strike back.
- Hold the pattern and endure {def+1}
    ~ Give way, re-form, give way again. Let him spend himself.
!azad final2
> He walks out of the hall emptied and exultant, and sleeps for two days.
`},

{ id: 'becoming', title: 'The Board of Becoming', pages: '271–282', src: `
@set rampart+garden
@cast gurgeh flere=flerecase
flere: Gurgeh? Are you awake? Have you stopped being vague?
gurgeh: Have I been vague?
flere: Does pain hurt? Even the ship couldn't follow that game.
gurgeh: They build a fine castle.
flere: They stole it. Another species held their rites here first.
gurgeh: Order me some breakfast, would you?
flere: Yes, master.
# Left to itself the drone would have stopped him. But it had its orders.
@set klaffhall+crowd=10
@cast gurgeh=gurgehPlay nicosar hamin=haminOld
> In the college seats sits a withered husk that was once Hamin.
~ A slow move that is defeat and victory at once. Let him take my ground. Let his pieces become mine by taking it.
!prep last
!azad final3
~ It's over. Not finished, but over. He can fall forward and be absorbed, fall back and be overrun, or burn it all.
> No one else sees it. A great sadness settles on him, and no tears come. He has spent all his water drowning the Emperor's fire.
@set rampart+night
@cast gurgeh
@music sorrow
guard: Nothing that strikes a spark, sir. You may pass.
@fx horn
> Midnight on the tower. In the west the horizon is a dull red seam.
@enter nicosar
gurgeh: Your Highness—
nicosar: Sit down, Gurgeh. There has been an attempt on my life. The castle is under martial law. My guard holds the viaduct.
nicosar: An interesting position you've put me in.
gurgeh: I'm sorry. It's nearly over.
nicosar: We shall see. I may have a surprise for you in the morning.
nicosar: How long did you truly spend learning the game?
gurgeh: Two years. I wouldn't lie to you.
nicosar: Whatever you want. You must be very proud of your Culture.
gurgeh: Pride? I didn't make it. I only happened to be born there.
nicosar: Don't be simple. Tell me you feel no pride for your people.
gurgeh: Honestly? I only wanted to play well. You played magnificently.
@act nicosar slap 0.3
@fx hit gurgeh
nicosar(frown): I don't want your praise!
> The heavy rings split his lip.
nicosar: You disgust me. You treat this battle like some kind of dance.
gurgeh: I don't think that's entirely fair.
nicosar(frown): Fair? Why should anything be fair? Is life fair?
gurgeh: It's something we can try to make it.
@act nicosar point
nicosar: The strong survive. That is what the game teaches. Your kind will never win.
? What answer is there?
- "The game teaches that nothing survives unchanged." {insight+1}
- Silence {focus+10}
nicosar: Your sort will never understand. You will only ever be used.
@exit nicosar
@enter flere=flerecase
flere: What happened to your mouth?
gurgeh: I fell. Tell the ship to power up.
`},

{ id: 'real', title: 'The Game Made Real', pages: '282–290', src: `
@set klaff+fire
> At dawn a second fire wakes in the west, far ahead of the first.
@set klaffhall+empty
@cast gurgeh nicosar=nicosarWar hamin=haminOld flere=flerecase guard
@music tense
@hold nicosar sword
> Nicosar wears the black uniform of the Imperial Guard, a sword at his hip. The fire shutters stand open.
gurgeh: Hamin? Can you hear me?
> One clouded eye opens and closes again.
gurgeh: Shouldn't the shutters be down?
flere: There's extra equipment in the ceiling. Something I can't see through. Shall I call the ship in?
gurgeh: Do it.
> An orange glow climbs the clouds beyond the glass.
flere: That fire is five minutes away. They've started a new front.
gurgeh: The ship?
flere: No chance.
> Nicosar lays a card of Fire upon Water.
@fx boom
flere: That was the viaduct.
> Fire upon Air. Fire upon Earth. The windows burst inward. Then, looking straight at Gurgeh, he lays Fire upon Life.
flere: This is looking worse and worse all the—
@set klaffhall+fire
@cast gurgeh nicosar=nicosarWar flere=flerecase guard
@hold nicosar sword
@fx boom flere
@exit flere guard
> The drone erupts in sparks and is gone. The Guard turns its weapons on the galleries. When the screaming stops, two players remain on the board.
gurgeh: What have you done? Why?
nicosar: Made the game real, Gurgeh.
!tac flight
@fx flash
@enter flere
@hold nicosar none
> A flicker of yellow-green. The sword shatters in Nicosar's grip.
@hold nicosar gun
@pose nicosar aim
> He rises again at the burning window with a guard's gun and takes careful aim.
@fx mirror
> For an instant Gurgeh sees only his own startled face in a field like a mirror.
@pose nicosar die
> The Emperor stands swaying, then topples forward onto the board as the fire comes in.
`},

{ id: 'ashes', title: 'Ashes', pages: '290–297', src: `
@set klaff+burnt
@music sorrow
> Soot falls like black snow. The sun is a dim violet coin.
@set klaffhall+burnt
@cast gurgeh
> He wakes with the Orbital bracelet on his chest. Where Nicosar stood there is a little heap of ash and one half-melted ring.
@pose gurgeh kneel
> He lays the bracelet and his two warning rings beside it, and takes up a handful of the warm ash.
@pose gurgeh idle
@enter flere
flere: Good morning, Jernau Gurgeh.
@lore truth
flere: Allow me to introduce myself properly. Sprant Flere-Imsaho Wu-Handrahen Xato Trabiti. I am not a library drone.
gurgeh: No. I gathered.
flere: If I had been a library drone, you'd be dead.
gurgeh: I appreciate that. Thank you.
flere: Nicosar had effector gear from outside, Homomdan perhaps. His guard wrecked the cisterns and tried to seize the Invincible. She went down in the northern ocean. A few survived, mostly servants.
gurgeh: Why?
flere: You were used. The night before the final I told Nicosar the stakes. If you won, the Culture would break his Empire. If he won, we would stay away.
gurgeh: The night before? Hardly fair.
flere: Gamespersonship.
gurgeh: You really thought I'd beat him?
flere: Nobody knows a thing like that. They thought you stood a chance.
gurgeh: Would we really have invaded?
flere: No idea. He believed it. Special Circumstances has looked for someone like you for a long time. This Empire was always going to fall. It needed the right piece.
gurgeh: And Za?
flere: A mercenary. Not Culture at all. I shot one of your attackers outside the marquee myself.
flere: Oh, and those three empty blisters on the ship? The same blister three times. The guns were never removed.
? The ash is still warm in his hand.
- "Was any of it mine?" [mine]
    flere: Every move. We only chose the board.
- Say nothing
    > There is nothing left on the board worth saying.
@set klaff+burnt
> The module tears up through the smoke, dragging a column of ash behind it. A little later the survivors stumble out to see what remains.
`},
];

export const PART4 = [
{ id: 'home', title: 'The Passed Pawn', pages: '298–306', src: `
@set space+rocks
@music calm
> He asked to sleep the whole way home. Ten days of staring at walls, and then the long dark, carried part of the way by the GSV So Much For Subtlety.
> Chiark again. On the newest Plate the landscapers break asteroids into slow fountains of molten rock.
@set ikroh+snow
@cast gurgeh flere
> Winter. The ship answers a passing liner's fireworks with auroras folded across the sky.
gurgeh: One last thing. When his shot came back off your field, was that chance?
flere: I'm not going to tell you. Goodbye, Jernau Gurgeh.
@exit flere
@fx farewell
> Lights run the length of the black hull, spelling farewell in Marain. Then it is gone.
@set lounge+night
@cast gurgeh yay=yayLate chamlis
yay(smile): Boo!
chamlis(pleased): Hello, Jernau. I hope you don't mind.
yay: I'm changing back. You should have seen me as a man. I was dashing.
chamlis: He was insufferable. Mulled wine?
yay: I'm coordinating the farside team now.
gurgeh: Floating islands?
yay: Volcanoes.
gurgeh: One?
yay(smile): Perhaps one small one.
> He tells them everything. It takes most of the night.
chamlis(sad): This was my doing. If I hadn't—
@act gurgeh shake
gurgeh: No. You warned me. I asked the ship what was done to the Empire in the end. Nothing. It fell apart by itself.
> On the wall, mounted on a wooden plaque, is the lifeless shell of Mawhrin-Skel.
gurgeh: I don't want it. Do you?
chamlis(pleased): Yes, please.
@exit chamlis
yay: Is it all right if I stay?
> Later, unable to sleep, he goes out to the balcony.
@set ikroh+snow
@cast gurgeh
@music sorrow
> Between the clouds he finds the Clouds. In his jacket pocket his fingers close on a little dust, softer than snow.
> The stars blur. For a moment he thinks it is rain.
@set space
@lore narrator
# One loose end: me. Suppose someone had told Gurgeh the shape of the hollow inside that dead casing. A small, neat, disc-shaped hollow. Would he have guessed?
# We left it to chance. This is a true story. I was there, and where I wasn't, I made it up.
# Still true. Would I lie to you?
# Sprant Flere-Imsaho Wu-Handrahen Xato Trabiti. Once known as Mawhrin-Skel.
`},
];
