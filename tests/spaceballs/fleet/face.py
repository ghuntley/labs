"""Sculpted heads for statues. Unit head: chin at y=-1, crown at y=1, facing +z, eyes near y=0."""
from sdf import *


def head(jaw=1., chin=1., nose=1., brow=1., cheek=1., lips=1., smile=0., wide=1., neck=True, ears=False, old=0., eye=1., lid=.0):
    w = wide
    f = ell((0, .28, -.1), (.64 * w, .72, .8))
    f = f.u(ell((0, -.12, .2), (.55 * w, .7, .58)), .3)
    # lower face tapering to the chin
    f = f.u(ell((0, -.48, .24), (.4 * w * jaw, .44, .48)), .25)
    f = f.u(cap((.42 * w * jaw, -.38, -.02), (.12, -.85, .54), .09, .11).sym(), .25)
    f = f.u(ell((0, -.85, .6), (.17 * chin, .14, .15)), .14)
    f = f.u(ell((0, -.52, .56), (.27, .2, .22)), .14)                       # muzzle
    f = f.u(ell((.33 * w, -.17, .48), (.19, .13, .18 * cheek)).sym(), .2)   # cheekbones
    # brow ridge
    f = f.u(cap((.04, .18, .72), (.4 * w, .2, .58), .06 * brow, .05 * brow).sym(), .14)
    # sockets
    f = f.cut(ell((.27 * w, .04, .76), (.15 * eye, .1 * eye, .13)).sym(), .1)
    # eye: an almond between lids
    ball = sphere((.26 * w, .03, .56), .13 * eye)
    almond = ell((.26 * w, .03, .62), (.15 * eye, .065 * eye * (1 - lid), .2))
    f = f.u((ball & almond).sym(), .015)
    f = f.u(chain([(.13 * w, .03, .66), (.26 * w, .1 - lid * .04, .69), (.39 * w, .04, .6)], [.025, .035, .02], .02).sym(), .03)
    f = f.u(chain([(.14 * w, .01, .66), (.26 * w, -.04, .67), (.38 * w, .02, .6)], [.02, .025, .02], .02).sym(), .03)
    # nose
    n = nose
    nz_ = chain([(0, .16, .71), (0, -.1, .8 + .04 * n), (0, -.27, .84 + .08 * n)], [.07, .065 * n, .075 * n], .04)
    nz_ = nz_.u(ell((.085 * n, -.3, .79), (.065 * n, .055, .08)).sym(), .05)
    f = f.u(nz_, .08)
    f = f.cut(sphere((.05 * n, -.365, .85), .028 * n).sym(), .02)
    # mouth
    my = -.55; s = smile * .07
    f = f.u(chain([(0, my + .03, .79), (.08, my + .04, .785), (.2, my + s, .7)], [.04 * lips, .045 * lips, .015], .02).sym(), .04)
    f = f.u(chain([(0, my - .05, .785), (.08, my - .05, .775), (.17, my - .015 + s, .7)], [.048 * lips, .045 * lips, .015], .02).sym(), .04)
    f = f.cut(chain([(0, my - .01, .83), (.1, my - .01, .815), (.21, my + s, .73)], [.014, .014, .016]).sym(), .02)
    f = f.cut(ell((0, -.7, .78), (.13, .035, .05)), .06)
    if old:
        f = f.cut(cap((.15, -.3, .8), (.26, -.62, .7), .018 * old).sym(), .05)
        f = f.u(ell((.26 * w, -.09, .67), (.11, .035 * old, .05)).sym(), .04)
    if neck: f = f.u(cap((0, -.45, -.12), (0, -1.8, -.18), .34 * w, .38 * w), .18)
    if ears: f = f.u(ell((.62 * w, -.08, -.08), (.07, .24, .14)).sym(), .05)
    return f
