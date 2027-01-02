// Part One: Culture Plate.
export default [
{ id: 'shoot', title: 'A Battle That Is Not a Battle', pages: '1–5', src: `
@set desert
# Here is the tale of a man who travelled an absurd distance and stayed away an absurd time, all for the sake of a game. His name is Gurgeh.
# It opens with a battle that isn't one and closes with a game that isn't one either. As for who I am: patience. That comes later.
@cast gurgeh=gurgehSuit yay=yaySuit
@lore gurgeh yay
> Dust lifts from every step. Inside the suit it is cool, though one corner of the visor is black and the right leg drags. Somewhere beyond the dunes, surf is booming.
yay(smile): Keep up, Gurgeh! They're coming round again.
> A flock of small missiles banks over the ridge, strobing red.
!tac shoot
[won] yay: Not bad for a man who claims to hate this. Oh, look out, there's one more—
@fx hit gurgeh
suit: You are dead.
@pose gurgeh topple
> The suit locks rigid and tips him face down into the sand. His nose itches. He cannot scratch it.
~ What am I doing here?
@set club
@cast gurgeh yay=yaySuit
@lore shoot
[lost] yay: You were terrible, you know.
yay: You said you were bored. I thought a shoot might cheer you up.
gurgeh(frown): It's childish, Yay. All that noise for nothing.
yay: Don't be pompous. Nothing gets destroyed. The missiles just come apart with enthusiasm. I could rebuild one in half an hour.
gurgeh: Then it's false.
yay: And what isn't?
gurgeh: Skill. Achievement of the mind. Feeling.
@enter shuro
shuro(smile): Mr Gurgeh? It's an honour. I'm Shuro. I've filed every one of your theoretical papers.
gurgeh: How thorough of you.
shuro: If you ever had time for a game… Deploy is my best. I play off three.
? The young man waits, glowing with hope.
- Indulge him with a word of advice {standing+5}
    @act gurgeh nod
    gurgeh: Secure your blocking piece early, Shuro. Good day.
- Brush him off {focus+10}
    @act gurgeh shake
    gurgeh: Some other time, perhaps. Or never.
@exit shuro
yay(smile): You love that.
gurgeh: I find it tiresome.
gurgeh: Let me teach you, Yay. Properly.
@act yay shake
yay: Be your protégée? No, thank you. Chamlis and I will come by the day after tomorrow, if you still want us.
@act gurgeh shrug
gurgeh: If you like.
yay: I do.
@exit yay
> Recovery drones drift past, laden with glittering wreckage. Gurgeh lets the fragments in his hand fall back into the sand.
`},

{ id: 'party', title: 'Four-Colours', pages: '5–14', src: `
@set balcony
@cast gurgeh
@lore glands chiark
> Night on a balcony above a shallow lake. Through the cloud, the far side of the Orbital glows faintly. Music and talk spill from the faculty hall behind him.
? He has glanded Sharp Blue, the game-player's drug. His next opponent is showy and hollow. Does he need it?
- Let the drug go {focus+10 insight+1}
    > Something inside him unclenches. The sharpened world softens back to ordinary.
- Keep the edge {morale+1 focus-5}
    > He keeps it anyway, out of vanity more than need.
@set university
@cast gurgeh mawhrin fors
@lore mawhrin fourcolours
> Tapestries, blond wood, trays of drinks gliding between the tables.
mawhrin(amused): Jernau Gurgeh! I thought this infant had frightened you off.
gurgeh: Your name?
fors: S-Stemli Fors.
gurgeh: And your colour?
fors: Green, please.
> The little drone, no bigger than two cupped hands and shaped like an antique spaceship, settles humming on Gurgeh's shoulder. He taps it away.
!game fourcolours
[won] > He finishes with a flourish, sweeping the last piece round to leave a neat red square.
[won] mawhrin(amused): Cheap trick. The boy was easy meat. You're slipping, Gurgeh.
[lost] mawhrin(amused): Magnificent. Beaten by a schoolboy. I shall treasure this.
@exit mawhrin fors
@enter chamlis boruelal
@lore chamlis boruelal
chamlis: Ah, my friend.
> Chamlis Amalk-ney stands a metre and a half tall, its plain casing worn matt by four thousand years.
boruelal: Another triumph, Jernau? Come and teach for us properly instead of drifting through.
@act gurgeh shake
gurgeh: I'd be bored in a week, Professor.
chamlis(amused): He would be a dreadful teacher. He once poured a drink over a student.
gurgeh: That was a year ago. And Yay had earned it.
boruelal: We may have found someone to match you. A young—
@fx crash
> A crash from the far end of the hall. Earlier a lecturer's pet bird got loose. The professor absently parks her glass on top of Chamlis and hurries off.
@exit boruelal
chamlis(uneasy): That will be Mawhrin-Skel again.
gurgeh: Who is this match?
chamlis: A Stricken prodigy, fresh off the GSV Cargo Cult.
@enter boruelal mawhrin
mawhrin: Anatomy lesson.
boruelal(frown): Someone brought in an injured chirlip. This machine offered to treat it, and then took it apart in front of the diners.
mawhrin: Fascinating bones. Partially cantilevered.
@lore sc
> Mawhrin-Skel was built for Special Circumstances, Contact's sharp end, then judged too unstable for the work, stripped of its weapons and turned loose.
mawhrin(angry): Meatbrain.
chamlis(angry): Cretinous whelp.
@fx flash mawhrin
@exit mawhrin
boruelal: I feel rather sorry for it. The girl is shy. She may come to the concert at Tronze.
gurgeh: I shall be gentleness itself.
@set balcony+weather=fireworks
@cast gurgeh chamlis
chamlis: Fireworks. Shall we take the air?
> Fire blooms over the lake. For a moment even Gurgeh forgets to be bored.
`},

{ id: 'ikroh', title: 'Rain at Ikroh', pages: '14–25', src: `
@set ikroh
@lore ikroh
> Ikroh: turrets and cupolas above a wooded fjord, and rain that never seems to finish.
@set lounge
@cast gurgeh yay chamlis
@lore deploy
yay: Your house smells wonderful.
chamlis: Bonise wood. The old Waverians bred it to be fragrant when burned.
yay: One more game, Gurgeh. I'm getting closer.
!game deploy
[won] gurgeh: You nearly had me. If you had double-secured that blocking piece two moves sooner…
[lost] yay(smile): I won! Chamlis, record that. Frame it.
gurgeh: How goes the landscaping?
yay(frown): Elrstrid and Preashipleyl won't hear a word. Why build another ordinary continent? Give me oceans with magnetised islands floating over them.
chamlis: And if the islands collide?
yay: Then they collide! I'm going for a run.
@exit yay
@music sorrow
gurgeh: Everything looks grey lately, Chamlis. In the old days a player could stake a house, a title, a life. Here there is nothing to lose.
chamlis: You named yourself Morat, game-player. Perhaps Shequi would have suited you better. Gambler.
gurgeh: I'm a little afraid of this girl from the Cargo Cult. I have a reputation now. That is something to lose.
@lore contact
chamlis: This isn't a heroic age, you keep saying. If you want novelty, I could ask Contact. They have the best Minds.
gurgeh: Cooped up on a GCU with do-gooders? No.
chamlis: I only meant they might suggest something. Though they are devious. Gamblers themselves, and used to winning.
@enter yay
yay(smile): It's freezing out there!
> Chamlis fusses over her with a towel by the fire while the light drains out of the afternoon.
@set lounge+night
@cast gurgeh yay chamlis ren enum
@music court
> After dinner an aircraft sets down on the lawn and disgorges a crowd on its way to a concert. Someone has brought a pet.
ren(smile): Jernau. I was beginning to think you never left that board.
enum: Twenty-three. Twenty-three people.
> The Styglian enumerator, three-legged, blond and headless, sways over Gurgeh's slippers.
enum: Say six.
ren: Is it giving you advice? Come and play cards. I promise to cheat only a little.
@lore enumerator
!game bluff
@exit enum ren
yay: You're going to ask me to stay again.
gurgeh: Why do you always refuse me?
yay: Because it matters to you. You want to take me the way you take a piece, or a stretch of board.
~ She isn't entirely wrong. That is the irritating part.
chamlis: Well? Shall I have a word with Contact?
? Chamlis waits by the lift.
- "Why not? What have I got to lose?" {insight+1} [eager]
    gurgeh(smile): Why not. Let's see what our betters dream up. What have I got to lose?
- "Ask. Quietly." {focus+10}
    gurgeh: Ask, then. Discreetly. I promise nothing.
@set transit
@cast yay chamlis
@lore orbital
> Two hundred metres down, through mountain and bedrock, a transit car races beneath the Plate.
yay: Contact? I thought you distrusted them.
> Chamlis lifts a screen away from the wall. Behind the pretend window is a real one, a slab of crystal with vacuum on the far side.
chamlis: I do. But I know a few people there. It may give him something to think about.
> At its stop Chamlis disdains the lift and shoots straight up the empty tube. Yay shakes her head at such elderly showing off.
`},

{ id: 'visitor', title: 'The Visitor', pages: '26–34', src: `
@set study
@cast gurgeh
> The four farside Plates, three million kilometres off, shine silver on the fjord. Gurgeh paces his circular balcony, dictating and declining invitations.
@lore snowflake
? Among the day's distractions, one holds his attention.
- A rumour of a game played on snowflakes, never twice on the same board {insight+2}
    > No file mentions it. He files it away in his head regardless.
- An entertainment about sentient glaciers {focus+15}
    > He expects to despise it and ends up sketching a glacier game of his own: rivers dammed, mountains ground down.
- Watch the gliders over the far cliffs {standing+5 focus+5}
    > Later two riders stop by, and he gives the younger a carved Bataos piece she admired.
@enter loash
@fx arrive loash
loash: Do I address Chiark-Gevantsa Jernau Morat Gurgeh dam Hassease?
gurgeh: You do, at unnecessary length.
loash: Loash Armasco-Iap Wu-Handrahen Xato Koum, of Contact. I travel aboard the (D)ROU Zealot, between the Flexible Demeanour and the Unfortunate Conflict Of Evidence.
gurgeh: That was quick.
loash: I happened to be in the volume. Contact may have found something to interest you. It concerns a game, and travel. How long would you spend away?
gurgeh: Half a year, say. No game has taken me more than three days to learn.
loash: This one may take longer. On that basis I shall report back. Farewell.
gurgeh: Wait. Will I hear anything more?
loash: Probably not.
@fx leave loash
@exit loash
gurgeh: House, call that drone back.
house: Which drone, Jernau? I have heard only silence for eleven minutes.
@lore hub
hub: Hub here, Makil Stra-bey subsection. What can we do for you?
@fx star
> An extra star hangs near the fading vapour trail. Then it moves, and is gone.
hub: The Zealot crash-stopped from forty kilolights for a five-minute chat with you. Very glamorous.
hub: Gurgeh, this is Hub Entire now. All of me. The ship says it carries no drone of that name. Be careful.
chamlis: You must have annoyed it. They were sizing you up, and you've turned them down. I'm sorry I started this.
gurgeh: Did I miss the chance of a lifetime?
chamlis: More likely a narrow escape. Good luck against the prodigy.
hub: For what it's worth, we agree with the drone.
gurgeh: Were you listening to that?
hub: We were interested. Had it been purely personal, we wouldn't have heard a word.
`},

{ id: 'possession', title: 'Possession', pages: '34–38', src: `
@set train
@cast gurgeh dreltram
@lore possession
> The antique maglev swings out over a gorge. Gurgeh spent the morning flicking lodestones into the track's field and thinking of floating islands.
dreltram: A game of Possession, Mr Gurgeh? I'd treasure a defeat at your hands more than a win over anyone else.
gurgeh: Take the maximum lead. Seven pieces. And I'll play without glands.
> He spins the dials on his hidden-piece wafer and sets it face down without looking. A whim.
!game possession
> Hunting for his wafer among goblets and paperweights, Gurgeh picks up a sheaf of cards. Behind him, a small embarrassed cough.
> He is holding Dreltram's mine cards.
gurgeh: Forgive me. I was looking for my own piece.
~ He thought I was cheating. For one instant I was suspected, and the fear of it was exquisite.
> At the deadline the hidden piece is revealed. It surfaces on the very square where his own Heart stands.
[won] dreltram: Good heavens. You had the game won.
dreltram: I believe the loser keeps the Heart, as a memento.
gurgeh: I'd rather keep the wafer that betrayed me.
`},

{ id: 'stricken', title: 'The Full Web', pages: '38–52', src: `
@set tronze+night
@cast gurgeh fan
@lore tronze reality
gurgeh: All reality is a game. Physics itself is a set of rules in play. The perfectible games, chess and its cousins, come from societies that hadn't yet built minds.
fan: My game is about interruption. You keep talking, and only pause when—
@enter mawhrin
mawhrin: Not interrupting, am I?
@exit fan
> Below Tronze a waterfall drops a full kilometre. The Sixty-fourth Day concert is over and smaller bands echo off the peaks.
mawhrin: I've found your adversary. She's at Hafflis's table.
> The drone plucks a nightflower and strips it petal by petal.
mawhrin: Nervous? Your pulse is dropping as you climb the stairs. Impressive control.
gurgeh: Don't let me keep you.
mawhrin: Nothing on this Orbital can keep me, dear Mr Gurgeh.
@set hafflis
@cast gurgeh hafflis boruelal=boruelalRobe olz mawhrin
@lore olz hafflis
> Coals glow down the middle of a great stone table. A miniature bucket line carries skewers over the fire beneath strings of paper lanterns.
@act hafflis hands
hafflis(smile): Gurgeh! Sit, sit.
boruelal: Well enough for Stricken, Jernau? Don't ask me to invigilate. I'm gloriously drunk.
olz: I… would like to play.
mawhrin(pleased): Oh good. A fight.
@enter chamlis
mawhrin: Twenty-one point two seconds. You said twenty.
chamlis(amused): I had a wager with myself that you'd count.
@fx flash mawhrin
> Mawhrin-Skel blazes white and punches a hole clean through the clouds overhead. Drones from the Hub, the Manufactury and the university gather to adjudicate.
@exit mawhrin
@lore stricken
!game stricken1
> Six hours pass. Olz Hap plays with frightening luck and nerve. She is reaching for a Full Web: every point in the game-space held at once. Nobody in the Culture has done it.
> Slowly Gurgeh claws his way back. Now the Full Web could be his. Lanterns drift down over the parapet. Someone calls a break.
@set tronze+mood=dawn
@cast gurgeh mawhrin
@music mystery
mawhrin: Why leave it to chance? I can tell you which beads sit in which globes. They didn't strip everything out of me.
@act gurgeh shake
gurgeh: You're talking about cheating.
mawhrin: You've already won. She loses nothing more. And the Culture gains a legend.
chamlis: Ready to resume, Jernau?
> Before he can answer, his own voice replies from the terminal.
gurgeh(remote): I'm on my way.
> He never opened his mouth.
mawhrin: You see how easily they're fooled. Yes or no?
> In his pocket his fingers find the ceramic wafer.
? The dawn comes up over the plain.
- "Only the five prime points and the four verticals. No more." [cheat]
    > Mawhrin-Skel tells him.
- Hesitate, and say nothing {focus-10}
    > He opens his mouth to refuse. The drone, taking silence for consent, begins to whisper the positions. He does not walk away.
@set hafflis+mood=dawn+empty
@cast gurgeh olz chamlis
!game stricken2
> It is almost enough. On the final move the girl finds one brilliant reply and the Full Web comes apart.
> Gurgeh wins by thirty-one points, two short of the record.
@act olz nod
olz: Thank you, Mr Gurgeh. That was the best game I've ever played.
> Later a cleaning drone finds a crushed ceramic wafer under the stone table and throws it away.
`},

{ id: 'blackmail', title: 'Blackmail', pages: '52–67', src: `
@set woods
@cast gurgeh
> He wakes with the taste of defeat. To shake it off he walks the coast path toward Hassease, the house where he was born.
!tac storm
@enter mawhrin
mawhrin: Gurgeh. We need to talk about last night.
gurgeh: I thanked you already.
mawhrin: I want you to help me back into Contact.
@act gurgeh shake
gurgeh: Absurd.
@fx zap gurgeh
@pose gurgeh die
> His legs fold. He lies in the wet grass, able to move nothing but his eyes.
mawhrin(angry): Listen. My record of that game is lodged with a Special Circumstances Mind. It cannot be faked and it cannot be denied.
mawhrin: Do you know what it is to be built for one thing and forbidden to do it?
mawhrin: They cut the soldier out of me and left the ghost limbs. I have nothing to lose. Help me, or I end your name.
@pose gurgeh idle
@wait 1.2
gurgeh: All right. I believe you. But I have no influence.
mawhrin: GSVs invite you as a guest. And didn't Contact call on you the other night?
> A screen unfolds from the drone like a flat flower, showing the inside of his own home.
@fx leave mawhrin
@exit mawhrin
@set village
@cast gurgeh chamlis
@lore celleck
> Celleck: green-stone galleries, fountains, a red dirigible overhead and a black tzile asleep on the bandstand roof.
@set apartment
@cast gurgeh chamlis
> Mirrorfish turn in a tank set into pearl-inlaid sandstone. Gurgeh has been talking for an hour and saying nothing.
chamlis: How can I help if you won't say what's wrong?
gurgeh: Just reach Contact again. Please.
chamlis: I'll ask my friends. The Of Course I Still Love You and the Just Read The Instructions.
gurgeh: Not warships?
chamlis: With names like those?
@set lounge+night
@cast gurgeh
> He burns his clothes, plunges into ice water, and calls the Hub.
hub: Bugged? How exciting. We'll send a team. This is fun!
@lore gunboat
> While drones sweep the house he digs. The Limited Offensive Unit Gunboat Diplomat once backed Mawhrin-Skel. A link over twenty thousand light years is possible.
? Everything checks out. What now?
- Study how Special Circumstances recruits {insight+2 focus-10}
    > He reads until the logs go grey.
- Try to sleep {focus+15}
    > Sleep comes late and brings nothing.
@set transit
@cast gurgeh
hub: The Gunboat Diplomat has answered, via the GSV Youthful Indiscretion. It's in the Altabien-North cluster, two and a half thousand light years off.
hub: There's a postscript. "Nice to hear from you again." Have you been writing to warships behind my back?
`},

{ id: 'offer', title: 'The Offer', pages: '68–87', src: `
@set hills
@cast gurgeh
> Three sleepless days. Edge and Focal only leave him jangling. He walks out into the hills and leaves his terminal behind.
!tac hike
@set ikroh+mood=day+weather=motes
@cast gurgeh feyl
> On the fourth day he sits in a sunbread tree watching feyl crop the wineberries. A small, plump drone with no aura crosses the lawn.
@exit feyl
@enter worthil
@lore worthil
worthil: Worthil, of Contact. Forgive my predecessor's manner. Your roofs follow the mean angle of the mountains. Your idea?
gurgeh: A private theory. I've never told anyone.
worthil: What I have to say must stay confidential.
@set lounge+night
@cast gurgeh worthil
@music mystery
@fx holo
@lore clouds azad empire
worthil: The Greater and Lesser Clouds, a hundred thousand light years away. Nearly two years each way. Five years in all.
worthil: In the Lesser Cloud lies an empire ruled by a game. The game is called Azad, which means machine, or system. The empire took its name.
gurgeh: Ruled by a game?
worthil: Whoever plays best governs. The winner of the great tournament becomes emperor.
> The hologram opens onto a board twenty metres across, a riot of mosaic with hills built up in tiers and pieces like nothing grown or made.
gurgeh: That is one board?
worthil: One of three, with lesser boards and cards besides. The Azadians have three sexes. The intermediate one, the apex, holds all power.
@lore apex
worthil: With luck and study you might rank as a clerk, or a lieutenant. Their game rooms are shielded and players are tested for drugs. As an alien you could hold no office.
gurgeh: A clerk. You flatter me.
worthil: They also wager on their own bodies. And they have done things to other species that I won't catalogue.
gurgeh: How long have you known?
worthil: Seventy-three years. They believe we come from the Greater Cloud and are barely twice their number.
worthil: The GSV Little Rascal leaves soon. You would have to decide within days.
@set ikroh+mood=grey+weather=motes
@cast gurgeh
> Two days on, beside a stone bench and an old iron cannon a friend once cast for him.
yay: The recluse! I'm off on a cruise with Shuro. The clipper Screw Loose. A month or two.
> The screen dies.
@enter mawhrin
mawhrin: Well? Will you speak for me?
> It plucks the terminal from his hand and crushes it.
mawhrin: One hundred and twenty-eight hours, Jernau Gurgeh.
@exit mawhrin
@set cellar
@cast gurgeh chamlis
chamlis: Five years. This isn't like you. You've always been so measured.
? What does he tell his oldest friend?
- "I'm only human." {focus+10}
    chamlis: That, my dear friend, has never been an excuse.
- "I have to know how good I really am." {insight+2} [honest]
    chamlis: Now that I believe. It frightens me a little, but I believe it.
`},

{ id: 'farewell', title: 'Farewell to Chiark', pages: '87–96', src: `
@set transit
@cast gurgeh worthil
> He wrote a confession for Boruelal to open if he died, carried it all the way to the university, and brought it home again.
gurgeh: I'll go.
worthil: Splendid. A gift: flora from a gas giant. Your ship is the Limiting Factor, an old Murderer-class warship.
gurgeh: And no armed escort. Give me some mild librarian of a drone.
gurgeh: One condition. Mawhrin-Skel. I want its case reopened.
worthil(uneasy): A foolish promise to have made. I will see what can be done.
@set tronze+night+weather=fireworks
@cast gurgeh hafflis boruelal vossle chamlis enum
@music court
@act hafflis hands
hafflis: To Gurgeh! Off to the Pardethillisian Games!
> Hafflis topples backwards off the parapet and bobs gently in the safety field.
hafflis: Oops.
@lore cover
vossle: I came all the way from Rombree for this. Is my cannon still rusting in your woods?
gurgeh: Faithfully.
> Nearby, two of Hafflis's children are baffling an enumerator at three-cups.
vossle(smile): Go on, champion. Show the little beast how it's done.
!game cups
chamlis: A present. An old custom: open it once you're under way.
> Gurgeh does something he rarely does and embraces the old machine. Blue flames leap from the coals and the falls glow from within.
@set lounge
@cast gurgeh worthil
> Morning. He burns the confession and stirs the ashes to dust.
@enter mawhrin
mawhrin: Down the chimney seemed fitting. I hear I'm recalled.
worthil: You are indeed.
mawhrin(pleased): Thank you, Gurgeh. A good journey, and much luck.
@exit mawhrin
@set transit+ship
@cast gurgeh worthil
@lore limiting
> A third of a kilometre of warship: needle nose, three long blisters forward, five fat ones around the waist.
worthil: Three blisters hold the great boards, one a hangar, and the fifth a swimming pool. The yard couldn't bear to leave it empty.
ship: Welcome aboard, Jernau Gurgeh. Any dietary requirements?
@set space
> Without a sound, the underside of the Plate falls away.
# Points to ponder. Does our hero grasp what he has agreed to? Has it crossed his mind that he might have been played? Of course not. Where would be the fun in that?
`},
];
