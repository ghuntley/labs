from . import geo
class Room:
    def __init__(s, fp, h, openings): s.footprint, s.height, s.openings, s.walls = fp, h, list(openings), []
    def layout(s): return dict(footprint=s.footprint, height=s.height, openings=s.openings)
def room(s, footprint, height=3.0, style='modern', openings=(), **k):
    x0, z0, x1, z1 = footprint; s.floor('plaster', x0, z0, x1, z1); return Room(footprint, height, openings)
