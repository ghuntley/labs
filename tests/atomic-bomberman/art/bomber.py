# The bomber: a chunky toy demolitionist, baked to a recolourable sprite sheet.
import sys, os, math, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
import kit

PREVIEW = 'preview' in sys.argv
SIZE = 256 if PREVIEW else 128
s = reset(samples=24 if PREVIEW else 32, w=SIZE, h=SIZE)
studio(key=3.0, rim=2.2, fill=0.9)

shell = mat('shell', '#c8c8c8', rough=0.28, coat=0.6, tint=True)
shell2 = mat('shell2', '#a4a4a4', rough=0.35, coat=0.3, tint=True)
skin = mat('skin', '#ffd9b3', rough=0.5)
dark = mat('dark', '#1c1830', rough=0.25, coat=0.5)
white = mat('white', '#ffffff', rough=0.3, emit=0.8)
glove = mat('glove', '#f6f3ec', rough=0.4, coat=0.2)
boot = mat('boot', '#4a4466', rough=0.3, coat=0.5)
metal = mat('metal', '#e0b040', rough=0.25, metal=1.0)
steel = mat('steel', '#c0c8d4', rough=0.3, metal=1.0)
spark = mat('spark', '#ffb020', emit=1.6)
mouth = mat('mouth', '#8a1424', rough=0.5)
cheek = mat('cheek', '#ff9a88', rough=0.6)

root = empty('root')
body = empty('body', root, (0, 0, 0.30))
ball(shell2, (0, 0, 0.12), (0.27, 0.24, 0.26), parent=body)
torus(boot, (0, 0, 0.04), 0.24, 0.045, parent=body, s=(1.05, 0.95, 1))
box(metal, (0, -0.245, 0.04), (0.13, 0.05, 0.11), parent=body, bevel=0.02)
box(steel, (0, 0.24, 0.14), (0.28, 0.14, 0.24), parent=body, bevel=0.05)
cyl(metal, (0, 0.32, 0.14), 0.065, 0.2, parent=body, bevel=0.02)

head = empty('head', body, (0, 0, 0.64))
ball(shell, (0, 0.02, 0.02), (0.47, 0.43, 0.42), parent=head, seg=48)
ball(skin, (0, -0.19, -0.05), (0.375, 0.28, 0.285), parent=head, seg=40)
for sx in (-1, 1):
    cyl(steel, (sx * 0.46, 0.03, -0.02), 0.14, 0.1, rot=(0, 90, 0), parent=head, bevel=0.03)
    cyl(metal, (sx * 0.515, 0.03, -0.02), 0.075, 0.06, rot=(0, 90, 0), parent=head, bevel=0.02)
# racing stripe over the crown
ball(glove, (0, 0.1, 0.06), (0.08, 0.375, 0.395), parent=head, rot=(-12, 0, 0))
ant = empty('ant', head, (0, 0.06, 0.41))
cyl(steel, (0, 0, 0.02), 0.1, 0.08, r2=0.06, parent=ant, bevel=0.01)
tube(boot, [(0, 0, 0), (0, 0.0, 0.1), (0.02, 0.04, 0.17), (0.04, 0.08, 0.2)], 0.028, parent=ant)
ball(spark, (0.04, 0.08, 0.25), 0.095, parent=ant)

face = empty('face', head, (0, -0.455, -0.05))
eyes = []
for sx in (-1, 1):
    e = empty('eye', face, (sx * 0.13, 0.012, 0.03), (0, 0, sx * 20))
    ball(dark, (0, 0, 0), (0.062, 0.04, 0.11), parent=e)
    ball(white, (-0.018, -0.036, 0.04), (0.022, 0.01, 0.03), parent=e, seg=12)
    eyes.append(e)
    ball(cheek, (sx * 0.25, 0.085, -0.09), (0.05, 0.02, 0.032), rot=(0, 0, sx * 40), parent=face, seg=16)
brows = [box(dark, (sx * 0.13, 0.03, 0.165), (0.12, 0.03, 0.03), rot=(0, sx * -14, sx * 20), parent=face, bevel=0.012) for sx in (-1, 1)]
smile = tube(dark, [(-0.07, 0.0, -0.12), (0, -0.01, -0.165), (0.07, 0.0, -0.12)], 0.018, parent=face)
gape = ball(mouth, (0, 0.012, -0.15), (0.06, 0.03, 0.055), parent=face)
xes = []
for sx in (-1, 1):
    x = empty('x', face, (sx * 0.13, 0.0, 0.03), (0, 0, sx * 20))
    for a in (45, -45):
        box(dark, (0, 0, 0), (0.15, 0.03, 0.038), rot=(0, a, 0), parent=x, bevel=0.01)
    xes.append(x)

hands, feet = [], []
for sx in (-1, 1):
    h = empty('hand', body, (sx * 0.36, 0, 0.12))
    ball(glove, (0, 0, 0), (0.135, 0.135, 0.135), parent=h)
    ball(glove, (-sx * 0.08, -0.08, 0.04), 0.055, parent=h, seg=16)
    torus(shell, (0, 0, 0.1), 0.085, 0.035, parent=h)
    hands.append(h)
    f = empty('foot', root, (sx * 0.15, 0, 0.11))
    ball(boot, (0, -0.05, 0), (0.145, 0.21, 0.12), parent=f)
    ball(shell, (0, -0.16, 0.0), (0.13, 0.11, 0.105), parent=f)
    feet.append(f)


def show(o, on):
    o.hide_render = not on
    for c in o.children_recursive:
        c.hide_render = not on


def expr(kind):
    show(smile, kind == 'smile')
    show(gape, kind in ('gape', 'yell', 'dead', 'joy'))
    for e in eyes:
        show(e, kind != 'dead')
        e.scale = (1.25, 1, 1.2) if kind == 'gape' else (1.1, 1, 0.75) if kind == 'yell' else (1.15, 1, 0.55) if kind == 'joy' else (1, 1, 1)
    for x in xes:
        show(x, kind == 'dead')
    for i, b in enumerate(brows):
        sx = -1 if i == 0 else 1
        show(b, kind in ('gape', 'yell'))
        b.rotation_euler.y = R(sx * (18 if kind == 'gape' else -24 if kind == 'yell' else -10))
    gape.scale = (0.09, 0.03, 0.055) if kind == 'yell' else (0.1, 0.03, 0.06) if kind == 'joy' else (0.055, 0.03, 0.065)


def pose(bob=0, lean=0, tilt=0, twist=0, hl=(0, 0, 0), hr=(0, 0, 0), fl=(0, 0, 0), fr=(0, 0, 0),
         head_rot=(0, 0, 0), sq=1.0, face_='smile', lift=0, spin=(0, 0, 0), antw=0, hrot=(0, 0), frot=(0, 0), spread=0):
    body.location = (0, 0, 0.30 + bob + lift)
    body.rotation_euler = (R(lean + spin[0]), R(tilt + spin[1]), R(twist + spin[2]))
    k = 1 / math.sqrt(sq)
    body.scale = (k, k, sq)
    head.rotation_euler = [R(a) for a in head_rot]
    ant.rotation_euler = (R(antw), R(antw * 0.5), 0)
    for i, (h, o) in enumerate(zip(hands, (hl, hr))):
        sx = -1 if i == 0 else 1
        h.location = (sx * (0.36 + o[0]), o[1], 0.12 + o[2])
        h.rotation_euler = (R(hrot[i]), 0, 0)
    for i, (f, o) in enumerate(zip(feet, (fl, fr))):
        sx = -1 if i == 0 else 1
        f.location = (sx * (0.15 + o[0] + spread), o[1], 0.11 + o[2] + lift)
        f.rotation_euler = (R(frot[i]), 0, 0)
    expr(face_)


DIRS = {'d': 0, 'r': 90, 'u': 180, 'l': -90}
# Three-quarter cheat so side views still show a bit of face.
YAW = {'d': 0, 'r': 72, 'u': 180, 'l': -72}


def walk(i, n=8):
    p = i / n * 2 * math.pi
    sw, up = math.sin(p), math.cos(p)
    pose(bob=abs(up) * 0.06 - 0.02, lean=10, tilt=sw * 5, twist=sw * 10,
         fl=(0, -sw * 0.2, max(0, up) * 0.12), fr=(0, sw * 0.2, max(0, -up) * 0.12),
         frot=(-sw * 30, sw * 30),
         hl=(0.02, sw * 0.2, 0.03 + max(0, -sw) * 0.05), hr=(0.02, -sw * 0.2, 0.03 + max(0, sw) * 0.05),
         head_rot=(-6 + up * 2, -sw * 4, -sw * 8), antw=-15 + up * 10)


FRAMES = []


def add(name, yaw, fn):
    FRAMES.append((name, yaw, fn))


for d in 'drul':
    add(f'idle_{d}', YAW[d], lambda: pose(head_rot=(-6, 0, 0)))
    for i in range(8):
        add(f'walk_{d}{i}', YAW[d], lambda i=i: walk(i))
    add(f'kick_{d}', YAW[d], lambda: pose(lean=-12, fr=(0, -0.38, 0.22), frot=(0, -50), fl=(0, 0.08, 0),
                                          hl=(0.12, 0.1, 0.15), hr=(0.1, 0.15, 0.1), face_='yell', antw=20))
    add(f'punch_{d}', YAW[d], lambda: pose(lean=16, twist=-25, hr=(-0.15, -0.55, 0.12), hl=(0.05, 0.2, 0.05),
                                           fr=(0, -0.2, 0), fl=(0, 0.2, 0), face_='yell', head_rot=(-8, 0, 20), antw=-25))
    add(f'carry_{d}', YAW[d], lambda: pose(hl=(-0.02, 0, 1.08), hr=(-0.02, 0, 1.08), hrot=(180, 180), head_rot=(-10, 0, 0), face_='yell'))
    add(f'carryw_{d}', YAW[d], lambda: pose(bob=0.04, hl=(-0.02, 0, 1.08), hr=(-0.02, 0, 1.08), hrot=(180, 180),
                                            fl=(0, -0.15, 0.08), fr=(0, 0.15, 0), head_rot=(-10, 0, 0), face_='yell'))

# Front-facing emotes.
for i in range(4):
    t = i / 3
    add(f'cheer{i}', 0, lambda t=t, i=i: pose(lift=[0, 0.14, 0.22, 0.1][i], sq=[0.9, 1.08, 1.0, 1.03][i],
        hl=(0.22, -0.05, [0.3, 0.6, 0.7, 0.55][i]), hr=(0.22, -0.05, [0.3, 0.6, 0.7, 0.55][i]), hrot=(180, 180),
        spread=[0, 0.06, 0.1, 0.05][i], fl=(0, 0, [0, 0.05, 0.1, 0][i]), fr=(0, 0, [0, 0.1, 0.02, 0][i]),
        head_rot=(-12, [0, 8, -8, 4][i], 0), face_='joy', antw=[10, -20, 15, -10][i]))
for i in range(4):
    sgn = 1 if i % 2 else -1
    add(f'panic{i}', 0, lambda i=i, sgn=sgn: pose(tilt=sgn * 8, bob=0.03 * (i % 2),
        hl=(0.15, -0.15, 0.45 + 0.15 * sgn), hr=(0.15, -0.15, 0.45 - 0.15 * sgn), hrot=(180, 180),
        fl=(0, 0, 0.1 * (i % 2)), fr=(0, 0, 0.1 * ((i + 1) % 2)), head_rot=(-8, sgn * 10, sgn * 15), face_='gape', antw=sgn * 25))
for i in range(2):
    sgn = 1 if i else -1
    add(f'dizzy{i}', 0, lambda sgn=sgn: pose(sq=0.88, tilt=sgn * 10, hl=(0.05, 0, -0.08), hr=(0.05, 0, -0.08),
        head_rot=(5, sgn * 14, 0), face_='dead', spread=0.06))
add('shock', 0, lambda: pose(sq=1.15, lift=0.1, hl=(0.25, 0, 0.4), hr=(0.25, 0, 0.4), spread=0.12, face_='gape', head_rot=(-15, 0, 0), hrot=(180, 180)))
add('flat', 0, lambda: pose(sq=0.35, bob=-0.2, hl=(0.3, 0, 0), hr=(0.3, 0, 0), spread=0.2, face_='dead'))
add('slump', 0, lambda: pose(sq=0.9, bob=-0.08, lean=12, hl=(0, -0.1, -0.1), hr=(0, -0.1, -0.1), head_rot=(18, 0, 0), face_='dead', spread=0.08))
for i in range(8):
    add(f'spin{i}', i * 45, lambda: pose(lift=0.1, hl=(0.25, 0, 0.35), hr=(0.25, 0, 0.35), spread=0.12,
        fl=(0, -0.1, 0.05), fr=(0, 0.1, 0), face_='gape', hrot=(180, 180)))
# Fidget: look around and tap a foot.
add('look0', 0, lambda: pose(head_rot=(-6, 0, 35)))
add('look1', 0, lambda: pose(head_rot=(-6, 0, -35)))
add('tap0', 0, lambda: pose(hl=(-0.12, -0.22, 0.08), hr=(-0.12, -0.22, 0.1), fr=(0.03, -0.05, 0.06), frot=(0, -25), head_rot=(-6, 8, 0)))
add('tap1', 0, lambda: pose(hl=(-0.12, -0.22, 0.08), hr=(-0.12, -0.22, 0.1), fr=(0.03, -0.05, 0), head_rot=(-6, 8, 0)))

# Frame covers 2.3 units; feet sit 78% down the frame.
camera(elev=28, scale=2.3, target=(0, 0, 0.84))

if PREVIEW:
    shell.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = srgb('#e83a3a')
    shell2.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = srgb('#c02a34')
    pick = ['idle_d', 'walk_r2', 'idle_u', 'walk_l5', 'kick_r', 'punch_r', 'carry_d', 'cheer2', 'panic1', 'dizzy0', 'shock', 'flat', 'slump', 'spin3', 'tap0', 'walk_d2']
    for name, yaw, fn in FRAMES:
        if name in pick:
            root.rotation_euler.z = R(yaw)
            fn()
            render('pv_' + name)
else:
    fo = mask_setup()
    names = []
    for name, yaw, fn in FRAMES:
        root.rotation_euler.z = R(yaw)
        fn()
        fo.file_name = f'b_{name}_'
        render('b_' + name)
        names.append(name)
    json.dump(names, open(os.path.join(OUT, 'bomber.json'), 'w'))
