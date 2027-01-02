// Generated from tests/project-hail-mary/script/act3.txt by compile.mjs.
export default { title: "Together", sub: "Two survivors, one impossible job", list: [
{ id: 'cells', title: "The Invisible Killer", pages: '214–231', blurb: "A prison genius, a field of black glass, and the sickness that took Rocky's crew.", src: `
@set prison
@music stratt
@cast grace=teacher@left stratt@mid easton@right
easton: Nobody walks into my prison without a search. I don't care who you are.
stratt: I can have your prime minister on the phone in one minute.
easton: Go on, then. She'll tell you to open wide for the torch.
> For once in my life I watched someone tell Stratt no. I treasured it.
@exit easton
@enter redell@cell
@lore redell blackpanel
stratt: Doctor Robert Redell. Seven workers died at your solar plant. And you stole millions.
redell: The deaths were a tragic accident. The embezzling, I'll grant you, was on purpose.
stratt: Tell me about blackpanel.
redell: Blackpanel! Cheapest solar collector ever devised. Black foil under a sheet of glass. Sits in the sun and cooks past a hundred degrees.
grace: Hot enough to charge Astrophage. Slowly.
redell: Half a microgram per square meter per day. No moving parts.
grace: You'd need two trillion square meters. That's a quarter of the Sahara Desert!
!blackpanel
=foil redell: Foil soaks up the sun. Glass keeps the heat in.
=magnet redell: A little magnet gets them migrating, and a filter on the glass gives them something to chase.
=done grace: I hate that this is brilliant.
stratt: It will work. You are with us now.
redell: Knew somebody would come around!
@set sahara
@music voyage
> And so began the largest construction project in human history. A sea of black glass, drinking the desert sun.
@fx memory
@set tunnel+shop
@music calm
@cast grace@near rocky@far
@pose grace float
rocky: Good morning!
> A week of language lessons. I sleep in the tunnel now, and Rocky's side has turned into a full workshop.
grace: Rocky. I'm here because Astrophage hurts Sol but not Tau Ceti. You too?
rocky: Yes! Same same same. You and me save Earth, save Erid.
grace: What happened to your crew?
@word small cell why
rocky: Everyone sick. Many many cells die. No infection. No injury. Why, question? I not know.
> Cells dying for no reason, out in deep space. I know exactly what that is.
!explain
=a rocky: Fast hydrogen? Hot gas.
=b rocky: No. Space is empty. Nothing there.
=c rocky: Understand. Very very fast. Very very bad.
@word radiation danger heat
> They built a starship, and they never discovered radiation.
@fx memory
@set wardroom
@music think
@cast grace=yellow@left lokken@right
@lore neutrinos
lokken: CERN has worked out how Astrophage stores energy. It smashes protons together and makes neutrinos.
grace: And that only kicks in above a certain temperature. 96.415 degrees! That's why it's always the same!
lokken: Collide two neutrinos and you get Petrova light. And the membrane blocks everything. Every particle. Even ones it has no business stopping.
grace: Then use it. Line the hull with Astrophage and cosmic rays can't get through.
lokken: One millimeter of it. That was my proposal, yes. But thank you for agreeing.
@lore shield
` },

{ id: 'light', title: "Do You Hear Light?", pages: '232–249', blurb: "Nineteen years, a planet in the dark, and a ball built for visiting.", src: `
@set wardroom
@music sorrow
@cast stratt@head grace=yellow@side leclerc@t1 dimitri@t2
@lore leclerc
stratt: Give me a number, Doctor Leclerc.
leclerc: Nineteen years. In nineteen years, half of everyone alive will be dead.
> Nobody in that room breathed.
stratt: We need twenty-seven. So warm the planet. Greenhouse gases. Find me some.
leclerc: You want me to cause global warming? Deliberately?
stratt: I want three billion people to live. Find a way.
@fx memory
@set space+erid
@music wonder
@lore erid
> Rocky tells me about home. Erid is eight times heavier than Earth, with twice the gravity and air so thick that no light ever reaches the ground.
> A day there lasts five hours. Their whole year is forty-two days. And they have a magnetic field twenty-five times stronger than ours.
> They even built a space elevator. But they never left orbit before this. That magnetic field hid radiation from them completely.
@set tunnel+shop
@music sorrow
@cast grace@near rocky@far
@pose grace float
rocky: Why I not die, question?
grace: What do you do on the ship?
rocky: I fix. My room is in back, near engines.
grace: Near the fuel. Rocky, Astrophage blocks radiation. You were surrounded by it. Your crew wasn't.
@act rocky low
@word give thanks save
rocky: Understand. Thank. Now I know why I not die.
!shield
=start grace: Radiation is out here too. Pack Astrophage around your workshop.
=gap rocky: Gap there. I fix.
=done rocky: Workshop safe now.
grace: Why is our science so close, anyway? Yours and mine.
rocky: Has to be. Less science, no can make ship. More science, no need to leave. Possible we are family.
grace: Family? You mean some ancient microbe seeded both our planets? That's... actually a great theory.
@fx memory
@set ice
@music sorrow
@cast grace=parka@left stratt=strattparka@mid leclerc=leclercparka@right
> Months later we stood on the carrier's flight deck off Antarctica, waiting on a countdown.
leclerc: I have spent my life trying to protect this. Now I am the one breaking it open. The methane underneath will keep us warm. For a while.
grace: And when this is over? What happens to you?
stratt: Most likely I spend the rest of my life in prison. Everyone makes sacrifices. That one is mine.
leclerc: I will be in the next cell.
> The countdown hit zero and the horizon didn't even flicker. Somewhere out there, the ice had already broken.
@fx memory
@set tunnel+shop
@music think
@cast grace@near rocky@far
@pose grace float
@lore biology
> Rocky, it turns out, is a walking beehive. A shell of minerals, bones of metal, blood of mercury, and a few kilograms of living cells running the whole colony.
> His muscles run on steam! And when he sleeps, he's truly paralyzed. He can't wake up. That's why Eridians guard each other.
@word light amaze big
@word light go big
!hearlight
=a rocky: You hear light, question?!
=b grace: I see it, yeah.
=c rocky: You hear light from stars? Amaze! Amaze amaze amaze!
=d rocky: I give many choices of wall. You pick that one because light pass through. I pick for sound.
> We'd been having two completely different conversations about that wall. Lucky for us, one hex worked for both.
@word open air cold happy feel
rocky: I want see human science. I make room for me.
!ball
=cool rocky: Astrophage take heat. Keep me cool.
=panel rocky: Twelve sides. Strong shape.
=done rocky: Works! Happy!
> Then he tells me to get out of the tunnel so he can build a bigger airlock. I have one hour to tidy up for the first houseguest in interstellar history.
` },

{ id: 'visit', title: "Houseguest", pages: '250–261', blurb: "A tour in a hamster ball, far too much luggage, and forty-six years alone.", src: `
@set tunnel+big
@music school
@cast grace@near rocky=ball@far
@pose grace float
> Rocky rebuilt the whole tunnel in an hour. Now he's sealed inside a clear xenonite ball, steering it with magnets.
grace: Welcome aboard the Hail Mary! Please keep all five arms inside the ball.
@set cockpit+zero
@cast grace@float rocky=ball@ball
@pose grace float
grace: Oof. You are heavy.
rocky: One hundred sixty-eight kilograms.
grace: Yeah, I'm about half that. Mostly water.
@set lab+zero
@cast grace@float rocky=ball@ball
@pose grace float
rocky: Good good good room! Want to understand all!
!tour
=scope rocky: What is that, question?
=scope2 grace: That lets me see very small things.
=printer rocky: And that, question?
=printer2 grace: It makes small shapes. But it needs gravity.
=more rocky: More rooms! More rooms!
> He's like a kid in a toy store. A very smart, very heavy kid.
rocky: You ship have best science. I bring my things here. We make ship spin. We science together.
grace: You're moving in? Okay! Sure. Roommates.
@fx memory
@set medbay
@music calm
@cast grace=yellow@left stratt@mid lamai@right
@lore lamai
lamai: These arms care for a patient in a coma for years. It is not artificial intelligence. It follows strict procedures, so we can test every one.
stratt: Test my blood for the coma genes. Grace, you too.
grace: Me? Why? I'm not volunteering for anything.
stratt: To set an example. Roll up your sleeve.
lamai: Tens of thousands have volunteered already. They all know they will not come home.
@fx memory
@set dorm+zero+bags
@music school
@cast grace@float rocky=ball@bags
@pose grace float
!haul
=bag1 grace: How many bags do you have?
=bag2 rocky: Many many.
=bag3 grace: This is the last one, right?
=bag4 rocky: Last bag in this pile.
=done grace: I have made a terrible mistake.
> Moving day. Rocky supervises from inside his ball while I haul his entire workshop through my ship.
@set dorm+zero+bags
@music sorrow
@cast grace@float rocky=ball@bags
@pose grace float
grace: So. Did you ever get a sample of local Astrophage?
rocky: No. Sampler break. I try make new. Fail. Try. Fail. Try. Fail.
@act rocky low
rocky: I am fix Eridian. Not science Eridian. Smart smart smart science Eridians all die.
@word science feel sad
? He's sunk lower than I've ever seen him.
- Tell him he's not alone in this [kind]
    grace: Hey. You're still here, and you never gave up. That counts. I'm a science human. You make things. Together we've got this.
- Make him a promise
    grace: Then we'll be one good scientist between us. You've got the hands, I've got the microscope.
rocky: Together. You have sampler, question?
grace: I do! It's on the hull. First thing tomorrow. Well, first thing after we get there.
rocky: Relief! So long I try. So much time here alone.
grace: How long?
rocky: Forty-six years.
grace: You've been here alone for forty-six years?!
` },

{ id: 'adrian', title: "I Can Give", pages: '262–276', blurb: "An offer of two million kilograms, the crew arrives, and a planet gets a name.", src: `
@set cockpit
@music calm
@cast grace@seat rocky=ball@ball
@pose grace sit
@word world down gravity hurry
rocky: This is Earth gravity? Not much gravity.
grace: Erid has double. Show-off. So, how fast can you build your rooms?
rocky: Why fast, question? Erid has seventy-two years.
grace: Earth doesn't. We have about fourteen.
rocky: Understand. Stress. Then we work now. You go home, save Earth.
> I'd been putting this off.
@word ship home go
!gift
=a grace: I'm not going home, Rocky. My ship only had fuel for the trip out. The beetles carry my findings back. I stay here.
=b rocky: Why, question?! Why you come, then?
=c grace: It was all the fuel Earth could make in time.
=d rocky: You are good human.
=e rocky: Wait. How much fuel you need, question?
=f grace: A little over two million kilograms.
=g rocky: I can give.
@music hope
grace: What?
rocky: I have extra. My ship use less than planned. I give you two million. You go home!
grace: Oh my gosh. Rocky! Thank you! Thank you, thank you!
rocky: Happy! You no die! We save planets!
> I sat there and bawled like a kid. I was going to live.
@fx memory
@set deck
@music voyage
@cast grace=yellow@left stratt@mid dimitri@r0
@lore yao ilyukhina dubois
> The day the crew arrived, half the carrier crowded onto the flight deck to watch the helicopters land.
stratt: Commander Yáo. Engineer Ilyukhina. Science specialist Martin DuBois, with Annie Shapiro as his backup. You will train the scientists.
grace: Train them? DuBois has three doctorates!
@enter yao@r1 ilyukhina@r2 dubois@r3
yao: Ms. Stratt. It is an honor. I will not fail this mission.
ilyukhina: Hello! I am here to die for Earth! Is wonderful, yes?
grace: Are all Russians like this?
dimitri: Only the best ones!
dubois: Doctor Grace. I look forward to learning from you. And I hear we share the coma resistance genes.
grace: We do? Nobody told me that.
dubois: How strange. Well. I suppose only Ms. Stratt needed to know.
> I shrugged it off. I really shouldn't have shrugged it off.
@fx memory
@set cockpit+rocky
@music think
@cast grace@seat rocky@bulb
@pose grace sit
@word name up
!course
=scan rocky: I watch many years. Six planets. Third planet has Astrophage.
=plot grace: A hundred and fifty million kilometers. Three hours of thrust, eleven days of coasting.
=check rocky: Correct.
=done grace: I spent two days on that math and you checked it in four seconds.
> While we coasted, Rocky filled the ship with clear tunnels and built himself a little bulb in the control room floor.
rocky: Tau Ceti e. Boring name.
grace: Then name it. You were here first.
rocky: Name is... name of my mate.
> Rocky has a mate. After all this time apart, he doesn't know if they're still together.
grace: Adrian. The human word is Adrian.
@lore adrian
rocky: Understand.
@set dorm+rocky
@cast grace@left rocky@right
> Then I insisted on watching him eat. It involves tearing open his underside and stuffing food into the same hole the last meal came out of.
rocky: Is private! Gross!
grace: It's science!
> It was science. I regret the science.
@pose rocky sleep
rocky: Sleep now. You watch, question?
grace: I'll watch.
` },

{ id: 'life', title: "Life Finds a Way", pages: '277–291', blurb: "Methane that shouldn't exist, a lazy spacewalk, and a microscope full of strangers.", src: `
@set space+adrian
@music wonder
> Adrian. A pale green giant wrapped in thin white clouds. We slid into orbit twelve kilometers every second.
@set cockpit+rocky+adrian
@cast grace@seat rocky@bulb
@pose grace sit
!spectrum
=co2 grace: Mostly carbon dioxide. Ninety-one percent.
=ch4 grace: And seven percent methane? That's bizarre.
=ar rocky: Why bizarre, question?
grace: Sunlight rips methane apart. It should be long gone, unless something keeps making more.
rocky: Discrepancy is science! You think. Make theory.
grace: Volcanoes, maybe. But that's a lot of methane for volcanoes.
rocky: How you get sample, question?
grace: I have to go outside and grab it.
rocky: You leave ship?! Humans are crazy.
@fx memory
@set pool
@music think
@cast grace=eva@pool
@lore training
> Back on Earth, NASA had me test lab tools at the bottom of a giant pool, wearing a suit.
grace: Dropped another vial. That's three.
forrester: Copy that. We'll tweak the clamp and go again after lunch.
@set wardroom
@cast grace=teacher@left dubois@right
dubois: Doctor Grace, I should inform you that Doctor Shapiro and I are romantically involved.
grace: Oh! Okay. That's... you really didn't have to tell me.
@enter shapiro@door
shapiro: Sorry I'm late! Did Martin tell you about us? Isn't he the cutest?
grace: So! Mitochondria! Let's all look at mitochondria.
@fx memory
@set cockpit+rocky+adrian+zero
@music calm
@cast grace@seat rocky@bulb
@pose grace sit
@show texture
> Rocky points a gadget at my screen, and it turns the picture into a raised texture he can feel. A camera for someone with no eyes.
rocky: This light is middle rough texture. What color, question?
grace: Green. That's green.
rocky: Middle rough. Good.
rocky: Sample ready. Go get.
grace: Spacewalks take forever.
rocky: Lazy human! Go get!
@set hull+adrian
@music wonder
@cast grace=eva@start
> And it was worth every minute. An entire world glowing green beneath my boots.
!sampler
=look rocky: You out long time. You safe, question?
=look2 grace: I'm fine. It's just so beautiful out here.
=push rocky: Look later. Get sample now.
=got grace: Got the sampler. Coming home.
@set lab+rocky
@music think
@cast grace@table rocky@tube
!count
=dna grace: Same DNA markers. It's the same Astrophage we have at home.
=count grace: Wait. The numbers going out and coming back are equal. There should be twice as many coming back.
=count2 rocky: Population same. How, question?
@music hope
!microbes
=c1 grace: That's not Astrophage. That thing is swimming!
=c2 grace: And another kind! And another! Rocky, there's a whole ecosystem in here!
=c3 rocky: Life! Life on Adrian!
=c4 narr: And that explains the methane. Living things give it off!
=c5 rocky: Some life eats Astrophage! Is predator! Population balanced. This why Tau Ceti not sick!
@word predator
grace: Astrophage has a predator! We find it, we bring it home, and it eats the whole infestation!
rocky: We save Earth! We save Erid!
@act grace fist
grace: Fist bump!
rocky: What is, question?
@act rocky fist
grace: This! Just do this!
rocky: Celebration!
` },

{ id: 'chain', title: "Ten Kilometers of Chain", pages: '292–307', blurb: "The predator hides too deep to reach, so two engineers go fishing.", src: `
@set wardroom+party
@music earth
@cast grace=yellow@left yao@r1 ilyukhina@r2 dubois@r3
> The crew and I squeezed into a break room to watch the ninth supply launch go up from Baikonur.
ilyukhina: Grace! You are first officer of whole project, yes?
grace: What? No. I'm just one of the science guys.
dubois: You are always at her side. Everyone assumes you are second in command.
yao: You are the number two.
> The way he said it ended the conversation. Then the rocket lit, and everyone cheered, and I let it go.
@fx memory
@set lab+rocky
@music tense
@cast grace@table rocky@tube
> For days I searched that sample. Plenty of microbes. Not one of them touched Astrophage.
rocky: Maybe predator not live up here. Maybe live lower.
@set cockpit+rocky+adrian
@cast grace@seat rocky@bulb
@pose grace sit
!altitude
=glow grace: There. An infrared glow in the clouds. That's where they breed.
=done grace: Ninety-one kilometers up. And the lowest I can orbit is a hundred.
rocky: So close. Less than nine kilometers. We die if go lower.
> Unless we don't go down there ourselves.
@word danger push turn wait
grace: Rocky. How do you feel about fishing?
!plan
=fall rocky: If slow down, ship fall.
=burn rocky: Engines in air make huge explosion. No no no.
=tilt grace: So we tilt. Thrust at an angle to hold us up, and dangle a chain ten kilometers straight down.
=chain rocky: I make chain! Xenonite chain! Very strong!
=done rocky: Is crazy plan. I like!
@set lab+rocky
@music think
@cast grace@table rocky@bench
@lore chain
> I milled a mold for one chain link. Rocky filled it with xenonite, popped out a link, and did it again. And again. Two hundred thousand more to go.
grace: What I don't get is why you have so much spare fuel.
rocky: Strange. Erid scientists say trip take six point six years. Trip take three.
grace: Three years to cover ten light-years? How?
rocky: Engines push, but speed not increase. Reach halfway much too early. Then I slow down and Tau get farther away! Very confuse.
grace: Oh no. Rocky, is time the same on your ship as it is on Erid?
rocky: Of course. Time same everywhere.
> They'd built a starship using Newton. Nobody on Erid had ever heard of relativity. And that mistake is the reason I get to go home.
grace: Okay, buddy. Get comfortable. This is going to take a while.
@fx memory
@set office
@music school
@cast grace=yellow@left hatch@right
@lore hatch
hatch: Doctor Grace! Steve Hatch. Check this out. This little guy is a beetle.
> He plunked a prototype on my desk like a golden retriever dropping a ball.
hatch: No fancy navigation. It just looks at the stars and figures out where it is. Reaction wheels for steering. Five hundred g's of acceleration!
grace: And it'll survive that?
hatch: Oh, sure. Nothing squishy inside. Honestly, Astrophage is the handiest thing ever. I think somebody up there is looking out for us.
grace: It's an extinction event, Steve.
hatch: Well, yeah. But still!
` },
] };
