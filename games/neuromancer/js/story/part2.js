// Part Two: The Shopping Expedition (chapters 3-7, pages 25-59)
export default `
# 3 | Home | Part Two · The Shopping Expedition
> 25
@ loft:empty case2 bed | BAMA, the Sprawl
+ molly@onbed:sit
: Home. The Boston-Atlanta Metropolitan Axis. Map its data traffic and Manhattan and Atlanta burn solid white.
~ The long way round | Narita, Schiphol, Orly. Danish vodka at a kiosk before dawn.
: Far below, a train on its induction cushion makes the tunnel sing. Dust lifts from the parquet.
> 26
~ Amsterdam and Paris | Orange juice and eggs by a canal in the Centrum, a bar off the Damrak. Paris is a blur of shopping.
go bags | Look through the bags
: Books, tapes, a simstim deck. Under a green t-shirt, something wrapped in origami paper.
! sfx blades
: A nine-pointed star drops and sticks upright in the floor.
molly: Souvenir. I noticed you were always looking at 'em.
! show armitage@door
! walk armitage center
! move molly d
! pose molly none
armitage: Someone's coming later to secure the place.
molly: I can do it. Infrascan, screamers.
armitage: No. I want it tight.
go armitage | Face Armitage
case: You ever the heat, Mr. Armitage? That thing with my pancreas is like a cop routine.
> 27
armitage: You should thank me. It frees you from a dangerous dependency.
case: I was enjoying that dependency.
armitage: Good, because you have a new one. Fifteen toxin sacs bonded to your arteries. Dissolving, very slowly.
armitage: Do the job and I give you the enzyme that frees them. Otherwise you're back where I found you.
: Molly shrugs.
armitage: Now bring up the cases from the freight elevator. Like Christmas morning.
gather door,a,c | Haul up the cases
~ Christmas morning | An Ono-Sendai Cyberspace 7. Next year's Hosaka. A Sony monitor, a dozen disks of corporate ice, and a Braun coffee maker.

@ sprawl:day case2 | Summer in the Sprawl
+ molly@start:follow
: Mall crowds sway like windblown grass. Molly hides her mirrors behind huge black sunglasses.
go fountain | Sit on the rim of the dry fountain
: Faces recapitulate his life. A hooded child, a teenager in red glasses. A rooftop fight at seventeen under the dawn geodesics.
case: You know about the toxin? Any way to find out?
> 28
: Her fingers sign: silence. Then: wait.
molly: Works either way. Come on, we'll tube into Manhattan for a real breakfast.
reach metro | Follow Molly to a dead end on the East Side
: Dead neon: METRO HOLOGRAFIX. Newsprint cartwheels in the freak winds where the domes overlap.
task key 4 @metro | Watch Molly sign the door open

@ finn case2 | Metro Holografix
+ molly@start:follow
* d | Impacted scrap | Vacuum tubes, a crumpled dish antenna, corroded alloy tubing, a landslide of old magazines.
reach blanket | Thread the canyon of junk
! show finn@host:sit
! follow molly off
! move molly seat2
! pose molly sit
> 29
: A man designed in a wind tunnel, in an ancient tweed jacket. He pockets a pistol.
task hold 1.2 @blanket | Help seal the door with the screening slab
! put b
finn: Time. And counting. You know the rate, Moll.
molly: We need a scan, Finn. For implants.
finn: Something new in your head. A clock, right?
go scan | Stand on the X between the pylons
task steady 2 | Turn slowly for the scan
finn: Guy's clean. Some cheap dental work. No bugs, no cortex bombs.
molly: Full screen, Finn. For as long as we want it.
! exit finn start
! move molly host
! pose molly sit
molly: Now we can talk. Safest room I can buy. Ever worked with a dead man?
molly: The Dixie Flatline. Sense/Net paid McCoy Pauley mega for a recording.
case: Him and Bobby Quine taught me. Quine dead too?
> 30
molly: No such luck. He's in Europe.
case: He flatlined three times. "Boy, I was daid."
molly: Somebody's backing Armitage. Not a zaibatsu, not a government. That surgical program could've bought twenty cowboys.
molly: The construct's in a Sense/Net vault uptown. All their fall material in there too, and we take only the Flatline.
~ The shopping list | The Finn will be their tech, so Case has never seen him. Also on the list: one Peter Riviera, a certified psychopath. No one named Armitage took part in Screaming Fist.
molly: You could poke around Armitage's files. So. You and me, an axis? Partners?
? Partners?
- "I got a lot of choice, huh?" {axis}
  case: I got a lot of choice, huh?
  molly: You got it, cowboy.
- "Partners." {axis}
  case: Partners.
  molly: That's my cowboy.
.

> 31
@ loft case2 | The loft, eight days later
+ molly@a
go desk | Sit down at the deck
tv: ...born in the arcades. Cyberspace, the shared dream that billions of operators enter every day...
tv: ...data beyond imagining, drawn in light across the mind. Constellations of it, like a city at night falling away below.
molly: What's that?
case: Kid's show. Off.
: Her shuriken hangs above the monitor on a yellow-headed pin.
task jack | Find the power stud
: A gray disk, the color of Chiba sky. Please, he prayed. Now.
run home
: Fluid neon origami. A transparent 3D chessboard extending to infinity.
: The stepped scarlet pyramid of the Eastern Seaboard Fission Authority.
: Beyond it, the green cubes of Mitsubishi Bank of America.
: And far away, the spiral arms of military systems, forever out of reach.
: Somewhere in a white loft he was laughing, tears on his face.
end
! hide molly
! fx dark
: Five hours gone. The loft is dark.
> 32
! sfx buzzer
doorlock: Entry requested. Subject is cleared per my program.
! show finn@door
! fx light
finn: I'm the Finn. Pleased to meetcha.
go finn | Pretend you've never met
finn: Factory prototype. A flipflop switch. Access live simstim without jacking out of the matrix.
finn: I'm fitting Moll for a broadcast rig, so it's her sensorium you'll ride.

# 4 | The Sense/Net Run
> 32
@ loft case2 desk | The loft
~ Simstim | Cowboys call it a meat toy. The commercial stuff is edited, so when Tally Isham gets a headache you never feel it.
> 33
task jack | Jack in and hit the new switch
! sfx flip

@ sprawl:day molly | Simstim: behind Molly's eyes
: The abrupt jolt into other flesh. Stalls of discount software, frying krill, blue digits low in her left eye.
molly: How you doing, Case?
: The link is one way. He has no way to answer.
reach mid | Ride along to Memory Lane
run library
: For a moment, back in the matrix, down the primitive ice of the New York Public Library.
end
go booth7 | The seventh booth on the south wall
! show larry@booth7
: Hundreds of microsoft slivers under plastic bubbles. A dozen spikes behind the boy's ear.
> 34
molly: Larry, you in, man? I have work for some of your friends.
: He slots a long black chip.
larry: Molly's got a rider. Larry doesn't like that.
molly: Got something for the Panther Moderns. ... Case, you take off.

@ loft case2 desk | The loft
case: Panther Moderns. Five minute précis.
~ Panther Moderns | Mercenaries, practical jokers, nihilistic technofetishists in mimetic polycarbon. A new strain of the Big Scientists of Case's teens.
rambali: The Panther Moderns differ precisely in their degree of self-consciousness...
> 35
case: Skip it.
! show angelo@door
: Two days later Angelo delivers diskettes from the Finn, smiling with the canines of some large animal.
! show molly@a
molly: You can't let them generation-gap you.
run probe
: He forgot to eat. Cartons of rice piled up by the deck.
: A rainbow pixel maze, the first thing he saw each morning.
: Once he dreamed of Linda Lee and couldn't recall who she was. Then he worked nine straight hours.
end
! hide angelo
! show armitage@center
armitage: I said a week. You took nine days.
case: That's good work, Armitage.
armitage: Compared to what's coming, this is an arcade toy.

> 36
@ loft:night case2 desk | Midnight
~ Recognition codes | Atlanta, Boston, Chicago, Denver. Five minutes per city. The Moderns bounce their link off a Sons of Christ the King satellite.
brood: Love you, Cat Mother.
molly: Atlanta, Brood. Looks go.
brood: To hear is to obey. ... Mainline.
run mainline
: Translucent planes of color shuffle like a trick deck. Take a card, any card.
: The ice accepts him as a routine transfer from Los Angeles.
end
! sfx flip

@ lobby molly2 | Sense/Net Pyramid, 12:01:20
: Pink raincoat, white mesh, chewing gum. Another tourist hoping to glimpse Tally Isham.
go mirror | Check your reflection in the gold-flecked mirror
> 37
~ The diversion | Nine Moderns phone in a hoax: a militant sect claims to have loosed an agent called Blue Nine inside the Pyramid.
reach desk | Stroll past the reception desk
go lift | Take the elevator
! show guard@lift2
guard: Excuse me, are you an employee?
molly: No.
fight guard | Drop the guard
task lock 2 @lift | Wire the black box into the panel
: 12:04:03. Every screen in the building fills with a stretched, impossible face and a faked contamination warning.
> 38
: Half a dozen Tactical hovercraft converge. A BAMA Rapid Deployment chopper lifts off from Riker's.
molly: Boston. I'm downstairs.
run spheres
: An infinite blue space ranged with color-coded spheres.
case: Here. This one.
: A chill vault, smooth as frosted glass. Alter the custodial commands. Out.
end

@ vaults molly3 hall | Sub-basement
! fx hurt
: He flips into the agony of broken bone.
case: What's happening, Brood?
brood: I dunno, Cutter. Mother's not talking.
> 39
molly: Boston, baby. Think one of them broke my leg.
fight guard*2 gunner | Finish what the guards started
task hold 1.2 | Thumb on the painkillers
molly: I'll need a medical team when I come out. Cutter, I'm two minutes out. Can you hold?
run hold
case: Tell her I'm in and holding.
brood: Ground floor's sealed. Foam barricades. Lobby's getting juicy.
end
reach doors | Push through the gray steel doors
case: Tell her five more and ten to her left.
! show librarian@d:crouch
go vault | Find the cabinet
> 40
molly: Do it, Cutter.
task key 5 | Send the command down the crimson thread
: Five alarms stay convinced. Three locks open believing they are shut. The record now says it left a month ago.
case: 0467839.
: A black storage unit like a heavy magazine, covered in warning decals.
run reverse
case: Out, Brood.
end

@ lobby:riot molly3 lift | The lobby
+ tommy@planter modern@d
: Bodies against foam barricades, the thump of riot guns, a sound Case had never heard.
> 41
molly: Jesus.
reach modern | Cross the panicked lobby
modern: C'mon, sister. We're for out. Tommy'll walk you.
molly: Chicago. I'm on my way.
! fx fadeout
: And she falls down a warm well into silence.

@ loft:night case2 e | The loft
+ yonderboy@edge:sit armitage@center
: Pink hair, a tufted ear, cat's pupils. Lupus Yonderboy perches like a gargoyle.
armitage: You let it get out of control.
yonderboy: Chaos, Mr. Who. That is our mode and modus. That is our central kick.
case: Pay him.
armitage: We don't have the goods.
case: Pay him.
yonderboy: You're a Mr. Who. You pay to stay one. Not a Mr. Name.
! sfx ring
go phone | Answer the phone
case: Molly.

@ sprawl:predawn case2 | Before dawn
: Cold and disconnected, he walks at random in a new leather jacket.
> 42
reach mid | Walk it off
! show yonderboy@b
yonderboy: Case. Message for you. Wintermute.
: He spells it out.
case: From you? Who from?
yonderboy: For you. Wintermute.
! fx vanish
! hide yonderboy
: A strange little dance, and the suit is the gray of the sidewalk. Gone.
: Ninsei had been a lot simpler.

# 5 | Wintermute
> 42
@ sprawl:baltimore case2 | Baltimore
+ molly@dentist
: A modular condo rack. GERALD CHIN, DENTIST.
go molly | Meet Molly outside Chin's
molly: He says if I kick anything, it'll fall off.
: He shows her a napkin lettered W I N T E R M U T E in red. Her hand signs silence.
molly: Get us some crab.

@ finn case2 | Metro Holografix
+ kid@d molly@start:follow
> 43
: The junk seems to have grown, cooking down into a crystalline mulch of discarded technology.
reach blanket | Follow the girl with resistors in her hair
! hide kid
! show finn@host:sit
! follow molly off
! move molly seat
! pose molly sit
! put b
* c | The Finn's lunch | Pickled herring, flatbread, a tin ashtray heaped with Partagas butts.
: Molly passes a note. The Finn holds it like it might explode, leaves, and comes back grinning.
finn: It's an AI. Berne. Limited Swiss citizenship. Built for Tessier-Ashpool S.A.
finn: Wintermute is its recognition code. And if Yonderboy's right, it's backing Armitage.
molly: I paid Larry for one answer. Who's running Armitage?
finn: I got a little story about them. Haven't ever told anybody.
molly: He loves a story.

> 44
@ deane:smith smith guest | The Finn's story
+ jimmy@d
~ Smith | A fence who surfaces as an art dealer, the first man the Finn knew to "go silicon," his socket full of art history.
go jimmy | Hear out the burglar Jimmy
: Just down from a year in high orbit, Jimmy unwraps a bust. Cloisonné over platinum, seed pearls and lapis.
! fx headshow
smith: Contemporary. Melt it down.
jimmy: It's a computer terminal. It talks. Gears and little organ pipes.
: A melodious, inhuman voice pipes the figures of last year's tax return.
! exit jimmy start
gather c,desk | Trace the hallmarks
~ Provenance | Two Zurich artisans, a Paris enameller, a Dutch jeweler, a California chip designer. Commissioned by Tessier-Ashpool S.A.
! show ninja@c
> 45
ninja: It is my duty to return a mechanism of great beauty taken from the house of my master.
? The visitor waits, calm and polite.
- Hand over the head.
  : Smith names a low price. It is paid from a numbered Swiss account.
- Ask who sent him.
  ninja: How much did you expect to obtain?
.
ninja: And who brought you this piece?
: Smith told him. Within days Jimmy was dead.

@ finn case2 b | Metro Holografix
+ finn@host:sit molly@seat:sit
finn: My cowboy cracked their lawyers' ice. Freeside. They own damn near the whole spindle.
~ Tessier-Ashpool S.A. | A clan run as a corporation. No share traded in a century. Cloning, cryogenics. The founder hasn't been seen in thirty years; the mother died in a lab accident.
finn: The Villa Straylight. Tip of the spindle. Strictly private.
> 46
molly: Wonder what happened to that little ninja.
finn: On ice. Thaw when needed.
molly: Side gig for you. Armitage's database. Crack it.
case: London.

@ train case2 | A trans-BAMA local
+ sarariman@a officegirl@b
~ The local | Grit sifts from the tunnel roof. Missionaries edge toward three office techs with metallic eyelids.
reach d | Ride to your stop

@ sprawl:predawn case2 | The station exit
go ad | Look up at the hologram
: A blunt white spindle. FREESIDE. WHY WAIT? In the corner, small as a coin: T-A.
~ The Gentleman Loser | Case's nineteenth summer, nursing expensive beers among the hopefuls, watching the cowboys.
> 47
dixie: I'm like them big old lizards. Two brains. Hit that black stuff and ol' tailbrain just kept going.
~ Lazarus of cyberspace | McCoy Pauley's surplus Russian heart, implanted in a wartime prison camp, finally killed him. He kept it because he needed its beat for timing.
reach far | Walk home to the loft

@ loft:night case2 | The loft
+ molly@onbed:lie
: A transparent cast on her leg, eight derms along her wrist.
task jack @desk | Slot the construct and jack in
: Exactly the sensation of someone reading over his shoulder.
dixie: Hey, bro.
case: It's Case, man. Remember?
dixie: Miami, joeboy, quick study.
task hold 0.8 | Disconnect and reconnect him
dixie: You got me hung, Jack. Who are you?
case: Dix, you are a ROM construct. Got me?
dixie: If you say so. Who are you?
case: Case.
dixie: Miami. Joeboy, quick study.
> 48
case: We're gonna slide over to the London grid. You game?
dixie: You gonna tell me I got a choice, boy?

# 6 | Corto
> 48
@ loft:night case2 desk | The loft
dixie: You want you a paradise? Check Copenhagen, fringes of the university section.
run copenhagen
dixie: There. The blue one. Entry code for Bell Europa.
dixie: Kids'll steal the new ones tomorrow.
end
dixie: Here. I'll do it for you.
task key 5 | Catch the Flatline's timing
dixie: Big deal. No ice at all.
hosaka: Video recordings of postwar military trials. Central figure is Colonel Willis Corto.
: A face fills the screen. The eyes are Armitage's.

@ loft:night corto desk | Screaming Fist
: You are Colonel Willis Corto. Three years of training for this run.
run kirensk
: Nightwings blossom from their capsules high over the frozen steppe.
: Moonlight in jags of silver on the rivers below Kirensk.
> 49
: Unarmed, stripped to carry a console man and Mole IX, the first true virus.
radio: Through the ice. Ready to inject.
! fx emp
: The pulse guns fire. Electronic darkness.
: Then the lasers. Corto and his dead console man fall out of a Siberian sky.
end
~ Helsinki | A commandeered gunship, gutted on landing by Finnish reservists. Surgeons in Utah. Blind, broken, eleven months of dripping tubes.

@ suite:ward corto bed | Utah
+ aide@a
go aide | Listen to the visitor
aide: Show trials in Washington. Ripe for a scandal. You'll need eyes, legs, extensive work.
corto: I'll testify as I am.
aide: The trials are televised, Colonel. They need to reach the voter.
: Rebuilt and rehearsed, his testimony saved the three officers who buried the reports on Kirensk.
~ M Street | Over lunch the aide warned him about talking. Corto killed him at the table and walked out into a cool September.
> 50
~ The long fall | Lisbon, Marrakesh, Singapore, Thailand, California, the ruins of Bonn, a bank in Wichita. Then, one day, everything went gray.
: A nameless catatonic in an institution near Toulon. An experiment with microcomputers. He was its only cure.

@ loft:night case2 bed | The loft
+ molly@onbed:lie
! sfx ring
go phone | Answer the phone
armitage: We're going to Istanbul. Tonight. Finn will handle your deck.
! pose molly sit
molly: I could do with another night at Chin's. 'Stambul never changes. Bad old town.

@ train:dawn case2 seat | The airport train
+ molly@seat2:sit
molly: Same when we came for you. L.A. to Macau. I played fantan in the Lisboa while he crossed into Zhongshan.
: Red beacons warn aircraft off a fusion plant. Dead grass in the cracks of old freeway.
> 51
: The sun rises on the landscape of his childhood, broken slag and rusting refineries.

# 7 | Istanbul
> 51
@ alley:istanbul case2 | Beyoğlu, in the rain
+ molly@g:follow
car: This was formerly the prosperous European section of Ottoman Istanbul.
case: So it's gone downhill.
case: How come Armitage flies alone?
molly: 'Cause you get up his nose. You're getting up mine.
reach far | Ride on to the Hilton

@ phones case2 | Istanbul Hilton
+ finn@chair molly@start:follow
molly: Christ. Rat in a business suit.
go finn | Collect the key from the Finn
finn: This town sucks. I gotta check out some guy's implants.
case: How about my deck?
finn: Observe the protocol. Ask the boss.

@ suite:istanbul case2 | Morning
+ molly@onbed:lie
go window | Look out at the rain
> 52
: Letter writers shelter in doorways. A black Citroen unloads five officers in rumpled green.
! sfx ring
case: I think I work better if I know more about what I'm doing.
armitage: You know as much as you need to. Maybe more. A caller in fifteen minutes. Terzibashjian.
case: We got a Jersey Bastion coming up.
! pose molly sit
molly: You got an ear for language. That's the eye on Riviera.
! move molly a
! pose molly none
! pose molly none
! show terzi@door
! walk terzi c
: Three tiny cups of coffee, three sticky sweets. He removes his mirrored glasses.
terzi: Else we make the tünel infinity, mirror into mirror. In Turkey there is disapproval of such modifications.
molly: It's my show, Jack. Tell us about your man.
terzi: Fener, Küçük Gülhane Caddesi 14. He performs at the Yenişehir Palas Oteli.
> 53
terzi: Worst, how you say in Ingiliz, the sub-lim-in-als.

@ alley:istanbul case2 | Through the rainy streets
+ finn@start:follow terzi@a:follow
car: On our left is Kapalı Çarşı, the grand bazaar.
: The Finn looks the other way, at scrapyards where headless statues lie stacked like firewood.
terzi: He has one lung, boosted. Cyclists fall near him. Always a scorpion beside the brake lever.
finn: What he imagines, you see. He could narrow it to a pulse and fry a retina.
terzi: In Turkey, women are still women.
finn: She'd have you wearing your pride for a bow tie.
case: Means shut up.
reach far | Continue to the Spice Bazaar
~ Riviera's habit | A dependency he can't work without. "We'll get him a new pancreas or something."

> 54
@ bazaar case2 | The Spice Bazaar
+ finn@start:follow terzi@start:follow
: Green ironwork from the age of steam. A thousand suspended ads.
go horse | See what the Finn is pointing at
finn: It's a horse, man. You ever see a horse?
: Embalmed, its legs worn bare by decades of hands.
* a | Spice, software, perfume | The market dates to 1660. Now it sells code alongside saffron.
go cafe | Wait in the old café
terzi: Come. He is moving. Each night he buys from Ali. Your woman is close.
reach exit | Slip out the back

@ alley:dark case2 | Behind the bazaar
+ finn@b terzi@g
case: Can't see a thing.
terzi: Quiet.
! show riviera@spot
terzi: Now!
! fx spot
: A white beam pins a slender blond man. He crumples.
! hide riviera
! fx burst
: Something two meters tall, eyeless, with a round mouth of black bristles, hauls itself out of his body.
> 55
! hurry terzi spot
fight phantom*2 | Hold your ground against the horror show
! fx dark
! sfx gunshot
! fx spot
! show riviera@spot:lie molly@e
! move terzi door
! put h
! move finn f
finn: You were watching the show, right? Not the meat that got tossed aside. Real cute.
molly: A Nambu. Nice gun.
: Terzi clutches a ruined hand.
go riviera | Help carry Riviera out
~ Afterward | The Finn and a giant named Mahmut take Riviera away. Molly shoves Terzi into a Citroen: "Run into you again and I'll kill you."

@ garden:topkapi case2 | Topkapı, predawn
+ molly@start:follow
molly: Used to be the sultan's palace. Now it's a museum. Like Finn's shop. Diamonds, swords, John the Baptist's hand.
> 56
* statue | Iron deer | Black iron deer rust in the frosted grass of the Seraglio.
go statue | Tell Molly the Corto story
case: I figure Wintermute pulled him out of it.
molly: Built him up from go. The guy has no private life. Sits and stares at the wall.
molly: How smart's an AI?
case: As smart as the Turing heat lets 'em get.
molly: Jockeys all the same. No imagination.
go pond | Walk to the carp pond
! sfx splash
molly: That's Wintermute. We're out where the ripples are too wide to see the rock. I want you to talk to it.
> 57
case: Can't be done.
molly: Ask the Flatline.
~ A compulsive Judas | Riviera betrays everyone who trusts him. Three years here, eighteen people sold to the secret police.
molly: Guess I'd better take out some insurance on our friend Peter.

@ suite:istanbul case2 | The Hilton
+ armitage@b
armitage: Time to pack.
case: What kind of climate?
armitage: They don't have climate. Just weather. Don't get too smart. Those sacs are starting to show wear.
! exit armitage door
go table | Read the brochure
: FREESIDE. WHY WAIT?

> 58
@ phones case2 | The Hilton lobby
+ riviera@shop armitage@shop2 matron@b
~ Peter Riviera | Thirty, stateless, a forged Dutch passport. A product of the rubble rings around the core of old Bonn.
: Riviera browses fake Byzantine fragments as if nothing had happened.
case: I bet you're flying right now.
go vend | Find cigarettes at the end of the pay phones
task key 3 | Feed in the lira coins
! sfx ring
go phones | Answer the nearest phone
: Faint harmonics. A sound like wind.
wintermute: Hello, Case. Wintermute. It's time we talk. Don't you want to talk, Case?
! sfx hangup
> 59
! fx phones
reach a | Walk back past the rank of phones
: Each one rings in turn, only once, as he passes.
`;
