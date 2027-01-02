import { lines } from '../../../core/lines.js';

export default lines(`
# bell
phil (smug 2, over the bell, showman teacher) {beckon}: Hold it! Ninety bucks for the observatory trip, or miss the stars forever.

# pay1
teen (warm 1, handing it over) {voice=teen1 as="Student" @kid1}: Here you go, Mr. Wenneck.

# pay2
teen (earnest 1, eager) {voice=teen2 as="Student" @kid2}: I counted it twice!

# pay3
phil (proud 1, pocketing it) {thumbs_up}: Knew you'd come through.

# max
phil (confused 1, stopping him) {>max}: Max? No trip for you?
teen (sad 2, mumbling) {voice=teen1 as="Max" @max}: I'm grounded. I've only got twenty.

# cover
phil (warm 2, generous) {>max}: Hand it over. I'll float you the rest.
teen (surprised 2, brightening) {voice=teen1 as="Max" @max}: Seriously? Thanks, Mr. Wenneck!

# envelope
phil (smug 2, to himself, uncapping a marker): One envelope. V, E, G, A, S.

# curb
alan (anxious 2, slouching in his seat) {>doug}: Must we park this close to a school?
doug (confused 1, glancing over) {>alan}: Why?
alan (whispering 2, grave) {whisper}: I owe this library forty bucks. Overdue owl book.

# escape
teen (urgent 1, calling after him) {voice=teen2 as="Student" @asker}: Mr. Wenneck, quick question!
phil (cold 1, not slowing down) {dismiss}: It's the weekend. I'm a mirage.

# caught
teen (earnest 2, blocking his way) {voice=teen1 as="Student" @asker2}: Is the volcano project graded?

# car
phil (awed 2, admiring the car) {point}: Sweet ride. I'm driving.
doug (anxious 2, guarding the wheel) {shake_head}: Not a chance. Hey! Mind the leather!

# go
phil (urgent 2, dropping into the seat): Drive, before another one asks about homework.

# who
phil (confused 1, noticing Alan) {>alan}: And you are?
doug (awkward 1, patient): Alan. Tracy's brother.
alan (deadpan 2, wounded): We've met four times.
phil (awkward 1, breezing past it) {nod}: Right! Good to see you, man.

# pack
melissa (cold 1, supervising) {>stu}: Sunscreen. Wear it. I can always tell.
stu (sheepish 1, obedient) {nod}: Sunscreen. Wearing it. Check.

# wrongpack
melissa (suspicious 2, sharp) {>stu}: Why would you need that in wine country?

# callme
melissa (annoyed 2, arms folded) {>stu}: Call the minute you arrive. Not like Phoenix. I waited two hours.
stu (pleading 1, mild) {>melissa}: I was giving the keynote.
melissa (cold 2, unmoved): And?
stu (sheepish 2, folding instantly) {nod}: And you're right. Sorry.

# worry
melissa (suspicious 2, sighing) {sigh}: I just know Phil will drag you to some casino.

# napa
stu (earnest 2, reassuring) {>melissa}: Honey, it's Napa. The wildest thing there is a cheese plate.

# slip
stu (awkward 2, sweating) {>melissa}: Casinos? In Napa? Ha. What's a casino?

# phil
melissa (disgusted 2, scoffing) {dismiss}: Phil could find a slot machine in a vineyard.
stu (earnest 2, overeager) {nod}: Gambling's tacky. Why risk us for a sad buffet?

# threat
melissa (menacing 2, sweet and icy) {>stu}: One casino charge and you'll regret it.
stu (awkward 2, strained smile) {thumbs_up}: Noted. Very motivating.

# mature
melissa (weary 1, softening slightly) {sigh}: If only your friends were as grown up as you.
stu (proud 1, confident) {>melissa}: They are. You just don't know them.

# holler
phil (shouting 3, gleeful, from outside) {^off}: Paging Doctor Flossy Pants! Your chariot awaits, Doctor Flossy Pants!

# leave
stu (sheepish 2, grabbing his bag): That's my ride.
melissa (sarcastic 2, bone dry) {>stu}: Off you go, Doctor Flossy Pants.
stu (tender 1, lingering): I'll miss you.
`);
