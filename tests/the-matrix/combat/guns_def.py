"""Weapon shapes. Millimetres, origin at the centre of the firing grip, +Z forward, +Y up, +X left."""
import math
from gunkit import Gun, rect, circle, fillet, rake
from gunsurf import Etch


def gun(name, k=1.0, wear=1.0):
    """k scales surface detail with the size of the gun."""
    g = Gun(name); g.k = k; g.wear = wear; g.etch = Etch(k); return g


def pistol():
    """Service pistol with an open-top slide."""
    g = gun('pistol', 1.0); B = 62  # bore height
    E = g.etch
    # frame
    g.side([(-38, 46), (150, 46), (150, 36, 3), (142, 31), (80, 30), (30, 28), (22, 20), (-22, 20), (-30, 30, 6), (-52, 35, 3), (-50, 41, 3)], 26, mat='steel', bevel=1.5, seg=2).on('frame')
    g.grip([(38, -46, 26, 12.5), (30, -34, 26, 13.5), (20, -29, 25, 14)] + rake(10, -62, -3, -20, 54, 54, 14, 6, 0.8, 4), mat='steel', r=11)
    g.strap([(22, -4), (40, -7), (58, -6), (68, 0), (71, 12), (70, 22), (78, 32)], 11, 4, mat='steel')
    g.trigger(38, 29, 24)
    # grip panels
    g.grip(rake(20, -57, 0, -19, 42, 44, 15.5, 6, 1.5, 2)[:-1], mat='polymer', r=9).on('panel')
    for z, y in ((-3, 9), (-16, -46)): g.pin(z, y, 3.4, 34.6, mat='dark').on('screw')
    g.both(circle(-10, -18, 7.5), 1.2, 17.1, mat='dark', r=0, bevel=0.4, tag='medal')
    # controls
    g.side([(30, 36), (78, 38), (80, 42), (30, 43)], 2.5, 14, mat='dark', r=1.5, bevel=0.5).on('lever')
    g.side([(92, 34), (104, 34), (108, 42), (92, 42)], 2.5, -14, mat='dark', r=1.5, bevel=0.5).on('lever')
    g.pin(17, 24, 4, 29.5, mat='dark')
    g.side([(-36, 44), (-44, 60, 3), (-52, 66, 3), (-50, 70, 2), (-38, 64, 4), (-32, 48)], 8, mat='dark', bevel=0.8)
    # barrel and guide rod
    g.barrel(20, 168, 8.2, 4.6, y=B, mat='gunmetal')
    g.sect(rect(-10, 50, 10, 71, 3), 22, 62, mat='gunmetal', bevel=0.8).on('hood')
    g.rod(140, 156, 3.5, y=48, mat='dark', n=10)
    # slide
    g.on('slide')
    sec = [(-14, 46, 1), (14, 46, 1), (14, 62, 6), (8, 73, 8), (-8, 73, 8), (-14, 62, 6)]
    g.sect(sec, -36, 24, mat='blued', bevel=1.2, seg=2).on('slide')
    g.both([(-30, 60), (-12, 60), (-8, 65), (-30, 66)], 3, 14.5, mat='dark', r=2, bevel=0.6, tag='lever')
    rail = [(20, 46), (147, 46), (147, 58), (70, 57, 20), (50, 62, 20), (20, 64)]
    g.both(rail, 4.5, 11.75, mat='blued', bevel=0.9, seg=2, tag='slide')
    g.sect([(-14, 46, 1), (14, 46, 1), (14, 60, 6), (7, 72, 7), (-7, 72, 7), (-14, 60, 6)], 146, 162, mat='blued', bevel=1.2, seg=2).on('slide')
    g.side([(148, 70), (160, 70), (158, 78), (152, 78)], 3.5, mat='blued', bevel=0.5)
    g.box(0, 75, 150.3, 1.8, 1.8, 1.2, mat='white', bevel=0)
    for s in (-1, 1):
        g.box(s * 5, 75.5, -28, 6, 6, 9, mat='dark', bevel=0.6)
        g.box(s * 4.6, 76, -32.6, 1.8, 1.8, 0.6, mat='white', bevel=0)
    # magazine
    g.on('mag')
    g.side([(-18, 30), (16, 30), (-4, -62), (-38, -62)], 18, mat='dark', bevel=1).on(None, 0.5)
    g.yloft([(-61, rect(-13.5, -47, 13.5, 10, 10)), (-67, rect(-13.5, -48, 13.5, 10, 10)), (-69, rect(-11, -46, 11, 8, 9))], mat='polymer')
    g.mark('muzzle', 0, B, 170); g.mark('eject', -12, 68, 40)
    g.extras.update(slide=0.035)
    # finish
    E.at('slide')
    E.serrate(-31, 8, 4.2, 49, 59, slant=-2.5, fill=0.55, d=1.4)
    E.slot(84, 50.5, 138, 53.5, 1.5, 0.8)
    E.at('slide', -1); E.slot(4, 55, 22, 60, 1.5, 0.6, 'fill', mat='gunmetal')   # extractor
    E.at('frame')
    E.seam([(-30, 44.5), (148, 44.5)], 1.4, 1.0)
    E.screw(40, 33, 2.6); E.screw(8, 38, 2.4, 1.9); E.screw(-24, 37, 2.6, 2.6)
    E.at('frame', -1); E.stamp(48, 39.5, 'CAL 9MM', 4.6)
    E.at('frame', 1); E.stamp(104, 39.5, 'MX 92', 4.6)
    E.at('slide', 1); E.dot(-6, 56, 1.6, '#b02018')
    E.at('panel'); E.texture([(-14, 2), (12, 2), (2, -39), (-26, -39)], 'check', 4.2)
    E.seam([(-16, 16), (17, 16), (-1, -53), (-36, -53)], 1.2, 0.6, closed=True)
    E.at('screw'); E.screw(-3, 9, 3.2, 0.5); E.screw(-16, -46, 3.2, 2.2)
    E.at('medal'); E.seam(circle(-10, -18, 5.2, 20), 1.0, 0.6, closed=True); E.hole(-10, -18, 2.4, 0.6, 'raise')
    E.at('lever'); E.serrate(66, 3, 3.2, 38.5, 41.5, d=0.6); E.serrate(94, 3, 3.2, 35.5, 40.5, d=0.6); E.serrate(-27, 4, 3.2, 61.5, 64.5, d=0.6)
    E.at('hood', view='top'); E.stamp(34, 0, '9MM', 5)
    E.soot((0, B, 172), 22, 0.8); E.soot((-8, 70, 40), 18, 0.5)
    E.rub((0, 60, 160), 30, 0.8); E.rub((0, 72, -30), 22, 0.6); E.rub((0, -20, -10), 45, 0.5); E.rub((0, -5, 55), 20, 0.5)
    return g


def deagle():
    """Oversized gas-operated hand cannon with a triangular barrel shroud."""
    g = gun('deagle', 1.1); B = 70; E = g.etch
    g.side([(-44, 50), (205, 50), (205, 36, 4), (190, 30), (80, 30), (34, 30), (26, 20), (-24, 20), (-34, 30, 6), (-58, 38, 3), (-54, 46, 3)], 30, mat='blued', bevel=1.5, seg=2).on('frame')
    g.grip([(40, -52, 30, 14), (32, -38, 30, 15), (22, -33, 29, 15.5)] + rake(12, -66, -3, -22, 62, 62, 15.5, 6, 0.8, 4), mat='blued', r=11)
    g.strap([(26, -6), (50, -9), (70, -8), (80, -2), (82, 16), (90, 32)], 13, 4.5, mat='blued')
    g.trigger(44, 31, 26, mat='gunmetal', w=7)
    g.grip(rake(22, -61, -4, -24, 54, 56, 17.5, 6, 1.5, 3)[:-1], mat='polymer', r=10).on('panel')
    g.pin(-13, -18, 3.8, 39.2, mat='dark').on('screw')
    g.side([(34, 38), (92, 40), (94, 45), (34, 46)], 3, 16, mat='dark', r=1.5).on('lever')
    g.pin(24, 26, 4.2, 33, mat='dark')
    g.side([(-42, 48), (-52, 66, 3), (-62, 72, 3), (-60, 77, 2), (-46, 70, 4), (-38, 52)], 10, mat='dark', bevel=1)
    # fixed barrel shroud
    shroud = [(-15, 50, 1), (15, 50, 1), (15, 66, 4), (7, 88, 3), (-7, 88, 3), (-15, 66, 4)]
    sh = g.sect(shroud, 58, 214, mat='blued', bevel=1.5, seg=2).on('shroud')
    g.notch(sh, [fillet(rect(124, 56, 202, 62, 3), 3, 3)], 30, 1.6)
    g.barrel(150, 218, 10.5, 6.4, y=B, mat='gunmetal')
    # sight rail with real cross slots
    g.box(0, 88.5, 132, 13, 2, 124, mat='blued', bevel=0.4)
    for i in range(11): g.sect([(-6, 89), (6, 89), (7.5, 91), (6, 92.5), (-6, 92.5), (-7.5, 91)], 72 + i * 11, 79 + i * 11, mat='blued', r=0, bevel=0.4)
    g.side([(196, 87), (212, 87), (210, 98), (204, 98)], 4, mat='dark', bevel=0.6)
    g.rod(190, 210, 5, y=42, mat='dark', n=10)
    # slide
    g.on('slide')
    g.sect([(-16, 50, 1), (16, 50, 1), (16, 70, 5), (9, 87, 4), (-9, 87, 4), (-16, 70, 5)], -42, 58, mat='blued', bevel=1.5, seg=2).on('slide')
    g.both([(-30, 69), (-6, 71), (-4, 77), (-30, 79)], 5, 15, mat='dark', r=2.5, tag='lever')
    g.both([(58, 50), (120, 50), (110, 56), (58, 60)], 3, 15.5, mat='blued', bevel=0.6)
    for s in (-1, 1): g.box(s * 5.5, 90, -32, 6.5, 7, 11, mat='dark')
    g.on('mag')
    g.side([(-22, 30), (20, 30), (-2, -66), (-42, -66)], 20, mat='dark', bevel=1).on(None, 0.5)
    g.yloft([(-65, rect(-15, -53, 15, 12, 10)), (-72, rect(-15, -54, 15, 12, 10)), (-74, rect(-12, -51, 12, 9, 9))], mat='polymer')
    g.mark('muzzle', 0, B, 220); g.mark('eject', -14, 76, 36)
    g.extras.update(slide=0.045)
    E.at('slide')
    E.serrate(-37, 9, 4.4, 53, 68, slant=-3.5, fill=0.55, d=1.5)
    E.at('slide', -1); E.slot(12, 66, 54, 83, 3, 1.6, 'fill', mat='gunmetal'); E.seam([(30, 67), (30, 82)])
    E.at('slide', 1); E.dot(2, 76, 1.8, '#b02018'); E.slot(14, 56, 50, 62, 3, 0.8)
    E.at('shroud')
    E.stamp(110, 76, 'MAGNUM 50', 7); E.seam([(66, 76), (102, 76)]); E.seam([(172, 76), (204, 76)])
    E.at('frame')
    E.seam([(-36, 48.3), (203, 48.3)], 1.4, 1.0)
    E.screw(100, 40, 3.2, 0.4); E.screw(46, 34.5, 2.6, 1.2); E.screw(-28, 40, 3, 2.4)
    E.slot(124, 38.5, 184, 42, 1.7, 0.5)
    E.at('panel'); E.texture([(-20, 14), (14, 14), (-6, -54), (-42, -54)], 'check', 4.6)
    E.at('screw'); E.screw(-13, -18, 3.6, 0.9)
    E.at('lever'); E.serrate(78, 4, 3.2, 41, 44.5, d=0.6); E.serrate(-27, 5, 3.4, 73, 77, d=0.6)
    E.soot((0, B, 222), 26, 0.8); E.soot((-12, 76, 34), 22, 0.5)
    E.rub((0, 66, 210), 34, 0.8); E.rub((0, 84, -36), 24, 0.6); E.rub((0, -20, -12), 50, 0.5)
    return g


def smg():
    """Compact machine pistol: stamped receiver, curved magazine ahead of the trigger, folded wire stock."""
    g = gun('smg', 1.25); B = 66; E = g.etch
    # lower receiver
    g.side([(-50, 56), (170, 56), (170, 42, 4), (140, 36), (136, 22), (84, 22), (80, 32), (30, 32), (20, 24), (-30, 26), (-50, 40, 6)], 30, mat='steel', bevel=1.5, seg=2).on('lower')
    # grip
    g.grip(rake(30, -68, -4, -26, 52, 50, 14.5, 7, 1.5, 2), mat='wood', r=12).on('grip')
    g.strap([(18, -2), (45, -5), (68, -3), (77, 8), (80, 33)], 11, 3.5, mat='steel')
    g.trigger(40, 33, 24)
    g.side([(-10, 40), (18, 44), (18, 48), (-10, 47)], 3, 16, mat='gunmetal', r=2)
    for z, y in ((-30, 46), (60, 44), (150, 46)): g.pin(z, y, 3.2, 31.8, mat='dark').on('screw')
    # upper receiver
    g.sect([(-16, 55, 1), (16, 55, 1), (16, 74, 6), (10, 82, 6), (-10, 82, 6), (-16, 74, 6)], -54, 182, mat='blued', bevel=1.5, seg=2).on('upper')
    for s in (-1, 1): g.pin(70, 70, 6, 8, x=s * 19, mat='gunmetal', n=12).on('knob')
    # sights
    for s in (-1, 1):
        g.side([(-46, 80), (-26, 80), (-30, 94, 4), (-42, 94, 4)], 3, s * 9, mat='blued')
        g.side([(160, 80), (180, 80), (176, 96, 4), (164, 96, 4)], 3, s * 8, mat='blued')
    g.box(0, 88, 170, 3, 14, 4, mat='dark')
    g.box(0, 86, -36, 14, 8, 3, mat='dark')
    # barrel and threaded muzzle
    g.lathe([(180, 12), (196, 12), (198, 10), (198, 8)], y=B, n=12, mat='dark')
    g.barrel(196, 250, 7.5, 4.2, y=B, mat='gunmetal')
    g.lathe([(222 + i * 3, 9 if i % 2 else 8.2) for i in range(8)], y=B, n=14, mat='dark')
    # folded wire stock
    for s in (-1, 1):
        g.tube([(s * 19, 50, -50), (s * 21, 52, 0), (s * 21, 50, 120), (s * 20, 44, 200), (s * 12, 40, 214), (0, 40, 216)], 2.8, 8, 'gunmetal', smooth=3).on(None, 0.7)
        g.pin(-48, 50, 7, 8, x=s * 17, mat='dark', n=12).on('hinge')
    # curved magazine
    g.on('mag')
    st = []
    for i in range(8):
        u = i / 7; y = 40 - u * 190; zc = 110 + 46 * u * u
        st.append((y, rect(-10, zc - 19, 10, zc + 19, 3)))
    g.yloft(st, mat='blued').on('mag')
    g.yloft([(-150, rect(-12, 134, 12, 178, 3)), (-158, rect(-12, 136, 12, 180, 3))], mat='dark', bevel=0.8)
    g.mark('muzzle', 0, B, 252); g.mark('eject', 0, 84, 95); g.mark('gripL', 0, 0, 125)
    zc = lambda y: 110 + 46 * ((40 - y) / 190) ** 2
    E.at('upper')
    E.slot(-36, 60, 160, 65, 2.5, 1.4)                       # pressed stiffening rib
    E.seam([(-40, 56), (-40, 80)]); E.seam([(166, 56), (166, 80)])
    E.slot(64, 68, 124, 72, 2, 2.5, 'hole')                  # cocking slot
    E.at('upper', view='top'); E.slot(62, -7, 128, 7, 3, 2, 'fill', mat='gunmetal'); E.slot(112, -7, 128, 7, 2, 3, 'hole')
    E.at('lower')
    E.seam([(84, 54), (84, 24)]); E.seam([(136, 54), (136, 24)]); E.slot(94, 30, 126, 46, 3, 0.8)
    E.at('lower', -1); E.stamp(-18, 44, 'MP 61', 6); E.dot(30, 40, 1.8, '#b02018'); E.dot(38, 40, 1.8, '#d0d0c8')
    E.at('lower', 1); E.dot(24, 50, 1.8, '#b02018'); E.dot(26, 42, 1.8, '#d0d0c8')
    E.at('screw')
    for i, (z, y) in enumerate(((-30, 46), (60, 44), (150, 46))): E.screw(z, y, 3, 0.7 + i)
    E.at('hinge'); E.screw(-48, 50, 5, 1.1, True)
    E.at('knob'); E.hole(70, 70, 2.5, 1, 'cut')
    E.at('grip'); E.texture([(-22, 12), (8, 12), (-10, -56), (-40, -56)], 'check', 5)
    E.at('mag')
    E.seam([(zc(y) - 6, y) for y in range(14, -140, -20)], 2.6, 1.0)
    for y in (0, -30, -60, -90, -120): E.hole(zc(y) + 7, y, 2.2)
    E.soot((0, B, 254), 30, 0.8); E.soot((0, 84, 110), 30, 0.5)
    E.rub((0, B, 240), 30, 0.7); E.rub((0, -60, 125), 60, 0.35); E.rub((0, -150, 156), 30, 0.8)
    return g


def rifle():
    """Service rifle: carry handle, triangular handguard, fixed stock."""
    g = gun('rifle', 1.7); B = 78; E = g.etch
    # lower receiver
    g.side([(-70, 70), (150, 70), (150, 20, 3), (84, 16, 3), (80, 34), (24, 34), (18, 26), (-30, 28), (-44, 44, 8), (-70, 56, 6)], 26, mat='park', bevel=1.5, seg=2).on('lower')
    g.side([(82, 14), (153, 18), (153, 26), (82, 22)], 30, mat='park', bevel=1)
    g.grip(rake(32, -74, -2, -36, 48, 50, 14.5, 7, 0.8), mat='polymer', r=11).on('grip')
    g.strap([(14, 2), (50, 0), (76, 2), (84, 12), (84, 30)], 12, 3.5, mat='park')
    g.trigger(42, 35, 22)
    g.side([(-14, 50), (14, 54), (14, 59), (-14, 58)], 3, 14, mat='dark', r=2)
    g.pin(74, 40, 5, 30, mat='dark')
    g.side([(70, 44), (80, 44), (80, 66), (70, 66)], 3, 14, mat='dark')
    for z in (-40, 140): g.pin(z, 64, 3.4, 28.4, mat='dark')
    # upper receiver
    g.sect([(-14, 68, 1), (14, 68, 1), (14, 84, 8), (8, 94, 8), (-8, 94, 8), (-14, 84, 8)], -66, 156, mat='park', bevel=1.5, seg=2).on('upper')
    g.on('slide')
    g.side([(54, 74), (100, 74), (100, 84), (54, 84)], 1.4, -14.3, mat='gunmetal', r=1, bevel=0.4).on('bolt')
    g.on('body')
    g.box(-15, 71, 84, 3, 3, 70, mat='park', bevel=0.8)      # dust cover hinge
    g.side([(30, 72), (48, 72), (48, 88), (38, 86)], 6, -16, mat='park', r=2, bevel=0.8)   # brass deflector
    g.lathe([(-20, 7), (0, 8), (10, 6)], x=-17, y=80, n=10, mat='park')
    g.box(0, 96, -70, 40, 8, 12, mat='dark')
    # carry handle
    g.side([(-60, 90), (140, 90), (140, 98), (112, 132, 6), (-40, 134, 6), (-58, 112, 6)], 20, mat='park', bevel=-1)
    h = g.parts[-1].on('handle')
    c = g.side([(-14, 100), (112, 100), (98, 122), (-14, 122)], 40, r=6, bevel=-1)
    g.cut(h, c, bevel=1.5)
    g.box(0, 138, -36, 8, 10, 14, mat='dark')
    g.pin(-44, 122, 8, 28, mat='dark', n=12).on('knob')
    # stock
    g.rod(-110, -66, 15, y=B, mat='park')
    g.zloft([(-72, rect(-17, 58, 17, 96, 12)), (-110, rect(-19, 46, 19, 97, 12)), (-300, rect(-21, -30, 21, 98, 12)), (-312, rect(-21, -34, 21, 98, 12))], mat='polymer', n=4).on('stock')
    g.zloft([(-322, rect(-20, -32, 20, 96, 11)), (-320, rect(-22, -35, 22, 99, 12)), (-310, rect(-22, -35, 22, 99, 12))], mat='rubber', n=4)
    g.tube([(0, -14, -270), (0, -26, -270), (0, -22, -250), (0, -6, -250)], 2, 6, 'dark')
    # handguard
    g.lathe([(154, 22), (158, 34), (168, 34), (176, 30)], y=B, n=18, mat='park')
    def tri(k):
        return [(-30 * k, B - 24 * k, 12 * k), (30 * k, B - 24 * k, 12 * k), (0, B + 34 * k, 14 * k)]
    g.zloft([(174, tri(1.0)), (300, tri(0.9)), (440, tri(0.74))], mat='polymer', n=5).on('guard')
    for i in range(9):
        u = i / 8; z = 200 + u * 210; k = 1.0 - 0.26 * (z - 174) / 266
        g.zloft([(z, tri(k)), (z + 1.5, tri(k * 1.03)), (z + 4, tri(k * 1.03)), (z + 5.5, tri(k))], mat='polymer', n=5)
    g.lathe([(438, 22), (446, 22), (448, 14)], y=B, n=16, mat='park')
    # barrel, front sight, flash hider
    g.rod(440, 600, 9, y=B, mat='park').on('barrel')
    g.side([(452, 66), (500, 66), (500, 92), (452, 92)], 24, mat='park', bevel=1.5).on('gas')
    fs = g.side([(454, 90), (498, 90), (482, 146), (470, 146)], 14, mat='park', r=2, bevel=-1)
    g.cut(fs, g.side([(466, 100), (486, 100), (477, 128)], 30, r=3, bevel=-1), bevel=1)
    g.box(0, 150, 476, 3, 10, 3, mat='dark')
    g.box(0, 60, 490, 10, 14, 16, mat='park')
    g.barrel(596, 650, 11, 5, y=B, mat='dark', n=12).on('hider')
    # magazine
    g.on('mag')
    st = []
    for i in range(7):
        u = i / 6; y = 50 - u * 190; zc = 117 + 30 * u * u
        st.append((y, rect(-11, zc - 30, 11, zc + 30, 3)))
    g.yloft(st, mat='steel').on('mag')
    for o in (-14, 0, 14):
        g.yloft([(y, rect(-12, zc + o - 3, 12, zc + o + 3, 1)) for y, zc in ((10 - u * 140, 117 + 30 * ((40 + u * 140) / 190) ** 2) for u in (0, .25, .5, .75, 1))], mat='steel', n=1)
    g.yloft([(-140, rect(-13, 115, 13, 179, 3)), (-147, rect(-13, 116, 13, 180, 3))], mat='dark', bevel=0.8)
    g.mark('muzzle', 0, B, 652); g.mark('eject', -16, 79, 84); g.mark('gripL', 0, 50, 290)
    g.extras.update(slide=0.04)
    E.at('upper', -1); E.slot(50, 72, 118, 87, 3, 3, 'hole')
    E.at('bolt'); E.serrate(80, 4, 4.5, 76, 82, d=0.6); E.seam([(70, 75), (70, 83)])
    E.at('upper'); E.seam([(-64, 70.5), (154, 70.5)])
    E.at('upper', 1); E.slot(20, 75, 120, 81, 3, 0.7)
    E.at('lower')
    E.seam([(86, 68), (86, 28)]); E.slot(96, 34, 140, 56, 4, 0.4)
    E.hole(30, 44, 2.4, 0.6, 'raise'); E.hole(48, 46, 2.4, 0.6, 'raise')
    E.at('lower', 1); E.stamp(102, 45, 'AR16', 9); E.dot(-20, 62, 2.2, '#d0d0c8'); E.dot(-8, 65, 2.2, '#b02018')
    E.at('lower', -1); E.stamp(102, 45, '5.56', 9); E.hole(-8, 55, 6, 0.8, 'raise')
    E.at('handle'); E.seam([(-50, 96), (130, 96)]); E.screw(-34, 108, 4, 0.5)
    E.at('handle', view='top'); E.slot(-20, -3, 100, 3, 2, 1.2)
    E.at('knob'); E.screw(-44, 122, 5, 0.3)
    E.at('grip'); E.texture([(-22, 14), (8, 14), (-18, -62), (-50, -62)], 'check', 6.5)
    E.at('stock'); E.seam([(-130, 60), (-290, 84), (-290, -8), (-130, 54)], 1.4, 0.6, closed=True); E.slot(-280, 20, -250, 30, 5, 3, 'hole')
    E.at('guard')
    for i in range(8):
        z = 200 + i * 26.25 + 16; k = 1.0 - 0.26 * (z - 174) / 266
        E.hole(z, B + 12 * k, 4.2 * k + 0.5); E.hole(z, B - 6 * k, 4.2 * k + 0.5)
    E.at('gas'); E.screw(464, 74, 3.5); E.screw(488, 74, 3.5)
    E.at('hider'); E.slot(618, B - 2.5, 642, B + 2.5, 2, 3, 'hole'); E.slot(618, B + 5, 642, B + 8, 1.5, 3, 'hole'); E.slot(618, B - 8, 642, B - 5, 1.5, 3, 'hole')
    E.at('hider', view='top'); E.slot(618, -2.5, 642, 2.5, 2, 3, 'hole')
    E.at('mag'); E.seam([(100, -10), (150, -10)])
    E.soot((0, B, 655), 50, 0.8); E.soot((-14, 82, 90), 40, 0.5); E.heat(540, 650, 0.6)
    E.rub((0, 130, 40), 60, 0.7); E.rub((0, 40, 117), 50, 0.6); E.rub((0, -20, -20), 50, 0.5); E.rub((0, 60, 290), 70, 0.6); E.rub((0, -140, 147), 40, 0.8)
    return g


def shotgun():
    """Combat shotgun: vented heat shield, ribbed pump, folded top stock with hook."""
    g = gun('shotgun', 1.7); B = 84; E = g.etch
    g.side([(-56, 40), (-56, 92, 14), (-30, 104, 10), (170, 104), (170, 40), (90, 38), (20, 36), (-30, 34)], 40, mat='park', bevel=3, seg=2).on('recv')
    g.grip(rake(42, -76, -4, -38, 54, 54, 16, 7, 1.2), mat='polymer', r=12).on('grip')
    g.strap([(18, 0), (50, -3), (78, 0), (89, 14), (92, 40)], 14, 4.5, mat='park')
    g.trigger(44, 38, 26, w=7)
    g.on('slide')
    g.side([(64, 73), (120, 73), (120, 89), (64, 89)], 1.6, -20.3, mat='gunmetal', r=2, bevel=0.5).on('bolt')
    g.on('body')
    for z, y in ((0, 50), (100, 50), (150, 56)): g.pin(z, y, 4, 42.4, mat='dark').on('screw')
    g.pin(30, 46, 5, 46, mat='gunmetal')
    # barrel and magazine tube
    g.barrel(160, 660, 12.5, 9.3, y=B, mat='blued', n=18, depth=20).on('barrel')
    g.rod(160, 600, 13, y=B - 30, mat='blued', n=16)
    g.lathe([(598, 13), (600, 15), (622, 15), (626, 11)], y=B - 30, n=12, mat='dark')
    g.sect([(-15, B - 44, 12), (15, B - 44, 12), (15, B + 14, 12), (-15, B + 14, 12)], 570, 590, mat='park', bevel=1.5).on('clamp')
    g.side([(630, B + 11), (652, B + 11), (648, B + 24), (640, B + 24)], 4, mat='dark')
    # heat shield
    g.sect([(-19, B - 6, 1), (19, B - 6, 1), (19, B + 8, 10), (8, B + 18, 10), (-8, B + 18, 10), (-19, B + 8, 10)], 170, 520, mat='park', bevel=1.2).on('shield')
    # pump
    g.on('pump', (0, B - 30, 320))
    st = []
    def pr(k): return rect(-24 * k, B - 30 - 26 * k, 24 * k, B - 30 + 18 * k, 12 * k)
    st.append((240, pr(0.85))); st.append((246, pr(1.0)))
    for i in range(10):
        z = 256 + i * 15
        st += [(z, pr(1.0)), (z + 3, pr(0.93)), (z + 8, pr(0.93)), (z + 11, pr(1.0))]
    st += [(410, pr(1.0)), (416, pr(0.85))]
    g.zloft(st, mat='polymer', n=3)
    g.both([(170, B - 30), (250, B - 30), (250, B - 22), (170, B - 22)], 2, 14, mat='gunmetal', bevel=0.5)   # action bars
    g.on('body')
    # folded stock over the top
    for s in (-1, 1):
        g.pin(-40, 84, 11, 8, x=s * 23, mat='dark', n=14).on('hinge')
        g.side([(-48, 80), (-36, 76), (-10, 112), (250, 112), (250, 122), (-16, 124, 8)], 5, s * 24, mat='blued', r=3, bevel=1).on('arm')
    g.box(0, 117, 250, 54, 12, 10, mat='blued', bevel=1.5)
    g.box(0, 117, 120, 50, 6, 8, mat='blued')
    g.zloft([(252, rect(-22, 111, 22, 124, 5)), (284, rect(-20, 112, 20, 136, 7)), (296, rect(-18, 114, 18, 138, 7))], mat='rubber')
    g.tube([(0, 130, 290), (0, 146, 296), (0, 154, 288), (0, 150, 276)], 5, 8, 'blued')
    # shell carrier on the left
    g.box(22, 68, 70, 4, 40, 110, mat='polymer')
    for i in range(4):
        z = 32 + i * 25
        g.lathe([(39, 11.3), (41, 11.3), (41.5, 10.5), (52, 10.5)], n=12, mat='brass', axis='y', at=(32, z))
        g.lathe([(52, 10), (94, 10), (96, 8)], n=12, mat='red', axis='y', at=(32, z))
    g.box(33, 70, 70, 22, 16, 104, mat='rubber', bevel=3, seg=2)
    g.mark('muzzle', 0, B, 662); g.mark('eject', -22, 81, 100); g.mark('gripL', 0, 46, 320)
    g.extras.update(slide=0.05, pump=0.08)
    E.at('recv'); E.seam([(-20, 58), (10, 62), (160, 62)]); E.seam([(-20, 58), (-20, 38)]); E.seam([(150, 62), (150, 102)])
    E.at('recv', -1); E.slot(60, 70, 140, 92, 4, 3, 'hole'); E.stamp(-16, 80, '12 GA', 10); E.dot(40, 50, 2.5, '#b02018')
    E.at('bolt'); E.slot(72, 78, 108, 84, 3, 0.8)
    E.at('screw')
    for i, (z, y) in enumerate(((0, 50), (100, 50), (150, 56))): E.screw(z, y, 3.8, i * 1.3)
    E.at('hinge'); E.screw(-40, 84, 7, 0.4, True)
    E.at('arm'); E.slot(10, 115, 100, 119.5, 2, 3, 'hole'); E.slot(140, 115, 230, 119.5, 2, 3, 'hole')
    E.at('grip'); E.texture([(-26, 20), (8, 20), (-18, -64), (-54, -64)], 'ribs', 8)
    E.at('shield'); E.rows(198, B + 1, 15, 2, 21, 11, 4.4, stagger=10)
    E.seam([(180, B - 6), (180, B + 18)]); E.seam([(512, B - 6), (512, B + 18)])
    E.at('shield', view='top'); E.rows(200, -5, 17, 2, 18, 10, 3.8, stagger=9)
    E.at('clamp'); E.screw(580, B - 15, 5, 0.8, True)
    E.soot((0, B, 665), 50, 0.8); E.soot((-20, 82, 110), 45, 0.5); E.heat(560, 660, 0.7)
    E.rub((0, 50, 320), 90, 0.6); E.rub((0, -20, -20), 55, 0.5); E.rub((0, 120, 120), 120, 0.4); E.rub((0, 40, 60), 60, 0.5)
    return g


def minigun():
    """Hand-carried rotary cannon. Rear grip at the origin, carry handle above and ahead."""
    g = gun('minigun', 2.2, 1.0); B = 10; E = g.etch
    # rear chainsaw-style grip
    g.grip([(-55, -18, 18, 15), (-50, -22, 22, 17), (50, -22, 22, 17), (55, -18, 18, 15)], mat='rubber', r=12).on('grip')
    g.tube([(0, 50, 0), (0, 66, 8), (0, 70, 50), (0, 50, 110)], 11, 10, 'park')
    g.tube([(0, -50, 0), (0, -64, 10), (0, -64, 50), (0, -36, 110)], 11, 10, 'park')
    g.box(0, 22, 28, 12, 26, 14, mat='dark', bevel=3)
    g.box(0, 60, 30, 10, 8, 16, mat='red', bevel=2)
    # housing
    g.lathe([(95, 30), (100, 62), (112, 72), (130, 72), (134, 76), (300, 76), (306, 70), (330, 70), (336, 58)], y=B, n=28, mat='park').on('housing')
    for z in (160, 280): g.lathe([(z, 76), (z + 2, 79), (z + 10, 79), (z + 12, 76)], y=B, n=28, mat='dark')
    for i in range(8):
        a = i * math.pi / 4 + 0.4
        g.rod(330, 340, 5, x=math.cos(a) * 64, y=B + math.sin(a) * 64, n=6, mat='gunmetal')
    # drive motor on the right
    g.lathe([(120, 20), (126, 32), (280, 32), (290, 24), (300, 24)], x=-92, y=B + 20, n=18, mat='gunmetal').on('motor')
    for i in range(6): g.lathe([(150 + i * 20, 32), (152 + i * 20, 35), (158 + i * 20, 35), (160 + i * 20, 32)], x=-92, y=B + 20, n=18, mat='dark')
    g.box(-70, B + 20, 200, 40, 40, 120, mat='park', bevel=3)
    g.tube([(-92, B + 20, 122), (-90, B + 10, 90), (-50, B - 40, 90), (-20, B - 50, 120)], 6, 8, 'rubber')
    # feeder, belt and ammunition box on the left
    g.box(84, B - 10, 230, 50, 70, 100, mat='gunmetal', bevel=5, seg=2)
    g.box(112, B - 10, 230, 8, 56, 84, mat='dark', bevel=2).on('feeder')
    for i in range(9):
        u = i / 8; a = u * 1.5708
        x = 116 + 40 * math.sin(a); y = B - 14 - 46 * (1 - math.cos(a)) - 30 * u * u
        g.lathe([(196, 6.5), (240, 6.5), (248, 4.5), (254, 4.5)], x=x, y=y, n=8, mat='brass').on(None, 0.7)
        g.lathe([(254, 4.2), (264, 3.6), (274, 1)], x=x, y=y, n=8, mat='copper').on(None, 0.7)
        g.box(x, y, 218, 15, 15, 16, mat='dark', bevel=2).on(None, 0.7)
    g.box(130, B - 138, 232, 96, 96, 160, mat='olive', bevel=8, seg=2).on('can')
    g.box(130, B - 92, 232, 102, 16, 166, mat='olive', bevel=4)
    g.box(156, B - 84, 232, 30, 14, 90, mat='dark', bevel=3)
    for z in (166, 298): g.box(179, B - 142, z, 5, 60, 12, mat='olive', bevel=2)
    g.box(130, B - 110, 315, 40, 24, 6, mat='dark', bevel=2)
    g.side([(190, B - 60), (274, B - 60), (274, B - 150), (190, B - 150)], 14, 70, mat='park', bevel=2)
    g.xform(g.parts[-1], rot_z=35, about=(70, B - 105, 230))
    # carry handle
    g.tube([(0, B + 70, 150), (14, B + 125, 172), (44, B + 148, 215), (50, B + 150, 250), (50, B + 150, 330), (40, B + 140, 370), (0, B + 60, 400)], 10, 10, 'park')
    g.lathe([(250 + i * 5, 16 if i % 4 in (1, 2) else 14.5) for i in range(18)], x=50, y=B + 150, n=14, mat='rubber')
    g.lathe([(385, 58), (388, 64), (412, 64), (415, 58)], y=B, n=24, mat='park').on('collar')
    for s in (-1, 1): g.rod(330, 400, 7, x=s * 60, y=B - 20, mat='dark', n=8)
    # rotating cluster
    g.on('spin', (0, B, 340))
    g.lathe([(336, 50), (370, 50), (376, 40)], y=B, n=24, mat='gunmetal').on('rotor')
    g.rod(370, 760, 14, y=B, mat='dark').on(None, 0.5)
    for i in range(6):
        a = i * math.pi / 3
        g.barrel(370, 800, 10, 5, x=math.cos(a) * 32, y=B + math.sin(a) * 32, n=12, mat='blued', depth=16).on('barrel', 0.8)
    for z, w in ((470, 16), (600, 14), (730, 22)):
        g.lathe([(z, 44), (z + 3, 47), (z + w - 3, 47), (z + w, 44)], y=B, n=24, mat='gunmetal').on('clamp')
    g.mark('muzzle', 0, B, 802); g.mark('eject', -40, B - 70, 230); g.mark('gripL', 50, B + 150, 292)
    E.at('housing')
    E.seam([(186, B - 40), (266, B - 40), (266, B + 40), (186, B + 40)], closed=True)
    for z in (196, 256):
        for y in (B - 30, B + 30): E.screw(z, y, 5, 0.3, True)
    E.serrate(206, 5, 9, B - 18, B + 18, d=1.2)
    E.seam([(318, B - 80), (318, B + 80)]); E.seam([(146, B - 80), (146, B + 80)])
    E.at('housing', view='top'); E.seam([(186, -30), (266, -30), (266, 30), (186, 30)], closed=True); E.stamp(196, 0, 'G134', 18, '#c8b060')
    E.at('motor'); E.seam([(136, B - 20), (136, B + 60)]); E.seam([(270, B - 20), (270, B + 60)])
    E.at('feeder')
    for z in (198, 262):
        for y in (B - 28, B + 8): E.screw(z, y, 5, 0.5, True)
    E.at('can', 1); E.stamp(190, B - 132, '7.62', 22, '#c8a848'); E.paint(190, B - 166, 272, B - 156, '#c8a848')
    E.at('can', -1); E.slot(180, B - 170, 284, B - 112, 8, 0.8)
    E.at('grip'); E.texture([(-14, 40), (14, 40), (14, -40), (-14, -40)], 'ribs', 12)
    E.at('collar'); E.screw(400, B + 20, 6, 0, True); E.screw(400, B - 20, 6, 0, True)
    E.at('rotor'); E.serrate(342, 3, 9, B - 30, B + 30, d=1)
    E.at('clamp')
    for z in (478, 607, 741): E.screw(z, B, 5, 0, True)
    E.heat(640, 800, 0.9); E.soot((0, B, 810), 70, 0.8); E.soot((-40, B - 70, 230), 60, 0.5)
    E.rub((0, B + 80, 220), 90, 0.6); E.rub((130, B - 180, 232), 90, 0.7); E.rub((0, 0, 0), 70, 0.5)
    return g


def lightning_rifle():
    """Improvised arc projector: long industrial housing, exposed capacitor bank, copper coils, forked emitter."""
    g = gun('lightning_rifle', 2.0, 1.0); B = 84; E = g.etch
    # long slab housing running from the stock to the emitter
    g.side([(-290, 10, 8), (-290, 122, 10), (-270, 132), (380, 132), (430, 118, 8), (440, 60, 8), (400, 44), (200, 40), (90, 34), (20, 32), (-60, 34), (-130, 52, 14)], 50, mat='alloy', bevel=4, seg=2).on('hull')
    # recessed dark side channel and panels
    g.both([(-250, 70), (360, 70), (390, 86), (360, 104), (-250, 104)], 3, 25.5, mat='dark', r=8, bevel=1, tag='chan')
    for z in (-230, -120, 0, 120, 270, 340): g.pin(z, 118, 4.5, 54, mat='gunmetal', n=6)
    for i in range(8): g.both([(-236 + i * 16, 76), (-228 + i * 16, 76), (-224 + i * 16, 98), (-232 + i * 16, 98)], 2.4, 27, mat='alloy', r=2, bevel=0.6)
    g.both([(20, 74), (150, 74), (160, 87), (150, 100), (20, 100)], 4, 27.5, mat='worn', r=4, bevel=1, tag='plate')
    g.zloft([(-308, rect(-24, 8, 24, 126, 12)), (-304, rect(-27, 4, 27, 130, 12)), (-286, rect(-27, 8, 27, 126, 12))], mat='rubber', n=4)
    g.grip(rake(38, -76, -4, -34, 52, 52, 15.5, 7, 1.2), mat='rubber', r=12)
    for i in range(4):  # tape wraps
        u = 0.35 + i * 0.14; y = 38 - 114 * u; zc = -4 - 30 * u
        g.yloft([(y, rect(-17.6, zc - 27.5, 17.6, zc + 27.5, 12)), (y - 10, rect(-17.6, zc - 30, 17.6, zc + 25, 12))], mat='tape', n=2)
    g.strap([(16, 2), (50, -3), (78, 0), (90, 14), (94, 38)], 14, 5, mat='worn')
    g.trigger(44, 34, 24, mat='dark', w=8)
    # capacitor bank along the top
    g.box(0, 136, 60, 40, 12, 300, mat='park', bevel=2)
    for s in (-1, 1):
        x = s * 17
        g.lathe([(-80, 8), (-74, 16), (-56, 16)], x=x, y=156, n=14, mat='gunmetal')
        g.lathe([(170, 16), (196, 16), (204, 9)], x=x, y=156, n=14, mat='gunmetal')
        for z in (10, 90): g.lathe([(z, 17), (z + 2, 19), (z + 10, 19), (z + 12, 17)], x=x, y=156, n=14, mat='brass')
        for k in range(3):
            a = k * 2 * math.pi / 3 + 1.57
            g.rod(-56, 170, 2.5, x=x + math.cos(a) * 15, y=156 + math.sin(a) * 15, n=6, mat='dark').on(None, 0.5)
    g.on('glow')
    for s in (-1, 1): g.rod(-58, 172, 10, x=s * 17, y=156, n=12, mat='glow')
    g.both([(190, 82), (340, 82), (352, 87), (340, 92), (190, 92)], 2, 27.2, mat='glow', r=3, bevel=0)
    g.on('body')
    for z in (220, 260, 300): g.both([(z, 76), (z + 8, 76), (z + 8, 98), (z, 98)], 3, 28, mat='dark', r=1, bevel=0.8)
    for s in (-1, 1):
        g.tube([(s * 17, 156, 200), (s * 24, 158, 240), (s * 38, 136, 320), (s * 40, 110, 400), (s * 26, 96, 452)], 5.5, 8, 'cable' if s > 0 else 'rubber', smooth=4).on(None, 0.7)
    g.tube([(-26, 60, -200), (-38, 52, -100), (-40, 50, 60), (-36, 56, 200), (-30, 59, 240), (-18, 60, 262)], 6, 8, 'rubber', smooth=4).on(None, 0.7)
    for z, y in ((-100, 52), (60, 50), (200, 56)): g.box(-34, y, z, 20, 16, 8, mat='brass', bevel=1)
    # gauge
    g.lathe([(24, 18), (36, 18), (38, 15)], n=16, mat='brass', axis='x', at=(87, -50))
    g.lathe([(37, 13), (38.5, 13)], n=16, mat='ceramic', axis='x', at=(87, -50)).on('dial')
    g.side([(-52, 87), (-48, 87), (-42, 96), (-44, 98)], 1.2, 39, mat='red', r=0, bevel=-1)
    # foregrip
    g.box(0, 40, 300, 32, 14, 64, mat='worn', bevel=2)
    g.grip(rake(38, -56, 300, 308, 36, 32, 15, 6, 1), mat='rubber', r=12).on('fore')
    # emitter core and coils
    g.rod(430, 660, 14, y=B, mat='dark').on(None, 0.4)
    g.lathe([(430, 30), (444, 38), (454, 38)], y=B, n=20, mat='gunmetal')
    g.on('glow')
    g.rod(454, 640, 18, y=B, mat='glow', n=16)
    g.on('body')
    for z, r in ((452, 46), (536, 42), (612, 38)):
        g.lathe([(z, 22), (z + 3, r), (z + 9, r), (z + 11, r - 8), (z + 14, r - 8), (z + 16, r - 3), (z + 20, r - 3), (z + 22, 22)], y=B, n=20, mat='ceramic')
    g.coil(478, 532, 29, 4.5, 5, y=B).on(None, 0.6)
    g.coil(562, 608, 27, 4.5, 4.5, y=B).on(None, 0.6)
    for i in range(3):
        a = i * 2 * math.pi / 3 - math.pi / 2; c, s = math.cos(a), math.sin(a)
        g.tube([(c * 32, B + s * 32, 440), (c * 54, B + s * 54, 474), (c * 50, B + s * 50, 612), (c * 46, B + s * 46, 670), (c * 30, B + s * 30, 718), (c * 18, B + s * 18, 732)], lambda u: 7 - 4.5 * u, 8, 'gunmetal', smooth=4).on(None, 0.8)
    g.on('glow')
    g.lathe([(656 + 18 * (1 - math.cos(k * math.pi / 8)), max(0.5, 18 * math.sin(k * math.pi / 8))) for k in range(9)], y=B, n=14, mat='glow')
    g.on('mag')
    g.side([(112, 46), (190, 50), (200, -60, 8), (126, -68, 8)], 40, mat='park', bevel=4, seg=2).on('cell')
    for i in range(4): g.both([(132 + i, -48 + i * 18), (184 + i, -44 + i * 18), (183 + i, -38 + i * 18), (131 + i, -42 + i * 18)], 2.4, 20.3, mat='brass', r=2, bevel=0.6)
    g.mark('muzzle', 0, B, 732); g.mark('eject', 0, 170, 60); g.mark('gripL', 0, -6, 303)
    E.at('hull')
    for z in (-128, -60, 60, 180, 290, 400): E.seam([(z, 0), (z, 140)])
    E.slot(-272, 30, -190, 60, 6, 1.0)
    for z in (-264, -198): E.screw(z, 45, 4.5, z, True)
    for i in range(5): E.shape([(-214 + i * 16, 109), (-206 + i * 16, 109), (-198 + i * 16, 125), (-206 + i * 16, 125)], 0.1, 'paint', col='#c89a28')
    for i in range(4): E.shape([(196 + i * 16, 109), (204 + i * 16, 109), (212 + i * 16, 125), (204 + i * 16, 125)], 0.1, 'paint', col='#c89a28')
    E.at('hull', view='top'); E.seam([(-260, -14), (-110, -14), (-110, 14), (-260, 14)], closed=True); E.serrate(-240, 10, 11, -8, 8, d=1.2)
    E.at('plate'); E.screw(30, 87, 5, 0.2, True); E.screw(142, 87, 5, 0.9, True); E.serrate(50, 8, 10, 80, 94, d=1.0)
    E.at('chan'); E.rows(-100, 80, 1, 2, 10, 14, 4); E.rows(172, 80, 1, 2, 10, 14, 4)
    E.at('dial', 1)
    for i in range(7):
        a = math.radians(-40 + i * 43); E.seam([(-50 + math.cos(a) * 8, 87 + math.sin(a) * 8), (-50 + math.cos(a) * 11, 87 + math.sin(a) * 11)], 0.8, 0.3)
    E.at('fore'); E.texture([(292, 26), (314, 26), (320, -46), (298, -46)], 'ribs', 10)
    E.at('cell'); E.seam([(120, 30), (190, 34)]); E.screw(156, 22, 5, 0, True)
    E.soot((0, B, 700), 90, 0.6); E.heat(600, 730, 0.8)
    E.rub((0, 60, -250), 80, 0.6); E.rub((0, -20, 160), 70, 0.7); E.rub((0, 130, 300), 80, 0.5)
    return g


ALL = [pistol, deagle, smg, rifle, shotgun, minigun, lightning_rifle]
