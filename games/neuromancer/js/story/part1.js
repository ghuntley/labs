// Part One: Chiba City Blues (chapters 1-2, pages 1-25)
export default `
# 1 | The Artiste | Part One · Chiba City Blues
> 1
~ Neuromancer | Adapted from the novel by William Gibson, who dedicated it to Deb, "who made it possible, with love."

@ ninsei case | Ninsei, Night City
: The sky above the port was the color of television, tuned to a dead channel.
: Night City. No official name, a strip of old streets between the docks and the arcologies. Ninsei is its heart.
* coffee | Beautiful Girl | A franchised coffee shop. You will see that sign again, much farther from home.
go chat | Push through the crowd to the Chatsubo

@ chat case | The Chatsubo
+ ratz@keeper girl@left sailor2@right aussie@a:talk
patron: Me, a habit? Call it a medical condition. Chronic shortage.
: A Sprawl voice, a Sprawl joke. The Chat caters to career expatriates. A week at this bar and you might not catch a word of Japanese.
go bar | Take a place at the bar
: Ratz fills a tray of draft Kirin. His teeth are a web of East European steel and brown decay.
ratz: Wage came by earlier. Two Joe boys with him. Looking for you, perhaps, Case?
? What do you tell Ratz?
- Shrug it off. {shrug}
  : You shrug. The woman beside you giggles and nudges you.
- "Wage can get in line." {brash}
  case: Wage can get in line.
.
: His antique arm whines. Army surplus out of Russia, seven functions in a shell of grimy pink plastic.
ratz: Always the artiste, Herr Case. Your medium is the deal that smells a little off.
case: Somebody's gotta be funny around here. Sure isn't you.
case: Isn't you either, sister. Zone's a close personal friend of mine.
: She makes the softest possible spitting sound. But she leaves.
! exit girl door
case: What kind of creep joint are you running? Man can't have a drink.
> 2
ratz: Ha. Zone shows a percentage. You I let work here for entertainment value.
! fx hush
: One of those strange instants of silence descends, as though a hundred conversations reached the same pause.
ratz: An angel passed.
aussie: Nerve-splicing's a Chinese invention! Mainland surgeons every time, mate.
case: Now that is so much bullshit.
~ The Fall | Case is twenty-four. At twenty-two he was a console cowboy, trained by McCoy Pauley and Bobby Quine. He stole from his employers and tried to fence it in Amsterdam.
> 3
: They only smiled. In a Memphis hotel they burned out his nerves with a wartime toxin. Thirty hours of hallucination. The body was meat, and Case fell into the prison of his own flesh.
~ New Yen | Old paper currency, illegal in Japan, passing from hand to hand through the world's black markets. Case spent all of his on two months of Chiba clinics. The surgeons admired the damage and shook their heads.
> 2
: A year here and he still dreams of cyberspace.
run dream
: Bright lattices of logic unfolding across that colorless void.
: And every night you wake clawing at temperfoam, reaching for a console that isn't there.
end
ratz: I saw your girl last night. Miss Linda Lee.
case: I don't have one.
ratz: Nothing but biz, artiste? She was good for you. You used to laugh. Push your art too far one night and the clinics will sell you off in pieces.
case: You're breaking my heart, Ratz.
go door | Pay and leave

> 3
@ ninsei case chat | Two blocks west of the Chat
* d | Tokyo Bay | Beyond the docks, gulls wheel over drifting shoals of white styrofoam. The quartz floods drown even the Fuji Electric hologram.
go jarre | Walk two blocks west to the Jarre de Thé

@ jarre case | Jarre de Thé
: Mirrors on every wall, each framed in red neon. A double espresso, and the old habit riding underneath it.
go seat | Sit alone at a table
> 4
: In his first month here he killed three people over sums that once would have seemed ludicrous.
~ Final solitaire | Night City runs like an experiment with a thumb on fast-forward. Stop hustling and you sink. Move too fast and you break the surface. Case has grown careless. He no longer bothers to carry a weapon.
: He found her one rainy night, in an arcade.

@ arcade:memory case | A rainy night, months ago
+ linda@linda:work
: Holograms burn through blue haze. Wizard's Castle. Tank War Europa. The New York skyline.
go linda | Cross the arcade to her
: Scarlet on her cheekbones as the castle burns, azure when Munich falls, gold as a cursor strikes sparks in a canyon of towers.
: Gray eyes rimmed with smudged black paintstick.
~ Across the Bay | Hovercraft tickets, rain along Harajuku, children in white loafers and clingwrap capes. At midnight in a pachinko parlor she held his hand.

> 5
@ jarre case seat | Jarre de Thé | pose=sit
: A month of his world turned those startled eyes into wells of need. He watched her come apart like an iceberg calving.
~ Shiga stalls | Along Shiga they sell mantises beside tanks of blue mutant carp and crickets caged in bamboo.
: The black ring in his cup trembles. Dated decor: Japanese traditional and pale Milanese plastic, fogged by a million bad nerves.
! show linda@door
! walk linda seat2
! pose linda sit
linda: Hey. Case, good buddy. I been lookin' for you, man.
: Faded French orbital fatigues, sleeves ripped out, new white sneakers. Dark hair tied in printed silk that might be circuitry or a city map. She is twenty.
linda: You sleepin' okay, Case? You look tired.
case: Who sleeps around here?
linda: Wage. He wants to see you with a hole in your face. Mona told me. Her new guy's one of Wage's boys.
case: I don't owe him enough.
linda: Half the street owes him. Could be he makes an example out of you.
case: You got anywhere to sleep?
> 6
task hold 1 | Fold a fifty and pass it under the table
linda: You need that, honey. You better give it to Wage.
case: Take it. I got more coming.
: A lie. The New Yen vanish into a zippered pocket.
linda: You watch your back, man.
~ Sanpaku | A millimeter of white beneath each pupil. Looking back through the door, he sees her eyes in a cage of red neon.

@ ninsei case jarre | Friday night on Ninsei
+ sarariman@b
: Yakitori stands, massage parlors, the electronic thunder of an arcade.
go sarariman | Step aside for the sarariman
: A Mitsubishi-Genentech logo tattooed on his hand. If it's real, the implant in his blood will get him rolled straight into a black clinic.
! exit sarariman start
~ Outlaw zone | Some say the Yakuza keep Ninsei as a historical park. Case suspects burgeoning technology needs an unsupervised playground.
: Last week he held back one of Wage's shipments and sold it at a wider margin.
> 7
~ Wage | Nine years in Chiba, one of the few gaijin dealers with links beyond Night City. Genetic material and hormones trickle down a ladder of fronts.
go shop | Stop at the sailors' shop window
: Watches, flick-knives, manriki chains. And shuriken, chrome stars on scarlet ultrasuede, stamped with dragons and yin-yang.
case: Julie. Time to see old Julie. He'll know.
: Cheap chrome stars. The only constellation he steers by now.
go deane | Find Julius Deane's warehouse

@ deane case | Julius Deane Import Export
~ Julius Deane | One hundred and thirty-five years old. His DNA is reset in Tokyo every year, his suits cut in Hong Kong. Pink quartz lenses in spidery gold.
* clock | The Dali clock | Its face sags to the concrete. Hologram hands follow the distortion and never tell the right time.
* b | Neo-Aztec bookcases | Dust, bulbous Disney-styled lamps, a scarlet Kandinsky-look table.
* modules | Shipping modules | White fiberglass, stacked high, giving off the tang of preserved ginger.
go door | Wait to be scanned
deane: You seem to be clean, old son. Do come in.
! sfx bolts
! show deane@desk:sit
go guest | Take the swivel chair
! put guest2
! pose me sit
> 8
: A brass lamp with a green glass shade. A vast steel desk littered with cassettes, printout and the parts of a clockwork typewriter.
deane: What brings you around, boyo? Try one. Ting Ting Djahe, the very best.
case: Julie, I hear Wage wants to kill me.
deane: And who told you so? Friends? One can never be quite sure who one's friends are.
? Press him.
- "He say anything to you?"
  case: He say anything to you?
  deane: Haven't been in touch, of late. He's an important connection, Case.
- "Does he want me dead, Julie?" {press}
  case: Does he want me dead, Julie?
  deane: Not that I know of.
.
: They might have been discussing the price of ginger.
deane: If it's unfounded, come back in a week. I'll let you in on a little something out of Singapore.
case: Out of the Nan Hai Hotel, Bencoolen Street?
deane: Loose lips, old son!
: He brushes the perfect knot of his pale silk tie.

@ ninsei case deane | Less than a block from Deane's
: It hits all at once. Someone is on his tail, and very close.
go boutique | Drift to the darkened window
: A surgical boutique, closed for renovation. Vat-grown flesh on imitation jade, tattooed with a glowing display.
> 9
task steady 2.5 | Study the reflection without turning
! show molly@tail
: There. Behind sailors in khaki. Dark hair, mirrored glasses, slender.
! hide molly
: And gone.
flee shiga molly | Run for Shiga

@ alley case | Rear of a Shiga sushi stall
+ shin@b
go shin | Find Shin
case: Rent me a gun, Shin?
shin: Two hour. You come back, two hour.
case: Got anything right now?
shin: Taser. One hour, twenty New Yen. Thirty deposit.
case: I need a gun.
shin: Two hour.

@ ninsei:late case shop | The air has teeth tonight
+ shopwoman@vendor
: Half the crowd wears filtration masks. He buys Yeheyuans with a chip in the name of Charles Derek May. His passport says Truman Starr.
case: I want to buy a weapon. Not a knife.
: A yellow box stamped with a coiled cobra. A steel tube, three telescoping springs, a bronze pyramid tip.
shopwoman: Cobra.
! hide shopwoman
go chat | Check the Chat for Wage

> 10
@ chat:late case | The Chat, Friday night
+ zone@d sailor@b
go zone | Beckon Lonny Zone over
: Zone drifts over in slow motion, lost in the hypnotic they call Cloud Dancers.
case: You seen Wage tonight, Lonny?
zone: Maybe in the Namban. Maybe two hours ago.
case: One of his boys thin, dark hair, black jacket?
zone: No. Big boys. Graftees. ... Cobra. You wanna hurt somebody?
case: See you, Lonny.

@ ninsei:late case chat | The tail is back
: Get desperate enough and Ninsei becomes a field of data. The dance of biz, information made flesh.
case: Go on, then. Last thing they'll expect.
reach arcade | Bolt across Ninsei into the arcade

@ arcade case | The arcade
: A ten-megaton hit on Tank War Europa. A hologram fireball mushrooms overhead.
! fx flash
reach hall | Cut right, up the chipboard stairs
! show officegirl@office:work
: Once he met a man called Matsuga up here with Wage. Behind the girl, a travel poster of Greece.
case: Get your security up here.
> 11
task force 1 @end | Kick in the far door as a decoy
! sfx crash
task force 2 @cell | Force the door of Matsuga's old office
: Dead fiber optics, food containers, a bladeless fan.
task force 3 @window | Punch out the plastic window
! fx alarm
: He flicks the cobra out and waits. For the first time in a long while, simple animal fear.
! sfx crash
: A scream. Footsteps, unhurried. They pass. Pause for three heartbeats. Return.
task still 2 | Hold your nerve
: His bravado collapses. Up, out, and falling.

@ alley case hide | Behind the arcade
: Soggy chipboard, a junked console. A head in the window, a glint of silver across the eyes.
> 12
molly: Shit.
: A woman's voice. Northern Sprawl.
task still 2.5 | Lie still for a count of twenty
: Later, Shin's cheap pistol with red dragon grips. The cobra goes in a dump canister.
go far | Limp away toward Baiitsu

@ coffin case | Cheap Hotel, off Baiitsu
+ clerk@clerk
~ Cheap Hotel | Ten stories of yellow brick. A plastic elevator lashed on with bamboo and epoxy, smelling of perfume and cigarettes. It always stops with a jolt.
: Green plastic turf. Six tiers of white coffins, ten to a side, under a roof that leaks.
go cell | Climb to Number 92

@ capsule case | Coffin 92
> 13
* cooler | The cooler | Dry ice wrapped in paper and a spun aluminum flask. Beside it, a Hitachi pocket computer holding three megabytes of hot RAM.
task dial @phone | Call the Hong Kong buyer
: Five rings. Nobody.
task dial 3 | Call Shinjuku
case: Snake Man there?
snake: Very good to hear from you. I've been expecting your call.
case: I got the music you wanted.
snake: We have a cash flow problem. Can you front?
! sfx hangup
case: Iffy. It's all looking very iffy tonight.

@ chat:dawn case | The Chat, an hour before dawn
+ ratz@back:sit kurt@keeper2
go ratz | Sit with Ratz
: Ratz drinks mineral water from a beer pitcher. Kurt tends the bar.
ratz: You look bad, friend artiste. Wandering in this portable bomb shelter. Listen to the fear. Maybe it's your friend.
case: Hear anything about a fight in the arcade?
ratz: Crazy cut a security man. A girl, they say.
case: I gotta talk to Wage.
> 14
! show wage@door joe1@door2 joe2@door3
! walk wage c
! walk joe1 a
! walk joe2 e
ratz: I think you are about to. Herr Wage. How great a pleasure.
: Sea-green Nikon eyes, gunmetal silk, platinum bracelets. Two Joe boys swollen with grafted muscle.
wage: How you doing, Case?
ratz: Gentlemen, I want no trouble here.
! sfx crunch
: The pink claw crushes a shatterproof Tsingtao ashtray.
joe1: You wanna try that thing on me?
! move kurt onbar
! pose kurt aim
ratz: Don't bother aiming for the legs, Kurt. Technically nonlethal.
case: Ratz, I owe you one.
ratz: Nothing, you owe me. You don't take anybody off in the Chatsubo.
? Wage spreads his hands.
- Draw the pistol. {drew}
  case: I hear you wanna do me.
  : The pink claw closes over the gun. You let your hand go limp.
- Keep your hands in your pockets.
  case: Word is you want me dead.
.
wage: What's this about me trying to kill you? You two, go back to the Namban.
! exit joe1 door
! exit joe2 door
! pose kurt none
wage: Who's saying I want you hit? Sounds like somebody's setting you up.
: Linda.
> 15
case: All I got. Five hundred if you move it fast. The rest was in some RAM. Gone by now.
wage: This'll square us. But you look hammered. Go sleep.
ratz: Go home. Artiste. Go home.

@ ninsei:dawn case chat | Dawn over Shiga
: Holograms vanish like ghosts. Thick coffee from a vendor's foam thimble.
case: Get out while you can, honey. This town's for people headed down.
: She just wanted a ticket home. She'd almost refused the fifty.
reach far | Walk back to Cheap Hotel

@ coffin case | Cheap Hotel
+ clerk@clerk
go desk | Face the desk clerk
case: Pretty lady came to visit. Fifty New ones? Silk, across here?
: The boy smiles and nods.
case: Thanks.
task lock 2 @cell | Work the damaged lock

@ capsule case | Number 92
+ molly@far:sit
molly: Close the hatch real slow, friend. Still got that Saturday night special?
case: That you in the arcade? Where's Linda?
molly: Hit that latch. ... She's gone. Took your Hitachi. Real nervous kid.
> 16
case: Sold the bullets back for half. Want some dry ice?
: The glasses are surgically inset. Burgundy nails. Black glove leather, a jacket that drinks the light.
molly: Why'd you pull that scene? I had to mess up a rentacop with nunchucks.
case: You aren't with Wage?
molly: I think you screwed up, Case. I showed up and you fit me into your reality picture.
molly: Name's Molly. My employer sent me to fetch you. Nobody's out to hurt you. Though I hurt people now and then. Wired that way.
case: I'm a pushover. No problem.
! sfx blades
: Ten double-edged blades slide from beneath the burgundy nails. She smiles. They withdraw.

# 2 | Screaming Fist
> 16
@ suite:chiba case | Chiba Hilton, twenty-fifth floor
+ molly@table
: After a year of coffins, ten meters by eight seems enormous.
molly: Get some coffee in you. Look like you need it.
go table | Pour a coffee
! show armitage@window
> 17
armitage: Case. My name is Armitage. Sun's up. This is your lucky day, boy.
? Pale blue eyes. A Special Forces ring in one ear.
- Throw the coffee at him. {coffee}
  : He ducks easily. Brown runs down the imitation rice paper.
- Set the mug down hard.
  : He doesn't blink.
.
molly: You're not going anywhere till Armitage has his say.
! move molly onbed
! pose molly sit
armitage: You missed the war. Leningrad. Kiev. Siberia. Cowboys like you were born out there. Screaming Fist.
case: Tried to burn a Russian nexus with virus programs. Nobody got out.
armitage: One unit made it back to Helsinki.
~ ICE | Intrusion countermeasures electronics. The first icebreakers, the Mole series, were written for the assault on the Kirensk nexus: a Nightwing microlight, a pilot, a deck and a jockey.
case: I'm no jockey now. That's where I live now.
armitage: Our profile says you're out of luck and out of care. It gives you a month.
armitage: Suppose I said we can undo what they did to your nerves?
> 18
case: I'd call you a liar. Then I'd ask the price.

@ garden:clinic case | A nameless clinic, Sunday afternoon
+ molly@pond2
: White boulders, green bamboo, black gravel raked into waves. A gardener like a bronze crab.
go molly | Join Molly in the courtyard
molly: Scared, Case. It'll work. He's paying them with the program that tells them how. Puts them three years ahead.
case: You're street samurai. How long you work for him?
molly: Couple of months. Funny. It's like I know you.
case: You don't know me, sister.
! fx kickcrab
: She kicks the crab onto its back with a silver-toed boot. It rights itself.
> 19
molly: He's got big money now. Or maybe something's on to him. I don't know who or what we're really working for.
~ Saturday | Ten hours of sleep and a pointless walk along the port fence, watching gulls beyond the chain link.
! show tech@gate
tech: If you'll come in now, sir, the anesthetist is waiting.
go gate | Follow the technician inside
run nerve
: Cold steel odor. Ice along the spine.
: Black fire finds the branching tributaries of the nerves.
surgeon: Hold still. Don't move.
: Faces from the neon forest. And the shuriken, his stars.
end

@ capsule:dark case | Wednesday, 2:43 AM
+ molly@a:sit
molly: Case? It's Wednesday. I can see in the dark. Microchannel amps in my glasses.
molly: They replaced your fluid, changed your blood. New pancreas, new tissue in your liver.
> 20
case: I gotta punch deck. I gotta know.
molly: Eight day wait, hotshot. Amsterdam, Paris, then back to the Sprawl.
case: How come you're not at the Hilton?
! fx fadeout
: The night closes over them. In the dark his hand finds the hard edge of her lenses.
molly: Don't. Fingerprints.
! fx fadein

@ chat case | The Chat, a weekday
+ ratz@keeper molly@start:follow zone@d
go bar | Leave word for Wage
case: You see Wage, tell him I got his money.
> 21
ratz: Luck changing, my artiste?
case: Too soon to tell.

@ deane case | Under the melting clock
+ molly@a
case: I got biz to cancel. People in Singapore, Shinjuku, Asakusa. Five minutes.
molly: Friends, sure. You want your smuggler to dig around on us.
deane: Your companion appears to be armed, old son.
molly: Five minutes. And try to figure out why I'm doing you the favor.
! exit molly start
! sfx bolts
! show deane@desk:sit
go guest | See Deane alone
: A snub revolver with taped grips comes out from behind the typewriter.
case: I need a history lesson, Julie. And a go-to on somebody.
> 22
case: Gaijin name of Armitage.
deane: A temporary arrangement with the Yakuza. The sons of the Neon Chrysanthemum screen their allies.
case: Screaming Fist.
deane: Great postwar scandal. The brass in McLean knew about the Russian pulse weapons. Sent them in regardless, just to see.
deane: One crew stole a Soviet gunship and fled to Finland. I sat it out in Lisbon. War does marvels for trade.
~ Settling up | At the Namban, Case pays Wage with Armitage's money while Molly grins, hoping one of the Joe boys will try something.

@ chat case bar | The Chat
+ ratz@keeper molly@left
molly: Wasting your time, cowboy. That new pancreas was built to bypass it.
> 23
: He tries anyway. Nothing happens.
molly: Where are the fights, Ratz?
ratz: Sammi's.
case: I hear they kill each other down there.

@ dome case | Sammi's
+ molly@start:follow fighter1@ring:guard fighter2@ring2:guard holo1@ring:guard holo2@ring2:guard
! fx duel
: An inflated dome behind a portside warehouse. Ticket stubs, sweat, concrete, and towering puppets of light.
go seats | Find a place on the tiers
! follow molly off
! move molly seats2
: Ten times life size, the knives glide through their arcs. Only the blowers and the fighters' breath.
case: I'll go find us some food.
* c | The crowd | Techs down from the arcologies. Company housing, company hymn, company funeral.
go stalls | Circle the dome to the food stalls
: Yakitori and two tall beers. Seven days and he'd jack in. Then the fear knots between his shoulders.
> 24
: What if none of it worked? What if it's all a dream?
! fx duelend
! show linda@b
: A red gout of light. The crowd rises screaming. And Linda Lee steps past, gray eyes blind with fear.
chase linda | Go after Linda
! fx laser
: A hair-fine line of red light. Someone trips him.
fight knifer | Fight off the knifeman
! sfx fletcher
: Molly's flechettes finish it. The boy topples.
! move linda pillar
! pose linda dead
go pillar | Find her
: At the foot of a concrete pillar. One white sneaker lies beside her head. The crowd chants a winner's name.
reach dark | Keep walking. Feel nothing.
! show molly@d
! walk molly dark
molly: Fight's over, Case. Friends of your tight friend. They got onto her when she tried to fence your RAM.
> 25
molly: Cheaper to kill her and take it.
case: Who sent them?
: She hands him a blood-flecked bag of preserved ginger.

@ port:dawn case | The port
+ molly@start:follow armitage@dock
go dock | Board Armitage's hovercraft
: Chiba shrinks to the black edges of the arcologies, and then the mist takes that too.
`;
