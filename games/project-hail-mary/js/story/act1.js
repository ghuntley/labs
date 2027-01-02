// Generated from tests/project-hail-mary/script/act1.txt by compile.mjs.
export default { title: "Alone", sub: "Waking up twelve light-years from home", list: [
{ id: 'wake', title: "Two Plus Two", pages: '3–19', blurb: "A voice asks a simple question. Nothing else is simple.", src: `
@set dorm+bodies+wake
@music mystery
@cast grace=toga@bed
@pose grace lie
@fx blackout
comp: What is two plus two?
> Somebody is asking me math questions. I was having a perfectly nice nothing, and now this.
comp: What is two plus two?
> Same pitch, same rhythm, zero feeling. That's a computer. A computer is nagging me.
grace: Mmmf. Lee' me 'lone.
comp: Incorrect. What is two plus two?
> That was supposed to be a sentence. Okay. Eyes. Let's try eyes.
@fx wake
@fx whiteout
comp: Eye movement detected.
> White light. An oval bed. Cameras in the ceiling. And two steel robot arms hanging over me with way too many tools on the end.
? It wants an answer. My mouth is barely working.
- Force the word out
    grace: Fff... four!
- Try to be clever
    grace: Ss... square root... of sixteen.
    comp: Incorrect.
    grace: Fine. Four.
comp: Correct. What is the cube root of eight?
grace: Where am I?
comp: Incorrect.
grace: Two times e to the two i pi.
comp: Incorrect.
> Technically that's also right. So the computer isn't very smart. Good to know.
grace: Two.
comp: Correct.
@fx sleep
> When I wake up again, my fingers work. My toes work. The arms whisk most of the tubes away.
@fx arms
@pose grace sit
comp: What is your name?
> My name. Easy. It's... huh. It's right on the tip of my... nothing. There's nothing there.
grace: Uh... John?
comp: Incorrect.
@fx sleep
> And it puts me back to sleep. Rude.
@pose grace stand
@go grace floor
> Next time I yank out the IV, roll off the bed, and hide underneath it like a fugitive. The arms grope around for me.
> A little blood from the IV, smeared on the floor. A thin red line. And something in my head cracks open.
@fx memory
@set diner
@music earth
@cast grace=teacher@booth
@pose grace sit
@lore petrova
> Sally's Diner. San Francisco. Seven in the morning, eggs and bacon, and an email from an astronomer in Russia.
> Doctor Irina Petrova found a faint arc of infrared light. One single wavelength. It climbs straight out of the sun's north pole and bends all the way down to Venus.
@set space+sol
@music wonder
> Thirty-seven million kilometers straight up, then a long curve that widens like a funnel. And Venus has no magnetic field. Nothing should pull anything there.
@fx memory
@set dorm+bodies
@music sorrow
@cast grace=toga@floor
> So my brain kept a stranger's email and threw out my name. Thanks, brain.
@cam beds
> Three beds in a round white room. I'm not alone in here. Or I am. The other two have been dead a long time.
@go grace ladder
> The ladder's about ten feet tall. Feet. I think in feet. So I'm probably American. That's one clue.
@fx fall
> I get three rungs up before my legs quit. The arms catch me and tuck me back in.
@go grace bed
@pose grace lie
comp: Eat.
> A tube labeled Day One, Meal One. Brown sludge. Oh. Oh, that's incredible. That's the best gravy I've ever had.
grace: More of that, please!
comp: Food allotment for this meal has been met.
> No clothes, apparently. So I wrap myself in the bedsheet. Toga chic.
@go grace floor
@pose grace stand
comp: Self-ambulation detected. What is your name?
grace: I am Emperor Comatose! Kneel before me!
comp: Incorrect.
!explore
=bed narr: Hammock beds on pivots. Built to rock. Why would a bed need to rock?
=arms narr: The Arms of Harassment. They seem to have decided I'm allowed up now.
=crew narr: I can't look at them for long. I feel like I should know them.
=hatch narr: Round hatch with a wheel in the middle. Only one way to find out.
@set lab
@music think
@cast grace=toga@ladder
@lore lab
> Three turns of the wheel and I'm in a lab. A seriously good lab. Electron microscope, spectrometer, eleven-axis mill, 3D printer.
> And I know what every single one of these machines is. I know science. I just don't know me.
comp: To unlock the upper hatch, state your name.
grace: I don't know my name!
@fx fall
@fx clatter
> Then I fall off the ladder, flatten a drawer unit, and take a tape measure to the forehead.
> That hurt more than it should. Everything here falls a little too eagerly. I feel like I'm made of lead.
grace: Okay. Test tube. Stopwatch. Table's ninety-one centimeters high. Let's measure gravity.
!droptest
=again narr: Again. My reflexes are sloppy, so I'll average a bunch.
=done narr: Point three five seconds. That can't be right.
> Twenty drops. Average, zero point three four eight seconds. That works out to fifteen meters per second squared. Earth is nine point eight.
> You can't turn gravity up. Which leaves exactly one answer. I'm not on Earth.
` },

{ id: 'swing', title: "The Great Pendulus", pages: '20–33', blurb: "A pendulum, a dimming sun, and the word that unlocks everything.", src: `
@set lab
@music think
@cast grace=toga@table
> Or! Or I'm in a centrifuge. A big spinning room on Earth. Sure. People build those. Probably.
> A pendulum doesn't care about my reflexes. Tie the tape measure to some nylon thread, hang it from the hatch, and count swings.
!pendulum
=half narr: Three hundred and forty-six swings in ten minutes. Riveting stuff.
=low narr: Same count downstairs. Exactly the same.
@set dorm+bodies
@cast grace=toga@wall
@show scrawl
grace: Behold, the great philosopher Pendulus!
> In a centrifuge, gravity gets stronger farther from the hub. Down here it should be stronger. It isn't.
> I do the math on the wall, like a well-adjusted person. A centrifuge that big would need a radius of over a kilometer. Nobody's built that.
@fx memory
@set bar
@music earth
@cast grace=teacher@left marissa@right
@pose grace sit
@pose marissa sit
@lore marissa
> Thursday night. Murphy's on Gough Street. Steak with Marissa, my oldest friend, who works at the Department of Energy.
grace: Two whiskeys in before I even sit down? Rough day saving the country?
marissa: You know about the Petrova line.
grace: Oh, I love the Petrova line. My bet is charged particles—
marissa: The sun is getting dimmer.
marissa: A Japanese probe, Amaterasu, caught it. A hundredth of a percent. Small, but it's growing exponentially. And the Petrova line gets brighter just as fast.
grace: Stars don't change in a few decades, Marissa. That takes millions of years.
marissa: One percent in nine years. Five percent in twenty.
grace: Five percent... that's an ice age. An instant ice age.
@fx memory
@set dorm+bodies
@music sorrow
@cast grace=toga@beds
> And back in the round room, it hits me. I knew these two. She was funny. He was steady as a rock. They were my friends.
@pose grace kneel
> More than friends. More than a team. There's a word for it.
grace: Crew. They were my crew.
> This is a spaceship. We were put in comas for the trip, and I'm the only one who woke up.
@pose grace stand
> Okay. I can panic later. I've penciled it in.
@fx memory
@set home
@music mystery
@cast grace=casual@couch
@pose grace sit
@lore arclight
> Another memory. My tiny apartment, a microwave spaghetti dinner, and the whole planet watching NASA.
elias: We're live at JPL, where the ArcLight probe has just reached Venus. Doctor Browne, what are we waiting for?
browne: ArcLight will sweep through the Petrova line twelve times. Its onboard microscope should send images any moment.
!arclight
=move browne: Are those... are those particles moving?
=done elias: Doctor, are you saying they're alive?
@show tv
browne: They're ten microns across. And yes. They appear to be moving on their own.
grace: Aliens! Actual aliens! Oh, I can't wait to tell the kids tomorrow!
@fx memory
@set dorm+bodies
@music tense
@cast grace=toga@floor
comp: Angular anomaly.
grace: Angular what now?
comp: A critical object is not at the expected angle.
> Forget that. Kids? I live alone and eat spaghetti out of a tray. Why do I have kids?
> Oh! I'm a teacher! I'm a schoolteacher. Oh, thank goodness.
` },

{ id: 'name', title: "Star Eater", pages: '34–53', blurb: "A classroom, a summons, and a name for the thing devouring the sun.", src: `
@set classroom
@music school
@cast grace=teacher@front abby@d1 larry@d2 jeff@d3
@lore classroom
> My classroom. A Jacob's ladder in the corner, jars of weird specimens, and a model solar system hanging from the ceiling.
grace: One minute to the bell! You know what that means!
larry: Lightning round!
!quiz
=q1 grace: What's the real name of the North Star?
=a1 jeff: Polaris!
=q2 grace: Three kinds of rock. Go!
=a2 larry: Igneous, sedentary, and metamorphic!
=q3 grace: Which star is closest to Earth?
=a3 abby: Alpha Centauri!
=a3b larry: Nope! It's the sun!
=q4 grace: Who can tell me the radius of the Earth?
=a4 abby: Trang can. So the answer is Trang.
grace: Outsmarted by a thirteen-year-old. Fine. Beanbag for Abby.
@fx bell
@exit abby larry jeff
@enter stratt@door
@music stratt
@lore stratt
> After the bell, a woman in a sharp suit walked in carrying a briefcase like it was a weapon.
stratt: Doctor Grace. I am Eva Stratt, with the Petrova Taskforce. You wrote a paper arguing that life does not need water.
grace: I wrote a lot of things. One of them was called The Goldilocks Zone Is for Idiots. Academia and I are no longer on speaking terms.
stratt: The dots may be alive. I want you to examine them. You are the only biologist I trust not to assume they resemble us.
? She wasn't really asking. I answered anyway.
- Agree on the spot [eager]
    grace: Examine actual alien life? Yes. Obviously yes. When?
    stratt: Now.
- Turn her down
    grace: I appreciate it, but my job is here. With the kids.
    stratt: That is unfortunate.
    > That evening four FBI agents folded me into an SUV.
@set cleanroom
@music think
@cast grace=hazmat@bench stratt@glass
stratt: For the record, Doctor. I have all of the authority.
> A sealed lab full of argon, soldiers watching through thick glass, and me sweating inside a hazmat suit.
stratt: The sample container has fourteen latches. The room is filled with argon. Do not tear your suit.
!probe
=xray grace: The x-rays just vanish. It swallows them whole.
=heat grace: Two thousand degrees and it doesn't even flinch.
=light grace: It only glows when it moves. It's pushing itself with light!
@set earthlab
@cast grace=teacher@left stratt@right
stratt: Well?
grace: They eat light, any light. They shrug off heat. And they move by shooting infrared out the back, like tiny rockets. The energy inside is absurd. That's mass conversion.
stratt: So the Petrova line is the exhaust of billions of tiny engines.
grace: Space algae. And it's breeding.
stratt: What would you call a thing that feeds on stars?
grace: Star... eater. Astrophage.
stratt: Astrophage. Find out how they breed.
@fx memory
@set dorm+bodies
@cast grace=toga@ladder
@music hope
grace: My name is Doctor Ryland Grace.
comp: Identity confirmed.
@set cockpit
@music wonder
@cast grace=toga@seat
@pose grace sit
@lore hailmary
> The control room. Screens everywhere, a pilot's seat, and a crest that reads Hail Mary, Earth. Three names around the edge. Yáo. Ilyukhina. Grace.
> Velocity, almost twelve thousand kilometers per second, and dropping. Fifteen meters per second squared. I'm not in gravity at all. This ship is braking.
!sunspots
=done narr: That's way too fast.
> I track the sunspots across that star. It turns around once every couple of days. Our sun takes almost a month.
> That isn't the sun. I'm in another star system.
` },

{ id: 'oneway', title: "One-Way Ticket", pages: '54–73', blurb: "What Astrophage is made of, and why the ship carries no fuel for home.", src: `
@set cockpit
@music tense
@cast grace=toga@seat
@pose grace sit
grace: Deep breath. Count to ten. One, two, three... no, that's not working!
> Look at the screens. Read something. Fuel remaining, about twenty-one thousand kilograms. Fuel type... Astrophage. Of course. The thing eating the sun is also the engine.
> And every sensor on the hull says the same temperature. 96.415 degrees.
@fx memory
@set earthlab
@music think
@cast grace=teacher@left stratt@right
grace: Ice bath, furnace, doesn't matter. They always sit at exactly 96.415 degrees. They're warm-blooded!
stratt: Is that useful?
grace: Wait. You left me alone in there with them. Was I the guinea pig?
stratt: You were. And you appear healthy. Congratulations.
!needle
=miss narr: Hold still, you little space jerk.
=done grace: Got it! I got one!
> Nothing could crack them. So I grabbed a nanosyringe and poked one. It went clear, and it died.
stratt: You poked it with a stick.
grace: It was a scientific poke. With an extremely scientific stick.
> Then I read what was inside. Water. Astrophage is mostly water. My whole career, the one big idea I had, popped by a space germ.
@fx memory
@set dorm+bodies
@music sorrow
@cast grace=grace@floor
@lore crew
> Under the bunks I find storage, and light-blue jumpsuits. The names bring them back. Commander Yáo Li-Jie. Olesya Ilyukhina, our engineer, who could make anyone laugh.
@set airlock
@cast grace=grace@door
> I dress them in their uniforms. It's clumsy and it takes a long time. Then I carry them, one at a time, to the airlock.
grace: Olesya Ilyukhina. I commend your body to the stars.
@fx vent
grace: Yáo Li-Jie. I commend your body to the stars.
@fx vent
@fx memory
@set classroom
@music sorrow
@cast grace=teacher@front abby@d1 larry@d2
abby: Mister Grace? What's happening to the sun? Is it really dying?
> I'd gone back to teaching. I thought I was done with it. Then Abby asked.
? Thirty kids waiting to hear how scared they should be.
- Tell them the truth [honest]
    grace: It's true that it's getting dimmer. Over about thirty years, the world could get a lot colder. Crops would fail.
- Soften it
    grace: The smartest people in the world are working on it. But yes. It could get very cold, years from now.
larry: Thirty years? That's forever.
> Forever, to them. They'd be in their forties. These kids would inherit the whole disaster.
@fx memory
@set earthlab
@music stratt
@cast grace=teacher@left stratt@right
stratt: Your work is finished. I am dividing the remaining cells among thirty laboratories.
grace: Leave me some. Let me keep working.
stratt: This is about your ego. You were wrong about water.
grace: This isn't about me! It's about my kids! Dozens of them, every day, and they won't have a future unless we fix this!
> She looked at me for a long moment.
stratt: Three. You may have three cells.
grace: Three. Okay. I can do three.
@fx memory
@set cockpit
@music sorrow
@cast grace@seat
@pose grace sit
@lore beetles
!shipcheck
=fuel narr: Six grams a second. At that rate the tanks run dry in about forty days.
=beetles narr: Four little probes named John, Paul, George and Ringo. Cute.
=store narr: Five terabytes of storage each. No science gear. They're couriers.
> There isn't enough fuel to get home. There was never going to be. The beetles carry what I find back to Earth. I stay here.
> I must have signed up for this. I just wish I could remember being that brave.
` },

{ id: 'shemp', title: "Four Little Stooges", pages: '74–99', blurb: "Three cells in a closet, a fourth that wasn't there before, and one star that isn't sick.", src: `
@set earthlab
@music think
@cast grace=teacher@left steve@door
> So there I was. The fate of humanity, three microscopic cells, and a guard named Steve.
steve: Need anything else, Doc? More plywood?
grace: I'm good, Steve. Thanks for helping build my closet of science.
> Meanwhile labs everywhere were sharing results. Astrophage has DNA and mitochondria, like us. And it cruises between planets at ninety-two percent of light speed.
grace: All right, Larry, Curly, Moe. Why Venus? What does Venus have that Mercury doesn't?
@set earthlab+closet
@cast grace=teacher@closet
@lore lifecycle
!lure
=led grace: Visible light. Nothing. Tough crowd.
=hot grace: Venus-temperature bulb. Still nothing.
=co2 grace: Whoa! They moved! They're going for the carbon dioxide signature!
> Carbon dioxide. That's what they're looking for. Its spectral fingerprint.
> And then they zipped off my slide and vanished into the closet.
!shemp
=one narr: There's one.
=three narr: That's three. Everybody's home.
=four narr: Wait. One, two, three... four?
grace: Hello, Shemp. You guys had a baby!
> That's the life cycle! Charge up on the sun. Ride the magnetic field out from the pole. Sniff out carbon dioxide, fly there, split in two, and head home to the brightest light around.
grace: Stratt! I made a baby! I mean, they did. I know how they breed!
@fx memory
@set deck
@music voyage
@cast grace=teacher@deck
> Twelve hours later I'd been on a helicopter, a fighter jet, and another helicopter, and I was standing on a Chinese aircraft carrier in the middle of the ocean.
@set wardroom
@music stratt
@cast grace=teacher@head stratt@side voigt@t1 xi@t2 dimitri@t3
voigt: This is the schoolteacher? You bring a civilian here?
stratt: I bring whoever is useful. Doctor Grace, tell them how to breed Astrophage.
grace: Right. Uh. Build a big curved pipe full of carbon dioxide. Heat and bright light at one end, a magnet, an infrared lure at the other. They'll loop around and multiply.
xi: It doubles every eight days. We have confirmed this.
stratt: And if we required two million kilograms?
grace: Two million? Why would anyone need... what is this?
stratt: This is Project Hail Mary.
@fx sleep
@set wardroom
@cast grace=yellow@head stratt@side voigt@t1 xi@t2 dimitri@t3
> I woke up the next day with a sticky note on my forehead and a bright yellow jumpsuit. Stratt's idea of hospitality.
voigt: He has no security clearance.
stratt: Doctor Grace, you now have top-secret clearance.
@lore cluster
> Amateur astronomers had been comparing old sky photos. Stars near us were dimming too, one after another, like a spreading infection.
!cluster
=spread xi: Each infected star infects its neighbors, never more than eight light-years away.
=found grace: That one. Right in the middle of the cluster, and it's perfectly healthy.
xi: Tau Ceti. Eleven point nine light-years away. Untouched.
stratt: We will build a ship and go find out why.
grace: You can't just build an interstellar ship!
dimitri: Actually, my friend, we can. Please, call me Dimitri.
@lore dimitri
dimitri: One cell holds one and a half megajoules. When it is full, it gains seventeen nanograms. It turns light into mass, and back again.
grace: It's the perfect rocket fuel.
dimitri: Now you see why I am in such a good mood!
stratt: You will scale up the breeder, Doctor. We work at sea, in case your experiment vaporizes us.
grace: Great. Love that for us.
` },

{ id: 'cutoff', title: "Engine Cutoff", pages: '100–120', blurb: "The engines stop, gravity vanishes, and something is waiting at Tau Ceti.", src: `
@set dorm
@music calm
@cast grace@bed
@pose grace sit
@lore nannybot
> Day four of being awake. The robot arms and I have reached an understanding. I call them the NannyBot.
grace: Is there a manual? Anything like, Welcome Aboard, Here's Your Mission?
comp: Ship information is available in the control room.
@set cockpit
@cast grace@seat
@pose grace sit
> There is no manual. There is, however, a Petrovascope, which I can't turn on while the engines are blasting out five hundred and forty terawatts.
> Six days to cutoff. And the clock has four digits for days. Earth has already waited thirteen years. Whatever I find needs thirteen more to get back.
@fx memory
@set wardroom+night
@music sorrow
@cast grace=yellow@left stratt@right
@pose stratt sit
> Aboard the carrier, which everyone had started calling Stratt's Vat, she called me in late. She was drinking gin. That was new.
stratt: Four years in a space the size of a bus. Crews in isolation studies attack each other. I cannot risk that.
stratt: A study from Thailand found genes for coma resistance. One person in seven thousand has them. We could put the crew to sleep for the whole voyage.
grace: Comas kill people.
stratt: So does madness. We would need three astronauts, and three backups.
? She actually wanted my opinion.
- It's worth the risk [coma]
    grace: If the other choice is the crew falling apart halfway there... then yes. Put them under.
- It's too dangerous
    grace: You're betting everything on three people waking up. I don't love it. But I don't have anything better.
stratt: Thank you. That is all.
> Turns out I voted for the coma. Two out of three of us never woke up.
@fx memory
@set cockpit
@music tense
@cast grace@seat
@pose grace sit
comp: Engine cutoff in three. Two. One.
@fx cutoff
@set cockpit+zero
@cast grace@float
@pose grace float
grace: Oh no. Oh no no no. Falling! Not falling. Definitely falling!
> I managed to be sick neatly inside my own jumpsuit. I'm choosing to call that a win.
@set lab+zero+mess
@cast grace=yaosuit@float
@pose grace float
!drift
=first narr: Slow pushes. Grab, pull, glide.
=bump narr: Ow. Newton was right. Newton is always right.
=done narr: Okay. I think I've got the hang of floating.
> Every loose thing I owned was now orbiting the lab. I cleaned up and changed into Yáo's spare jumpsuit. Snug, but dignified.
@set cockpit+zero
@music wonder
@cast grace=yaosuit@seat
@pose grace sit
@lore petrovascope
!petrova
=arc grace: There it is! A Petrova line! Tau Ceti has Astrophage after all!
=flash grace: Huh. Something flashed.
=flash2 grace: It flashed again. And it's getting brighter.
=cut grace: Half the line just disappeared. Like something sliced it off.
> Nothing eats a Petrova line. Something is in front of it. Something close.
@music contact
@set space+blip
@lore blipa
> A ship. Enormous. Flat angular panels, nothing like anything humans have ever built. And it's parked right next to me.
grace: I'm not alone out here.
` },
] };
