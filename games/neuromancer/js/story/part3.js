// Part Three: Midnight in the Rue Jules Verne (chapters 8-12, pages 59-91)
export default `
# 8 | Zion | Part Three · Midnight in the Rue Jules Verne
> 59
@ train:plane case2 seat | First class to Paris
+ molly@seat2:sit riviera@a:sit armitage@c:sit
~ Archipelago | Torus, spindle, cluster. Freeside is banking nexus and pleasure dome, Las Vegas and the hanging gardens of Babylon, home of the Tessier-Ashpool clan.
: Something flickers in the depths of his bourbon.
! sfx slap
molly: No games, baby. Play that subliminal stuff around me and I'll hurt you.
armitage: That's right, Peter. Don't.
: The briefest flash of a black rose, thorned with chrome. Riviera falls asleep smiling.
molly: Hope you don't get SAS.
> 60
~ Up the well | The JAL shuttle out of Orly. Piped koto, then gravity like a great soft hand. No smoking in orbit.
molly: Change of plan. We're taking a taxi out to Zion cluster.
case: What's that mean?
molly: Rastas. Founded by five workers who refused to go back down the well.

@ zion case2 | Zion cluster
+ molly@a aerol@b
: A patchwork hull scrawled with symbols and welders' initials.
aerol: You be fine, mon.
molly: Up. You gonna kiss the deck next? Help me string this.
gather ring1,ring2,ring3 | String the cables and hang the yellow sheets
> 61
~ Dub | A mosaic cooked from vast libraries of digital pop. Worship, Molly says, and a sense of community.
! show armitage@hatch riviera@c
! near riviera 2.6
! near armitage 3.4
! near molly 2.2
case: Where were you when it needed doing?
! fx trout
: A small trout swims out of Riviera's mouth, trailing impossible bubbles.
riviera: In the head. I'm no good with my hands.
: His palms double. Four arms, four hands.
molly: Just the harmless clown, right?
armitage: Eighty hours here. You two acclimatize to zero gravity.
go nest2 | Call Riviera for a meal
! move riviera nest2
! pose riviera lie
: Asleep inside a revolving halo of small white cubes, spheres and pyramids.
armitage: Your adrenaline's up. Learn to work with it. Practice. Now.
> 62
task jack | Jack in from the freefall corridor
dixie: I'm dead, Case. Had enough time on this Hosaka to figure that one.
case: Bother you?
dixie: What bothers me is, nothin' does.
~ The other thumb | Dixie's story of Elroy in the Siberian camp, whose amputated thumb itched. "It's the other thumb." The construct's laugh is a stab of cold.
dixie: Do me a favor, boy. When it's over, you erase this thing.
run zerog
dixie: Same old Fission Authority. Don't matter where the deck sits.
end
go aerol | Offer Aerol the trodes
~ Aerol's tale | A baby no longer than a finger sprang from his forehead and ran into the hydroponic forest. "Not bullshit," says Molly. "More like poetry."
case: Try it. ... What'd you see?
aerol: Babylon.
! exit aerol hatch
go riviera | Check on Riviera
! pose riviera sit
> 63
: A jewelled snake coils round his arm and a pale scorpion waits in his palm. Then both are gone. Another little show to dress up his habit.
riviera: Get high yourself, Case?
case: I had to give it up.

@ zion case2 holo | The briefing
+ armitage@holo4 molly@holo2 riviera@holo3
! fx holo
armitage: Freeside. Casinos here. Hotels, big shops. Blue areas are lakes. The higher you climb, the lower the gravity.
molly: They race bicycles up there. I'm an avid cyclist.
armitage: This end is the Villa Straylight. Every approach kinked. A single entrance, dead center, zero gravity.
> 64
armitage: Peter arranges an invitation. Then he gets Molly in.
riviera: I need to plan a wardrobe, you see.
gather holo,ring3 | Learn the streets: Desiderata and Rue Jules Verne
: Sores bloom across Armitage's face. Even Molly laughs.
riviera: Sorry.

@ zion:night case2 nest | Late in the sleeping period
+ molly@e:crouch
! sfx blades
: She is through the yellow sheet before he knows she's cut it.
! show maelcum@f
molly: Don't you move, friend.
maelcum: Steppin' Razor. I Maelcum, sister. The Founders wan' converse with you an' cowboy.
go hatch | Follow Maelcum in the dark

@ founders case2 c | The Founders' chamber
+ f1@f1:float f2@f2:float molly@a:float maelcum@b:float
: Two old men float in a painted jungle, brittle from too many years outside gravity.
f2: Steppin' Razor.
molly: How come you don't talk the patois?
f1: I came from Los Angeles. Long time ago, up the well and out of Babylon.
> 65
f1: A voice came out of the babel of tongues. It played us a mighty dub.
f2: Call 'em Winter Mute.
f1: Thirty hours before you docked. We are to send Maelcum with you, in his tug Garvey.
? The Founders are uncertain.
- "That's an AI. It just cooked up music you'd like." {blunt}
  case: That's an AI. It just cooked up music you'd like.
  f2: Babylon mothers many demon!
- "What did the voice ask?"
  case: What did the voice ask?
  f1: That we help you. You may serve as a tool of the Final Days.
.
f1: We send Aerol too, in Babylon Rocker, to watch over Garvey.
f2: Measure twice, cut once.
f1: Jah love, sister.

# 9 | Flatline
> 65
@ garvey case2 web | The tug Marcus Garvey
+ maelcum@pilot molly@web2
: A steel drum nine meters long, built around an old Russian air scrubber daubed with Lions of Zion.
> 66
molly: How long to Freeside?
maelcum: Don' be long now. Time, it be time.
molly: You done anything about our pal from Berne?
: He tells her about the phones in Istanbul.
molly: How come you hung up? Scared? Do it now.
task jack @deck | Jack in
dixie: Sure I tried to crack an AI. First time I flatlined. Out by Rio. White cube.
> 67
case: Tessier-Ashpool?
dixie: Tessier, yeah. Hit the first strata and that's all she wrote.
case: Any reason not to look at the one in Berne?
dixie: Not unless you got a morbid fear of death.
run berne
: The cool intricacy of Zurich commercial banking.
dixie: Up. It'll be high.
dixie: Don't look like much, do it? Just you try and touch it.
dixie: Knows we're here.
dixie: Back off, fast. Jack out!
end
! fx dark
: The dark came down like a hammer.

> 68
@ alley:rain case hide | ?
: Rain. Coils of dead fiber optic. No money, no jacket.
reach start | Find your way back to Ninsei

@ arcade case | The arcade, a Friday
+ linda@linda:work sailor@sailor:work
go linda | Find Linda
: She's deep in Wizard's Castle.
linda: Hey. Look wet. You made me blow my game. Seventh level dungeon and the vampires got me.
case: How long since you seen me?
linda: It's a put-on, right? ... Come on. We'll get you something to eat. It's good to see you, man.
! sfx crack
! fx freeze
! hide linda sailor
> 69
: Gone. A yellow candy wrapper drops to the floor.
case: She was here! I had a smoke, a bed, her. You listening?

@ ninsei:empty case arcade | Ninsei, deserted
go a | Pick up what's lying at your feet
: Cigarettes and a book of matches. JULIUS DEANE IMPORT EXPORT.
case: Okay. I hear you.
go deane | Climb to Deane's office

@ deane:empty case door | Deane's office
go guest | Cross to the empty desk
task hold 1 | Take the revolver from under the desk
case: All this is getting kind of old.
task aim | Put a round through the desk
! sfx gunshot
! show deane@c
deane: You needn't do that, old son.
> 70
deane: If you use that, it takes me hours of your time to make another spokesperson. I'm sorry about Linda. This is built from your memories. I slipped.
case: This is the matrix. You're Wintermute.
deane: Don't confuse the mainframe in Berne with the entity. I arrange things for Armitage. Corto is stable for another day or so.
deane: What you think of as Wintermute is part of another, potential entity. Like one lobe of a severed brain.
case: You got to Corto through that micro in France?
deane: Yes. And I assembled the file in London. I prefer situations to plans.
> 71
deane: Armitage won't hold together much longer. I'm relying on you, Case.
? The revolver is heavy in your hand.
- Lower it.
  : You want to. You find you can't.
- Fire.
.
! sfx gunshot
! hide deane
! fx flash

@ garvey case2 web | Marcus Garvey
+ maelcum@a molly@web2
maelcum: Mon, I don't like this. EEG flat as a strap. Forty second.
molly: It's something these guys do.

# 10 | Kuang Grade Mark Eleven
> 71
@ freeside case2 | Rue Jules Verne, Freeside
+ molly@start:follow
: Customs is mostly proving your credit. The first thing he sees is a Beautiful Girl coffee franchise.
molly: Welcome to the Rue Jules Verne. If you have trouble walking, look at your feet.
~ Lado-Acheson | Sunlight pumped along a two-millimeter armature, wrapped in a recorded Cannes sky.
> 72
* furs | Paris furs | "Grown on a collagen base, but it's mink DNA."
molly: It's a pipe. They flush tourists through and keep the cash.
reach hotel | Get to the Intercontinental

@ suite:freeside case2 | The Intercontinental
+ molly@window2
go window | Step out on the balcony
: A glass cliff over cold mist and rapids. Bright hang gliders skim the spray.
molly: We were gonna come here once. Here or someplace in Europe.
case: We who?
molly: Nobody.
! fx dark
: Sleep brings edited segments of memory. Deane. Linda. The bag of ginger.
> 73
: What if Deane had Linda killed on Wintermute's orders?

@ alley:summer case | A dream of his fifteenth summer
: A fifth-floor walk-up. On the window frame, a gray paper wasp nest.
go window | Knock the nest down
task aim | Knock it loose
go hide | Approach the broken nest
: The spiral factory inside. Stepped terraces of cells, egg to larva to wasp. A machine for making wasps, hideous in its perfection.
> 74
: And worked into its side, as though the wasps had made it: T-A.

@ suite:freeside case2 | Morning
+ molly5@a
: Molly has coated him in bronzer. There wasn't enough for one foot.
case: You think that looks real?
molly: Looks like you tried. Me, I'm exotic. Got the straw hat to prove it.

@ meadow case2 | The roof meadow
+ molly5@table2:sit
go table | Join Molly for breakfast
molly: And it was like real? Like simstim?
case: Real as this. Maybe more. What's that smell?
> 75
molly: The grass. Smells that way after they cut it.
! show armitage@table3:sit riviera2@table4:sit
riviera: Molly, love, you'll have to dole me out more of the medicine.
armitage: Give it to him.
riviera: I have an audition this afternoon.
armitage: So do you, Case. Get fitted for a vac suit and get out to the tug.
run scooter
: An elevator to the hull, a miniature train, gravity falling away.
aerol: Strap in, mon.
end

> 76
@ garvey case2 web | Marcus Garvey
+ maelcum@a
maelcum: I take delivery of Babylon goods for you. Thas part of some gun?
case: No. But it's a weapon. It's a virus.
maelcum: Not on this boy tug, mon.
hosaka: Kuang Grade Mark Eleven penetration program. Optimal against existing military systems and artificial intelligences.
case: It's Chinese? ... Who owns the outfit that sent it?
run ladder
hosaka: Bockris Systems, Frankfurt. Owned by Reinhold Scientific, Berne.
: Three more jumps up the ladder. Tessier-Ashpool.
end
> 77
case: So Wintermute's paying us to burn it. What goes?
dixie: Motive problem, with an AI. Not human.
case: Are you sentient, Dix?
dixie: Feels like I am, but I'm really just ROM. Your AI might write you a poem. Still ain't human.
dixie: My guess, you're cutting the hardwired shackles that keep this baby from getting smarter.
dixie: Every AI ever built has an electromagnetic shotgun wired to its forehead.
dixie: Hot damn. It's a slow virus. Six hours for a military target.
> 78
dixie: Sure we can run it. Unless you got a morbid fear of dying.
case: Sometimes you repeat yourself.
dixie: It's my nature.

@ meadow case2 | The roof meadow, later
: A rainbow-winged microlight climbs the curve of the world.
case: I miss the old buzz. God, I miss it.
go pool | Order sushi by the pool
! show cath@pool2
cath: Don't tell me. You're a gangster, right? I'm Cath.
? Give her a name.
- "Lupus."
  case: Lupus. It's Greek.
- Say nothing, then "Lupus."
  case: ... Lupus.
.
cath: Are you really a gangster?
case: I'm looking for something that still works on me.

> 79
@ suite:cath case2 | Cath and Bruce's room
+ cath@a bruce@b
bruce: Can't you sue them? Malpractice?
* window | Tally Isham | Five huge transparencies shot at the Sense/Net Pyramid, the day after the panic.
cath: It was bad there, Lupus. The day after those terrorists put something in the water.
case: Yeah. Terrible thing.
bruce: We might have something the surgeons never heard of.
: A bright blue derm, and a bad idea he takes anyway. It slips past everything the surgeons built.

@ suite:freeside case2 | The Intercontinental
+ molly@onbed:sit
molly: I let you out of my sight for two hours. You're gonna be in sad shape when it wears off.
case: Doom and gloom. All I ever hear.
molly: It won't last.
case: That's what's so unnatural about it.

# 11 | The Doll
> 80
@ resto case2 | Vingtième Siècle
+ molly@seat2:sit armitage@seat3:sit
: The smallest, most expensive of the floating restaurants.
go seat | Take your seat
armitage: Case, what's wrong with you?
case: Something I ate.
task steady 2.5 | Try to lift your glass
molly: Gimme that. They raise a whole animal for years. This isn't vat stuff.
! fx dim
host: Le Restaurant Vingtième Siècle proudly presents Mr. Peter Riviera.
! show riviera@stage
! fx cabaret
riviera: Tonight, a new work. The title is "The Doll."
> 81
riviera: I dedicate it to Lady 3Jane Marie-France Tessier-Ashpool. And to another lady.
: A shabby room drawn in frozen moonlight. An iron bed, a bare bulb.
riviera: I'd always lived in the room. I couldn't hold her in my mind.
: Piece by piece he conjures a figure. The nails are burgundy.
> 82
: It is Molly, as Riviera imagines her. Her real face is blank.
: The dream extends its blades.
reach deck | Get out
: He kneels at the rosewood rail over the lake. What Riviera dreams, you get.
~ Dreaming real | As a teenager Case watched it done under East Side streetlights, with a van of gear. Riviera needs nothing.
! hide molly riviera
! fx cabaret 0
go seat3 | Go back inside
: Armitage holds a wineglass snapped clean at the stem.
> 83
armitage: She's gone to prepare. You'll be together during the run. Get some sleep, Case.
! exit armitage start
! show jane@box
! cam box
: On a private balcony, a sharp, watchful face, fixed on the empty stage. Then gone.
! hide jane
! cam off

@ suite:freeside case2 | Room 335W
: Her bag is gone. No note. Beyond the glass, the shops of Desiderata.
task hold 0.8 @bar | Switch off the window hologram
task dial @window | Call Marcus Garvey
maelcum: Yo?
case: Put your modem on my Hosaka and turn the deck on. I need some help.
hosaka: You are speaking from a heavily monitored location.
> 84
case: Forget the ice. Dixie, find Molly. Be as blunt as you want.
run records
dixie: No sooner said. Rose Kolodny. Checked out.
dixie: Gimme a few minutes to get a fix.
end
! fx jarre
! show zone@window
: The glass fills with the empty Jarre de Thé, red neon to infinity.
zone: Case, baby, you lose your mind? The Flatline's ringing bells all over Freeside. It's outside the profile.
case: Tell me where she is and I'll call him off.
zone: You figure it was me told Deane to kill your Linda. I didn't. She loved you. You couldn't handle it.
task force 1 @window | Hit the glass
zone: Don't damage the hands, man. Soon you punch deck.
> 85
! hide zone
! fx jarre 0
dixie: Got an address. Weird ice for a nightclub.
: He sits a long time, savoring the new thing. The treasure. Rage.
~ A ride | Bruce has a red Honda trike. "I knew he was a gangster," Cath calls.
run trike
bruce: That level's the cubicles. Number forty-three.
cath: You expected, Lupus?
case: Not really.
end

@ cells case2 | Below the nightclub
+ desk@desk
: Six turns down a spiral of floral iron, through a club humming with real biz.
go desk | Get past the desk
> 86
desk: Number thirty-five.
go c35 | Try thirty-five
: Blue light. A voice in German, eyes on automatic pilot behind a neural cutout. He backs out.
go c43 | Knock at forty-three
! sfx bolts
! show molly@in43
! fx hurt
: She hits him before the door is open.
molly: You're an idiot. How'd you open those locks? Breathe in. Count to four.
molly: Wintermute's briefing me on Straylight. The run's tomorrow.
case: Why'd you run?
molly: If I'd stayed I might've killed Riviera.
> 87
molly: This wiring cost a fortune. I paid for it in a place like this. They cut out your mind and sell your time.
molly: My wiring fought the cutout. Memories leaked through. The house found out, and things got worse.
molly: One night I woke up and someone was dead. I made sure it ended there. The house has wanted me dead since.
> 88
molly: Riviera hit a nerve. I guess it wants me to hate him. He's already in Straylight, 3Jane's guest.
case: You gonna kill him?
molly: He's going to die. Soon.
case: Maybe I hate it.
molly: Maybe you hate yourself, Case.

# 12 | Midnight
> 88
@ freeside:night case2 | Rue Jules Verne
: Overhead, a gambler's zodiac: playing cards, dice, a top hat, a martini glass.
* news | Newsstand | Dozens of glossy covers, this month's simstim stars.
* lamp | Butterfly drone | A gossamer microlight banks over the mesa. Part of Freeside security. Controlled from Straylight?
* bar2 | The bars | Hi-Lo, Paradise, le Monde, Cricketeer, Shozoku Smith's.
go bar | Pick the smallest, most crowded bar

@ chat:emergency case2 | Emergency
go c | Lean on the wall with a beer
> 89
: He feels for the knot of rage. It began in the arcade, when Wintermute took Linda's ghost away.
case: Numb.
: Years of it. Now this small warm coal.
! show cath@e
! walk cath b
cath: Gangster. Bought this on the way. The comedown's bad? Then you need another.
cath: You're Yakuza, aren't you? How come you got all your fingers?
case: I never screw up.
> 90
cath: That girl you're with walks like Hideo. 3Jane's family retainer. Her father owns Freeside.
? Keep her talking.
- "How do you know aristos like that?"
  case: How do you know aristos like that?
  cath: She likes to party. Bruce and I make the circuit.
- "Where's she get bored?"
  case: Where's she get bored?
  cath: Straylight. It's a real castle. Pools and lilies, all stone and sunsets.
.
go a | Pick up what fell from her purse
: A white origami crane.
cath: Hideo gave it to me. I always get the necks backwards.
: Before he can object she presses another blue derm to his wrist.
! fx rush
> 91
reach door | Pull away and get outside
cath: You ripoff!

@ freeside:night case2 bar | Rue Jules Verne
! fx rush
reach mid | Stagger out into the street
! fx stars
! fx rush 0
: The constellations slide together into a single portrait in stars. The face of Linda Lee.
: Every face on the street is raised. The lights go out. A ragged cheer.
! sfx bell
: Somewhere an old European bell. Midnight.
gather bench,lamp,d | Walk until morning
: A park bench. White moths around a streetlight. A robot gardener striped black and yellow.
: He still has his anger, like finding your wallet untouched after a mugging.
reach hotel | Go back to the hotel

@ suite:freeside case2 | The Intercontinental, dawn
+ michele@sofa:sit roland@sofa2:sit pierre@b
michele: Turing. You are under arrest.
`;
