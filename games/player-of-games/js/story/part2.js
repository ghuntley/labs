// Part Two: Imperium.
export default [
{ id: 'voyage', title: 'Lessons in Ultraspace', pages: '96–102', src: `
@set space
# A word on words. Marain, the Culture's language, has a single pronoun for everyone who thinks. Forgive the clumsy substitutes. Now, back to our traveller.
@lore marain
> He had expected noise. The Limiting Factor tears through ultraspace in perfect silence.
@set shipboard
@cast gurgeh ship
ship: Jernau Gurgeh. We are holding eight and a half kilolights. Rendezvous with the Little Rascal in one hundred and two days.
> A skeletal half-metre cube hangs beside him. Before him lies five hundred square metres of board.
gurgeh: Could you stop watching me quite so closely?
ship: Internal monitoring reduced to emergencies only.
@lore theory
> For thirty days he touches nothing. He learns values and handedness, morale, time and power curves, skill harmonics, the suits of the cards, die-matching, the elements.
chamlis: Gossip from home. Mawhrin-Skel has vanished. Tepharne Plate opens in two years. Hafflis is broody again.
yay: Greetings from a very large gas giant. You're a bad man, leaving without waiting for me. Oh, I have to go!
ship: For the record, I am GOU 50017, built seven hundred and sixteen years ago. I have never fired in anger. Perhaps Azad gives me what the war did not.
@lore biotechs
> Then the biotechs: part vegetable, part animal, changing from the moment they are unwrapped. In his hands they lie like carved turnips.
ship: Leave them for now. Try the subsidiary games. Winning those lets you limit how far biotechs matter later.
!game strat1
? The ship suggests he sleep with a biotech in his arms.
- Humour the ship {perk=gardener focus-10}
    > He feels ridiculous every morning. Slowly, the pieces begin to answer.
- Drill the lesser boards instead {insight+3}
    > He drills openings until his eyes ache.
@set shippool
@cast gurgeh
> Every tenth day he rests. He inspects the disconnected effector, a twenty-metre eyeball crusted with machinery, and swims beneath projected stars.
ship: Day ninety. Shall we try a lesser board?
!azad lesson
[won] ship: Promising. You are beginning to feel the game.
[lost] ship: Better than yesterday. That is all learning is.
`},

{ id: 'rascal', title: 'Little Rascal', pages: '103–110', src: `
@set space+gsv
@lore rascal
> The Superlifter Kiss My Ass hauls them up to speed. Ahead lies the Little Rascal: fifty-three kilometres long, three Minds, a quarter of a billion people.
@set gsvpark
@cast gurgeh
> Five hundred days to cross the gulf. On the four-hundred-square-kilometre topside park, propeller planes are the fashion.
!tac race
@enter flere
@lore flere
flere: Good day! Trebel Flere-Imsaho Ep-handra Lorgin Estral. Library drone, diplomatic training. I'm thirteen.
gurgeh: Charmed.
~ Something about that little white disc and its spinning rings unsettles me. Of course. It looks exactly like a hidden-piece wafer.
gurgeh: Why is the park full of droppings and the inside of this ship spotless? Don't tell me. I want to work it out.
flere: Oh, that's easy. Symbiotic birds. They only soil in the bolls of certain trees.
gurgeh(frown): I was tiring of it anyway.
chamlis: News. Olz Hap lectures now and is the darling of every party. Boruelal is on retreat on Osmolon. Yay is leaving Chiark.
yay: Volcanoes, Gurgeh! Artificial ones, for Plates. You lens sunlight onto the underside and melt the rock.
gurgeh: Suddenly the floating islands seem sensible.
@set shippool
@cast gurgeh flere
flere(angry): Have you seen this? They want me to wear a disguise!
@exit flere
@enter flere=flerecase
flere: A dowdy lump of a casing that hums and crackles with static, so the barbarians think we can't build drones!
gurgeh(smile): Fancy dress.
flere: Rags!
@set space+gsv
> Lifters ease the old warship out of the Mainbay. With the Superlifter Prime Mover alongside, it slips through layer after layer of field.
`},

{ id: 'arrival', title: 'Arrival on Eä', pages: '110–122', src: `
@set space+escort+planet=earth
@lore ownership ea
ship: Remember that their whole society rests on ownership. Everything you touch will belong to someone.
> Two imperial battlecruisers escort them in. The blisters are turned transparent to show the boards and the empty weapon bays.
@set shipboard
@cast gurgeh officer ship
officer: Where is your bridge? Your control room?
gurgeh: There isn't one that I know of.
> The remote-drone bobs and spins, playing the idiot. The three officers ignore Gurgeh as far as courtesy allows.
@exit officer ship
@lore bracelet
> Packing, he finds a forgotten parcel. Inside is a bracelet shaped like a finished Orbital, half in light and half in night.
> "Just to remind you, when you're on that planet. Chamlis."
~ Two years, and I never opened it.
@set port
@cast gurgeh flere=flerecase pequil guard
@lore labyrinth groasnachek pequil
flere: That maze we flew over was the Labyrinth Prison. The worthy are supposed to find their way out. Mostly it's a way to skip trials.
flere: Don't fret about the guns. Honour guard. Call him sir, and don't touch.
> An honour guard, a band, synthetic grass, and beyond the muddy river a haze of domes under a double sun.
pequil: Welcome to Groasnachek, on Eä, in the Empire of Azad.
@act gurgeh hands
> Gurgeh raises both hands to show they hold no weapons. Static from the drone lifts the hair on his arms.
@set roof
@cast gurgeh flere=flerecase pequil
@lore cycle
flere: Before you ask, that sprawl we flew over is a shantytown. Cheap labour, driven off the land.
pequil: What does your machine say?
gurgeh: It was quoting some poetry. About a great and beautiful city.
pequil: Ah. Your people like poetry, do they?
pequil: Good news. My office has won permission for you to follow the tournament to Echronedal, the Fire Planet. The climax of the six-year Grand Cycle.
gurgeh: I'm honoured.
@act pequil upnod
> Pequil nods, jerking his head upward.
@set module
@cast gurgeh=gurgehRobe flere
gurgeh: Well? How did I do?
flere: No catastrophic incidents. Nobody grievously insulted. For a first day, not bad.
flere: Your robe for tonight's ball. It's bugged. Everyone's is. The blank patch is where an imperial insignia would go.
gurgeh: I recognised one of the tunes the band played.
flere: Our ambassador whistled them the first song he thought of when they asked for an anthem. It is not a respectable song.
flere: Also, Contact told the Empire you might reach the rank of colonel or bishop.
gurgeh(frown): They told me clerk!
? He has been holding back in his practice games against the ship.
- Keep something in reserve {atk+1} [hidden]
    ~ Let them all underestimate me. A small private victory on a lesser board.
- Tell the ship how strong he really is {insight+2 standing+5}
    > The ship revises its estimates and sends a harder set of problems.
`},

{ id: 'ball', title: 'The Grand Ball', pages: '122–136', src: `
@set palace
@lore palace
> The Great Palace stands by the murky river under an orange and black sky. Twelve thousand candles burn in the courtyard, one for every entrant.
@set ballroom
@cast gurgeh=gurgehRobe pequil flere=flerecase
gurgeh: Why do all those guards just stand there?
flere: To prove the Emperor can afford hundreds of people doing nothing.
herald: The honourable Lo Pequil Monenine… with Chark Gavant-sha Gernow Morat Gurgee!
gurgeh: He butchered my name. Why does Pequil look stricken?
flere: They left off his "senior". Here, everything matters.
@enter za
@lore za grif
@act za offer
za(smile): Hello there! Shohobohaum Za. I'll borrow him, Pequil.
@exit pequil flere
za: Boring old windbag, Pequil. Hope you don't mind being kidnapped.
gurgeh: I'll cope with the remorse.
> Tall, bearded, hair in a bun, rings on every finger. A folded note changes hands and two jugs appear.
za: Grif. From Echronedal, made only in the Oxygen Season. Don't you dare bypass it. That cost a labourer's yearly wage.
? Za watches him over the rim.
- "To the unskilled workers." {focus+10} [toast]
    za(smile): Ha! I think we'll get along.
- Sip politely and ask about the court {scout+1}
    za: Straight to business. Fine. Watch the colleges. They're noble houses in all but name.
za: One piece of advice. Don't bet on anything here. The envoy before me lasted twenty days.
za: And that old fellow by the throne? Hamin. Probably has more real power than the Emperor.
@fx horn
@exit za
@enter pequil nicosar guard
@lore nicosar
> A crash of gongs. Muzzled predators pad beside a slight figure dressed entirely in black.
@pose all kneel2
@pose gurgeh kneel
> Gurgeh goes down on one knee. The silence deepens. Everyone else is on two.
nicosar(smile): Sir one-knee. You must be our foreign guest. We wish you a good game.
@pose gurgeh idle
@pose all idle
@exit nicosar guard
pequil: At least you could speak! Our Emperor-Regent took the Chain when Molsce died. He was runner-up last cycle.
@enter hamin
> Across the floor an ancient, bald apex watches. Hamin, rector of the College of Candsev, who taught Nicosar for sixty years.
@lore hamin
@exit hamin
@enter trinev
@lore trinev
pequil: I'll leave you two outsiders to talk.
@exit pequil
trinev: No one is forbidden to play, sir. It is only made harder for some. One woman among nine apices is treated as a nuisance and removed early.
gurgeh: Couldn't ten women be drawn together?
trinev: The draw is said to be random, sir. If I reach the second game I might join the civil service, and travel.
> Passing behind a pillar she lays one finger exactly over the microphone in his robe.
trinev: You win. You win!
@exit trinev
> By the time he leaves he has forgotten her name. Only that she was somebody's daughter.
`},

{ id: 'first', title: 'The First Round', pages: '136–149', src: `
@set roof
@cast gurgeh flere=flerecase
@stage 0
> Two days to prepare. The drone sits on the parapet scattering crumbs for the birds.
gurgeh: This city has all the planning of a bird dropping.
flere: Hush. You'll frighten my subjects.
!prep first
@set gamehall
@cast gurgeh=gurgehPlay tounse adj rival
@lore series
> A white-walled hall with a wooden floor. Ten players to a group. A junior priest greets him with a nod and nothing more.
!game strat2
@act tounse nod
> In the afternoon, single games on the lesser boards settle precedence.
!azad lesser1
flere: They'll gang up on you tomorrow. Nobody here will ally with an alien.
@set gamehall
@cast gurgeh=gurgehPlay tounse adj
@music tense
> Three days into the Board of Origin the whole table turns on him. From his high stoolseat Gurgeh looks down at a ruin.
tounse: It would be dignified to concede now.
@act gurgeh shake
gurgeh: I would rather play on.
@set module
@cast gurgeh
@music sorrow
> Alone in the dark he turns Chamlis's bracelet. The line between day and night on it has moved. It is keeping time.
gurgeh: Ship. Is there any way out of this?
ship: You are further behind than anyone who has ever recovered in the Main Series.
ship: But yes. Of course there is a way. Many, all nearly impossible. I can outline—
gurgeh: Goodnight, ship.
@give morale+1 first+1
@set gamehall
@cast gurgeh=gurgehPlay tounse adj
@music tense
~ They are playing for the priest's victory, not their own. Moves are a language. I think I can lie in it.
> He deposits his strongest cards with the Adjudicator.
!azad comeback
> The greatest recovery ever recorded in the Main Series. The priest walks out without a word.
@enter pequil
pequil: A famous victory! You must let me arrange a press conference.
? The cameras are waiting.
- Refuse {standing-10 focus+15}
    gurgeh: If people wish to lie about me, that is their affair.
- Give them a few gracious words {standing+15 focus-5} [press]
    pequil(smile): Splendid. Splendid!
ship: I could have helped you, you know.
gurgeh: I didn't want help. I wanted hope.
`},

{ id: 'hole', title: 'A Night in the Hole', pages: '149–163', src: `
@set module
@cast gurgeh flere
flere: Don't accept Za's invitation. Gallivanting about with that degenerate will end badly.
gurgeh: "Gallivanting"? Stay here and count birds.
@set hole
@cast gurgeh za=zaCasual
@lore hole
za: To the showmen, maestro!
> The Hole: chalk caverns dug for gas long ago, colonised first by the poor and then by pleasure. Spiral ramps wind down an old gasometer under giant flickering advertisements.
@set nightclub
@cast gurgeh za=zaCasual inclate atsen
> A club bathed in cerise light. A waitress whose hair seems to burn. Wrestlers in a mud pit.
inclate: You must sit for a scar-portrait, Jernow, so we remember you.
atsen: Or learn the game of elements. Blade cuts cloth, cloth wraps stone…
@lore elements
> Even here, Azad. It is the elemental matching of the Board of Becoming with Air and Life left out.
!game elements
@exit za
inclate: Help! Someone has taken At-sen!
@set backroom
@cast gurgeh inclate atsen
> A jade corridor, a staged scuffle, a room mirrored on every side.
@fx crash
@enter za=zaCasual
@fx glass
> Za kicks in the door, crosses the room in three strides and puts his boot through a mirror. Behind it, a camera on a tripod.
@exit inclate atsen
za: Recording only, luckily. Time to leave.
!tac escape
@set street+night+empty
@cast gurgeh za=zaCasual
gurgeh: How did you find me?
za: Knowledge, guesswork and luck, game-player.
gurgeh: Who was behind it?
za: The state likes to keep something on people who surprise it. Insurance. Think of it as gambling backwards.
> He burns the disc and lobs the empty camera to a pair of watching agents.
@set roof+mood=dawn
@cast gurgeh pequil flere=flerecase
pequil: Gurgee, you've hurt your face.
gurgeh(smile): Cut myself shaving.
`},

{ id: 'form', title: 'Form and Becoming', pages: '163–173', src: `
@set gamehall+crowd=10
@cast gurgeh=gurgehPlay tounse adj
@lore boards
> The hall is packed now. On the Board of Form it is a war of attrition.
!azad enclave
news: Questions are being asked about the alien's machine, said to be feeding him moves.
flere: They're calling me a computer!
gurgeh: And me a cheat. Life is cruel, as they say here.
> The Board of Becoming suits him best of all. Tounse files a special objective and plays only for second place.
!azad becoming1
? The game is his. Tounse clings to second.
- Let the priest have second place {standing+10} [mercy]
    > A small courtesy. Tounse will have a path back through the second series.
- Grind out every last point {insight+2 standing-5}
    > Tounse scrapes second anyway, by a hair, and knows it.
@give insight+1
!draft any
pequil: One of twelve hundred First Winners! Now surely a press conference—
@act gurgeh shake
gurgeh: No, Pequil.
@set module
@cast gurgeh
@lore premises
> A police hoverplane drones above the hotel. Before the second round every player must register moral premises.
gurgeh: Ship, I just want to play the game. I'm not against anyone.
ship: A guilty system recognises no innocents. The way you think already makes you its enemy.
gurgeh: Can I lie?
ship: I assumed you were asking whether you should. Yes. I'll draft something suitably bland.
> The draw: Lo Wescekibold Ram, director of the Imperial Monopolies Board, Level Five. One of the sixty best in the Empire.
@set ballroom+empty
@cast gurgeh flere=flerecase olos
@music mystery
@lore olos tounse
olos: My congratulations. Few learn in two years what takes a lifetime. The priest Lin Goforiev Tounse was expected to go far.
olos: Might I suggest you be somewhat… circumspect in your premises? Your participation is purely honorary.
flere: Wobble-wordle, game-playeroid. He means keep your head down.
gurgeh: My gratitude exceeds the limits of my capacity to express it.
flere: Look on the bright side. They're as frightened of you telling the truth as you are.
@act olos offer
> At the door Olos offers his hand, in the human fashion.
`},

{ id: 'ram', title: 'Ambush', pages: '174–187', src: `
@set park
@cast gurgeh=gurgehPlay ram
@stage 1
@lore ram
> A marquee in a city park. Ram is short, heavy and tireless.
ram: I have read every report on you, alien. I expect to write the last one.
!prep ram
!azad ram1
news: Alien Gurgey again defies honest imperial play. Citizens ask what trickery hides behind that beard.
!azad ram2
[lost] > Ram takes the Board of Form by a whisker. The match goes on.
[won] > Even so the pundits insist the alien is finished.
@set street
@cast gurgeh=gurgehPlay pequil flere=flerecase
@lore gamesense
> Leaving the marquee, the world still looks like a board to him. Tent poles are power sources. The police lines close like a pincer.
> A banner over the crowd: GO HOME ALIEN.
~ That group of three on the left. Wrong. Like ghost-pieces hidden in forest.
@fx gun
@enter za=zaCasual
!tac ambush
> When it is over, two attackers lie still and a third is pinned. Pequil has been shot in the arm.
za: You dropped and rolled. I thought they'd had you.
gurgeh: A trip-piece tying up a light attacker.
flere: Is everyone all right? I went up. To observe.
@set module
@cast gurgeh za=zaCasual
@lore bureau
za: Secret police, probably. Bureau Nine. The story will be disgruntled civilians.
za: They were happy to let you in once they'd seen your practice games. I had your ship send a few over.
gurgeh: Without asking me.
~ The games where I held back. Of course.
gurgeh: Why drink so much, Za? You have glands.
za: In the Empire, escape is a commodity. Besides. I don't have the usual glands. Had them taken out.
> One sun sets. Gurgeh dictates a letter to Chamlis.
!azad ram3
> The press calls the finish contemptuous.
ram: Take your win. The Empire has a long memory.
`},

{ id: 'third', title: 'The Third Round', pages: '187–194', src: `
@set gamehall
@cast gurgeh=gurgehPlay tounse admiral colonel
@stage 2
> No rest between rounds. Another group of ten, and among them, back through the second series, Lin Goforiev Tounse.
!prep third
!azad lesser2
@fx crash
@act tounse point
tounse(frown): Drugs! Heathen trickery!
> The priest sweeps the pieces from the board. Gurgeh discovers he is smiling.
admiral: Disgraceful. And from a man of the cloth.
flere: They're locking me in a monitoring chamber all day. A monitoring chamber!
flere: And it's the start of a major migration! I don't have to put up with this, you know.
gurgeh: Of course not. Do whatever you see fit.
@lore rivalry
~ Admirals and a colonel at one table. The ship has a name for what lies between them: inter-service rivalry.
!azad third
> A workmanlike win. A vice-admiral comes second. Tounse finishes last.
!draft any
@set module
@cast gurgeh flere
@lore displacer
ship: In the next single game they may invoke a physical wager. I can pull you out by displacer if it comes to that.
flere: Swallow this beacon. Four stabs under the tongue means curl up tight. Everything within three quarters of a metre goes with you.
flere: Displacement fails about once in eighty-three million.
gurgeh: Safer than their groundcars.
`},

{ id: 'judge', title: 'The Wager', pages: '194–209', src: `
@set conference
@cast gurgeh=gurgehPlay bermoiya adj
@stage 3
@lore bermoiya wager
> A conference centre near the shuttleport. Lo Prinest Bermoiya, judge of the Supreme Court: tall, silver-haired, unhurried.
bermoiya: I propose the customary wager of the body. The loser suffers a permanent mutilation.
adj: The wager, once accepted, is irrevocable.
~ Walk away. You've proved enough. You are not the heroic type.
? Every eye in the hall is on him.
- Accept without a word {atk+1}
- Accept, and hold the judge's gaze {def+1}
!azad judge1
@enter pequil
pequil: An AG cruiser will watch over your module until the matter is settled. A formality.
@set module
@cast gurgeh flere
@music sorrow
ship: If it goes badly, hold out and I'll come for you. Either way the Empire will be displeased.
ship: Other news from Chamlis. Olz Hap has achieved a Full Web.
> He waits to feel envy, or shame. Mostly he feels far away.
flere: Gurgeh. Come out with me tonight. There's something you should see.
@set slum
@cast gurgeh=monk flere=flerecase
@lore lowercity
> An AG harness carries him over the city. He lands in the black hooded cloak of a penitent order.
!tac nightwalk
@enter poor poor2
poor: They put us out this morning. The rent went up for the games.
poor2: The same crime costs an apex a fine and costs my brother his life. They sell tickets.
flere: That man in the gutter is an apex who was robbed. No one will help him. And you can't either, not without breaking cover.
gurgeh: I want to go back.
@set module
@cast gurgeh flere
@lore broadcasts
flere: One more thing. These are the encrypted channels, reserved for those at the top.
> The drone shows him what the powerful of Azad pay to watch done to the powerless. He watches for as long as he can.
@act gurgeh shake
gurgeh: Enough.
flere: Your opponents have been using drugs all along, by the way. Whatever the rules say.
? Dawn is some hours off.
- Study the board cold, without glands {insight+3 focus-10} [cold]
    > He sits before the position until the shapes stop being shapes and become intent.
- Sleep, and let it settle {focus+20}
`},

{ id: 'verdict', title: 'The Verdict', pages: '209–215', src: `
@set conference
@cast gurgeh=gurgehPlay bermoiya adj
bermoiya: (This alien slips away like smoke. It is like playing a ghost.)
!azad judge2
> Bermoiya tries every device of a century's experience, even joining Earth and Water to drown the flank in swamp. Nothing holds.
@pose bermoiya die
> The judge sinks to his knees on the board, then forward, and sees the game at last from ground level.
adj: The game is concluded. The wager stands.
> Gurgeh has not spoken a single word all day.
@stage 4
!draft any
@set module
@cast gurgeh flere
> One of a hundred and twenty bound for Echronedal. Twenty days until the fleet sails.
flere: You've been watching those channels again. And the things they say about you.
gurgeh: Why doesn't the Culture simply stop all this?
flere: Because we're like you in that cloak, standing over a man in the street. We wait for the right moment.
flere: Wear these rings. One jab means a drug in your food. Three means poison.
gurgeh: And two?
flere: A malfunction, probably. Put them on.
gurgeh: They don't suit me.
flere: Would a shroud?
`},

{ id: 'island', title: "Hamin's Island", pages: '216–227', src: `
@set estate
@cast gurgeh hamin olos flere=flerecase
@lore estate
> An island in an inland sea. Gantries reach through the treetops to golden beaches.
hamin: Welcome, Mr Gurgeh. My stomach has two and a half centuries of experience, and it says dinner.
gurgeh: We had a pleasant flight. The drone and I.
hamin: "We." How droll.
> Olos's eyes rest a moment on the new rings.
@set estate+roof+night
@cast gurgeh hamin olos
@music mystery
hamin: I hear your Culture has no laws. What a loss. Half the pleasure of a law is in breaking it.
olos: Frankly, you embarrass us. We would like you to go no further.
hamin: This island could be yours. The house, the servants, the musicians. Listen to how sweetly they play. The instruments were made from people who displeased us.
hamin: In the Empire one is either the player, or played upon.
gurgeh: And if I decline?
hamin: Whatever happens on Echronedal, it will be announced that you lost. The truth has already been decided.
olos: A little footage of you looking dismayed would help. An interview, perhaps.
? Hamin refills his pipe.
- Agree cheerfully to fake the defeat {standing+15 focus+10} [fake]
    gurgeh(smile): Delighted. I'll devise positions so dreadful even I couldn't escape them.
    hamin: Spoken like a true player.
- Agree, but name a price in information {scout+2 standing-5}
    gurgeh: You'll have your footage. In return, tell me how Nicosar likes to open.
@set estate
@cast gurgeh hamin
> He stays fifteen days. Hamin cannot believe a people could live without money.
hamin: But suppose I wanted something unreasonable. My own planet, say.
gurgeh: How can anyone own a planet?
hamin: Could I not buy a fleet of warships to guard it?
gurgeh: Our ships are sentient. You could try telling one what to do.
hamin: Your ships think they're sentient!
gurgeh: A delusion shared by some of our citizens.
hamin: And murderers? What do you do with them?
gurgeh: A drone follows them about. And nobody invites them to parties.
hamin: Is that all? How exquisitely dull.
> In return Hamin speaks of the Empire as a great body, and of rebels as a cancer to be cut out.
@set port
@cast gurgeh pequil flere=flerecase
flere: The module stays behind. I'll be stuck in this casing day and night.
> Za has gone upcountry and asks only for fresh grif. Gurgeh tries to learn how the young woman from the ball fared. No woman reached the second round.
pequil: Good fortune, Jernau Gurgeh.
@act pequil offer
@act gurgeh offer
> Pequil takes his hand in both of his.
@set space+planet=earth
> From high enough, Groasnachek looks almost orderly, like one vast and mindless organism.
`},
];
