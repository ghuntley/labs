"""Who appears in each crowd pack.
look: set (motion and body), body, heads, wear (alternatives; a list is worn together), props,
      pal (palette, 'own' keeps the source colours), folk, dye, w (share), s (scale), k (kinds), walk/stand (share when moving or not)."""
SKIN = dict(man='men', woman='women', stout='stout', small='elves', dwarf='dwarves')
P = lambda pk, names: [f'{pk}/{n}' for n in names.split()]
N = None
MEN = P('men', 'plain square long round sharp broad')
WOMEN = P('women', 'plain round long heart full')
ANGRY = dict(browDnL=0.8, browDnR=0.8, frownL=0.6, frownR=0.6)
STERN = dict(browDnL=0.4, browDnR=0.4)
TINT = dict(tint=True)

PACKS = dict(
    town=dict(size=2048, opts={'kids/hansel': TINT, 'kids/gretel': TINT, 'ladies/dress3': TINT, 'stout2/finery': TINT}, looks=[
        dict(set='man', body='town/commoner', heads=MEN[:4], wear=P('men', 'crop shag bowl part curls') + ['heralds/straw'], props=[N, N, N, N, 'pennant', 'tankard', 'scroll'], pal='common', w=3),
        dict(set='man', body='town/commoner', heads=['men/old'], wear=[N, 'men/crop'], props=[N, 'cane'], pal='common', folk='old', w=0.6, s=0.97),
        dict(set='man', body='town/commoner', heads=MEN[3:], wear=P('men', 'crop bowl'), props=['crate', 'sack', 'bread'], pal='common', w=0.5, stand=0.3, walk=2.5),
        dict(set='man', body='town/noble', heads=MEN[1:], wear=P('men', 'slick bob curls') + ['town/beret', 'town/beret'], props=[N, N, N, N, N, 'pennant', 'pennant', 'cane', 'banner'], pal='noble', w=2.4),
        dict(set='man', body='town/gala', heads=MEN[:4], wear=['town/beret', 'men/slick', 'men/part'], props=[N, N, N, N, 'pennant', 'banner'], pal='jewel', w=1.2),
        dict(set='stout', body='stout2/finery', heads=['stout2/thug1', 'stout/baker'], wear=['stout2/crop', N], props=[N, N, 'cane', 'goblet'], pal='noble', w=0.7, s=0.95),
        dict(set='woman', body='gowns/commoner', heads=WOMEN[:3], wear=['women/plait', 'gowns/coif', 'women/lowbun', 'women/pony'], props=[N, N, N, 'basket', 'bouquet', 'kerchief'], pal='common', w=2.6),
        dict(set='woman', body='gowns/commoner2', heads=WOMEN[2:], wear=P('women', 'pony bob waves bun'), props=[N, N, N, 'kerchief', 'pennant', 'basket'], pal='common', w=2.2),
        dict(set='woman', body='gowns/commoner', heads=['women/old'], wear=['gowns/coif', 'women/lowbun'], props=[N, 'basket'], pal='common', folk='old', w=0.6, s=0.96),
        dict(set='woman', body='ladies/dress3', heads=WOMEN[1:4], wear=['ladies/loose', 'women/plait'], props=[N, N, 'bouquet', 'kerchief'], pal='common', w=1.2),
        dict(set='woman', body='gowns/noble', heads=WOMEN[:4], wear=P('women', 'bun waves updo bob'), props=[N, N, N, N, N, N, 'parasol', 'fan', 'bouquet'], pal='noble', w=2.2),
        dict(set='kid', body='kids/hansel', heads=['kids/boy'], wear=['kids/hat'], props=[N, 'pennant', 'pennant'], pal='common', w=0.6),
        dict(set='kid', body='kids/gretel', heads=['kids/girl'], wear=['kids/braids'], props=[N, 'pennant', 'bouquet'], pal='common', w=0.6),
    ]),
    gala=dict(size=2048, opts={'stout2/finery': TINT, 'gents/finery': TINT}, looks=[
        dict(set='man', body='town/gala', heads=MEN, wear=['town/beret', 'men/slick', 'men/bob', 'men/part', 'men/curls'], props=[N, N, N, N, 'goblet', 'cane'], pal='jewel', w=4),
        dict(set='man', body='gents/finery', heads=MEN[1:5], wear=['men/bob', 'men/slick', 'town/beret'], props=[N, N, N, 'goblet'], pal='jewel', w=2),
        dict(set='man', body='town/noble', heads=MEN[2:], wear=['town/beret', 'men/curls', 'men/slick'], props=[N, N, N, 'cane', 'scroll'], pal='jewel', w=1.5),
        dict(set='man', body='town/gala', heads=['men/old'], wear=[N, 'town/beret'], props=[N, 'cane'], pal='jewel', folk='old', w=0.7),
        dict(set='stout', body='stout2/finery', heads=['stout2/thug1', 'stout2/lord'], wear=['stout2/crop', 'stout2/quiff'], props=[N, N, 'goblet', 'cane'], pal='jewel', w=1.2, s=0.97),
        dict(set='woman', body='gowns/gala', heads=WOMEN, wear=['women/updo', ['women/bun', 'gowns/circlet'], ['women/waves', 'gowns/circlet'], 'women/lowbun'], props=[N, N, N, 'fan', 'goblet'], pal='jewel', w=4),
        dict(set='woman', body='gowns/gala2', heads=WOMEN, wear=['women/waves', 'women/updo', ['women/lowbun', 'gowns/circlet'], 'women/bun'], props=[N, N, N, 'fan', 'bouquet'], pal='jewel', w=4),
        dict(set='woman', body='gowns/noble', heads=WOMEN[:3], wear=['women/bun', 'women/bob', 'ladies/updo'], props=[N, N, 'fan', 'goblet'], pal='pastel', w=1.5),
        dict(set='woman', body='gowns/gala', heads=['women/old'], wear=['women/updo'], props=[N, 'fan'], pal='jewel', folk='old', w=0.6),
    ]),
    works=dict(size=1024, q=0.8, looks=[
        dict(k=['elves'], set='small', body='elves/hazmat', bare=True, wear=['elves/hood'], props=[N, N, N, 'flask'], pal='own', w=5, walk=0.6),
        dict(k=['elves'], set='small', body='elves/hazmat', bare=True, wear=['elves/hood'], props=['bottles', 'crate'], pal='own', w=2, stand=0.15, walk=2),
        dict(k=['workers'], set='small', body='elves/worker', heads=P('elves', 'elf1 elf2 elf3'), wear=['elves/cap'], props=[N, N, N, 'flask'], pal='works', w=5, walk=0.6),
        dict(k=['workers'], set='small', body='elves/worker', heads=P('elves', 'elf1 elf2 elf3'), wear=['elves/cap'], props=['bottles', 'crate'], pal='works', w=2, stand=0.15, walk=2),
    ]),
    rough=dict(size=2048, q=0.85, looks=[
        dict(k=['mob'], set='man', body='heralds/mob', heads=P('heralds', 'lout yokel') + ['men/square', 'men/broad'], face=ANGRY, wear=P('men', 'shag bowl crop') + ['heralds/cowl'], props=['pitchfork', 'pitchfork', 'torch', N], pal='earth', w=4),
        dict(k=['mob'], set='man', body='heralds/mob2', heads=P('heralds', 'lout yokel') + ['men/square', 'men/broad'], face=ANGRY, wear=['heralds/straw', 'men/shag', 'heralds/cowl'], props=['pitchfork', 'torch', 'torch', N], pal='earth', w=4),
        dict(k=['guards'], set='man', body='guards/plate', bare=True, wear=['guards/closed'], props=['spear'], pal='own', w=3, s=1.06),
        dict(k=['guards'], set='man', body='guards/plate', bare=True, heads=['guards/g1', 'guards/g3'], face=STERN, wear=['guards/helm'], props=['spear', 'spear', N], pal='own', w=2, s=1.06),
        dict(k=['tavern'], set='man', body='rogues/pirate', heads=P('rogues', 'salt salt2'), wear=P('rogues', 'bandana tricorn2'), props=['tankard', 'tankard', N], pal='rogue', w=4),
        dict(k=['tavern'], set='man', body='heralds/mob', heads=['heralds/lout', 'men/square'], wear=['men/shag', 'heralds/cowl'], props=['tankard', N], pal='earth', w=2),
        dict(k=['tavern'], set='woman', body='ladies2/robe', heads=['ladies2/witch'], wear=['ladies2/hat'], props=[N, 'goblet'], pal='witch', folk='witch', w=2),
        dict(k=['tavern'], set='dwarf', body='dwarves/miner', heads=P('dwarves', 'smith1 smith2'), wear=['dwarves/lamp'], props=['tankard', N], pal='earth', folk='dwarves', w=1.5),
    ]),
)
