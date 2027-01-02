# A custard cream pie, oversized so that it reads in flight.
from _common import *
def make():
    p = Prop('pie', 512, scale=0.5, lods=(0.5, 0.2)); p.cls('body', sss=[0xffc080, 0.5, 0.2, 0.1])
    pie(p, 0.24, 72); return p
