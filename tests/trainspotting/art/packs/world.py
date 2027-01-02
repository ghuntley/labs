"""Props made by the world owner. Build: blender -b --python build_props.py -- world
Origin on the floor, front faces +Z. Prefix nothing; keep names unique across packs."""
from shapes import *
import motors as MO

P = {}      # name -> fn(mesh)
CARS = {}   # name -> arguments for vehicles.car
HELD = set()  # props carried in the hand (no ground shadow baked in)


def prop(fn): P[fn.__name__] = fn; return fn
def held(fn): P[fn.__name__] = fn; HELD.add(fn.__name__); return fn


# ------------------------------------------------------------ vehicles
CARS.update(
    hatch=dict(kind='motor', L=3.65, W=1.6, H=1.36, belt=.88, hood=.95, boot=.22, rake=.55, rear=.42, paint='#a8201a', wr=.28, doors=2, cpil=.12),
    hatch2=dict(kind='motor', L=4.0, W=1.68, H=1.4, belt=.9, hood=1.05, boot=.3, rake=.6, rear=.45, paint='#2c4c7a', wr=.29, doors=4, cpil=.1, two=True),
    hatch3=dict(kind='motor', L=3.8, W=1.64, H=1.38, belt=.9, hood=1.0, boot=.25, rake=.7, rear=.5, paint='#d8d6cc', wr=.29, doors=2, rnd=.12, drop=.2, bump=('carpaint', '#d8d6cc'), spoiler=True, fog=True),
    saloon=dict(kind='motor', L=4.5, W=1.74, H=1.4, belt=.9, hood=1.25, boot=.95, rake=.65, rear=.6, paint='#3a4a5c', wr=.3, doors=4),
    saloon2=dict(kind='motor', L=4.6, W=1.76, H=1.42, belt=.92, hood=1.3, boot=1.0, rake=.75, rear=.7, paint='#5a1a24', wr=.31, rnd=.13, drop=.2, bump=('carpaint', '#5a1a24'), two=True),
    estate=dict(kind='motor', L=4.6, W=1.72, H=1.45, belt=.92, hood=1.2, boot=.15, rake=.6, rear=.25, paint='#7a6a4a', wr=.3, rails=True),
    cab=dict(kind='cab', L=4.58, W=1.74, wr=.33),
    policecar=dict(kind='police', L=4.6, W=1.76, H=1.42, belt=.94, hood=1.3, boot=1.0, rake=.7, rear=.65, paint='#ececea', wr=.31, rnd=.1),
    ambulance=dict(kind='ambulance', L=5.6, W=2.1, wr=.36),
    bus=dict(kind='bus', L=9.6, W=2.5, wr=.5),
    redbus=dict(kind='redbus', L=8.4, W=2.44, wr=.5),
    tourbus=dict(kind='redbus', L=8.4, W=2.44, wr=.5, open_top=True),
    coach=dict(kind='coach', L=12, W=2.5, wr=.52),
    whitevan=dict(kind='van', L=4.9, W=1.96, wr=.33),
)


@held
def wheel(m): MO.tyre(m)


@prop
def train(m): MO.train(m)
@prop
def carriage(m): MO.train(m, cab_end=False)
@prop
def track(m): MO.track(m)
@prop
def football(m):
    m.m('leather', '#e8e4dc'); m.ball(0, .11, 0, .11, 16)
    m.m('matte', '#1a1a1a')
    for d in ((1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)):
        m.ball(d[0] * .085, .11 + d[1] * .085, d[2] * .085, .035, 6)


@prop
def pint(m):
    m.m('gloss', '#c88a20'); m.cyl(0, 0, 0, .032, .13, 12, .042); m.m('matte', '#f0ead8'); m.cyl(0, .13, 0, .042, .02, 12)


HELD.add('pint')
