R, HERO = {}, set()


def who(f=None, hero=False):
    def reg(f):
        R[f.__name__] = f
        if hero: HERO.add(f.__name__)
        return f
    return reg(f) if f else reg


lead = who(hero=True)
