// Generated from tests/project-hail-mary/script/act5.txt by compile.mjs.
export default { title: "Home", sub: "What it costs to save two worlds", list: [
{ id: 'farewell', title: "Leaky Space Blob", pages: '409–427', blurb: "A strain that can survive, a party for two, and the hardest goodbye.", src: `
@set dorm+rocky+zero
@music hope
@cast grace@bed rocky@right
@pose grace float
rocky: Taumoeba-35! Happy happy happy!
grace: It survives Venus air! Earth is going to make it!
> The ships are docked together again, and after weeks of breeding we finally have a strain tough enough for Venus.
grace: But we keep going until eight percent, so it works on Threeworld too.
rocky: Yes. But now is important moment. Be happy now.
grace: Okay. I'm happy.
@act rocky work
grace: What are you building?
!trade
=a rocky: Life support for human thinking machine. You give me one, question? With human science inside?
=b grace: A laptop full of all human knowledge? Absolutely. In return I want some xenonite.
=c rocky: Yes! I give!
> He watches me fall asleep, and it doesn't feel strange anymore. It feels like home.
@set hull+blip+bays
@music think
@cast grace=eva@start
> Before I can take on fresh fuel, I have to scrape Taumoeba sludge out of seven fuel bays. By hand. In a spacesuit.
!scrub
=c1 rocky: Progress, question?
=c2 grace: Bay three is nearly clean. This is disgusting, by the way.
=c3 rocky: Tank four still alive. Taumoeba-52!
=c4 grace: Flush it with nitrogen. Not one survivor.
=c5 grace: Bay five just won't come clean. That's it. I'm dumping it.
@fx clunk
@set cockpit+rocky+zero
@music tense
@cast grace@seat rocky@bulb
@pose grace sit
> Three bays gone. With less fuel, the trip home takes five and a half years. I have food for under four.
rocky: How long since you sleep, question?
grace: I'm short six hundred thousand kilos of storage, Rocky! I don't have room!
rocky: I make tanks.
grace: You... what?
rocky: I have much metal. Melt, shape, make tanks. Obvious. You stupid now. Sleep. I watch.
grace: ...Yeah. Okay.
@set hull+blip+bays
@music voyage
@cast grace=eva@start
!install
=i1 rocky: You slow.
=i2 grace: You're mean.
=i3 rocky: Hurry! Breeder tanks nine and ten!
=i4 grace: Last tank's bolted on. Mostly. Good enough.
@set lab+rocky+tanks+zero
@music hope
@cast grace@table rocky@tube
@pose grace float
grace: You know, on Earth you'd be a terrifying monster. You look like a giant spider.
rocky: Good! I proud. Scary space monster. And you are leaky blob.
!final
=f1 grace: Tank nine. Come on, come on.
=f2 grace: It's clear! Taumoeba-80! And tank ten too! Taumoeba-82.5!
=f3 rocky: Good good good good! Amaze amaze amaze!
rocky: Now test in Venus air. Threeworld air. Same exact everything. Do now!
grace: I just did an eight-hour spacewalk!
rocky: Erid live! Earth live! Everyone live! Fist me!
@act rocky fist
@act grace fist
grace: It's fist bump. But yes.
@set lab+rocky+tanks+zero+party
@music party
@cast grace@table rocky=party@tube
@pose grace float
@lore celebration
> For the party, Rocky puts on a ceremonial outfit studded with rough gems. And I find five liters of vodka in Ilyukhina's luggage.
grace: To Taumoeba-82.5! Savior of two worlds!
rocky: Human and Eridian together, save everyone!
grace: Oh, I need automatic feeders for the beetles. Under a kilo each, working for years.
rocky: Easy. I make. Also fuel transfer done. Now we both go home!
> Home. Four years alone.
rocky: This is happy time. Why you face sad, question?
grace: Because I'm going to miss you. You're my best friend, and this is forever.
rocky: I miss you too. You are friend. But not forever. Maybe later we visit.
grace: Within fifty years? That's about all I've got left.
rocky: Oh. So short.
rocky: Then we enjoy now. Then save planets. Then we are heroes!
grace: We're the most important people in the galaxy! To us!
rocky: To us!
@set tunnel+big
@music sorrow
@cast grace@wall rocky@wall2
@pose grace float
> A few days later. Two point two million kilograms of fuel in my tanks. Six backup farms on his ship, ten on mine. Our tunnel, one last time.
rocky: Thank for laptop. Greatest gift in history of my people.
grace: Wait until your scientists read about quantum physics. They'll hate it.
grace: And you double-checked your farms?
rocky: Six farms, all separate, all with Threeworld air. You worry much.
> The ship still smells faintly of ammonia, even with his side sealed off. I guess xenonite lets a little through. I'll miss that smell.
@word friend home
rocky: It is time.
grace: Yeah. I guess it is.
rocky: We go save homeworlds now.
grace: Yeah.
rocky: You face leaking again.
grace: Human thing.
@act grace reach
@act rocky reach
rocky: Goodbye, friend Grace.
grace: Goodbye, friend Rocky.
@exit rocky
@set space+depart
@music sorrow
> We fly apart on nearly parallel courses, just a few degrees between us. I watch his engine flare until it's a single red dot.
grace: Safe travels, buddy.
@set space+drive
> Then I point the Hail Mary at Sol and light the engines. I'm going home.
` },

{ id: 'lonely', title: "The Long Way Back", pages: '428–437', blurb: "A history lesson in a cell, a daily ritual, and a smell that shouldn't be there.", src: `
@set cell
@music sorrow
@cast grace=prisoner@bed stratt@door
@pose grace sit
> Baikonur, launch day. A locked room with a barred window. And one last visitor.
stratt: The launch is on schedule. You leave within hours.
grace: Hooray.
@go stratt mid
stratt: Do you know what I studied at university? History. People find that surprising.
stratt: For most of history, survival meant food. Every war, every empire, came down to farmland and hungry people.
stratt: Leclerc's forecast assumes the nations cooperate. They won't. There will be wars over food, then famine, then plague. It feeds on itself.
> She hugged her own arms. For the first time, she looked almost fragile.
stratt: I will spend anything, anyone, for one more sliver of a chance. I wanted you to know why.
? I had nothing left to lose. What do you say to that?
- Curse her
    grace: Go to hell.
    stratt: Oh, I will. You three go to Tau Ceti. The rest of us stay here. Hell is coming to us.
- Say nothing
    > I turned my face to the wall and didn't say a word. After a while, the door closed.
@fx memory
@set cockpit
@music calm
@cast grace@seat
@pose grace sit
> Eighteen days into the trip home, and I'm still composing cutting remarks for Stratt. I've got four years to polish them.
> I've decided to drop the Taumoeba at Venus myself. Lob a lump of infested fuel at the planet and let them feast.
!ritual
=r1 narr: Every day I cut the engines and look for his flare. It's a silly little ritual.
=r2 narr: There you are. Right where I calculated.
=r3 narr: In a few months the light will shift out of range. I worked out exactly when. Don't judge me.
@set lab+holes
@cast grace@table
@lore minifarm
grace: Ugh. So that's coma slurry. It tastes like aspirin and regret.
> Years of that ahead. Maybe the coma wasn't such a bad idea.
!balance
=b1 narr: Each mini-farm is a steel capsule with a twenty-meter coil of fuel inside. Enough to feed the colony for years.
=b2 narr: Glue it under the beetle, then add a counterweight on top so the balance stays put.
=b3 narr: John and Paul are done. Now for Ringo.
> Refueling them is tedious. Two hundred squirts of fuel apiece from my big supply bin.
@show bin
grace: Ugh! What is that smell?
@music danger
> I know that smell. Rotting Astrophage. The Taumoeba are loose again.
` },

{ id: 'purge', title: "Outbreak", pages: '438–442', blurb: "The Taumoeba are loose, and the only cure is to empty the ship of air.", src: `
@set lab+holes
@music danger
@cast grace@table
@show bin
grace: Okay. Don't panic. Think. Think, then act.
> The bin's still warm, so I caught it early. Priority one is the fuel. The only path from the crew section to the fuel is the life support heater.
@set cockpit+red
@cast grace@seat
@pose grace sit
!contain
=k1 grace: Heater off. Then pull the breaker, just in case.
=k2 grace: Fuel bays are all at temperature. They're clean.
=k3 grace: Engines off. Nothing moves through those lines.
=k4 comp: Life support failure.
=k5 grace: Yes, I know! I did that!
@set cockpit+red+zero
@cast grace@float
@pose grace float
> Taumoeba-82.5 can handle a little nitrogen. It can't handle a ship full of pure nitrogen. I really, really wish Rocky were here.
@set airlock+zero+red
@cast grace=eva@door
!purge
=p1 grace: Open the valve. Dump all the air.
=p2 grace: Come on, come on. Why is venting a spaceship so slow?
=p3 grace: Ten percent. Good enough. Seal it and flood with nitrogen.
=p4 grace: Go get them, nitrogen.
@fx hiss
> Fun fact. If I took this suit off now, I'd feel perfectly fine right up until I passed out. I keep the suit on.
@set lab+holes+zero+bins
@cast grace@float
@pose grace float
> I toss the infected bin out the airlock, wait three hours, and bring the air back. Then every farm on board goes into its own sealed box of nitrogen.
!quarantine
=q1 narr: If a farm leaks, the nitrogen gets in and kills it. If it holds, the colony lives.
=q2 narr: Duct tape over everything. Duct tape has saved this mission more times than I have.
=q3 narr: Thirteen boxes taped to the walls. And now I wait.
` },

{ id: 'leak', title: "The Leak", pages: '443–452', blurb: "Airtight farms that leak anyway, and the enemy evolution built in secret.", src: `
@set lab+holes+bins
@music mystery
@cast grace@table
> Three days later. Every fuel bay tests clean. We're under thrust again.
@show alarm
> I even built a Taumoeba alarm. A black slide with a light behind it. If anything eats the slide, the light gets through and it beeps. Should have built that months ago.
grace: All right. Which one of you did this?
!hunt
=h1 narr: Every farm reads healthy. If any of them had a leak, the nitrogen would have killed it.
=h2 narr: So, slide test. Put bait next to each farm in normal air and see what escapes.
=h3 narr: The beetle farms are clean. Not a speck.
=h4 narr: That leaves the xenonite breeders. Which is impossible.
@pose grace lie
@fx sleep
> I sleep on the lab floor next to the alarm. It feels wrong without anyone watching.
@pose grace stand
@fx wake
!reveal
=x1 grace: Clear. The slide by the first breeder is totally clear.
=x2 grace: And the next. All of them. Every xenonite farm is leaking.
> But nitrogen couldn't get in. How does something vastly bigger than a nitrogen molecule get out through solid xenonite?
@set dorm+holes
@cast grace@left
> I'm chewing breakfast, staring at the hole Rocky cut in his old wall. And I start thinking about jungles.
!maze
=m1 narr: At the molecular scale, a solid is a jungle. A nitrogen molecule is a tennis ball fired into it. It bounces and stops.
=m2 narr: But a Taumoeba can steer. It senses, pushes, squeezes through. Step by step.
=m3 narr: It shouldn't know how to do that. Unless something taught it.
@set lab+holes+bins
@music tense
@cast grace@table
> I cut four discs from Rocky's wall and set up the experiment I'm praying will fail.
!sandwich
=s1 narr: Astrophage sealed behind xenonite. Astrophage sealed behind plastic. Wild Taumoeba in one box, the bred strain in the other.
=s2 narr: The wild strain can't get through anything.
=s3 grace: No. No, no. The bred strain ate right through the xenonite.
grace: I'm such an idiot!
@lore evolution
> I bred them to survive nitrogen inside xenonite tanks. And evolution doesn't care what I want. The ones that hid inside the xenonite survived too.
> Okay. Okay. It's fixable. Plastic stops it. Metal stops it. I'll build metal farms. I still have the cure.
@wait 1
@music sorrow
> Metal. My ship is metal.
grace: Rocky.
> His farms are xenonite. His walls are xenonite. His fuel tanks are xenonite. There's nothing between that strain and his fuel.
@pose grace sitground
grace: Oh no. Oh, no, no.
` },

{ id: 'choice', title: "The Choice", pages: '453–469', blurb: "One road home, one road to a friend, and only enough food for one.", src: `
@set cockpit+zero+dark2
@music sorrow
@cast grace@seat
@pose grace sit
> I built a new farm out of aluminum. Easy. And every day since, I've looked for Rocky's flare.
!silence
=n1 narr: It should be right there. A bright dot, right there.
=n2 narr: Nothing. Three days of nothing.
> If anything on that ship could be fixed, he'd have fixed it by now. He's adrift. Ten light-years from home, in the dark.
> I can go home. Be a hero. Tell Stratt exactly what I think of her. And Rocky dies. Billions of Eridians die with him.
> Or I send the beetles to Earth and turn around. I have enough food to reach Erid. Not enough to leave it. I'd die there a few months later.
@pose grace grief
> All I can see when I close my eyes is that stupid carapace and those five busy little arms.
? One ship. Two roads.
- Set a course for Earth
    > My hand hovers over the controls. I try. I really try to want it enough.
    grace: I can't. I can't do it.
- Turn the ship around [brave]
    grace: Sorry, Earth. The beetles will have to do.
@pose grace sit
@music hope
@set space+launch
!launch
=l1 grace: Go home, little guys. Tell them everything.
=l2 comp: Beetle launch complete. Four probes away.
=l3 grace: Sorry, Rocky. I know you wanted one to take apart.
> Six weeks later. Four tiny sparks heading for Earth, and me heading the other way.
@set cockpit+zero
@music tense
@cast grace@seat
@pose grace sit
> Now I just have to find one spaceship in a search box twenty million kilometers wide. With radar that reaches a few thousand.
grace: Wait. I'm sitting on the biggest flashlight in the universe!
@set space+sweep
!sweep
=w1 grace: Fire the engines in a full circle, then sweep the Petrovascope and watch for a reflection.
=w2 grace: Nothing on that slice. Tilt five degrees. Again.
=w3 grace: Flash! I saw a flash!
=w4 grace: Twenty-eight seconds for the echo. That's four million kilometers.
=w5 grace: Yes! I'm definitely going to die!
> Not sure why that came out so cheerful.
@set cockpit+zero
@cast grace@seat
@pose grace sit
!approach
=a1 grace: The scope stays on if I only use the steering thrusters. Now I've got a flashlight.
=a2 comp: Radar contact. Blip-A.
=a3 grace: That's him. That's really him.
> I pull up alongside. No answer on the radio. No movement. Nothing.
@set hull+dark
@music mystery
@cast grace=eva@start
> It's so dark out here I can only see his ship because it blots out the stars. Fifty meters of nothing between us.
!leap
=j1 grace: Long tether. One good jump. Don't miss the giant spaceship.
=j2 grace: Oof! Too fast! Can't hold on!
=j3 grace: The antenna. Loop the tether. Come on!
=j4 grace: I just lassoed an alien spaceship!
@go grace target
@fx bang
grace: Rocky! It's me! I'm on your hull!
@fx bang
@fx static
> Seconds crawl by. Just static.
grace: Please, buddy. Say something.
@fx static
rocky: Grace, question?
@music hope
grace: Yes! It's me!
rocky: You... you are here, question?!
grace: I'm here! Set up the tunnel!
rocky: Taumoeba-82.5 is—
grace: I know! It gets through xenonite! That's why I came!
rocky: You save me! You save Erid!
grace: Set up the tunnel!
rocky: Get back inside! Or you want watch tunnel from outside, question?
grace: Oh! Right!
@set tunnel+big
@music calm
@cast grace@wall rocky=scarred@wall2
@pose grace float
> He's waiting at the wall, filthy and scorched, two arms badly hurt. I've never seen anyone look happier.
!decon
=d1 rocky: Must clean all. No Taumoeba-82.5 get in you ship.
=d2 grace: I trust you. Sterilize everything and come aboard.
rocky: I help you go home after. Erid give fuel.
grace: I can't go home, Rocky. I sent the beetles. There isn't enough food for me to get back from Erid.
@act rocky low
@music sorrow
rocky: No! Grace no can die. I not allow. Erid send you home.
grace: There's nothing to eat. Your food would kill me. It's okay. I chose this.
rocky: No. You are friend.
grace: It's the only way to save both worlds.
rocky: Then go home now. I wait here. Maybe Erid send another ship.
grace: Would you bet your whole species on that guess?
rocky: ...No.
@wait 1
!supper
=a rocky: Wait. You can not eat Erid life. No have Earth life. What about Adrian life, question?
=b grace: Astrophage? I can't eat that. It's boiling hot and—
=c rocky: Not Astrophage. Taumoeba. Eat Taumoeba!
grace: I can't eat... wait. Can I?
@music hope
> It's alive. It has DNA and mitochondria. It stores sugar. No heavy metals. It might actually work.
grace: I... I don't know. Maybe I can.
rocky: Twenty-two million kilograms of Taumoeba in my fuel bays. Plenty for you!
@act rocky fist
rocky: Settled. Fist my bump.
@act grace fist
grace: Fist bump! It's just fist bump!
rocky: Understand.
` },

{ id: 'home', title: "The Speed of Light", pages: '470–476', blurb: "Sixteen years later, under a dome on Erid.", src: `
@set dome
@music home
@cast grace=old@home
@lore dome
> One look at the Eridian clock on my kitchen wall and I know I'm late. I wolf down the last bite of my burger and grab my cane.
> The first years on Erid were rough. Taumoeba kept me alive, barely. Scurvy, beriberi, you name it.
> Then the greatest minds on the planet gathered to thrum about how to keep one alien alive. A thrum is a sort of group mind. Thousands of Eridians thinking at once.
@lore thrum
> Now they clone my own muscle tissue in vats. Yes, I eat meburgers. Judge me after a decade of vitamin shakes.
!garden
=g1 narr: No plants in my dome. Just stones. The Eridians only hear rocks, but I get to see all the colors.
=g2 narr: I'm fifty-three, more or less. Twice Earth's gravity hasn't been kind to my knees.
=g3 narr: Rocky's waiting at our usual meeting room. And he's practically vibrating.
@set dome+meet
@cast grace=old@left rocky@right
rocky: Finally! I've been waiting forever! What took you so long?
grace: I'm old. Give me a break. I was eating breakfast.
rocky: Ugh. Don't tell me about it.
grace: You told me not to mention that in polite company.
rocky: I'm not polite company, my friend!
grace: Okay, what's got you so wound up?
rocky: The astronomers have news. Sol. Your star. It's back to full brightness!
@music triumph
grace: Are you sure? Completely sure?
rocky: Yes! The data was checked by a thrum of astronomers. It's real!
> It's over. We won. Sol is shining again.
@act grace weep
> It worked. The beetles made it. Somebody out there caught them and finished the job.
rocky: Hey, is your face leaking? I haven't seen that in ages. Remind me, does that mean happy or sad?
grace: Happy! Obviously happy!
rocky: Yeah, I figured. Just checking.
@act rocky fist
@act grace fist
rocky: Your scientists got right on it. Must have taken them less than one of your years.
> The Eridians offered long ago to refuel the Hail Mary. It's still up there in orbit.
rocky: So... will you go home now? Or stay?
? Home. Or here.
- I think I'll stay [stay]
    grace: I think I'll stay. My friends are here.
    rocky: Good! I was hoping you'd say that. Selfishly.
- Maybe someday
    grace: Maybe someday. But not yet. The trip is long, and I'm not as young as I was.
    rocky: Selfishly speaking, I hope that's a long way off.
grace: Rocky... this news. It makes my whole life mean something. I still can't believe it.
rocky: I know. I made sure I'd be the one to bring you the news.
grace: I have to go. I'm late.
rocky: I know. We'll talk later. I should get home anyway. Adrian's going to sleep soon, so I need to be there to watch.
@act rocky turn
rocky: Grace, wait. Do you ever think about it? Other life, somewhere out there?
grace: All the time.
rocky: Two worlds with life, this close together. There must be more.
grace: Who knows? You and I found each other. That's something.
rocky: It really is. Go do your job, old man.
@exit rocky
@set dome+path
@cast grace=old@path
> How bad did it get on Earth? Did they work together? They must have, at least a little. Someone caught those probes. Maybe one day I'll go find out.
> But not today. Today I have work.
@set school
@music school
@cast grace=old@keys kids@class
@lore school
> My favorite room on the whole planet. Thirty little Eridians bouncing around behind the glass, and an organ that lets me speak their language.
!lesson
=t1 kid: Teacher! Teacher is here!
=t2 kid: Is today quiz day, question?
=t3 kid: I know! I know this one!
=t4 grace: Settle down, settle down. Find your seats.
@pose grace sit
> I crack my knuckles, rest my fingers on the keys, and begin.
grace: All right. Who can tell me the speed of light?
@act kids raise
@fx chords
> Twelve little claws shoot up.
` },
] };
