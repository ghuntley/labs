import { lines } from '../../../core/lines.js';

export default lines(`
# signal
phil (anxious 1, squinting): Okay. What now?
alan (determined 2, spy voice): Flash him. Signal the deal's live.
phil (exasperated 2, turning): We're in the middle of nowhere. Obviously it's live.
stu (urgent 2, tense): Just flash, Phil.

# flashed
stu (scared 2, startled): He flashed back!
alan (smug 1, vindicated) {nod}: Protocol.

# trip
alan (pained 2, in the dust): Nailed it.
chow (giddy 3, cackling) {laugh as="Stranger"}: Graceful as a fainting walrus!

# meet
phil (determined 2, calling) {>chow}: We've got your eighty.
chow (cold 2, commanding) {beckon as="Stranger"}: Throw it. Then Doug's yours.

# polite
=a stu (awkward 2, painfully polite) {wave >chow}: Excuse me. Lovely morning. Your name was?
=b phil (angry 2, blunt) {point >chow}: Doug first, tough guy.
=br chow (annoyed 2, icy) {as="Stranger"}: Rude. Someone politer.
=r chow (proud 2, grandly) {show}: Mister Leslie Chow.

# verify
stu (awkward 2, softly) {>chow}: Charmed. Stuart. Could we confirm Doug's safe first? Pretty please?
chow (amused 2, mock gracious) {nod}: But of course, Stuart.

# threat
chow (menacing 2, silky): Intact. Pay, or things get loud.
phil (urgent 2, low) {>stu}: Toss it, Stu.

# paid
thug1 (calm 1, checking): All here.
chow (giddy 3, flourish) {show}: Voila! One Doug!

# wrong
stu (surprised 3, shrieking) {gasp}: Who's this?!
phil (furious 2, outraged) {point >chow}: That's somebody else's Doug!
chow (confused 2, offended): He said Doug. I deliver Doug.

# other
otherdoug (exasperated 3, vindicated) {>chow}: Been telling you! Wrong guy!
otherdoug (annoyed 2, at Alan) {point >alan}: Alan, what mess is this?
phil (confused 3, wheeling) {>alan}: You know this man?
alan (calm 1, plain): My liquor store acquaintance.

# name
phil (furious 2, ignoring) {yell}: Whatever! Where's Doug?
otherdoug (annoyed 2, thumb at chest): Right here. Doug.
alan (amused 2, tickled) {laugh}: Two Dougs! Textbook mix-up.

# refund
phil (angry 3, chasing) {>chow}: Chow! Exchange! Refund!
otherdoug (pleading 2, quick) {plead}: Keep me. I'm a great Doug.
chow (sarcastic 3, leaving) {dismiss}: No refunds, darlings!

# gone
phil (furious 3, kicking dirt) {yell}: Damn it!
alan (annoyed 2, echoing): Darn it!

# call
tracy (anxious 3, grabbing the phone) {~phone}: Hello?
phil (weary 2, clearing his throat): Tracy. Hey. It's Phil.
tracy (panicked 3, rising) {~phone}: Phil, where on earth are you all? I'm losing my mind.
phil (weary 2, slow): Okay. So. We messed up.
tracy (confused 2) {~phone}: Messed up how?
phil (desperate 2, stumbling): The bachelor party. The whole night. It got away from us, and... we lost Doug.
tracy (surprised 3) {~phone}: You what?
phil (desperate 2): We can't find him anywhere.
tracy (furious 2, disbelieving) {~phone}: The wedding is in five hours, Phil.
phil (deadpan 2, flat): Yeah. That's not looking good.

# ride
stu (confused 2, probing) {>otherdoug}: Why'd Chow grab you?
otherdoug (exasperated 2, animated): Saw us at the Bellavista craps table. Figured we're pals.

# mixup
stu (angry 2, accusing) {point >otherdoug}: After you sold Alan Sky High!
otherdoug (sheepish 2, wincing) {rub_head}: Swapped two orders. Oops. Sorry, Alan.

# muse
otherdoug (amused 2, musing) {think}: Sky High. Dumb name. Everybody lands on the carpet. Nobody lands up high.
alan (earnest 2, pitching) {point}: Rebrand. Floor Fizz.

# eureka
stu (urgent 2, seizing it) {>otherdoug}: Hold on. Say that again.
alan (proud 1, helpful): Floor Fizz.
stu (urgent 3, intense): Him! Up high...

# tackle
phil (sad 2, on phone): Trace, I feel awful...

# smooth
tracy (panicked 2, alarmed) {~phone}: Phil? Are you there?
stu (urgent 2, breathless): Tracy! Stu speaking.

# cover
=q tracy (anxious 3, demanding) {~phone}: What's happening? Where's Doug?
=a stu (warm 2, forced calm): Paying for brunch. Phil's rehearsing a bad toast.
=b stu (panicked 2, babbling): Wind tunnel! Charity wind tunnel!
=br tracy (confused 3, rising) {~phone}: A what?
=r tracy (calm 1, exhaling) {~phone}: Fine. Hurry back.

# know
phil (furious 3, spitting dust) {>stu}: Are you insane?
stu (determined 3, certain) {>phil}: I've worked out where Doug is.
`);
