// Generated from tests/project-hail-mary/script/act4.txt by compile.mjs.
export default { title: "The Catch", sub: "Fishing in the sky of another world", list: [
{ id: 'fish', title: "Gone Fishing", pages: '308–325', blurb: "A tilted starship, a ten-kilometer line, and the friend who walks into fire.", src: `
@set cockpit+rocky+adrian+zero
@music tense
@cast grace@seat rocky@bulb
@pose grace sit
> Two weeks. Two hundred thousand links. I see chain links when I close my eyes. But it's done, wound onto twenty spools on the hull.
rocky: Sampler working. Seals when pressure right. Keeps air same temperature.
grace: Then I guess we're doing this. Manual control. Here goes nothing.
@set space+adrian+fish
@music danger
!hover
=burn grace: Braking hard. Pitching up. Come on, come on.
=glow grace: The air behind us is glowing red hot.
=glow2 rocky: You see heat, question?! Why you not tell me?
=warn comp: Hull temperature warning.
=ignore rocky: Astrophage cools hull. We safe.
=hold grace: Angle's good! A hundred and twenty-seven meters a second! It actually works!
=drop rocky: Drop probe!
=spool rocky: Spool twelve away. Sampler feels air.
=closed rocky: Sampler closed! Success success success!
@set cockpit+rocky+adrian+red
@cast grace@seat rocky@bulb
@pose grace sit
> Now the bad part. Somebody has to go out and reel it in. While the engines are firing. In one point four g.
@word friend fear brave
rocky: Be careful. You are friend now.
grace: Thanks. You're my friend too.
rocky: Thank.
@set hull+adrian+fish
@cast grace=eva@start
> Standing on the hull of a spaceship that's hanging in the sky. Below me, a burning red scar across an alien world.
!winch
=climb grace: Every step in this suit feels like carrying a fridge.
=start grace: Winch is running. It's throwing links overboard one by one.
=fast rocky: Increase speed now.
=near rocky: Sampler close. Be ready. Be very ready!
=calm grace: I am ready! Be calm!
=calm2 rocky: I am calm. You be calm!
=got grace: I have it! I've got the sampler!
@fx quake
grace: What was that?!
rocky: Ship moving! Sudden! Get inside! Fast fast fast!
@set cockpit+rocky+adrian+red
@cast grace@seat rocky@bulb
@pose grace sit
@fx alarm
@fx groan
rocky: Hull bending! In big room below dormitory!
grace: That's the fuel tanks! Hang on, I'm getting us out of here!
@fx quake
> Ten long minutes of full thrust with the hull screaming the whole way. Then I cut the engines.
grace: We're in orbit. Engines off.
rocky: Gravity still here.
@fx quake
> The force is still there. And it's climbing.
!breach
=look grace: There's a hole in the port fuel bay. The hull melted.
=why grace: The fuel can see Adrian! It's migrating! My fuel is flying off to breed!
=jett rocky: Throw away bad fuel bay!
=jett2 grace: Jettison... now!
=more rocky: Thrust continues! Second bay!
@fx blast
@fx quake
comp: Excessive centrifugal force.
> The ship snaps into a spin. My chair tears loose and slams me into the screens. I can't breathe.
@fx crack
!rescue
=r1 rocky: Grace! Grace, answer!
=r2 rocky: No. Grace no die. I come.
=r3 rocky: Hold on, friend!
@show smoke
@cast grace@floor rocky@near
@pose grace lie
> The weight lifts. Air rushes in, and it burns. Ammonia. And standing over me, smoke pouring off his shell, is Rocky.
grace: Rocky! What did you do?!
@pose rocky low
rocky: Save... Earth... Save... Erid...
@pose rocky down
@music sorrow
grace: Rocky! No, no, no. Rocky!
` },

{ id: 'mend', title: "Patching Up", pages: '326–341', blurb: "Dragging a friend home through an upside-down ship, and a terrible idea with the best intentions.", src: `
@set cockpit+rocky+red+wreck
@music danger
@cast grace=hurt@floor rocky=burnt@near
@pose rocky down
> He's dying in my air. I have to get him back to his. But first I have to stop this spin from crushing us both.
> I can't kill the spin cleanly. So I let the centrifuge cables out by hand. Bigger circle, gentler pull.
comp: Centrifuge in manual mode. Warning.
> Half a g. And everything's upside down. Fine. I can work upside down.
!carry
=lift grace: Okay, buddy. Up you go. Ow, ow, you're hot.
=drag grace: Tethers over my shoulders. Pull. Just pull.
=lock grace: The airlock controls are smashed. Of course they are.
@set dorm+rocky+wreck
@cast grace=hurt@lock rocky=burnt@inlock
@pose rocky down
> There's an emergency valve inside his airlock. I can open it from in there. Then I have about one second to get out.
grace: Do it for him. He did it for you.
@fx blast
@fx whiteout
comp: Multiple injuries detected. Initiating treatment.
@fx sleep
@set dorm+rocky
@music sorrow
@cast grace=hurt@left rocky=burnt@inlock
@pose rocky down
> I wake up with my left arm wrapped in bandages and my lungs on fire. Rocky hasn't moved.
grace: Come on, pal. I did my part. Now you do yours.
> His radiator vents are packed with black soot. The stuff in there literally burned. If it stays clogged, I don't think he can heal.
@set lab+rocky+wreck
@music think
@cast grace=hurt@table
> But first, the sample. If I let it die, all of this was for nothing.
!adrianair
=read narr: Minus fifty-one degrees. Two percent of an atmosphere. Read straight off Rocky's dials.
=mix narr: Carbon dioxide, methane, a little argon. One gas at a time.
=open narr: The sampler clicked open. Welcome to your new home, little guys. Dig in.
> I smeared Astrophage inside as bait. Later on, the swab in there looks fuzzier. Something's growing. And I have no way to get it out.
> Genius move, Ryland.
@set dorm+rocky
@cast grace=hurt@left rocky=burnt@inlock
@pose rocky down
@show box
> So I build something for Rocky instead. A sealed steel box with a high-pressure pump, a camera, and a drill tipped with xenonite.
!drill
=drill narr: Grinding through a centimeter of xenonite. Slowly. Slowly.
=cam grace: And the camera's dead. Of course it is.
=find grace: There. That lever twitched. I found the jet.
=blow grace: Come on. Clear out. Please work.
> The soot blows away like dust. I seal the hole and sit down to wait.
grace: You can wake up any time now.
` },

{ id: 'taumoeba', title: "Taumoeba", pages: '342–362', blurb: "Rocky wakes, a predator gets a name, and an explosion lights up the Kazakh steppe.", src: `
@set wardroom
@music sorrow
@cast grace=yellow@left yao@r1 ilyukhina@r2 dubois@r3
> Stratt once gave me the worst errand of the project. Ask the crew how they wanted their last days to go.
yao: We have each made our arrangements. They are written here. I would prefer we not dwell on it.
dubois: It is a kindness to ask, Doctor Grace. Truly. I have made my peace.
ilyukhina: And I plan to enjoy my last few months very much. Put that in your report.
> They were so calm about it. I remember wondering what that kind of courage felt like.
@fx memory
@set dorm+rocky
@music hope
@cast grace=hurt@left rocky@right
@pose rocky low
@fx tap
rocky: Grace, question?
grace: Rocky! You're awake! Are you okay?!
!awake
=a rocky: Sick. How I get here, question?
=b grace: I carried you.
=c rocky: You touch my air. You hurt self. Thank.
=d grace: I also cleaned all the soot out of your radiator. Built a whole contraption.
=e narr: He's quiet for a worryingly long time.
=f rocky: You blow out dark stuff from inside me, question?
=g grace: ...Yes?
=h rocky: That not dirt. My body make that. Covers wounds while heal. You almost kill me.
grace: Oh no. Oh no, I'm so sorry!
rocky: Is okay. I heal enough first. You save me. Thank thank thank.
@word thanks
grace: Also I kind of sealed the sample in a chamber with no way to open it.
rocky: Usually you smart. Why stupid this time, question?
grace: Humans get dumb when we don't sleep. And when we're on painkillers.
rocky: Then sleep. I make tool for sample.
!glovebox
=g1 rocky: Make box. Keep Adrian air inside, human air outside.
=g2 rocky: Gloves stiff. Need better joints.
=g3 rocky: Good. Now human can reach inside.
@set dorm+rocky+night
@cast grace=hurt@bed rocky@right
@pose grace lie
@music calm
grace: Why do we think at the same speed, you and me? Out of all the ways life could turn out.
rocky: Animals smart enough to survive. We smart enough to beat animals. Same problem, same answer.
rocky: Bigger question. Why you and me both willing to die for others? Evolution hate death.
grace: It's good for the species.
rocky: Not all Eridians do this. Not all humans. You and me are good people.
grace: Yeah. I suppose we are.
@fx memory
@set baikonur+night
@music danger
@cast grace=casual@left
@lore baikonur
> Baikonur. Nine days before launch. I was shuffling paperwork in my little trailer when the shockwave hit.
@fx blast
@enter stratt=robe@right
stratt: Grace! The research center just exploded.
grace: Who was in there? Who?!
stratt: DuBois and Shapiro. Testing Astrophage generators. Fourteen others.
@set office+baikonur
@cast grace=teacher@left stratt@mid dimitri@right
dimitri: There is nothing left. Metal turned to vapor and fell as rain. Only Astrophage does this.
stratt: We have lost both science specialists. I need a list of replacements.
grace: Are you a robot?! Our friends are dead!
@fx slap
stratt: Cry later! We launch in nine days whether we grieve or not. Find me a replacement!
@fx memory
@set lab+rocky
@music think
@cast grace=hurt@table rocky@tube
@show glovebox
grace: All right, Adrian. Show me what you've got.
!predator
=p1 grace: So many kinds of cells. I just need to catch one in the act.
=p2 grace: There! It engulfed an Astrophage! It ate it whole!
=p3 rocky: Predator! You found! Happy happy happy!
=p4 rocky: Isolate! Isolate!
rocky: Now you name. Human culture. You find, you name.
grace: Uh. An amoeba from Tau Ceti. Taumoeba?
@lore taumoeba
rocky: Taumoeba. Good.
> Taumoeba breeds like crazy. In a few days I'm ranching fifty million of them. Now we just need them to survive somewhere else.
!worlds
=o2 rocky: No oxygen in there, question?
=o2b grace: No oxygen. Relax.
=venus grace: Venus air. Carbon dioxide, a bit of nitrogen, a hundred below.
=three rocky: Threeworld air. Carbon dioxide, nitrogen, sulfur dioxide. Minus eighty-two.
=o2c rocky: Confirm again. No oxygen, question?
=o2d grace: There is no oxygen, Rocky!
=wait rocky: Now we wait. We have hope.
grace: For once, everything is going great.
@fx blackout
@music none
> And then the lights went out.
` },

{ id: 'dark', title: "Lights Out", pages: '363–381', blurb: "A dead ship, a guide who doesn't need eyes, and four little beetles to the rescue.", src: `
@set lab+rocky+dark
@music tense
@cast grace=hurt@table rocky@tube
grace: Rocky? Everything's off. The whole ship's dead!
rocky: Why is problem, question?
grace: Because I can't see!
@word left right
!darkwalk
=d1 rocky: Ladder is left. Move left.
=d2 rocky: Stop. Reach up. Good.
=d3 rocky: Amaze. Humans helpless without light.
=d4 grace: Found the ladder. Thanks.
@set cockpit+rocky+dark
@cast grace=hurt@seat rocky@bulb
@pose grace sit
@fx power
> Emergency batteries. Four and a half days of air. Both generators dead, and no idea why.
rocky: Where is generator, question? Show me. I fix.
grace: I... don't actually know where it is.
rocky: Human memory useless!
!generator
=s1 rocky: Six small doors in storage. I hear them behind wall.
=s2 rocky: Next one. Lower.
=s3 grace: Got it. There's the generator.
=s4 grace: Ugh, that smell! The fuel line reeks of rot.
@set lab+rocky+dim
@cast grace=hurt@table rocky@tube
@music sorrow
> Astrophage doesn't rot. Astrophage doesn't smell like anything. Unless something has been eating it.
grace: It's Taumoeba. Taumoeba is in the fuel.
rocky: How, question?! How?!
grace: I let it loose. Somewhere since the crash, a leak, a crack. It got into the lines and ate everything. We're stranded out here forever.
rocky: Not forever. Orbit decay soon. Then we die.
grace: Thanks, buddy. Very comforting.
> On the bright side, that explains the methane on Adrian. Taumoeba eat Astrophage and leave methane behind. Great. Solved that one.
!power
=m1 rocky: I have some Astrophage. Make new engine from methane!
=m2 grace: Not enough thrust. I did the math twice.
=m3 rocky: Then give generator. I clean. Seal with my fuel. Ship live again.
@set dorm+rocky+dim
@cast grace=hurt@bed rocky@right
@pose grace lie
rocky: You no sleep thirty-one hours. Sleep now.
grace: Fine. It's been a hard day's night.
> A hard day's night. The Beatles. John, Paul, George...
@pose grace sit
@music hope
grace: The beetles! Rocky, the beetles have their own fuel! Sealed! Separate!
rocky: Enough to reach my ship! Good good good!
grace: I'll do the spacewalk right now!
rocky: No! Sleep first. Humans stupid when tired.
grace: Yes, Mom.
rocky: Sarcasm. Sleep. I watch.
@set hull+adrian+spin
@music tense
@cast grace=eva@start
> Next morning I'm clinging to the nose of a spinning ship while the universe whirls past every twenty-five seconds.
!beetles
=b1 grace: This seemed like a much better idea in bed.
=b2 rocky: Do task.
=b3 grace: Uh, Rocky. Can you make me a new bolt? I dropped one.
=b4 rocky: Yes. Hold bolts better.
=b5 grace: Both my hands are busy!
=b6 rocky: Then use third hand... hm. Forget. I make new bolt.
=b7 grace: Got all four. Coming in.
@set lab+rocky
@cast grace=hurt@table rocky@bench
@music think
> Rocky takes Paul apart in two hours, ignores the electronics completely, and wires the engine to obey sound. Classic Rocky.
!mount
=k1 rocky: Point beetles forty-five degrees out. Then we can turn ship.
=k2 grace: Three on the hull. George stays untouched, in case Earth still needs him.
@set cockpit+rocky+adrian
@cast grace=hurt@seat rocky@bulb
@pose grace sit
grace: When I reel the cables in, we'll spin up hard. I might black out. If I do, you take over.
rocky: Unhealthy for human, question?
grace: A little. You've got this.
@fx quake
rocky: Grace?! Grace not respond! I fix. I fix!
@set space+adrian+beetles
!despin
=c1 rocky: Too much spin. Push opposite.
=c2 rocky: Beetles easy. Ship with beetles not easy!
=c3 rocky: Rotation zero. Grace, wake now.
@set cockpit+rocky+zero
@cast grace=hurt@seat rocky@bulb
@pose grace sit
grace: Did... did you do it?
rocky: Rotation zero. You go quiet. Was scary.
grace: Good work, pal.
` },

{ id: 'coward', title: "The Third Choice", pages: '382–394', blurb: "Who was really chosen for the mission, and how.", src: `
@set office+baikonur
@music sorrow
@cast grace=teacher@left stratt@head yao@r1 ilyukhina@r2 lokken@r3
lokken: DuBois asked for one nanogram of Astrophage. The quartermaster gave him one milligram. A million times more.
grace: Oh God. One slip on a form.
stratt: We cannot delay the launch. If the ship waits, its orbit decays. We leave in five days.
grace: With who doing the science?
> Everyone at the table looked at me.
stratt: You have the coma genes. You know the ship. You know Astrophage better than anyone alive.
grace: No. No, no. I'm a teacher. I'm not an astronaut!
ilyukhina: Welcome aboard.
stratt: Why do you think I kept you at every meeting? You have been my third candidate all along.
grace: There has to be someone else. Anyone on that list!
stratt: The next name is a chemist from a distillery in Paraguay. We would have days to train her.
yao: It must be his choice. I will not fly with someone forced aboard.
grace: I don't want to die.
stratt: You have until five o'clock.
@fx memory
@set cockpit+rocky+zero
@music voyage
@cast grace=hurt@seat rocky@bulb
@pose grace sit
> I shove the memory down. We have a ship to fly on three borrowed engines, held on with Rocky's struts.
!steer
=s1 grace: Okay. John and Paul, four and a half percent.
=s2 rocky: John, Paul, four point five. Confirm.
=s3 grace: Ringo only. One point one percent.
=s4 rocky: Ringo one point one. Ship turning!
=s5 grace: Heading's good. All ahead full!
=s6 rocky: All beetles full! We go to my ship!
@set lab+rocky
@music sorrow
@cast grace=hurt@table
> Three hours of thrust. Just enough gravity to check the Venus and Threeworld tests.
> Both slides are still black. Every Taumoeba in them is dead.
rocky: What you see, question?
grace: Nothing. They died. Both tests.
@fx thump
rocky: Anger!
grace: All of it for nothing! Everything I gave up! I sacrificed everything for this!
@wait 1
rocky: We work more. We not give up. We work hard. We are brave.
> Brave. And that's when the last door in my memory swings open.
@fx memory
@set office+baikonur+dusk
@music stratt
@cast grace=teacher@left stratt@right guard@door
@pose stratt sit
stratt: Five o'clock. Have you decided?
grace: I'm staying. The kids need me. Someone has to teach the next generation to survive this.
stratt: You are hiding behind children. You are a coward.
grace: Fine! I'm scared! I don't want to die! I've earned the right to say no!
? I remember every word now. There was nothing else I could have said. Was there?
- Remember the refusal
    grace: My answer is no. Find somebody else.
- Remember begging
    grace: Please, Stratt. Don't ask this of me. I can't.
stratt: I am sorry, Doctor. You are going.
@go guard grab
grace: Get off me! You can't do this! Yáo will never accept it!
stratt: Yáo will be told you chose to be sedated early, for safety. You will sleep through the launch.
grace: Then I'll wreck the mission! I swear I will!
stratt: No, you won't. You are a decent man. But I prefer certainty. Before you wake, you will be given something that makes you forget.
> My amnesia. It was never the coma. It was her.
grace: Please don't do this. Please!
stratt: Think of the children, Grace. All the ones you will save.
` },

{ id: 'breed', title: "Survivor", pages: '395–408', blurb: "Facing the truth about himself, and teaching a microbe to tolerate poison.", src: `
@set lab+rocky+dim
@music sorrow
@cast grace=hurt@floor rocky@tube
@pose grace sitground
> I'm not a hero. I never volunteered. I was dragged onto this ship screaming.
> And the worst part is that Stratt was right. Here I am, doing the job anyway.
rocky: You very sad.
grace: Yeah.
rocky: I sad too. But not long. You scientist. I engineer. Together we fix.
grace: How?! It dies everywhere that matters!
rocky: Taumoeba live in your fuel. Eat all fuel. So Taumoeba strong. Adrian life very strong.
> He's right. Astrophage and Taumoeba come from the same biosphere. They should both be tough.
rocky: You have idea. I know you. Tell.
grace: I need a real test chamber. And gravity. Now, not in eleven days.
@pose grace stand
rocky: Spin now is dangerous. Why not wait, question?
grace: Human thing.
rocky: Understand. Not understand. But understand.
> So I lie flat in the storage room with a screen on an extension cord while Rocky spins us up. It works. Mostly.
@set lab+rocky+tanks
@music think
@cast grace=hurt@table rocky@tube
!limits
=l1 grace: Minus a hundred eighty to a hundred and seven. They shrug it off. Vacuum too, nearly.
=l2 grace: No carbon dioxide and they starve. Fair enough.
=l3 grace: Wait. I added a few percent nitrogen and they all died. Instantly.
=l4 rocky: Nitrogen?! Nitrogen harmless! Erid life need nitrogen!
=l5 grace: Threeworld is eight percent nitrogen. Venus is three and a half.
@act rocky low
rocky: Hopeless. Cannot change air of whole planet. Cannot change Taumoeba.
grace: Well. We can't change the air.
> On Earth, bacteria learn to survive our medicines. Kill most of them, and the survivors pass on their toughness. So let's do that on purpose.
!evolve
=e1 rocky: Make air only a little deadly! Breed survivors! Make more deadly! Again, again!
=e2 grace: Exactly. Build me ten tanks. Fast.
=e3 rocky: Yes! I make now!
@lore breeding
!breed
=v1 grace: Tank three comes through again. That's my lucky tank.
=v2 rocky: How much nitrogen now, question?
=v3 grace: Zero point six percent. Taumoeba-06 is alive and hungry.
=v4 rocky: Good good good! Go faster!
> Between generations I test whether I can eat Rocky's food. It's loaded with heavy metals.
grace: Why is there thallium in your lunch?!
rocky: Thallium healthy.
grace: It kills humans!
rocky: Then eat human food.
@set cockpit+rocky+zero
@music voyage
@cast grace=hurt@seat rocky@bulb
@pose grace sit
rocky: My ship flash engines soon. I set beacon before leaving.
grace: Hey, what's your ship actually called?
rocky: Ship.
grace: It doesn't have a name?
rocky: What is name of your chair, question?
grace: ...Okay. Blip-A it is.
!beacon
=f1 rocky: Flash in three, two, one. Now!
=f2 grace: Got it! Faint, but that's your ship.
=f3 rocky: Tell angle. I turn us.
=f4 rocky: Going to my ship. Good good good.
` },
] };
