# A custard cream pie, oversized so that it reads in flight.
from _common import *
def make():
    p = Prop('pie', 512, scale=0.5, lods=(0.45, 0.15), ao=0.08, cav=0.015, cvx=0.01); p.cls('body', sss=[0xffc080, 0.4, 0.2])
    pie(p, 0.24, 64); return p
