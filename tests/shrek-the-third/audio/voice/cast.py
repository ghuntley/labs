#!/usr/bin/env python3
"""Writes cast.json: a description of each original voice. n = audition candidates, manner = habitual delivery."""
import json, os
C = {}
def v(w, g, age, f0, n, desc, say, want='', manner='', **k): C[w] = dict(g=g, age=age, f0=f0, n=n, desc=desc, say=say.replace('!', '.'), want=want, manner=manner, **k)
def alias(w, src, **k): C[w] = {'from': src, 'g': C[src]['g'], 'age': C[src]['age'], **k}

v('narrator', 'm', 62, 105, 3, 'A kindly, seasoned storyteller reading a fairy tale aloud. Rich, warm, velvety baritone with a refined British accent, a twinkle of dry humour and unhurried charm.',
  'Once upon a time, in a kingdom far, far away, there lived an ogre who wanted nothing more than a quiet afternoon. He did not get one.', 'narr1.5 warm.8 full.5', 'storytelling')
v('shrek', 'm', 40, 100, 5, 'A big, heavyset Scottish man around forty. Deep, low, gravelly bass-baritone voice with a strong Scottish accent. Gruff, dry and weary, with a warm heart underneath.',
  'Look, all I wanted was one quiet evening at home in my swamp. A bit of peace, a bowl of soup, and nobody knocking on my door.', 'low.8 rough.8 full.8 hum.5', 'gruff')
v('fiona', 'f', 30, 205, 4, 'A spirited, down-to-earth young woman around thirty. Clear, warm, slightly husky mid-range voice with an American accent. Poised and royal one moment, blunt, funny and tough the next.',
  'I spent years waiting in a tower for somebody to rescue me. Trust me, I am done waiting. Hand me that sword and let us get moving.', 'expr.8 warm.5 dom.4', '')
v('donkey', 'm', 32, 165, 5, 'A fast-talking, upbeat, chatty young man in his early thirties. Bright, lively tenor voice with an American accent. Cheerful, friendly, funny and full of energy.',
  'Oh man, this is going to be the best road trip ever. We can sing songs, play games, and stop for waffles on the way. You and me, buddy.', 'fast1 expr.8 hum.8', 'upbeat and chatty')
v('puss', 'm', 45, 105, 5, 'A suave, swashbuckling Spanish swordsman in his forties. Smooth, deep, velvety and slightly husky baritone with a thick Spanish accent. Gallant, dramatic, romantic and slyly funny.',
  'Fear not, my friend. I have crossed deserts and fought a hundred knights before breakfast. Now, where did I leave my hat?', 'low.6 dram1 rough.4', 'gallant and suave')
v('artie', 'm', 18, 140, 5, 'An earnest young man of eighteen whose voice has broken. Youthful, medium-pitched male voice with an American accent. A little awkward and self-deprecating, but sincere.',
  'I have lived at this school for as long as I can remember. Most days I keep my head down and stay out of trouble. Honestly, I never expected anyone to come looking for me.', 'young1.2 vuln.6', '')
v('charming', 'm', 32, 125, 5, 'A vain, charming aristocrat in his early thirties. Smooth, polished, medium-pitched voice with a plummy upper-class British accent. Theatrical, self-satisfied and condescending.',
  'As you can plainly see, I am the rightful king of this land. Do admire the hair if you must. Please hold your applause until the end.', 'dram1.3 expr1 hum.5', 'theatrical')
v('merlin', 'm', 75, 140, 4, 'An eccentric, kindly old man in his seventies. Slightly thin, wavering, gentle voice with an English accent. Absent-minded, whimsical and amused.',
  'Ah, welcome, welcome. Mind the cauldron, it bites. Now where did I put my spectacles? On my head? Marvellous. The universe provides.', 'old1.2 thin.6 expr.8', 'whimsical')
v('lillian', 'f', 60, 185, 3, 'A dignified, gracious queen around sixty. Cultured, crisp, upper-class British accent. Warm, composed and motherly, with steel and mischief underneath.',
  'Sit up straight, darling. A queen never slouches, even in a dungeon. Now stand back while I deal with this wall.', 'auth.8 warm.5 old.5', 'regal')
v('harold', 'm', 68, 120, 3, 'A frail, elderly king near seventy. Posh, plummy British accent, wheezy, croaky and wavering, with fussy comic dignity.',
  'Come closer, my boy. Closer. Oh dear, not that close. There is something I must tell you, if only I can stop coughing.', 'old1.2 tired.6', 'frail and wheezy')
v('snow', 'f', 26, 270, 3, 'A prim, proper young lady in her twenties. Sweet, light, clear soprano voice with a mid-Atlantic accent and a slightly snooty manner.',
  'Oh, how precious! The little birdies simply adore me. Honestly, it is exhausting being this beloved. Could someone fetch me a cushion?', 'young.6 expr.8', 'prim')
v('cinderella', 'f', 27, 225, 3, 'A friendly, eager-to-please young woman in her twenties. Bright, clear, slightly quick voice with an American accent.',
  'Sorry, sorry! I just cannot relax while that floor is so dirty. Has anyone seen my mop? I feel so much better when I am scrubbing.', 'fast.8 expr.8', 'chirpy', shift=-1.0)
v('beauty', 'f', 25, 200, 2, 'A very sleepy, drowsy young woman in her twenties. Soft, breathy, slow and dreamy voice with an American accent.',
  'Is it morning already? I was having the loveliest dream. Just wake me up in another hundred years, all right?', 'tired1.2 soft.8 calm.6', 'drowsy')
v('rapunzel', 'f', 28, 210, 3, 'A glamorous, self-absorbed diva in her late twenties. Sultry, airy, affected voice with a Californian accent, dramatic and condescending.',
  'Do you have any idea how long it takes to brush all this hair? Hours. Literally hours. Some of us have an image to maintain, sweetie.', 'dram.8 expr.8', 'affected', shift=-1.5)
v('doris', 'm', 45, 115, 3, 'A burly, tough bartender with a flamboyant, campy manner. Deep, husky, gravelly male voice speaking in a sassy, feminine, theatrical style with a New York accent.',
  'Listen, honey, nobody talks to my girls like that. Now step aside before I have to break a nail. Or your nose.', 'rough.8 dram.8 low.5', 'sassy')
v('mabel', 'm', 48, 100, 2, 'A surly, heavyset tavern keeper. Very deep, rough, gravelly male voice with a bored, unimpressed, sarcastic drawl and a New Jersey accent.',
  'We are closed. What do you want, blondie? Make it quick, I have got a floor to mop and zero patience left.', 'low1 rough1 flat.5', 'surly')
v('hook', 'm', 50, 110, 3, 'A seasoned pirate captain around fifty. Low, rich, raspy baritone voice with a West Country English accent. Theatrical, roguish and a little sentimental.',
  'Gather round, me hearties, and listen well. Tonight we sail for the harbour, and after that I shall play you all a little tune on my piano.', 'rough1 dram1 full.6', 'salty pirate')
v('evilqueen', 'f', 45, 170, 2, 'A haughty, commanding noblewoman in her forties. Low, rich, cold contralto voice with a crisp mid-Atlantic accent.',
  'I was promised the fairest kingdom of them all. Instead I got a poisoned apple and a very small cottage. How dare they.', 'dom1 low.6 auth.6', 'haughty')
v('rumple', 'm', 40, 190, 2, 'A scheming, snivelling little trickster. High, nasal, wheedling and quick voice with a sly giggle underneath.',
  'Oh, a deal? I love deals! Sign right here, Your Majesty. Just a tiny little favour in return. Nothing you will miss.', 'nasal1 fast.6 thin.6', 'wheedling', shift=3.0, top=330)
v('stromboli', 'm', 55, 95, 2, 'A large, heavyset travelling showman in his fifties. Deep, resonant bass voice with a thick Italian accent.',
  'For many years my little puppets made me a fine living. Then one night they ran away, and I have been looking for them ever since.', 'low.8 full1 dram.6', 'booming')
v('horseman', 'm', 40, 100, 1, 'A gloomy, hollow-sounding, deadpan man. Low, muffled, resonant voice, dry and matter-of-fact.',
  'I would tip my hat, but I seem to have misplaced my head. Again. It happens more than you would think.', 'low.8 flat.8', 'deadpan', fx='hollow')
v('cyclops', 'm', 42, 90, 3, 'A big, dim but good-natured brute. Very deep, slow, thick and dopey bass voice with a working-class American accent.',
  'Uh, boss? I think I broke the door again. Sorry. Hey, does anybody want to see a picture of my little girl?', 'low1.2 full.8', 'slow and dopey', shift=-3.5)
v('tree', 'm', 50, 95, 2, 'A grumpy, slow-talking working man. Deep, creaky, woody, gravelly voice with a flat Midwestern American accent.',
  'Yeah, well, try getting a job when you are a talking tree. Everybody just wants to hang a bird feeder on you.', 'low.8 rough.8', 'slow')
v('tree2', 'm', 40, 120, 2, 'A dim, irritable lug. Hoarse, blunt, medium-low voice with a rough Chicago accent.',
  'That is the dumbest thing I ever heard. And I have been standing next to this guy for two hundred years.', 'rough.8 harsh.6', 'blunt')
v('witch', 'f', 65, 230, 2, 'A mischievous old woman in her sixties. Raspy, crackly, slightly nasal voice with a wicked, gleeful edge.',
  'Come in, my dear, and sit by the fire. I have a lovely little potion brewing, and I think you are going to enjoy it very much.', 'rough1 old.8 expr.8', 'cackling')
v('gingy', 'm', 25, 230, 3, 'A small, feisty, cheeky young man. High, bright, slightly nasal tenor voice with an American accent, cocky and defiant.',
  'You can try to scare me all you want, pal, but I am one tough cookie. Now keep your hands away from my gumdrop buttons.', 'fast1 expr1 nasal.6', 'squeaky and feisty', fx='tiny', odd=1, shift=6.0, top=400)
v('pinocchio', 'm', 10, 280, 3, 'A boy around twelve years old. Clear, light, natural boyish voice, earnest and a little nervous.',
  'I promise I did my homework this morning. Well, most of it anyway. Why does everybody keep looking at my nose like that?', 'young1 expr.8', 'nervous and boyish', odd=1, shift=-2.5)
v('pig', 'm', 40, 170, 2, 'A cheerful, chubby, excitable villager. Round, bouncy, high tenor voice with a thick German accent.',
  'Ach du lieber! This is not good, not good at all. Maybe we hide in the kitchen? There is strudel in the kitchen.', 'expr1 hum.6', 'jolly')
v('wolf', 'm', 50, 100, 2, 'A world-weary, utterly unimpressed middle-aged man. Low, flat, gravelly deadpan drawl.',
  'What? I am wearing a nightgown. It is comfortable. Do not make it weird.', 'flat1.3 low.6 rough.5', 'deadpan')
v('mouse', 'm', 60, 220, 1, 'A crotchety, tiny old fellow. High, scratchy, querulous voice.',
  'Who turned out the lights? I cannot see a thing in here. Well, to be fair, I never can.', 'thin1 old.5', 'querulous', fx='tiny', odd=1, shift=5.0, top=400)
v('lancelot', 'm', 18, 125, 2, 'A cocky, dim-witted high school jock of eighteen. Loud, brash, bro-ish voice with a Californian accent.',
  'Dude, check out the new armour. Yeah, I won the tournament again. No big deal. Okay, it is kind of a huge deal.', 'young.8 dom.6', 'cocky')
v('gwen', 'f', 17, 240, 2, 'A confident teenage girl of seventeen. Bright, youthful voice with a casual Californian accent.',
  'Oh my gosh, did you see the banner? Like, I spent all week on it. This pep rally is going to be totally epic.', 'young1 expr.6', 'valley girl', shift=-2.0)
v('gary', 'm', 16, 165, 2, 'A nerdy, timid teenage schoolboy of sixteen. Thin, nasal, cracking voice, earnest and awkward.',
  'Um, technically a plus two shield beats a dragon. I read the whole rule book. Twice. Please do not hurt me.', 'young1 nasal.8 vuln.6', 'nerdy')
v('raul', 'm', 38, 160, 2, 'A flamboyant celebrity stylist in his late thirties. Smooth, expressive tenor voice with a fussy, playful flair.',
  'Oh darling, no, this simply will not do. We need a little colour, a little drama, and perhaps just a touch more glitter.', 'expr1.2 dram.8 fast.5', 'flamboyant')
v('captain', 'm', 60, 105, 2, 'A weathered old sea captain around sixty. Low, gruff, gravelly baritone voice with a hearty manner.',
  'There is a storm coming in from the west, lads. I have sailed these waters for forty years, so tie everything down and stay close.', 'rough1 old.5 full.5', 'hearty')
v('fiddlesworth', 'm', 45, 150, 1, 'A prim, obsequious royal butler. Precise, pinched, nasal voice with a stiff British accent.',
  'Your schedule for today, sir. A knighting at nine, a christening at ten, and a light fitting for the royal girdle at noon.', 'nasal.6 thin.5', 'prim')
v('herald', 'm', 45, 115, 2, 'A formal royal announcer. Deep, resonant, full baritone voice with crisp British diction and dignified ceremony.',
  'Lords and ladies, honoured guests! Pray silence for the arrival of Her Royal Highness and her most distinguished husband!', 'full1 auth.8 dram.6', 'announcing grandly')
v('pirate', 'm', 40, 115, 2, 'A rough working sailor around forty. Coarse, husky, low male voice with a West Country English accent.',
  'I have been scrubbing this deck since sunrise, and the captain still owes me three weeks of pay. Pass me that rope over there.', 'rough1 harsh.5', 'rowdy')
v('guard', 'm', 35, 115, 2, 'A bored, by-the-book castle guard. Sturdy, plain baritone with a working-class English accent.',
  'Halt. Nobody gets past this gate without a pass. Those are the rules. I do not make them, I just hold the spear.', 'full.5 flat.4', '')
v('dwarf', 'm', 50, 140, 1, 'A gruff, grumbling little miner. Gravelly, crotchety, punchy voice.',
  'Oi! Watch where you are stepping, big fella. Some of us live down here.', 'rough1 harsh.4', 'gruff')
v('man', 'm', 40, 120, 2, 'An ordinary, good-natured townsman. Friendly, plain mid-range voice with a light English accent.',
  'Lovely morning for the market, is it not? I hear there is going to be a parade later on by the castle.', '', '')
v('woman', 'f', 38, 210, 2, 'An ordinary, friendly townswoman. Pleasant, clear mid-range voice with a light English accent.',
  'Have you heard the news? They say the whole court is coming down to the harbour this afternoon.', '', '')
v('oldman', 'm', 75, 125, 1, 'A doddery, hard-of-hearing old man. Thin, shaky, croaky voice.',
  'What was that? Speak up, sonny. In my day we did not have all this shouting.', 'old1.2', '', shift=-2.0)
v('oldwoman', 'f', 75, 200, 1, 'A sweet, slightly confused elderly lady. Thin, quavery, gentle voice.',
  'Oh my, what a lot of fuss. Would anyone care for a biscuit? I baked them this morning.', 'old1.2 soft.5', '')
v('heckler', 'm', 35, 130, 1, 'A brash, cocky man in a pub. Coarse, mocking male voice with a working-class accent.',
  'Honestly, mate, I have seen better acting from a sack of turnips. Somebody get this fellow off the stage.', 'harsh.8 rough.6', 'jeering')
v('girl', 'f', 16, 250, 1, 'A chatty, excitable teenage schoolgirl of sixteen. Bright, quick, youthful voice.',
  'No way! Did that really just happen? I have to go tell everybody right now!', 'young1 fast.5', '')
v('boy', 'm', 16, 150, 1, 'A goofy, laid-back teenage schoolboy of sixteen. Relaxed, youthful, slightly dopey voice.',
  'Whoa. That was awesome. Wait, are we supposed to be in class right now?', 'young1', '')

alias('pig2', 'pig', shift=2.0); alias('pig3', 'pig', shift=-2.0)
alias('pirate2', 'pirate', shift=2.5); alias('guard2', 'guard', shift=2.0); alias('witch2', 'witch', shift=-2.5)
alias('man2', 'man', shift=-2.0); alias('woman2', 'woman', shift=2.0); alias('girl2', 'girl', shift=-1.5); alias('boy2', 'boy', shift=2.0)
alias('crowd', 'man', group=['man', 'woman', 'pirate', 'guard']); alias('chorus', 'herald', group=['herald', 'snow', 'pirate', 'woman'])
alias('villain', 'pirate'); alias('knight', 'guard'); alias('townsman', 'man'); alias('townswoman', 'woman'); alias('child', 'girl', shift=3.0); alias('redhood', 'girl', shift=3.5)
alias('cyclopskid', 'girl', shift=1.0); alias('student', 'boy'); alias('tiffany', 'girl'); alias('xavier', 'gary', shift=-2.0); alias('bohort', 'lancelot', shift=-2.5)
alias('monitor', 'gary', shift=1.5); alias('instructor', 'man', shift=1.0); alias('teacher', 'woman', shift=-1.5); alias('muffinman', 'man', shift=1.5)
alias('farquaad', 'fiddlesworth', shift=1.0); alias('actor', 'man', shift=2.5)
alias('kid', 'girl', shift=3.0); alias('principal', 'fiddlesworth', shift=-2.0)
alias('baby', 'girl', shift=6.0, top=480); alias('gingerbread', 'girl', shift=4.0, fx='tiny'); alias('frog', 'harold'); alias('dragon', 'evilqueen', shift=-3.0)
alias('dronkey', 'girl', shift=5.0)
alias('actress', 'cinderella', shift=1.5); alias('ogreactor', 'guard', shift=-2.0); alias('waiter', 'fiddlesworth', shift=1.5); alias('lady', 'woman', shift=1.5)
alias('squire', 'boy', shift=-1.5); alias('singer', 'rapunzel', shift=-3.0); alias('nanny', 'dwarf', shift=2.0); alias('bride', 'snow', shift=3.0, fx='tiny')
alias('frogchoir', 'herald', group=['herald', 'harold', 'oldwoman'])
for w in ('horse', 'cat', 'critter', 'bird'): alias(w, 'man')
# The candidate chosen for each voice, so that casting.py again can recreate it.
PICKED = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'chosen.json')
if os.path.exists(PICKED):
    for w, c in json.load(open(PICKED)).items():
        if w in C: C[w]['cast'] = c
json.dump(C, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'cast.json'), 'w'), indent=0)
print(len(C), 'voices,', sum(c.get('n', 0) for c in C.values()), 'candidates')
