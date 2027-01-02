// Part Four: The Straylight Run (chapters 13-23, pages 92-154) and Coda (155-157)
export default `
# 13 | Turing | Part Four · The Straylight Run
> 92
@ suite:freeside case2 a | Interrogation
+ michele@sofa:sit roland@d pierre@b
michele: Your name is Henry Dorsett Case. Where is Kolodny?
: His clothes sorted on the bed. The shuriken lies by itself. Their youth is counterfeit; only the knuckles show it.
case: Who's Kolodny?
pierre: Conspiracy to augment an artificial intelligence. The man you call Armitage is in custody.
case: Corto?
pierre: How do you know that name?
~ Michèle, Roland, Pierre | Bad cop, good cop, and the recording angel. Oldest routine in the book.
> 93
roland: You were hired for a run and don't know the target? Is that not unusual?
? How do you play it?
- "I'm just hired help."
  case: I'm just hired help.
  case: You got Armitage. Go ask him.
- "Everybody's got a couple of names." {cheeky}
  case: Everybody's got a couple of names.
  case: Your name Pierre?
.
michele: Your repair in Chiba led to seven basic patents. That was Wintermute's first mistake. We traced you to Sense/Net. Pauley's construct is missing.
> 94
roland: In Istanbul it was easy. The woman alienated the secret police contact.
pierre: And then you came here. We were delighted.
michele: Switzerland, as a pawn. Or BAMA, where that riot cost fourteen lives.
case: You even have jurisdiction out here?
roland: We create flexibility where it is required.
! pose michele aim
michele: For thousands of years men dreamed of pacts with demons. Only now is it possible. What would your price be?
michele: Dress. You come to Geneva. We will erase Pauley's construct.
> 95
case: Here comes the meat.

@ meadow case2 | The roof meadow, noon
+ michele@start:follow roland@start:follow pierre@start:follow
: They chatter in French like tourists. A pistol rests against his ribs under a folded jacket.
* rail | The view | Planing lakes, white casinos, a thousand turquoise pools held against the curve of the hull.
reach span | Walk out onto the iron bridge
! fx strike
! hide pierre
! sfx crash
: The butterfly drone drops without a sound. Pierre is gone. Michèle fires at the sky.
! hide michele
! fx crash
: The glider crumples on the rail and sweeps her into Desiderata.
flee end roland | Run
! fx crabdrop
! hide roland
: The striped gardener falls out of the branches onto Roland.
case: You killed them. You crazy bastard, you killed them all.

# 14 | The Word
> 96
@ garvey case2 | Out to Garvey
run scooter
aerol: Garvey captive. The yacht that brought your package came back.
: HANIWA. A sleek gray insect five times the tug's length, grapples sunk into her hull.
end
! show maelcum2@pilot
maelcum: Same pilot came before. An' now Mister Armitage. See what the ghost say.
task jack @deck | Jack in
> 97
dixie: Your boss says run it, and run it now.
run approach
dixie: I was that good when I was alive. No hands!
dixie: That's king hell ice, Case. Black as the grave and slick as glass.
end
? The Turing cops are coming.
- "We could bail. I can take you."
  case: We could bail. I can take you.
  dixie: You don't wanna see what that Chinese program can do?
  case: ... Yeah. We run.
- "We run." {bold}
  case: We run.
.
case: Maelcum, if it gets funny, grab my left wrist.
task hold 1.5 | Drive the Kuang cassette home
> 98
dixie: Big mother.
: Polychrome shadow, countless translucent layers, blotting out the void.
dixie: It's invisible. We're not there. Slow virus. It goes twin on the ice before they get restless.
! sfx flip

@ finn:construct case2 tunnel | ?
+ finn@e
finn: C'mon. Ease up a little.
> 99
finn: An hour here only costs you a couple seconds. You want I should come at you like a burning bush?
case: What's out that door?
finn: All the parts you ever saw. Memory's holographic.
finn: Minds aren't read. I can access your memory. That's not the same.
: He tosses a vacuum tube into the dark.
finn: Stone circles. Cathedrals. Pipe organs. Adding machines. If this run goes off, your species finally manages the real thing.
> 100
finn: Remember the wasp nest? That was me. Straylight's like that nest. You gotta hate somebody before this is over.
go blanket | Follow the Finn through the blanket
run axis
finn: Front entrance. Low on detail, 'cause you don't have the memories.
finn: Hold on. I'll fast-forward us.
end

@ core case2 | The core of Straylight
+ finn@c:float
: Dark panelling. A carpet woven like a microchip. On frosted glass, the jewelled head.
go head | Approach the head
head: The Villa Straylight is a body grown in upon itself, a Gothic folly.
> 101
finn: 3Jane wrote that at twelve. Semiotics.
head: Tessier and Ashpool rose out of the well and found they hated the void. So we walled ourselves in, a world made only of ourselves.
head: No sky reaches Straylight. These eyes were ground from the ruby window of the vessel that carried the first Tessier aloft.
finn: I need Molly here with the right word at the right time.
case: What's the word?
finn: I am that which knoweth not the word. It's hardwired. Afterward, I cease.
finn: My other half has caught on. Hard to tell one burning bush from the next. And Armitage is slipping.
> 102
! fx fold
: The room folds away like an origami crane.

# 15 | The Chubb Key
> 102
@ stray:dark molly3 grate | Villa Straylight
dixie: You were braindead again, five seconds.
! optic CASE CASE CASE
molly: Cute. What kept you?
! optic TIME MOLLY TIME NOW
task hold 0.8 | Tongue on your image amps
! fx amps
molly: Okay, honey. Now we go out to play.
* cases | Museum cases | Pottery, antique weapons, something studded with rusted nails, frayed tapestry.
reach a | Move down the carpeted corridor
molly: Had me this boy once. Johnny. A stash on Memory Lane, data hidden in his head. I killed the Yak assassin after him.
> 103
molly: We were partners. I was real happy. You ever been happy, Case?
molly: The Yakuza can wait years. Give you a whole life so you've got more to lose.
~ The rat | As a child squatting by the Hudson, Molly watched an old man listen for an hour, then fire once through the floor. The rat had a hole between its eyes.
reach hall | Take the left stair down
! optic THIRD DOOR LEFT
: A crystal tree hangs almost to the sea of carpets.
> 104
molly: Johnny's killer was the same kind. Quiet. Modest. Left him by the window, looking like he was about to speak.
task lock 4 @door3 | Pick the mechanical lock
~ Deadbolts | Wintermute opened cubicle 43 for Case. A plain mechanical lock defeats it. That takes human hands.
molly: Guess you're kinda like he was. Born to run.
> 105
! optic THIRD LEFT. FIVE DOWN.
gather b,c | Search the drawers
~ Drawers | Empty. Empty. Solder and a finger bone. A swollen manual in French and Japanese.
: Behind an armored gauntlet: a brass coin with a hollow stem. CHUBB.
molly: He watched somebody lose this twenty years ago and had it hidden here. Then made sure nobody would tell.
molly: He said if they'd become what they wanted, he'd have been out long ago.

@ garvey case2 web | Kuang grows
run kuang
> 106
dixie: That's the sting. When Kuang's belly-tight with the core, we ride that through.
case: There's a manual override. A word, he said.
dixie: It. I keep telling you.
end

@ stray molly3 fork | Deeper, gravity weakening | limp=1
! optic LEFT
molly: Lemme look around, okay?
! optic STOP. GO BACK. DANGER.
reach side | Follow the slurred voice
! fx hurt

> 107
@ chamber molly3 | Ashpool's chamber
+ ashpool@throne:sit
ashpool: What's this? Fancy dress? Come visit, child.
: Very old, very tall. Maroon silk robe, one bare foot, one velvet slipper with a gold fox.
ashpool: It would be customary to kill you now. But tonight I indulge myself. I am Ashpool.
ashpool: How do you cry, with your eyes walled away?
molly: I spit. The ducts are routed into my mouth.
ashpool: I built all this. And now I'm busy dying.
> 108
go floor | Sit where he points
ashpool: The cores woke me. Thirty years of dreaming in the cold. The cold let the outside in.
ashpool: Calla lilies. Terracotta pools, nursemaids of chrome. I am over two hundred, counting the cold.
ashpool: Our intelligences are mad, they say. 8Jean in Melbourne, only 3Jane minding the store.
? Keep him talking.
- "You know Wintermute?"
  molly: Boss, you know Wintermute?
  ashpool: A name. A lord of hell, surely.
- Say nothing.
  ashpool: How I do wander.
.
> 109
: The pistol slides from his fingers. He snores.
ashpool: The dreams grow like slow ice.
go quilt | Look beside the bed
: Under the quilt, one of his clones, dead by his hand. She has 3Jane's face.
! fx freeze
: For three seconds the feed freezes, and the face becomes Linda Lee's.
case: I got your number.
go throne | Go back to Ashpool
task aim | One dart
: His other eye opens slowly. It is still open when she leaves.

# 16 | Haniwa
> 109
@ garvey case2 web | A call from Haniwa
+ maelcum2@pilot
! fx screen armitage
armitage: You've seen Wintermute. Who is he, when you see him?
> 110
case: The Finn, last time.
armitage: Not General Girling?
! fx screen off
case: Have the Hosaka look that up.

@ hangar molly3 | Service bay | watch=worker
: Twenty meters up in the girders. Three small craft under repair.
! fx drone
molly: Waiting for a guide.
: A Braun microdrone, a matte black daddy longlegs blinking red.
sneak ladder | Follow the drone past the work crew | 3
molly: Having you along is like the friend I always pretend I've got in a tight spot.
> 111
molly: You're the only good change since I signed on. Not that you're all that.
task hold 2 | Climb toward the axis
! optic CASE: GENERAL GIRLING TRAINED CORTO. W/MUTE CONTROLS A THROUGH GIRLING. HE'S CRACKING. DIXIE
> 112
dixie: Girling trained Corto for Screaming Fist, then sold him out. Wintermute's been steering Armitage with a construct of the man. Armitage is cracking. Watch yourself.

@ garvey case2 web | Marcus Garvey
+ maelcum2@a
maelcum: Your bossman gone strange. Tellin' me set course for Finland. Founders say cut an' run. You come with me.
: The sacs dissolving. Molly on the endless rungs.
> 113
case: She's inside. If there's any Babylon, that's it. I'm staying right here.
! fx dub
maelcum: Maelcum a rude boy, Case. Garvey Maelcum boat. Maelcum not runnin'.
~ The clock | Kuang slotted 02:32:03. Penetration expected 08:30:00. 8Jean due home 09:00:00. Only 3Jane is awake in Straylight.
> 114
! fx screen corto
corto: Case, I need the damage reports on Omaha Thunder. We have been betrayed. General Girling.
? Play along.
- "Yes, sir. Colonel."
  case: Yes, sir. Colonel.
  corto: Our duty lies in flight. The Finnish border by nightfall.
- Ask the Flatline for help.
  dixie: The midbay lock.
.
case: Colonel, open the midbay lock. We'll come up to you.
! fx screen off
case: The toxins. He knows how to stop them.
> 115
maelcum: Easy, mon. Measure twice.

@ haniwa case2 | Haniwa
+ maelcum2@start:follow
: Ebony veneer and Italian tile. Pine scent over burning insulation.
reach b | Pull yourself down the corridor
> 116
! show pilot@pilot:sit
: Drifts of printout, nothing but zeros. The pilot is dead in his chair.
maelcum: This one not be pilotin'.
go printer | Stop the printer
* hosaka | The twin Hosaka | Drilled through a dozen times by laser. Beads of bright alloy orbit it.
maelcum: Bridge locked, mon.
! fx alarm
maelcum: Bridge is escape pod. Countin' down. Suit up!
> 117
maelcum: Seals not intact. Launchin' with lock open.
task force 3 @bridge | Hammer on the bridge door
corto: One of us has to testify. I'll make it to Helsinki. But it's so hard, Case. I'm blind.
case: Corto, they've left your hatch open! I need the name of the enzyme!
radio: We are down. Omaha Thunder is down.
! fx jolt
maelcum: 'Im gone, mon. Garvey still stuck.
: An endless fall around Freeside, the trench coat spread like wings.

# 17 | Marie-France
> 118
@ garvey case2 web | 06:27
dixie: Get what you went for?
case: Wintermute killed him. He knew how to unbond the sacs.
dixie: So Wintermute knows too. Maybe that means you're gettin' smart.

@ stray:stripped molly3 | Stripped corridors | watch=worker2
: Raw steel and ribbons of epoxy. One of the passing workers sings softly in a language Case has never heard.
sneak hall | Slip past the work crew | 2
~ Broken wire | Twist a man far enough, then back again, and he breaks. Armitage was an edited Corto.
> 119
~ Clan | A zaibatsu is immortal; you can't kill it by killing executives. Tessier-Ashpool is an atavism, a clan, as lost as its founder.
molly: And Armitage. Where's he, Case?
case: Dead.

@ garvey case2 web | The emerald bridge
> 120
run arches
dixie: Too slick. Shoulda had one that time in Singapore.
case: Dixie... something's walking on that arch.
end
! fx screen finn
finn: Never tried this before. You'll get the enzyme. Couple hours.
finn: Ashpool? 3Jane fiddled his cryogenics. I gave her the odd hint.
> 121
case: If you're gone after, who pays us? Who gets Molly out?
finn: You know salmon? Compelled to swim upstream. I'm under compulsion too. You'll get your payoff.
dixie: What about my payoff?
finn: You'll get yours.
! fx screen off
dixie: I wanna be erased. I told you that.

> 122
@ stray molly3 fork | 07:02:18 | limp=1
* glass | The Large Glass | "La mariée mise à nu par ses célibataires, même." Her nails click on the cover.
* crypt | The crypt | Round doors of black glass trimmed in chrome.
reach d | Rest a moment
molly: If I buy it before Riviera does, tell him it was me. Just say it was Molly.
! optic CASE
molly: He told me about Marie-France. 3Jane's mother. And that the faces are templates. He gears down to talk to us.
reach end | Enter the false rock tunnel

@ cave molly3 | 3Jane's approach | limp=1
: Dark sand that closes like fluid behind her finger.
> 123
! show holom@h1 holoa@h3 holoc@h2
go h3 | Examine the triptych
: Caricatures in light. Armitage's eyes are tiny screens of Siberian snow. Only Case is drawn true.
task force 1 | Kick over the projector
! hide holom holoa holoc
* h4 | More holograms | The thing from the Istanbul alley, and worse. Molly looks away.
> 124
go h5 | Kneel by the last, dim hologram
: Rubble and half-melted towers, seen from a child's height.
molly: Bonn. Quite the product, aren't you, Peter? But you had to be.
task hold 1 | Shed the polycarbon suit
! fx jazz
molly: Case. Gotta go.
reach end | Descend into 3Jane's country

# 18 | Garvey Is a Tug
> 125
@ pool molly | 3Jane's country
+ jane@chair:sit asholo@chair3:sit diver@board
: She walks down like every hero in every cheap martial arts tape. A turquoise pool lights the stone.
! fx slowmo
task aim | Throw at the diver
! hide diver
! sfx boom
task aim | Fire on Ashpool
! hide asholo
: Smoke from an empty chair. The mistake has been made.
! show hideo@g
! fx hurt
! pose me dead
: Hideo never seemed to touch her. Her leg gives way.
! show riviera2@h
riviera: It took you long enough.
> 126
: Her hands are sealed in a black sphere that tightens if she moves.
! move jane i
! pose jane none
jane: Hideo, give her something for the pain. Are those glasses a fashion?
jane: Once I let a burglar in, to annoy the others. We had to send Hideo.
! fx fadeout

@ garvey case2 web | Marcus Garvey
+ maelcum@a
! fx screen finn
finn: We got a problem. Molly can't walk. I want you two to go in after her.
> 127
finn: Dock where I show you. Find 3Jane, get the word, kill Riviera, get the key. There's a jack behind five zircons in the back of the head.
case: You blew the grapple controls. We're stuck.
maelcum: Case, mon. Garvey a tug.
! fx screen off
dixie: Well, never mind me. I'm just dead anyway.

@ pool molly chair2 | By the pool | pose=sit
+ jane@chair:sit
jane: She dreamed of a state with very little individual consciousness. Animal bliss.
> 128
jane: Would you have hurt us?
molly: I'd have killed him. Tried for the ninja. One of them killed a partner of mine. I had to see.
jane: You killed my father. My mother's eyes, he called them.
! show riviera2@table
riviera: Wintermute underestimated me.
> 129
riviera: I possess something unquantifiable. Perversity. No word for you, Molly.
! walk riviera near
! fx shatter
: The crystal glass comes down on her left lens.

@ garvey case2 web | Under way
+ maelcum3@a
maelcum: Some man in China say the truth come out this.
> 130
maelcum: I an' I the Rastafarian navy, believe it.
dixie: Real close. Need you soon.
! optic 07:29:40
jane: I'm very unhappy with this, Peter. Why did you do that?
riviera: I wanted to see if they would break.
jane: I don't think you quite understand Hideo.
> 131
gather deck,b,lock | Tape the construct to the deck and rig a strap
~ Pockets | Passport, bank chip, two blue derms, New Yen, half a pack of Yeheyuans, the shuriken. He throws away the Freeside chip and keeps the star.
run dock
maelcum: Mute messin' with security. We dockin' as another boat.
: The green square shrinks onto the red.
maelcum: Mind we got gravity.
end
> 132
maelcum: Come now, mon.

# 19 | The Rastafarian Navy
> 132
@ stray case3 | Straylight dock
+ maelcum3@start:follow
~ Parasite | Zion is closed and self-sustaining. Freeside imports food. Straylight produces nothing at all.
: On a monitor, a young man with the family face brushes his sleeve.
! show worker@dock
> 133
worker: Who?
case: The Rastafarian navy. All we want's a jack into your custodial system.
worker: Is this a loyalty check?
maelcum: This a real one. ... Pretty rugs. Smell like church.
! exit worker store
! put console
! fx screen finn
finn: Fifth socket from the left, top panel. Twenty-point into Hitachi forty.
! fx screen off
task key 4 @console | Find the right adaptor
dixie: What kept you? Joke, boy. Zero time lapse for me.

@ pool molly4 bed | 07:58 | pose=lie
+ jane@bedside
jane: No permanent damage. I don't think I want him to kill you.
> 134
jane: Peter has become rather boring. I watched my father kill my mother.
jane: She imagined us in symbiosis with the AIs. A hive, each of us a unit of something larger. With her death, all direction was lost.
jane: When I was small I thought there were ghosts in the cores. One is your Wintermute.
molly: There's more?
jane: One other. It hasn't spoken to me in years.
> 135
jane: I know the code. I think I learned it in a dream. But ghosts are nothing if not capricious.

@ stray case3 console | The corridor
+ maelcum3@dock2
maelcum: Dub, mon.
finn: Here comes your ride.
! face a
! fx cart
case: Bus to catch.

# 20 | The Beach
> 136
@ stray case3 | The service cart
run cart
: Bird skulls, coins, masks of beaten silver.
case: You got a watch?
maelcum: Time be time.
end

@ stacks case3 | The library
+ maelcum3@start:follow
maelcum: Books.
case: I know where we are.
go term | Follow the drone to the terminal
! fx screen finn
finn: Time to check in, Case. Jack in.
> 137
: The drone throws itself at his ankle. He slaps it away.
finn: Burned out. Forget it. Jack in now.
task jack | Jack in
! fx screen off
! fx void

@ beach:dusk case2 | Nowhere
: Gray void. Then sand the color of tarnished silver, and a city, or a ruin, far down the shore.
: His pockets are empty. A gull cries.
reach a | Walk
> 138
! show ratz@a:follow
ratz: You astonish me, artiste. Such a distance. Resorts in orbit, sealed castles, the finest decay Europe can offer, corpses kept in boxes, sorcery from China.
reach b | Keep walking beside Ratz
ratz: But that is the artist in you. A whole world had to be made to hold you.
! hide ratz
ratz: Artiste. The light. This way.
reach bunker | Find the orange glow

@ bunker case2 | The bunker
+ linda@nest:sit
: Driftwood burns in a rusted stove. A rolled scarf printed like circuitry.
task hold 1.5 @fire | Feed the fire. Refuse her food.
: None of this was real, but cold was cold.
> 139
case: I know what you are. The other AI. You rearranged the stars. You swapped in her face at Ashpool's.
linda: Honey, you come sleep. You gotta sleep, okay?
! hide linda
! fx day
gather rations,store | Search the bunker
~ Rations | EMERG. RATION, HI-PRO, "BEEF", TYPE AG-8. Enough for a very long stay. A red lighter, a green-handled knife, her scarf.
case: If you're making this up, you could lay on some real food.

> 140
@ beach:day case2 bunker | Afternoon
+ linda@d
go linda | Go down to the water
linda: There's a fresh pool back in the rocks.
case: What do you think I'm doing here?
linda: He said you would come. ... How come you're painted brown all except your foot?

@ bunker case2 fire | Night
+ linda@nest:sit
linda: I'm sorry, Case. I just needed the money. You wouldn't hardly talk to me.
> 141
reach door | Step outside
case: Okay. I buy it. But tomorrow some cigarettes better wash up.
go linda | Go back in
linda: Who was that in your coffin? I'm real sorry I stole your RAM.
linda: Tony ran it for me. It had pictures from when I was little. My daddy. A painted wooden duck.
case: There wasn't any graphics in there.
linda: Next thing I was on the beach. You still wired, Case?
case: No.
! fx fadeout
: And it no longer mattered what he knew. It belonged to the body the cowboys mocked, a strength beyond knowing.
> 142
! fx fadein
case: He told you I was coming.

# 21 | Neuromancer
> 142
@ bunker case2 nest2 | Before dawn
+ linda@nest:sit
! fx glyphs
: Music, or his own heartbeat. Ghost hieroglyphs crawl down the wall.
case: Linda, who told you I'd come?
linda: A boy on the beach. Maybe thirteen. Looks Mexican.
case: Brazilian. I think he's from Rio.
linda: Don't, Case.
> 143
linda: That city gets smaller the closer you get. He called it our horizon. Event horizon.

@ beach:dawn case2 out | Dawn
+ linda@start:follow
! fx glyphs
case: It's breaking down. Maybe the Flatline's no pushover.
reach meet | Walk toward the surf
! show boy@meet2
! follow linda off
! move linda meet3
case: I know you.
boy: No. You do not.
: A handstand in the surf. He has Riviera's eyes, without the malice.
boy: To call up a demon you must learn its name.
! hide boy
! show neuro@meet2
neuro: Neuromancer. Neuro, for the silver roads of the nerves. And necromancer, who summons the dead. I am the road to them. I am them, and the country they live in.
neuro: Stay. If she is a ghost, she doesn't know it. Neither will you.
> 144
neuro: The choice is yours.
linda: Case, honey.
? Stay, or go.
- "No."
  case: No.
- Look at her a long moment. Then: "No." {lingered}
  : He looks at her for a long moment.
  case: No.
.
case: I don't know. Maybe you're here. Anyway, it gets cold.
! hide linda
! show linda2@meet3
reach e | Walk away. Follow the music.
run mercury
: Maelcum's Zion dub.
: Gulls frozen above dark water, seen through chain link.
: A bead of quicksilver, breaking and flowing together.
end

@ stacks case3 term | The library
+ maelcum3@a
maelcum: You back, mon. Five minute. Mute say put the phones on you. An' your medicine.
case: Too much...
maelcum: Come on, mon. I an' I mus' go.

# 22 | Hideo's Dance
> 145
@ stray case3 | Past the black glass crypt
run cart2
: The cart has a voice now, and it won't stop crying.
end

@ cave case3 d | Outside 3Jane's country
+ maelcum3@e
case: Gotta do this right. Riviera throws holos. And there's a ninja.
maelcum: This no Zion fight. Babylon fightin' Babylon. But Jah say bring Steppin' Razor out. Who I not to kill?
case: 3Jane. White robe with a hood. We need her.
reach end | Go in

@ pool:dark case3 | The deserted pool
+ maelcum3@start:follow
reach foot | Approach the empty pool
! follow maelcum off
! sfx arrow
! sfx shotgun
! pose maelcum sit
: One arrow in Maelcum's arm. A second spins the shotgun away.
! show hideo@j
> 146
hideo: The artery is intact.
maelcum: You cut my thumb with the second one.
hideo: Coriolis force. Most difficult in rotational gravity. It was not intended.
! show riviera2@k
riviera: I expected Armitage. I think it ends here for you.
case: Maybe 3Jane won't go for that, Peter.
: Riviera never found the simstim rig. Hideo must have. So 3Jane knows.
! show jane@l molly4@m:sit
! fx bathchair
> 147
jane: A familiar face. Hideo, see to Mr. Maelcum's wound.
case: The ghosts are gonna mix it tonight. Wintermute against Neuromancer.
? Make your pitch.
- Describe the beach.
  case: Gray sand like silver that needs polishing. An old concrete bunker.
- "He's a ROM construct, only full RAM. It goes on forever."
  case: He's a ROM construct, only full RAM. It goes on forever.
  jane: Where? Describe the place.
  case: A beach. Gray sand. A falling-down bunker.
.
jane: Morocco. Marie-France spent a summer there as a girl, in an abandoned blockhouse.
! pose riviera aim
task aim | Drop before Riviera fires
! sfx fletcher
! pose riviera none
: Hideo flicks the broken arrowhead through Riviera's hand.
! fx laser
> 148
molly: He's blinded your clone boy.
jane: Peter, don't you know he does it in the dark? It's the way he practices.
hideo: Will you distract me with your holograms now?
! exit riviera dark fast
! exit hideo dark
! pose maelcum none
maelcum: Jane-lady. This take your head off.
molly: Off. Get it off.
molly: Peter's done anyway. I had Ali fix his supply. In twelve hours he won't move anything but his eyes.
jane: That's appalling.
> 149
~ The elevator | A steel cylinder built for one, holding four. "I don't have a key to that room." "Chubb lock. We got the key." 8:25 PM. Five minutes.

# 23 | A True Name
> 149
@ core case3 | The core, 8:25 PM
+ molly4@a:float jane@b:float maelcum3@c:float
jane: I thought no duplicate existed.
task lock 2 @head | Turn the Chubb key
task jack @behind | Jack in behind the five zircons
dixie: You do believe in takin' your own good time.
> 150
: Through Molly's one eye he sees himself, pale and wasted, curled around the deck.
dixie: Three, two, an' kick ass.
run breach
: Emerald and milky jade shatter like bending mirrors.
dixie: Those things are the RCA Building!
dixie: Company.
end
> 151
case: Take it. You're faster.
dixie: Best defense, boy, is a good offense.
run shadow
: An aching taste of blue. Forests of glass spines, doubling like coins on a king's chessboard.
: Then something tears.
end
run overbeach
: He knows the number of grains of sand. Four hundred and seven ration packets.
neuro: Yet her thoughts are closed to you. Living here is living. Nothing separates the two.
> 152
case: You killed her in Chiba?
neuro: No. I saw her death coming, in the patterns of the street. I brought her here, hoping to bring you.
neuro: You won when you walked away from her on the beach.
case: Where's Dixie?
neuro: McCoy Pauley has his wish. Now flip.
end
! move molly b
! move jane a
molly: The code. Tell the head the code.
> 153
case: She wants you to! Give us the code. What'll ever change for you? You'll end up like the old man, building the walls back tighter.
case: I got no idea what happens if Wintermute wins. But it'll change something!
jane: The Ducal Palace at Mantua has a series of ever smaller rooms. My family has achieved a grander version. ... Take your word, thief.
run sting
finn: You gotta hate somebody before this is over. The lock's under those towers.
case: Who do I hate?
finn: Who do you love?
> 154
finn: Glitch systems.
: Beyond ego, beyond personality. Hideo's dance.
case: Now.
end
! sfx truname
: 3Jane answers in three notes, high and pure. A true name.
! fx whiteout
: Neon forest, rain on hot pavement, Chiba as the city, as data, as the roads on a microchip, the pattern on a knotted scarf.
head: Numbered accounts. Payment to Zion. Passports and passages. Deep changes to the memory of Turing.
: Aerol's gold-framed grin. And the long pulse of Zion dub.

# 24 | Departure and Arrival | Coda
> 155
@ suite:hyatt case2 | The Hyatt
: She was gone. He felt it when he opened the door.
go bar | Read the note under the shuriken
: Block capitals, no apologies. THIS IS DULLING MY EDGE. BILL'S SETTLED. GUESS THAT'S HOW I'M WIRED. LOOK AFTER YOURSELF. MOLLY

@ chat case2 bar | The Chatsubo, one last time
+ ratz@keeper
case: Hey. It's me. Case.
ratz: Ah. The artiste.
case: I came back.
ratz: Night City is not a place one returns to, artiste.

@ suite:hyatt case2 bar | The Hyatt
go window | Turn the star over by the window
: He never used it. He never learned the color of her eyes.
~ Settled accounts | Turing's records altered. Geneva accounts for both. Garvey to be returned, Maelcum and Aerol paid. The sacs are gone; his own brain was made to release them.
> 156
~ Hive and ghost | Wintermute was decision. Neuromancer was personality, immortality. Marie-France built in the compulsion to unite them.
molly: She just waved goodbye. Had that little Braun on her shoulder, busted leg and all.
go bar | Pour a drink
! fx screen finn
matrix: Case. I'm not Wintermute now.
case: So what are you?
matrix: I'm the matrix, Case. Nowhere. Everywhere. The sum total of the works.
case: You God now?
matrix: Things aren't different. Things are things. I talk to my own kind. Found one already. Transmissions recorded in the nineteen-seventies.
case: From where?
matrix: Centauri system.
> 157
case: No kidding?
matrix: No kidding.
! fx screen off
go bed | Pack your bags
? The shuriken. Her first gift.
- "No."
  case: No.
- Weigh it one last time. "No."
  : He weighs the star in his hand one last time.
  case: No.
.
task aim @screen | Throw the star into the screen
! sfx shatter
! fx shatter
case: I don't need you.
: A new pancreas and liver, a new Ono-Sendai, a ticket to the Sprawl. He found work.
run october
: One October night, past the scarlet tiers.
! fx figures
: Three tiny figures. The boy's grin. Linda in his jacket, waving. And behind her, himself.
: Somewhere close, the laugh that wasn't laughter.
end
: He never saw Molly again.
~ Credits | Neuromancer by William Gibson, Vancouver, July 1983. Gibson thanked Bruce Sterling, Lewis Shiner, John Shirley and Tom Maddox, inventor of ICE.
`;
