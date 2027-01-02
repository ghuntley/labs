"""The catalogue of sets: owner, rough size and the anchors every user of a shared set may rely on.
Owners may enlarge a set and add anchors. Anchors listed here must exist and keep their meaning.
Anchor positions are suggestions for private sets and binding (within about a metre) for shared ones."""
import math
PI = math.pi


def ring(prefix, n, cx, cz, r, a0=0, y=0):
    out = {}
    for i in range(n):
        a = a0 + i / n * 2 * PI; x, z = cx + math.sin(a) * r, cz + math.cos(a) * r
        out[f'{prefix}{i}'] = (x, z, a + PI, y)
    return out


def std(W, D):
    """Anchors every interior has."""
    return {'start': (0, D / 2 - .8, PI), 'door': (0, D / 2 - .5, 0), 'mid': (-.6, 0, PI / 2), 'mid2': (.6, 0, -PI / 2),
            **{f's{i}': v for i, v in enumerate(ring('s', 6, 0, 0, min(1.6, min(W, D) / 2 - .8)).values())}}


def I(owner, W, D, H, what, shared=False, **a): return dict(owner=owner, W=W, D=D, H=H, what=what, shared=shared, a={**std(W, D), **a})
def O(owner, W, D, what, shared=False, **a): return dict(owner=owner, W=W, D=D, H=0, what=what, shared=shared, a={**std(min(W, 12), min(D, 12)), **a})


PLAN = {
    # ---- shared, built by the world owner
    'princes': O('world', 24, 260, 'Princes Street running toward -Z into Calton Road. Run along x in -8..8 from z=120 to z=-120. Shops on +X, gardens and the castle on -X. A side road crosses at z=-110.', True,
                 start=(5, 120, PI), start2=(6.5, 117, PI), chase1=(5, 130, PI), chase2=(6.5, 131, PI), shop=(9, 124, -PI / 2), doorway=(9, 60, -PI / 2),
                 mid=(5, 0, PI), mid2=(6, -1, 0), end=(0, -110, PI), car=(14, -110, -PI / 2), bonnet=(1.2, -110, PI / 2), away=(-3, -125, PI)),
    'pitch': O('world', 30, 44, 'Floodlit caged five-a-side pitch. Playing area x in -10..10, z in -16..16; goals 4 m wide on z=+-16. Spectators at x=12.', True,
               start=(0, 3, PI), home=(0, 14, PI), away=(0, -14, 0), spot=(0, 0, PI), **{f'fan{i}': (12.5, -3 + i * 2, -PI / 2) for i in range(4)}),
    'leith': O('world', 20, 140, 'Leith Walk tenement street along Z. Road x in -5..5, pavements to +-9. Fronts on both sides.', True,
               start=(7, 60, PI), start2=(7.8, 61, PI), phone=(6, 40, PI / 2), bookies=(7.5, -40, PI / 2), video=(-7.5, 20, -PI / 2), video2=(-7.5, 21.5, -PI / 2),
               close=(-7.5, -10, -PI / 2), kerb=(-4, -10, 0), taxi=(-3.5, -10, 0), pub=(7.5, 10, PI / 2), club=(-7.5, -55, -PI / 2), parked=(3.8, 25, PI),
               mid=(7, 0, PI), mid2=(7, -1.5, 0), end=(7, -62, PI)),
    'swanney': I('world', 7, 8, 3.4, "Swanney's squalid tenement room: worn red carpet, mattresses, cushions, tall dirty sash windows on the north wall, a closed door to the back room.", True,
                 start=(1.5, 3.2, PI), door=(1.5, 3.5, 0), back=(-3, -2.5, -PI / 2), window=(0, -3.3, PI),
                 host=(-1.8, -2.6, .5), cushion=(.6, -.4, -.8), **{f'f{i}': v for i, v in enumerate([(2.3, -2.4, -.9), (2.5, .6, -1.6), (-2.3, .8, 1.6), (-.8, 2.2, 2.8), (.2, -2.8, .2), (-1.2, .2, 1.2)])}),
    'volley': I('world', 10, 12, 3.2, 'The Volley, a Leith local. Bar along the north wall, pool table centred at (2.5, 1) with its long axis along Z (cloth 1.0 x 2.0 m, top at 0.8 m), gang table at (-2.5, 2), toilet and back door on the west wall.', True,
                start=(3.5, 5.2, PI), door=(3.5, 5.5, 0), bar=(-1, -3.2, PI), bar2=(.2, -3.2, PI), keeper=(-1, -5, 0), loo=(-4.4, -2, -PI / 2), backdoor=(-4.4, -3.5, -PI / 2),
                pool=(2.5, 1, 0), cue1=(2.5, 2.8, PI), cue2=(3.8, 1, -PI / 2), punter=(3.5, -3.2, PI), mid=(0, -.5, PI / 2), mid2=(1.2, -.5, -PI / 2),
                **ring('t', 6, -2.5, 2, 1.0), **{f's{i}': v for i, v in enumerate(ring('s', 6, -.3, -1.2, 1.2).values())}),
    'home': I('world', 9, 5, 2.6, "The Rentons' home. Living room x in -4.5..0.5 with dining table at (-2, .8) and sofa facing a TV; parents' bedroom x in 0.5..4.5 through a doorway at (0.5, 0).", True,
              start=(-.5, 1.8, PI), door=(-.5, 2, 0), mum=(-2.9, .8, PI / 2), dad=(-1.1, .8, -PI / 2), son=(-2, 0, 0), sofa1=(-3, -1.2, PI), sofa2=(-2.2, -1.2, PI), sofa3=(-1.4, -1.2, PI), tv=(-2.2, -2.2, 0),
              mid=(-.3, -.5, PI), mid2=(-.3, -1.6, 0), bed=(3, -.8, 0), drawers=(3.8, 1.5, PI / 2), wardrobe=(1.5, 1.8, 0), bedside=(1.8, -1.2, PI / 2), hall=(.5, 0, PI / 2),
              **{f's{i}': v for i, v in enumerate(ring('s', 6, -.4, 0, .8).values())}),
    'shop': I('world', 10, 14, 3.2, 'High-street shop with shelving aisles along Z at x=-3, 0, 3 (aisles between), tills near the south door.', True,
              start=(0, 6.2, PI), door=(0, 6.5, 0), till=(3.5, 5, -PI / 2), clerk=(4.5, 5, -PI / 2), guard=(-4, 5.5, PI), mid=(-1.5, 0, PI), mid2=(-1.5, -1.4, 0),
              **{f'a{i}': ((-4.2, -1.5, 1.5, 4.2)[i % 4], -4 + (i // 4) * 3.5 + (i % 2), PI / 2 if i % 2 else -PI / 2) for i in range(12)},
              **{f's{i}': v for i, v in enumerate(ring('s', 6, 0, 4.3, 1.0).values())}),
    'park': O('world', 120, 120, 'Princes Street Gardens below the castle. A thicket hide at (0, 40) looks north over open grass; a path crosses at z=0.', True,
              start=(8, 52, PI), hide=(-.6, 40, PI), hide2=(.6, 40, PI), mid=(-.6, 44, PI / 2), mid2=(.6, 44, -PI / 2), lawn=(0, 10, 0), dog=(-12, 8, PI / 2), pathw=(-55, 0, PI / 2), pathe=(55, 0, -PI / 2), bench=(15, 2, PI),
              **{f's{i}': v for i, v in enumerate(ring('s', 6, 0, 46, 1.6).values())}),
    'tommyflat': I('mates', 5.5, 6, 3.0, "Tommy's tidy flat: weights bench, row of videos, Iggy Pop-style poster.",
                   start=(1.5, 2.3, PI), door=(1.5, 2.6, 0), bed=(-1.6, -1.6, 0), weights=(1.6, -1.6, -PI / 2), videos=(-.2, -2.2, PI), tv=(2.3, .6, -PI / 2), chair=(-1.8, 1.2, PI / 2), wall=(-2.2, 0, -PI / 2), poster=(0, -2.9, 0)),
    'bookies': I('leith', 7, 10, 3.0, 'Smoky betting shop. Counter on the east wall, boards and TVs on the north, toilet door in the north-west corner.', True,
                 start=(0, 4.2, PI), door=(0, 4.5, 0), counter=(2, -1, PI / 2), clerk=(3, -1, -PI / 2), loo=(-2.5, -4.4, PI), **{f'p{i}': (-1.5 + (i % 3) * 1.2, -2.5 + (i // 3) * 2.2, PI) for i in range(9)}),
    'hospital': I('fall', 6, 30, 3.0, 'Hospital corridor along Z (x in -1.5..1.5) opening into a curtained A&E bay at the north end (z < -10) and a ward bay.', True,
                  start=(0, 14, PI), door=(0, 14.5, 0), bay=(0, -12.5, 0), bed=(0, -13, 0), side=(1.1, -12.5, -PI / 2), side2=(-1.1, -12.5, PI / 2), foot=(0, -11, PI), hall=(0, 0, PI), mid=(-.5, 4, PI / 2), mid2=(.5, 4, -PI / 2),
                  **{f's{i}': v for i, v in enumerate(ring('s', 6, 0, 8, 1.0).values())}),
    'taxi': I('fall', 1.6, 2.2, 1.5, 'Inside a black cab. Rear bench at z=.7 facing -Z; fold-down seats at z=-.3.', True,
              start=(0, .7, PI), door=(.6, 0, PI / 2), r1=(-.45, .7, PI), r2=(0, .7, PI), r3=(.45, .7, PI), j1=(-.4, -.4, 0), j2=(.4, -.4, 0), floor=(0, .1, PI / 2), mid=(-.45, .7, PI), mid2=(.45, .7, PI),
              **{f's{i}': (-.45 + (i % 3) * .45, .7 if i < 3 else -.4, PI if i < 3 else 0) for i in range(6)}),
    # ---- act 1
    'squat': I('leith', 4.5, 5, 3.2, "Renton's bare room with a mattress, three buckets and a TV.", bed=(-1.2, -.8, 0), tv=(1.5, -1.5, -PI / 2), stash=(.5, -1.8, PI), window=(0, -2, PI)),
    'mikey': I('leith', 5, 5, 3.0, "Mikey Forrester's flat.", host=(0, -1.3, 0), guest=(0, 0, PI)),
    'toilet': I('leith', 4, 5, 2.8, 'The worst toilet in Scotland. Cubicle at the north end with the bowl at (0, -2.1).', bowl=(0, -1.5, PI), cubicle=(0, -.6, PI)),
    'deep': O('leith', 60, 60, 'The impossible sea beneath the toilet. Seabed near y=0, surface at y=30.', start=(0, 20, PI, 26), pearl1=(-8, -10, 0), pearl2=(10, -18, 0), end=(0, 0, 0, 28)),
    'cafe': I('leith', 6, 8, 3.0, 'Cafe with booths and milkshakes.', booth1=(-2, 0, PI), booth2=(-2, -1.4, 0)),
    'office': I('leith', 6, 7, 3.0, 'Interview room. Panel behind a desk on the north side.', chair=(0, .8, PI), p1=(-1.2, -1.6, 0), p2=(0, -1.6, 0), p3=(1.2, -1.6, 0)),
    # ---- act 2
    'balcony': I('mates', 14, 16, 7, 'Two-level city pub. Balcony along the south side (z > 3) at y=3.5 overlooking the floor.', start=(0, 6, PI, 3.5), rail=(0, 3.4, PI, 3.5), below=(0, 0, 0), stairs=(6, 2, PI),
                 **ring('t', 7, 0, 5.5, 1.1, y=3.5)),
    'club': I('mates', 18, 18, 5, 'The Volcano nightclub. Dance floor in the middle, seats along the west wall, bar east, toilets north.', seat1=(-7.5, -1, PI / 2), seat2=(-7.5, 1, PI / 2), seat3=(-7.5, -2, PI / 2), seat4=(-7.5, 2, PI / 2),
              floor=(0, 0, 0), bar=(7, 0, PI / 2), loos=(-5, -8, PI), loners=(5, 6, -2.4), exit=(0, 8.5, 0)),
    'gail': I('mates', 9, 5, 2.7, "Gail's family home: bedroom on the west, kitchen on the east.", bed=(-3, -1, 0), start=(-3, .5, PI / 2), door=(0, 0, PI / 2), **ring('t', 4, 2.5, 0, 1.0)),
    'moor': O('mates', 300, 300, 'Corrour station on Rannoch Moor. Platform along X at z=0, track at z=-3, open moor to the north.', start=(0, 0, PI), **{f't{i}': (-2 + i * 1.3, 0, PI) for i in range(4)}, halt=(0, -25, PI), far=(20, -120, PI)),
    'carehome': I('mates', 8, 8, 2.8, 'Day room of a care home with a TV and an open window.', tv=(0, -3, PI), window=(3.5, 0, -PI / 2)),
    'burgled': I('mates', 6, 7, 2.8, 'An ordinary flat being burgled, kitchen at the north end.', fridge=(-2, -2.6, PI)),
    # ---- act 3
    'court': I('fall', 12, 16, 6, 'Sheriff court. Bench north, dock in the middle, gallery south.', judge=(0, -6, 0), dock1=(-.6, 0, PI), dock2=(.6, 0, PI), **{f'g{i}': (-3 + i * 1.5, 5, PI) for i in range(5)}),
    'yard': O('fall', 8, 10, 'Walled back yard of the pub with kegs and a high wall on the north side.', start=(0, 4, PI), gate=(3.5, 0, PI / 2), wall=(0, -4.3, PI)),
    'stair': I('fall', 4, 10, 6, 'Tenement stairwell descending toward +Z.', top=(0, -4, 0, 3), bottom=(0, 4, 0)),
    'bedroom': I('fall', 4, 5, 2.7, "Renton's childhood bedroom with train wallpaper. Bed against the west wall.", bed=(-1.3, -.5, 0), foot=(-1.3, .8, PI), window=(.5, -2, PI), door=(1, 2, 0)),
    'studio': I('fall', 14, 12, 7, 'Garish TV game-show studio.', host=(0, -3, 0), mum=(-3, -2.5, .4), dad=(-4, -2.5, .4), booth=(3.5, -2.5, -.4)),
    'clinic': I('fall', 4.5, 5, 2.8, "Doctor's consulting room.", doc=(0, -1.4, 0), patient=(0, 0, PI)),
    'bingo': I('fall', 14, 14, 4, 'Social club on bingo night.', caller=(0, -5.5, 0), **ring('t', 4, 0, 1, 1.0)),
    'tommyruin': I('fall', 5, 6, 2.8, "Tommy's later flat on the estate: bare, filthy, one armchair, a deflated football.", True, chair=(-1.5, -1.5, .8), chair2=(1.2, -.5, -1.2), wall=(-2, 1, -PI / 2), kitten=(.5, -2, 0)),
    'estate': O('fall', 60, 60, "Bleak deck-access housing estate outside Tommy's later flat.", start=(0, 25, PI), door=(0, -10, PI)),
    # ---- act 4
    'london': O('london', 40, 160, 'London street along Z with a zebra crossing at z=0, red buses, and postcard landmarks around.', start=(-8, 0, PI / 2), cross=(8, 0, PI / 2), hotel=(10, -30, PI / 2), a1=(10, 40, PI / 2)),
    'agency': I('london', 8, 9, 2.8, 'Cramped estate agency with a big London map.', desk=(-1.5, 0, PI), boss=(1.5, -.5, -PI / 2), map=(0, -4, PI)),
    'a1flat': I('london', 6, 8, 2.6, 'Dismal flat beside the A1.', c1=(-.5, 1, PI), c2=(.5, 1, PI), hide=(-2.3, -3, 0), hide2=(2.3, -3, 0)),
    'bedsit': I('london', 4, 5, 2.7, "Renton's London bedsit.", bed=(-1.3, -.8, 0), tv=(1.5, -.8, -PI / 2), pile=(.8, 1.8, 0)),
    'rave': I('london', 16, 16, 5, 'London club full of haze and strobes.', floor=(0, -1, 0), stool=(6, 3, -PI / 2)),
    'lockers': I('london', 5, 8, 3, 'Left-luggage room.', locker=(-1.8, 0, -PI / 2)),
    'chapel': I('london', 10, 16, 5, 'Crematorium chapel.', catafalque=(0, -5.5, 0), **{f'g{i}': ((-2.5, -1.7, 1.7, 2.5)[i % 4], 0 + (i // 4) * 1.4, PI) for i in range(8)}),
    'lockup': I('london', 8, 9, 3.2, "The bare room where the proposal is made and the goods are handed over (orange door, striped wall in the film).", **ring('t', 5, 0, -.5, 1.3)),
    'coach': I('london', 2.6, 12, 2.1, 'Night coach interior.', **{f't{i}': ((-.8, .8)[i % 2], (i // 2) * 1.0, PI) for i in range(4)}, loo=(0, 5.3, 0)),
    'suite': I('london', 7, 8, 3, 'Hotel suite where the deal is done.', buyer=(0, -2, 0), table=(0, -.5, PI)),
    'londonpub': I('london', 12, 12, 3.5, 'Busy London pub.', bar=(0, -4, PI), loo=(-5.5, -3, -PI / 2), brawl=(2, -1, 0), **ring('t', 4, -2, 2, 1.0)),
    'hotel': I('london', 5.5, 6, 2.7, 'Cheap twin hotel room.', bed1=(-1.4, -1, 0), bed2=(1.4, -1, 0), bath=(2.3, 2, PI / 2)),
    'bridge': O('london', 30, 300, 'A Thames bridge at dawn running toward -Z.', start=(0, 120, PI), end=(0, -120, PI)),
}
