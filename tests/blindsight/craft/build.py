"""Builds the craft models.  python build.py [theseus ...]"""
import env, sys, importlib

LIBS = {'theseus': ('theseus', [('theseus', dict(size=1024, aor=7, edge=0.25))])}


def build(name):
    from export import Library
    mod, items = LIBS[name]; M = importlib.import_module(mod); L = Library(name)
    for n, o in items: L.add(n, getattr(M, n)(), **o)
    L.save()


if __name__ == '__main__':
    for n in sys.argv[1:] or LIBS: build(n)
