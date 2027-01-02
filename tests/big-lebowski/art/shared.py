"""The agreed anchors of sets used by more than one owner.

Owners must provide every anchor named here and keep the relationships described. They may move anchors
to fit the real set, except for the bowling lane geometry in LANE. Authors in other acts should place
things by anchor name (with offsets such as 'seat1@0.6,0.4'), never by raw coordinates.
Values are (x, z, ry) or (x, z, ry, y). ry 0 faces +Z, pi faces -Z, pi/2 faces +X.
"""
import math
PI = math.pi
N, S, E, W = PI, 0., PI / 2, -PI / 2


def to(x, z, tx, tz, *y): return (x, z, round(math.atan2(tx - x, tz - z), 3), *y)


# Fixed bowling geometry. Lane i is centred on x = i * pitch; the foul line is z = 0; balls roll toward -Z.
LANE = dict(pitch=1.7, width=1.054, length=18.288, approach=4.6, lanes=[-5, 6], gutter=.235)

ANCHORS = {
    # The Dude's Venice bungalow. Living room x -3..3, z -2.5..2.5; bedroom to the east; bathroom beyond it.
    'bungalow': dict(
        start=(0, 1.8, N), door=(0, 2.0, N),            # just inside the front door, facing in
        outside=(0, 3.3, N),                            # on the stoop outside the front door, facing in
        mid=(0, 0.3, N), rug=(0, 0.3, N),               # centre of the rug
        rugside=(1.3, 0.6, W), rugside2=(-1.2, -0.3, E),  # standing at the rug's edges
        chair=to(-2.0, -1.2, 0, 0.3),                   # the easy chair (seat)
        sofa=(2.3, 0.0, W), sofa2=(2.3, 0.8, W),        # two seats on the couch, facing the chair
        bar=(-1.0, -1.7, N),                            # standing at the bar with the answering machine
        phone=(-0.2, -1.7, N),                          # standing at the telephone
        kitchen=(1.6, -1.7, N), tv=(-2.3, 1.4, E), window=(1.8, 1.9, S),
        hall=(3.2, 0, E),                               # doorway from living room to bedroom
        bedroom=(5.0, 0.8, E), bed=(5.0, -1.2, S), bedside=(6.2, -0.6, W),
        bathdoor=(7.0, 0, E), bath=(8.0, 0.3, E),
        toilet=(8.6, -0.6, N),                          # kneeling before the toilet, facing it
        toiletback=(8.6, -0.75, S),                     # sitting on the floor, back to the toilet
        tub=(8.2, 1.0, E, 0.1),                         # reclining in the tub, feet toward +X
        tubside=(8.2, 0.1, S), tubside2=(7.5, -0.2, to(7.5, -0.2, 8.2, 1)[2]), tubside3=(8.9, -0.1, to(8.9, -0.1, 8.2, 1)[2]),
    ),
    # Bungalow court. Walkway along Z from the street (z ~ 14) up to the Dude's door at z ~ -6.
    'court': dict(
        start=(0, 10, N), door=(0, -6, N), stoop=(0, -5, S), walk=(0, 2, N), marty=(5, -1, E),
        curb=(0, 11.5, S),                              # on the pavement at the foot of the walk
        car=(4, 14.5, E),                               # kerbside parking in front of the court
        car2=(-8, 14.5, E),                             # a second kerbside space
        far=(32, 14.5, W),                              # parked halfway down the block, facing the court
        farside=(32, 12.6, S),                          # standing beside that car's door
        away=(-70, 17, W), arrive=(70, 17, W),          # ends of the street for arrivals and departures
        road=(0, 17.5, E),
    ),
    # Bowling alley. Lanes per LANE. Our pair is lanes 0 and 1; rivals on lanes 2 and 3.
    'alley': dict(
        start=(0.85, 11, N), door=(0.85, 17, N), mid=(0.85, 10.5, N),
        lane0=(0, 3.6, N), lane1=(1.7, 3.6, N), lane2=(3.4, 3.6, N), lane3=(5.1, 3.6, N), lane4=(-1.7, 3.6, N),  # top of each approach
        foul0=(0, 0.3, N), foul1=(1.7, 0.3, N), foul2=(3.4, 0.3, N),
        ret=(0.85, 3.0, N),                             # at the ball return between lanes 0 and 1
        score=(0.85, 7.0, N),                           # the scorer's seat, facing the lanes
        seat1=to(-0.5, 7.6, 0.85, 6.2), seat2=to(2.2, 7.6, 0.85, 6.2), seat3=to(0.85, 8.3, 0.85, 6.2), seat4=to(-0.9, 6.6, 0.85, 6.2),
        lip=(0.85, 5.0, S), lip2=(1.9, 4.9, S),         # standing on the lip of the approach, looking back at the seats
        rival1=to(3.6, 7.6, 4.25, 6.2), rival2=to(5.0, 7.6, 4.25, 6.2), rivalscore=(4.25, 7.0, N),
        bar1=(-6.0, 13.0, W), bar2=(-6.0, 12.2, W), bar3=(-6.0, 13.8, W), bar4=(-6.0, 11.4, W),  # stools at the bar
        tender=(-7.8, 12.8, E),                         # bartender behind the bar
        barstand=(-5.0, 13.0, W),
        desk=(6, 14, S), counter=(6, 12.6, S),          # customer at the shoe counter, attendant behind it
        jukebox=(8, 10, E), board=(4, 15.5, S),         # jukebox; league notice board
        pins=(0, -18.29, S),
    ),
    # Car park outside the alley. Entrance at z ~ -12, facing +Z.
    'lot': dict(
        start=(0, -11, S), door=(0, -11.5, S), door2=(1.2, -11, S), door3=(-1.2, -11, S),
        car=(4, 6, N),                                  # the Dude's car, nose toward the alley
        carside=(2.4, 6, E), carside2=(5.6, 6, W), trunk=(4, 9.4, N),
        spot=(4, 6, N),                                 # the empty space when the car is gone
        mid=(3, 0, S), mid2=(4.3, 0.4, S), mid3=(1.8, 0.6, S),   # between door and car
        foe1=(3, 2.6, N), foe2=(5, 3, N), foe3=(1.2, 3.2, N),    # facing mid
        down=(0, 1.5, S),                               # where someone falls
        entry=(30, 22, W), exit=(-30, 22, W), away=(-14, 16, W), phone=(-4, -11.5, N),
    ),
    # Lebowski manor. Hall along Z from the front door (z ~ 14) to the study doors (z ~ 0); study beyond (z < 0).
    'manor': dict(
        start=(0, 13, N), door=(0, 13.5, N), hall=(0, 8, N), hall2=(0.6, 6.5, S),
        cabinet=(1.6, 1.5, E), cabinet2=(0.8, 2.4, to(0.8, 2.4, 1.6, 1.5)[2]),  # Brandt's desk outside the study
        studydoor=(0, 0.8, N), study=(0, -1.5, N),
        award1=(-3.6, -3, W), award2=(-3.6, -5, W), award3=(-3.6, -7, W), award4=(-2, -9.2, N), mirror=(0, -9.2, N),
        guide=to(-2.6, -4, -3.6, -4),
        desk=(1.5, -7.6, S),                            # Lebowski behind his desk
        guest=(1.5, -5.4, N), guest2=(2.6, -5.3, N),    # chairs facing the desk
        aide=(3.0, -7.2, to(3.0, -7.2, 1.5, -5.4)[2]),  # standing beside the desk
        fire=(3.0, -3.0, E),                            # Lebowski before the fireplace
        fire2=(1.6, -2.2, to(1.6, -2.2, 3, -3)[2]), fire3=(2.0, -4.2, to(2.0, -4.2, 3, -3)[2]),
        rug=(-1.5, -5, N), mid=(-0.5, -5, N),
    ),
    # Grounds. Front drive to the south (z > 0), pool garden to the north.
    'grounds': dict(
        start=(0, -4, N), walk=(0, -10, N), walk2=(1.2, -11, to(1.2, -11, 0, -10)[2]), walk3=(-1, -7, N),
        lounge=(5, -14, E),                             # Bunny's lounger, facing the pool
        loungeside=(6.3, -14, W), loungeside2=(5.8, -12.6, to(5.8, -12.6, 5, -14)[2]),
        float=(10, -14, W, -0.3),                       # afloat in the pool
        front=(0, 6, S),                                # before the front door
        drive=(0, 16, N), driveside=(-1.8, 16, E), driveside2=(1.8, 16, W),
        fountain=(12, 22, N),                           # the fountain on the front lawn
        gate=(0, 60, N),
    ),
    # Stretch limousine interior, facing -Z. Seats sit low; y is the floor offset for a seated pose.
    'limo': dict(
        start=(0.35, 1.2, N, -0.15), back=(0.35, 1.2, N, -0.15), back2=(-0.35, 1.2, N, -0.15),
        front=(0.3, -0.6, S, -0.15), front2=(-0.35, -0.6, S, -0.15), side=(-0.6, 0.3, E, -0.15),
        driver=(-0.4, -1.9, N, -0.15), bar=(0.6, 0.2, W, -0.15),
    ),
    # Maude's loft. The sling track runs along Z at x = 0 over the canvas.
    'loft': dict(
        start=(0, 9, N), door=(0, 10, N), mid=(0, 3, N),
        track0=(0, -10, S, 2.2), track1=(0, 6, S, 2.2),  # ends of the sling's run
        land=(0, 6.5, N), land2=(1.2, 6.8, W), land3=(-1.2, 6.8, E),
        talk=(0.8, 1.5, to(0.8, 1.5, -0.8, 2)[2]), talk2=(-0.8, 2, to(-0.8, 2, 0.8, 1.5)[2]),
        bar=(6, -2, E), tv=(3, -5, N), tv2=(4.2, -5.2, N),   # standing at the bar; watching the screen
        seat1=to(-5, -3, -4, -1.5), seat2=to(-3, -3, -4, -1.5),  # two leather chairs
        records=(-6.5, 2, W), phone=(-2, -6, N), back=(0, -12, S),
    ),
    # Coffee shop / pancake house. Counter along X at z ~ -2; booths along the windows at z ~ 3.
    'diner': dict(
        start=(5, 1, W), door=(6, 1, W), mid=(0, 0.5, N),
        stool1=(-0.4, -1.2, N, 0.3), stool2=(0.4, -1.2, N, 0.3), stool3=(1.2, -1.2, N, 0.3),  # high stools
        serve=(0, -2.9, S), serve2=(1.8, -1.0, W),      # waitress behind the counter; beside the stools
        booth1=(-2.8, 2.8, E), booth2=(-2.8, 3.5, E), booth3=(-1.2, 2.8, W), booth4=(-1.2, 3.5, W),
        boothserve=(-2, 1.9, S),
    ),
}

# Switchable dressing each shared set offers (s.part(tag) or tagged props). Off unless a scene lists the tag.
TAGS = {
    'bungalow': ['tidy', 'wreck', 'candles', 'holes', 'brace'],   # tidy = furniture upright; wreck = ransacked; holes in the doorframes; brace = plank by the door
    'court': [], 'alley': ['closed'], 'lot': [], 'manor': ['fire'], 'grounds': ['crash'],  # crash = sports car in the fountain
    'limo': [], 'loft': ['canvas'], 'diner': [],
}

ANCHORS['cabin'] = dict(  # The Dude's car interior, facing -Z. Driver on the left (-X).
    start=(0.4, -0.3, N, -0.2), driver=(-0.4, -0.3, N, -0.2), rider=(0.4, -0.3, N, -0.2),
    rear1=(-0.4, 0.7, N, -0.2), rear2=(0.4, 0.7, N, -0.2),
)
TAGS['cabin'] = ['smashed']  # caved-in windscreen and side glass

# Named cameras each shared set offers in s.extra['cams'][name] = dict(pos=[x,y,z], at=[x,y,z], fov=..).
# Scenes use them as g.camera('name') or `!cam name`.
CAMS = {
    'bungalow': ['wide', 'overhead', 'bathwide', 'doorway'],  # living room; straight down on the rug; bathroom; from the bathroom back toward the living room
    'court': ['wide', 'street'],
    'alley': ['wide', 'seats', 'bar', 'pins', 'lane'],        # the house; our seating circle; the bar; behind or beside the pins; low along lane 0
    'lot': ['wide', 'door'],
    'manor': ['hall', 'study', 'fire'],
    'grounds': ['pool', 'front'],
    'limo': ['front', 'back'],                                # looking at the front seats; looking at the back seats
    'loft': ['wide', 'tv'],
    'diner': ['counter', 'booth'],
    'cabin': ['front', 'back', 'road'],                       # through the windscreen at the front seats; from the back seat; the road ahead
}

ANCHORS['bungalow'].update(
    brace=(0, 1.4, S),          # kneeling just inside the front door, hammering the brace
    machine=(-1.6, -1.7, N),    # standing at the answering machine
    bed2=(5.6, -1.2, S),        # the other side of the bed
)
ANCHORS['manor'].update(
    french=(0, -10.5, S),       # beyond the French doors, where Bunny passes outside
    trail=(0.5, 10, N),         # along the hall where Brandt gathers dropped things
    floor=(0.5, -4.5, S),       # open floor in the study where someone may end up
)
ANCHORS['alley'].update(
    clean=(-6.8, -8, S),        # on a far lane, where an attendant works
    back=(0, -20.2, S, 0.3),    # behind the pinsetter of lane 0
)
ANCHORS['lot'].update(boom=(6.5, 3.5, W))  # beside the three men, for a boom box
ANCHORS['loft'].update(records2=(-6.5, 3.2, W))
ANCHORS['diner'].update(exit=(4, 0.5, E))
TAGS['cabin'] = ['smashed', 'van', 'taxi', 'squad']  # caved-in glass; or dressed as Walter's van, a taxi, a police car
TAGS['manor'] = ['fire', 'trail']                    # fire in the hearth; things dropped along the hall
TAGS['alley'] = ['closed']                           # the far lanes shut for cleaning
TAGS['bungalow'] = ['tidy', 'wreck', 'candles', 'holes', 'brace', 'bubbles']
TAGS['limo'] = ['second']                            # redressed as the second limousine
CAMS['bungalow'] += ['brace']                        # low, at the foot of the front door
CAMS['alley'] += ['back']                            # behind the pinsetter
CAMS['manor'] += ['desk']
CAMS['cabin'] += ['mirror']                          # the view behind the car
