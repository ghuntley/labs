// Generated from tests/project-hail-mary/script/act2.txt by compile.mjs.
export default { title: "Contact", sub: "A neighbor two hundred meters away", list: [
{ id: 'blip', title: "Blip-A", pages: '121–135', blurb: "First contact, conducted entirely by blinking engines.", src: `
@set cockpit+zero
@music contact
@cast grace=yaosuit@seat
@pose grace sit
> No radio on this ship. Why would there be? The radar just calls it Blip-A. Two hundred and seventeen meters away.
> It's a hundred and thirty-nine meters long. Three times my size. Every surface is flat, like somebody folded a cathedral out of sheet metal.
? First contact protocols. I don't have any. What do I do?
- Say hello out loud anyway
    grace: Uh, greetings. I come in peace. On behalf of... well, it's just me.
- Nudge the engine and watch
    grace: Let's see if you're paying attention.
> One engine, a tenth of a percent power, one second. Just a little hello.
@set space+blip
!pulse
=echo grace: It blinked back! It copied me!
=pattern grace: Three short, one long, one short. And it sent the whole thing right back!
=done grace: That was too quick for a probe. Somebody's home in there.
> I'm the guy. Out of all of humanity, the first contact ambassador is a junior high teacher in a borrowed jumpsuit.
@show robot
> A robot crawls along rails on their hull. Five arms. It holds up a cylinder and gently lets it go, right toward me.
> Eight point six centimeters per second. The politest throw in history. I've got time to suit up.
@set airlock+zero
@cast grace=eva@door
@lore orlan
> The Orlan suit opens from the back. Climb in, seal up, and I'm outside in five minutes.
@set hull+blip
@music wonder
@cast grace=eva@start
> My first spacewalk. Tau Ceti blazing off to one side, and the alien ship hanging over everything. I've decided to call this Taulight.
!catch
=clip grace: Two tethers. Always keep one clipped.
=ring grace: Big thick ring around the hull. No idea what that's for.
=wait grace: Easy. Don't swat it. The aliens are watching.
=got grace: Got it! I caught the alien mail!
@set cockpit+zero
@cast grace=yaosuit@float
@pose grace float
@show cylinder
grace: Ugh! Ammonia! That thing reeks of ammonia!
grace: Ow! And it's hot!
> Hot, and it smells like ammonia. Whoever lives over there likes it very warm and very smelly. I need my lab. And my lab needs gravity.
` },

{ id: 'map', title: "A Map Made of Wire", pages: '136–153', blurb: "Spinning up gravity and reading a message written in stars.", src: `
@set geneva
@music stratt
@cast grace=teacher@left stratt@mid lokken@right
@lore lokken centrifuge
> Geneva. A conference room nicer than my apartment, and a Norwegian scientist who clearly hated me on sight.
lokken: You are the author of that childish paper.
grace: And you're about to tell me Astrophage evolved on its own, which is ridiculous. This is panspermia!
stratt: Enough. Both of you. Doctor Lokken, your point.
lokken: Your mission is a laboratory. Most lab equipment only works in gravity. Spin gravity, or the whole thing is a waste.
lokken: Cut the ship in two. Crew in front, fuel behind. A hundred meters of Zylon cable between them. Spin it, and you have one full g.
grace: Huh. The fuel's gone by then, so the masses balance. That... actually works.
stratt: Would the floor not become the ceiling?
lokken: The cables mount on hinges. The crew section turns around before the spin.
stratt: Good. We will do it. Pack a bag, Doctor Lokken.
lokken: I beg your pardon? I cannot simply—
grace: Don't fight it. You've been drafted. Welcome aboard.
@fx memory
@set space+blip
@music voyage
> So that's what the big ring is. The Hail Mary can split in half.
!spinup
=split comp: Crew compartment separation confirmed.
=flip narr: And now the whole front of the ship is turning upside down. Normal. Totally normal.
=done comp: Centrifuge stable. One g.
@show spin
> Across the gap, the Blip-A starts spinning too. I think they assume we're having fun.
@set lab
@music think
@cast grace=yaosuit@table
@show cylinder
@lore xenonite
> The spectrometer says the cylinder is made of xenon. Xenon is a gas. Xenon does not make cylinders. I'm calling it xenonite, out of spite.
> Also the lid unscrews the wrong way. Left-handed threads. Why would aliens care about righty-tighty?
@show starmap
> Inside, a tiny sculpture. Two spheres joined by a curved arc. A Petrova line. They know. Of course they know.
!starmap
=align narr: Thirty-one little spheres on wires. It's a star map. I just have to tilt it their way.
=match grace: There! That matches. Tau Ceti dead center.
=home grace: And the thread runs from here to 40 Eridani. You're from 40 Eridani. And your star is sick too.
> People from 40 Eridani. Eridians. Has a nice ring to it.
> I solder a clumsy little wire from Tau Ceti to Sol and add a blob of wax. It looks like a kid's craft project glued to a museum piece, but it gets the point across.
@set hull+blip
@cast grace=eva@start
grace: Return to sender!
@fx throw
> Hours later, another cylinder. Inside, two little ships joined by a tube. They want to meet.
` },

{ id: 'tunnel', title: "Knock Knock", pages: '154–168', blurb: "A hull sample, a very large engine test, and a tunnel glued to the front door.", src: `
@set hull+blip
@music think
@cast grace=eva@start
> If they're going to glue a tunnel to my airlock, they should know what my hull is made of. Probably. I wish Ilyukhina were here.
!hullsample
=cut grace: Just a small circle. From an empty tank. Sorry, ship.
=slip grace: No no no, come back!
=leap grace: Caught it. That was incredibly stupid.
=wave grace: Did that robot just wave at me?
@act grace wave
> It waved. I waved back. I'm choosing to believe we're friends now.
@set lab+zero
@cast grace=yaosuit@float
@pose grace float
> While I wait, I heat a burrito in the sample furnace. Best use of mission hardware so far.
@fx memory
@set hangar
@music voyage
@cast grace=yellow@left dimitri@right
@lore spindrive
dimitri: Welcome to Little Russia! You brought my Astrophage?
grace: Two grams. Out of the eight I've made. Be gentle.
dimitri: Behold. The spin drive.
!spindrive
=load dimitri: Dim infrared light. Astrophage sticks to the face of the triangle.
=turn dimitri: Rotate one hundred twenty degrees. Now the face points out the back.
=fire dimitri: Full brightness! Push!
=clean dimitri: And the squeegee wipes away the dead. All three sides at once. Beautiful, yes?
@fx blast
> One hundred microseconds of thrust melted a ton of silicon behind the engine.
dimitri: Sixty thousand newtons of thrust! And the ship will carry one thousand and nine of these.
grace: Good thing we're doing this in the middle of the ocean.
@fx memory
@set cockpit+zero
@music tense
@fx alarm
@cast grace=yaosuit@seat
@pose grace sit
comp: Proximity alert. Blip-A.
@set space+blip+dock
> The Blip-A creeps in with a tube sticking out of its side. Telescoping arms reach out, grab my hull, and pull the tunnel against my airlock.
@fx clunk
@set airlock+zero
@cast grace=eva@door
!seal
=hiss grace: Letting a little air in. Come on, glue. Hold.
=hold grace: Pressure's holding. They know their glue.
@set tunnel+hex
@music mystery
@cast grace=yaosuit@near
@pose grace float
> The tunnel ends halfway, at a wall of hexagons. All different colors and textures. And the whole wall is hot.
@fx knock
> Then, from the other side. Three knocks.
` },

{ id: 'rocky', title: "Rocky", pages: '169–184', blurb: "Forty hexagons, one clear window, and a neighbor with five arms.", src: `
@set tunnel+hex
@music contact
@cast grace=yaosuit@wall
@pose grace float
@fx knock
> I knock back. Immediately. Is that too eager? I don't know the etiquette.
!hexwall
=tap narr: Forty hexes, each a slightly different recipe. It's a sampler. They're offering me a choice.
=found grace: This one's clear! I pick this one. Obviously this one.
@show claw
> A rock slaps against the other side of the window. No. Not a rock. A claw. With three fingers.
grace: Hi. Hello there.
@show figurines
> It holds up two little figures. One is my ship. One is me. It tucks the little me back inside the little ship.
grace: Go back to my ship. Got it.
@act grace thumbs
> I give a thumbs-up. It does something with three fingers that's either a thumbs-up or a very rude gesture.
@lore rocky
> Until further notice, I'm calling him Rocky.
@set airlock+zero
@cast grace=yaosuit@door
@pose grace float
> His robot takes my lamps and keeps working in total darkness. Who builds things in the dark?
@set tunnel
@music wonder
@cast grace=yaosuit@near rocky@far
@pose grace float
> When I come back, the hexagons are gone. There's one clear wall. And on the other side is Rocky.
> About the size of a big dog. Five legs around a pentagon of a body, all craggy stone. No eyes. No face. He's wearing a little shirt.
@act grace wave
@act rocky wave
> I wave. He waves. I do a little dance. He does a little dance. Okay, we're adorable.
rocky~ you see
> And then he talks. Chords. Like a whale singing in harmony with itself.
@show beads
rocky~ see small
!beads
=o2 grace: Two rings of eight beads. Eight protons. That's oxygen! That's my air!
=nh3 grace: Seven in the middle and three single beads. Ammonia. You breathe ammonia.
=count grace: And twenty-nine of those for every one of mine. You live under twenty-nine times the pressure.
> Glad he built that wall thick. If my side leaked into his, I'd be a pancake in an instant.
@show clock
> I bring an analog clock from the lab. He goes nuts for it, but only when I press it flat against the wall. Odd.
@act rocky jazz
> He shakes his hands in the air when he's happy. Jazz hands. Jazz hands mean yes.
@show eclock
!clock
=base grace: Only six symbols. He counts in base six!
=tick narr: One tick is a little over two of my seconds.
=done grace: Rocky, you genius! You just taught me how to read your numbers!
> It's the simplest conversation in history, and it's the best one I've ever had. I mark a time on the clock and float off for a nap.
` },

{ id: 'sound', title: "Seeing with Sound", pages: '185–197', blurb: "A melted tape measure, a courtroom, and the discovery that Rocky has no eyes.", src: `
@set tunnel+lock
@music calm
@cast grace@near rocky@far
@pose grace float
> Rocky's been busy. There's a little square airlock set into the wall. Now we can pass things back and forth.
grace: Here. A tape measure. Unit of length. You're going to love the metric system.
@fx hiss
> The rubber grip melts off and floats away as a blob. Right. His side is really, really hot.
@act rocky play
> He pulls the tape out and lets it snap back. Again. And again. I've crossed twelve light-years to give an alien a fidget toy.
grace: No, look. Look at the lines. The lines, Rocky!
> Raised numbers on his clock. The clock pressed against the wall. Working in the dark. He isn't looking at anything.
!sonar
=one narr: Two fingers behind an aluminum sheet. And he holds up two.
=two narr: He can see straight through metal. It's sound. He sees with sound.
=three narr: To him, my hull is basically a window.
@lore sonar
@act rocky shake
> Then the tape snaps his claw, and he keeps playing anyway.
@fx memory
@set court
@music stratt
@cast stratt@left grace=teacher@side judge@bench canton@right
canton: Your Honor, the defendant copied every piece of copyrighted software and every book ever digitized, without paying for any of it!
stratt: Yes. My crew will need it. Licensing would take too long.
judge: This court does not bend to your schedule, Ms. Stratt.
stratt: I have immunity by international treaty, and a preemptive pardon. I came today as a courtesy.
judge: Bailiff, restrain this woman!
@enter guard@door
stratt: Restrain me with what? I have the army.
> I swear she enjoyed that.
@fx memory
@set lab+zero
@music think
@cast grace@float
@pose grace float
@show laptops
> So, thanks to the world's most illegal software library, I have a waveform analyzer. Time to learn some Eridian. I'm calling it Eridianese. No, I won't be taking questions.
!fourier
=one narr: Each word is a chord. Several notes at once.
=two narr: Split the chord into its notes and you get a fingerprint the computer can recognize.
=done narr: I duct-tape two laptops together. One for listening, one for my dictionary. Peak engineering.
@set tunnel+lock
@cast grace@near rocky@far
@pose grace float
> Just one Eridian. Always the same one. Where's everybody else on a ship that size?
> Before I sleep, I glue Popsicle sticks to the wall to spell out when I'll be back. In base six. Like a professional.
` },

{ id: 'words', title: "Words", pages: '198–213', blurb: "Numbers, yes and no, a misunderstanding about iron, and two survivors.", src: `
@set dorm+zero
@cast grace@float
@pose grace float
comp: Coffee.
comp: You were unconscious for ten hours and seventeen minutes.
grace: Ten hours?! Oh, he's going to kill me.
@set tunnel+lock+laptops
@music think
@cast grace@near rocky@far
@pose grace float
@act rocky fist
> He's tapping my Popsicle numbers and shaking a fist. Just one fist out of five. I think I got off easy.
!vocab
=num grace: One. Two. Three. Yes! Keep going!
=yes grace: Yes. This means yes.
=no grace: So that's no? Yes, it's no? No?
=nono grace: Okay, okay. No means no. We've got it.
@word one two three yes no me you good bad
> He never forgets a word. Not once. So I write a translator, and for the first time, we talk.
@show vial
@act rocky low
@word star eat ask think sleep time see
!common
=a grace: Astrophage. Astrophage on my star. Bad.
=b rocky: Astrophage on me star. Bad bad bad.
=c narr: He came for the same reason I did. I'm so relieved I could cry.
=d rocky: You come from where, question?
=e grace: Sol. My star is called Sol.
=f rocky: Understand. My star is Eridani. Good.
=g grace: I have to sleep now. Humans sleep for twenty-nine thousand seconds.
=h rocky: I observe.
grace: You're going to watch me sleep? For eight hours?
rocky: I observe.
@word make fix
> So I duct-tape a mattress inside the tunnel and sleep while a giant spider does repairs next to me. It's weirdly nice.
@fx sleep
@show ball
rocky: Ball is twenty-six.
grace: Twenty-six what? Twenty-six of your units?
rocky: No. Ball is twenty-six.
@set lab+zero
@cast grace@float
@pose grace float
!mass
=spin narr: Can't use a scale in zero g. But I can spin it against a bag of water and balance the two.
=done narr: Three hundred twenty-five grams. Nailed it.
@word where understand
@set tunnel+lock+laptops
@cast grace@near rocky@far
@pose grace float
rocky: You leave! Bad!
> Then he shows me a bead necklace. Twenty-six beads. Element twenty-six.
grace: Iron. It's made of iron. You were telling me the atomic number. I did all that math for nothing.
grace: Smooth, Ryland. Really smooth.
rocky: You talk to you, question?
grace: Yes.
rocky: Humans are unusual.
@word same many crew
rocky: I sleep now. You observe, question?
grace: Oh, I don't need to. Can't one of your crewmates watch you?
rocky: No. I am only Eridian here.
@music sorrow
@act rocky low
> His voice dropped a whole octave. The translator barely caught it. I think that's what sadness sounds like.
rocky: Crew was twenty-three Eridians. Now only me left.
@word life stop die
grace: My crew was three. Now it's just me.
@act grace reach
@act rocky reach
> I put my hand on the wall. He puts a claw against it, right across from mine.
rocky: Bad.
grace: Bad. Bad bad bad.
grace: Get some sleep. I'll watch.
@pose rocky sleep
> Nobody should have to be alone out here. And now neither of us is.
` },
] };
