"""Gingy, the gingerbread man."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from cookie import *


def build(looks):
    H = 1.6
    c = Cookie(H=H, hip=0.52, sh=0.93, shx=0.20, arm=0.31, hand=0.05, hipx=0.135, stance=0.155, ank=0.10, T=0.10, w=0.24, nk=0.105, neck=1.075,
               hc=1.345, hr=0.265, hsq=0.96, ar=0.098, lr=0.115, flat=0.8, gr=0.06)
    b = c.b; m = c.mesh(6000)
    lk = Look('gingy:cookie', c.sk, H, scale=0.32 / H)
    m.a['duv'] = np.stack([m.v[:, 0] + m.v[:, 2] * 0.7, m.v[:, 1] + m.v[:, 2] * 0.5], 1)
    lk.add(m, c.dough(), name='body')
    c.decorate(lk); c.face(lk)
    lk.meta.update(body=measure(b, faceSize=0.62, armDown=58), sss='#ff8040',
                   face=dict(rest=rest(smile=0.35), gain=gain(jawOpen=1.1, smile=1.2, frown=1.2, browDn=1.2, browIn=1.2)))
    emit(b, lk, None, 'gingy', 1024, ssize=512, ao=dict(r=0.15))


if __name__ == '__main__':
    main({'cookie': build})
