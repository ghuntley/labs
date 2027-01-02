"""The synthetic cast. Every voice is invented from the written description here; none is cloned from, or modelled on, a real person.

VOICES[id]: g (m, f, c child), age, f0 target Hz, n auditions, desc (alt: a second wording), say (the reference reading),
            want (traits, see casting.py), acc (accent to look for), odd (a creature voice: cartoon colour is welcome),
            pace (speed relative to average speech), tone (a standing note folded into directions),
            native ((language, text): designed in that language, then read back in English so the accent carries over),
            shape (semitones, formant ratio) applied after recording, burr (an accent named in every direction),
            hurry (speed-up of the reference clip, which quickens everything the voice says).
ROLES maps speakers in the dialogue to a voice. `group` speakers are several voices at once.
"""

def V(g, age, f0, n, desc, say, want='', **k): return dict(g=g, age=age, f0=f0, n=n, desc=desc, say=say, want=want, **k)

VOICES = {
    # ------------------------------------------------------------ leads
    'shrek': V('m', 45, 105, 0,
        'A big, heavyset Scottish man in his forties with a deep, low, gruff and gravelly bass voice and a strong Scottish accent. '
        'Grumpy, weary and dry, with a rumbling chest voice and a warm heart underneath. Speaking at a relaxed, conversational volume.',
        "Aye, well, I've had a long day. The roof's leaking, my supper's gone cold, and now you're at my door. So what is it you want?",
        'rough1.2 full1 low1 warm.5 dom.4', acc='scotland', pace=1.0, tone='gruff', burr='Scottish accent', hurry=1.1, reread='gruff, dry and weary, with a broad Scottish accent',
        again="Look, I've had a long day. The roof's leaking, my supper's gone cold, and now you're at my door. So what is it you want?",
        alt='A large middle-aged man from Glasgow, Scotland. Very deep, rough, husky baritone with a broad Scottish brogue. Blunt, sardonic and tired, but likeable.'),
    'donkey': V('m', 32, 150, 4,
        'A 32-year-old American man with a clear, bright, medium-pitched baritone voice. Sociable, talkative and good-humoured, '
        'chatting quickly and easily with a friend, with a smile in his voice. Relaxed, natural conversational delivery.',
        "So here's the plan. You and me, the open road, and plenty of snacks. I packed extra, just in case. Trust me, this is going to be great.",
        'expr1 fast1.2 play.8 bright.8 hum.6', acc='us', pace=1.12, tone='lively and upbeat', temper=0.5,
        alt='An outgoing, witty American man in his early thirties with a warm, light, slightly husky tenor-baritone. A fast talker and a natural comedian, friendly and animated but speaking at a normal conversational volume.'),
    'fiona': V('f', 27, 220, 0,
        'A 27-year-old American woman with a clear, warm, mid-pitched voice. A poised, well-mannered princess with crisp, elegant diction '
        'and a spirited, down-to-earth streak. Charming, confident and natural, speaking at a conversational volume.',
        "How very kind of you to come all this way. Truly, I'm touched. Now, would you step aside, please? I think I can handle this myself.",
        'expr.8 warm.6 dom.4 bright.3', acc='us', pace=1.03,
        alt='A young American woman in her late twenties with a warm, slightly husky mezzo voice. Polished and gracious on the surface, with a blunt, witty, tomboyish edge.'),
    'farquaad': V('m', 45, 130, 3,
        'A 45-year-old man with a smooth, clipped, slightly nasal baritone and crisp, precise diction. A vain, pompous aristocrat, '
        'condescending and self-satisfied. Speaking calmly at a conversational volume with refined, faintly British enunciation.',
        "Is it really so difficult to do one simple thing correctly? Honestly, I am surrounded by fools. Now bring me my crown. The shiny one.",
        'nasal1 dom.8 hum.5 harsh.3', pace=1.02, tone='pompous and haughty',
        alt='A self-important nobleman in his forties with a polished, haughty, mid-low male voice. Petulant and imperious, enunciating every word with smug precision at a relaxed conversational volume.'),

    # ------------------------------------------------------------ supporting
    'gingy': V('m', 30, 190, 1,
        'A small, wiry 30-year-old American man with a high-pitched, thin, reedy and slightly raspy voice. Feisty, defiant and scrappy, '
        'a tiny tough guy with a big attitude.',
        "Hey, put me down, you big oaf. I don't care how tall you are. You lay one finger on my icing and you're going to regret it.",
        'high1.2 thin1 rough.4 expr.6', odd=1, pace=1.08, tone='feisty', shape=(1.5, 1.14),
        alt='A wiry 35-year-old man with a thin, slightly raspy, nasal tenor voice. Scrappy and defiant, speaking at a normal conversational volume.'),
    'hood': V('m', 35, 150, 2,
        'A 35-year-old Frenchman from Paris speaking English with a thick French accent. A flamboyant, vain, romantic light tenor with a lilting, '
        'sing-song delivery. Theatrical, charming and a little ridiculous.',
        "Ah, my dear lady, do not be afraid. It is I, the most handsome outlaw in all the forest. Please, allow me to rescue you.",
        'expr1 hum.8 bright.5', acc='france', pace=1.0, tone='flamboyant, with a French accent', odd=1,
        native=('French', "Ah, ma chère amie, n'ayez pas peur. C'est moi, le plus beau brigand de toute la forêt. Permettez-moi de vous sauver, je vous en prie.")),
    'mirror': V('m', 48, 120, 2,
        'A 48-year-old American man with a deep, smooth, rich and velvety baritone voice. A polished radio announcer and television host: '
        'warm, charming and confident, with a smile in his voice, speaking at a relaxed conversational volume.',
        "Welcome back, everybody. Tonight's prize is waiting right behind that curtain. Are you ready to play? Then let's meet our contestants.",
        'smooth1 expr.8 full.5 bright.4', acc='us', pace=1.05, tone='smooth game-show host',
        alt='A 50-year-old American radio presenter with a low, smooth, mellow baritone. Friendly, polished and relaxed.'),
    'pinocchio': V('c', 10, 270, 2,
        "A young boy about ten years old with a high, light, slightly nasal and reedy child's voice. Earnest, eager and a little stiff and awkward. American accent.",
        "I promise I'm telling the truth this time. I really did clean my room. Well, most of it. Why is everybody looking at me like that?",
        'young1 nasal.6 expr.5', odd=1, pace=1.05, tone='boyish and earnest'),
    'wolf': V('m', 50, 95, 1,
        'A 50-year-old American man with a very deep, low, husky, slightly raspy bass voice. Completely flat, bored, deadpan and unbothered, '
        'speaking slowly in a dry monotone drawl.',
        "Yeah. I live here now, I guess. Nice bed, by the way. You got anything to eat? No? Whatever. Wake me up later.",
        'flat1.5 low1 rough.6 calm.6', acc='us', pace=0.9, tone='flat and bored'),
    'pig': V('m', 40, 150, 2,
        'A plump 40-year-old German man speaking English with a noticeable German accent. A round, warm, earnest, slightly nasal mid-pitched voice. '
        'Fussy, polite and anxious.',
        "Excuse me, please. We have a very serious problem. Our house has fallen down again, and we would like somewhere safe to stay.",
        'nasal.6 expr.5', acc='germany', pace=1.0, tone='earnest, with a German accent', odd=1, shape=(2.5, 1.08),
        native=('German', 'Entschuldigen Sie bitte. Wir haben ein sehr ernstes Problem. Unser Haus ist schon wieder eingestürzt, und wir suchen einen sicheren Ort zum Wohnen.')),
    'captain': V('m', 48, 112, 1,
        'A 48-year-old British army officer with a stiff, clipped baritone and an upper-class English accent. '
        'Self-important, officious and easily bored, a pompous captain of the guard.',
        "Stand in an orderly line, please. One at a time. Name, business, and hand over anything suspicious. Next.",
        'auth1 dom.8 harsh.3', acc='england', pace=1.02),
    'thelonius': V('m', 40, 82, 1,
        'An enormous, lumbering 40-year-old man with an extremely deep, slow, rumbling bass voice. Simple, gentle and dim-witted, '
        'a big friendly brute speaking slowly.',
        "I did what you asked, boss. I carried all the heavy boxes. Can I have a sandwich now? I like sandwiches.",
        'low1.5 full1', pace=0.85, tone='slow and dim', odd=1, shape=(-2.5, 0.94),
        alt='A very large 45-year-old man with an extremely deep, low bass voice. Slow, gentle and simple, speaking calmly and slowly.'),
    'oldwoman': V('f', 72, 190, 1,
        'A cranky old woman in her seventies with a shrill, scratchy, cracked and nagging voice. Bossy, sharp-tongued and scheming. American accent.',
        "Don't you give me that look. I've put up with you for ten long years. Now stand still and behave yourself, or else.",
        'old1.2 rough.8 harsh.6', pace=1.0),
    'mouse': V('m', 65, 160, 1,
        'An elderly, dignified British gentleman in his sixties with a thin, high, reedy voice and a posh English accent. '
        'Fussy, polite and a little bewildered.',
        "I say, has anyone seen my spectacles? This doesn't feel like the farmhouse at all. Do be careful where you step, gentlemen.",
        'high.8 thin1 old.6', acc='england', odd=1, shape=(4, 1.16)),
    'gordo': V('m', 35, 180, 1,
        'A cheerful, chubby 35-year-old British man with a high, excitable voice and an English accent. Giddy, greedy and simple-minded.',
        "Oh, how marvellous. Is that cheddar I smell? Save some for me. I haven't had a proper nibble since Tuesday.",
        'high1 expr.8 play.6', acc='england', odd=1, pace=1.06, shape=(6, 1.2)),

    # ------------------------------------------------------------ villagers and soldiers
    'villager': V('m', 45, 120, 1,
        'A 45-year-old English peasant with a hoarse, blustery, rough mid-low voice and a rustic West Country accent. '
        'The self-appointed leader of a village mob, braver in words than in deed.',
        "Gather round, everyone. We've put up with this nonsense long enough. Fetch your tools and follow me, if you've got the nerve.",
        'rough.8 expr.6', acc='england'),
    'man2': V('m', 30, 155, 1,
        'A skinny 30-year-old English farmhand with a thin, wobbly, nervous tenor voice and a rural English accent. Timid and easily frightened.',
        "Are you sure this is a good idea? Only, my mum said I should be home before dark. And it's getting quite dark.",
        'high.6 thin.6 vuln.6', acc='england'),
    'man3': V('m', 55, 100, 1,
        'A burly 55-year-old woodcutter with a thick, booming, gravelly low voice and a broad Yorkshire accent. Blunt and hearty.',
        "Stand aside, lad. I've chopped down bigger things than that before breakfast. Now where did I leave my good axe?",
        'low.8 full.8 rough.5', acc='england',
        alt='A burly 55-year-old man with a very deep, low, booming bass voice. Blunt and plain-spoken, talking calmly at a normal volume.'),
    'guard': V('m', 35, 125, 1,
        'A 35-year-old soldier with a hard, gruff mid-range voice and a rough London accent. Brusque, bullying and none too bright.',
        "Keep moving, the lot of you. Nobody gets through this gate without my say-so. Hands where I can see them.",
        'harsh.8 auth.6', acc='england'),
    'knight': V('m', 32, 110, 1,
        'A swaggering 32-year-old knight with a big, booming, heroic chest voice and an English accent. Arrogant and overconfident.',
        "Stand back and watch a true champion at work. This beast doesn't stand a chance against me. Have at you!",
        'full.8 dom.8', acc='england'),
    'townsman': V('m', 50, 130, 1,
        'A prim, fussy 50-year-old townsman with a neat, slightly nasal, precise voice and a polite English accent. Anxious about rules and punctuality.',
        "Oh dear, oh dear. We're going to be late again. Straighten your collar, and do try not to step on the grass.",
        'nasal.5', acc='england'),
    'villagerf': V('f', 40, 205, 1,
        'A 40-year-old village woman with a warm, sturdy, no-nonsense alto voice and a rural English accent. Practical and motherly.',
        "Wipe your boots before you come in here. I've just scrubbed that floor. Now sit down, all of you, supper's nearly ready.",
        'warm.6 full.4', acc='england',
        alt='A 45-year-old woman with a low, warm, husky alto voice. Practical, motherly and down to earth, speaking calmly.'),
    'fan': V('f', 50, 230, 1,
        'A loud, brassy 50-year-old housewife with a shrill, raucous voice. An overexcited sports fan in the front row. American accent.',
        "Come on, is that all you've got? My grandmother hits harder than that. Get in there and show him who's boss!",
        'harsh.8 expr.8 high.4', acc='us', odd=1),
    'merryman': V('m', 30, 140, 1,
        'A jolly 30-year-old French man speaking English with a French accent. A hearty, cheerful baritone, an eager follower in a band of outlaws.',
        "Yes, boss. Whatever you say, boss. We are right behind you. This is going to be so much fun, no?",
        'expr.6 play.5', acc='france', tone='with a French accent',
        native=('French', "Oui, chef. Comme vous voulez, chef. Nous sommes juste derrière vous. Ça va être tellement amusant, n'est-ce pas ?"),
        alt='A 35-year-old French man with a warm, medium-low baritone voice. Cheerful and good-natured, speaking at a relaxed pace.'),

    # ------------------------------------------------------------ fairy-tale folk
    'babybear': V('c', 6, 320, 1,
        'A very young small child about six years old with a tiny, high, soft and sweet voice. Innocent, a little sad and lost. American accent.',
        "Have you seen my mommy? She was right here a minute ago. I just want to go home and have my porridge.",
        'young1.2 high.6 soft.5', odd=1, pace=0.95),
    'bear': V('m', 50, 90, 1,
        'A big fatherly 50-year-old man with a deep, round, rumbling, warm bass voice. Grumbly but kindly.',
        "Somebody has been sitting in my chair again. And look at this mess. Can't a fellow get a moment's peace around here?",
        'low1 full1 warm.5'),
    'geppetto': V('m', 75, 140, 1,
        'A kindly, frail old Italian woodcarver in his seventies speaking English with an Italian accent. A soft, wavering, gentle old voice.',
        "Ah, my little wooden friend. I made you with my own two hands. Forgive an old man. Times are very hard for us now.",
        'old1.2 soft.5', acc='italy', pace=0.93,
        native=('Italian', 'Ah, mio piccolo amico di legno. Ti ho costruito con le mie mani. Perdona un povero vecchio. Sono tempi molto duri per noi.'),
        alt='An old Italian man in his seventies with a soft, low, gentle and slightly hoarse voice. Kindly and tired.'),
    'peterpan': V('c', 12, 250, 1,
        'A cocky twelve-year-old boy with a bright, clear, ringing voice and an English accent. Mischievous, adventurous and full of bravado.',
        "Bet you can't catch me. Nobody can. Come on, everybody, follow me over the rooftops. Last one there is a rotten egg!",
        'young1 expr.6 bright.5', acc='england', odd=1, pace=1.06),
    'witch': V('f', 70, 200, 1,
        'An old witch in her seventies with a croaky, cackling, raspy voice. Cantankerous and mischievous, with a cackle in her throat.',
        "Out of my way, dearie. Some of us have places to be. And don't touch the cauldron. The last fellow who did is still croaking.",
        'rough1.2 old1', odd=1),
    'dwarf': V('m', 60, 115, 1,
        'A stocky 60-year-old miner with a gruff, gravelly, crotchety voice and a blunt Northern English accent. Matter-of-fact and irritable.',
        "Well, we can't just leave her in the road, can we? Seven of us carried that thing all the way here. My back's killing me.",
        'rough1 harsh.4', acc='england'),
    'fairy': V('f', 30, 270, 1,
        'A 30-year-old woman with a high, light, airy and delicate voice. Sweet, fluttery and whimsical, like a tiny fairy.',
        "Oh my goodness, you startled me. I was only looking for a little dewdrop. Is it safe to come out now?",
        'high1 soft.6 thin.5', odd=1, shape=(2.5, 1.08)),
    'bishop': V('m', 68, 105, 1,
        'An elderly bishop in his late sixties with a sonorous, droning, solemn and pompous voice and a refined English accent. Slow ceremonial delivery.',
        "Dearly beloved, we are gathered here on this most splendid occasion. Shall we proceed? Do please settle down at the back.",
        'old.8 full.6 auth.5', acc='england', pace=0.92,
        alt='A 70-year-old man with a deep, low, sonorous bass-baritone voice and a refined English accent. Solemn, slow and formal.'),
    'crier': V('m', 38, 135, 1,
        "A 38-year-old royal herald with a loud, ringing announcer's voice and a crisp English accent. Formal, officious and theatrical.",
        "Pray silence for his lordship. All rise and show your appreciation. That means you at the back as well.",
        'auth.8 bright.5', acc='england'),
    'mascot': V('m', 22, 165, 1,
        'A nervous 22-year-old young man with a high, strained, overly cheerful voice, like a theme park worker trying hard to sound happy.',
        "Hi there, welcome. Please keep your hands inside and enjoy your visit. Have a really, truly perfect day.",
        'high.6', odd=1),
    'cinderella': V('f', 22, 240, 1,
        'A sweet 22-year-old young woman with a soft, gentle, breathy and melodic soprano voice. Demure and kind, a classic fairy-tale princess.',
        "Oh, thank you ever so much. I was just finishing my chores. Perhaps one day I'll get to go to the ball after all.",
        'soft.8 warm.5'),
    'snowwhite': V('f', 20, 280, 1,
        'A 20-year-old young woman with a very high, lilting, sing-song soprano voice. Innocent, dainty and overly sweet, an old-fashioned storybook princess.',
        "Good morning, little birds. Isn't it a lovely day? I think I'll bake a pie and sing to all my woodland friends.",
        'high1 expr.5', odd=1),
    'piper': V('m', 35, 150, 1,
        'A sly, whimsical 35-year-old travelling musician with a lilting, playful, reedy tenor voice and an Irish lilt.',
        "Step right up and follow the tune. Mind you, my services don't come cheap. Ask the last town that forgot to pay.",
        'play.8 hum.5'),
    'narrator': V('m', 60, 105, 2,
        'A 60-year-old British storyteller with a rich, warm, velvety baritone and a refined English accent. A classic fairy-tale narrator, '
        'enchanting and gently amused, with a twinkle in his eye.',
        "And so, in a land of tall towers and tangled woods, our tale begins. It was a morning like any other. Or so everyone believed.",
        'narr1.5 warm.6 full.5', acc='england', pace=0.95),
    'puppet': V('f', 25, 260, 1,
        "A 25-year-old woman performing as a relentlessly cheerful children's television presenter. Bright, chirpy, perky voice "
        'with an exaggerated fixed smile and crisp diction. American accent.',
        "Hello there, boys and girls. What a perfect sunny day it is. Remember to smile, stand up straight, and follow all the rules.",
        'high.8 bright1 expr.8', odd=1, shape=(2, 1.08)),
}

# speaker -> voice, or a dict of overrides. `group`: voices layered together.
# Walk-on parts borrow a voice that never speaks in the same chapter, reshaped.
ROLES = {
    'mouse2': dict(voice='townsman', shape=(5, 1.18)),
    'pig2': dict(voice='pig', shape=(5, 1.14)),
    'dwarf': dict(voice='man3', shape=(2, 1.08)),
    'witch': dict(voice='oldwoman', shape=(1.5, 1.05)),
    'peterpan': dict(voice='gingy', shape=(-1, 1.06)),
    'geppetto': dict(voice='bishop', shape=(3, 1.05)),
    'mascot': dict(voice='man2', shape=(1, 1.04)),
    'snowwhite': dict(voice='villagerf', shape=(5, 1.1)),
    'fan': dict(voice='villagerf', shape=(2, 1.03)),
    'fairy': dict(voice='cinderella', shape=(2, 1.1)),
    'bear': dict(voice='thelonius', shape=(0, 0.95)),
    'crier': dict(voice='knight'), 'piper': dict(voice='merryman'), 'narrator': dict(voice='bishop'),
    'crowd': dict(voice='villager', group=['man3', 'villagerf', 'man2']),
    'guards': dict(voice='guard', group=['knight', 'man3']),
    'merrymen': dict(voice='merryman', group=['man2', 'villager']),
    'puppet': dict(voice='cinderella'), 'puppets': dict(voice='cinderella', group=['villagerf']),
    'whispers': dict(voice='cinderella', group=['villagerf', 'mirror']),
    'dragon': dict(voice='oldwoman'), 'horse': dict(voice='man3'), 'bird': dict(voice='cinderella'), 'critter': dict(voice='gordo'),
}
# Stand-ins for voices that were never cast.
SPARE = {'merryman': 'hood', 'geppetto': 'bishop', 'townsman': 'man2', 'gordo': 'mouse', 'puppet': 'cinderella'}


def role(who):
    r = ROLES.get(who)
    if r is None: r = {'voice': who if who in VOICES else 'villager'}
    return {'shape': VOICES[r['voice']].get('shape'), **r}


USED = sorted({role(w)['voice'] for w in [*VOICES, *ROLES]} | {v for r in ROLES.values() for v in r.get('group', [])})
