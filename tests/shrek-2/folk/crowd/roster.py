"""Who appears in each crowd pack.
look: set (motion and body), body, heads, wear (alternatives; a list is worn together), props,
      pal (palette, 'own' keeps the source colours), folk, dye, w (share), s (scale), k (kinds), walk/stand (share when moving or not), front (prefers the front row)."""
SKIN = dict(man='men', woman='women', stout='stout', small='elves', dwarf='dwarves')
P = lambda pk, names: [f'{pk}/{n}' for n in names.split()]
N = None
MEN = P('men', 'plain square long round sharp broad')
WOMEN = P('women', 'plain round long heart full')
ANGRY = dict(browDnL=0.8, browDnR=0.8, frownL=0.6, frownR=0.6)
STERN = dict(browDnL=0.4, browDnR=0.4)

X = lambda names: P('xmen', names)
Y = lambda names: P('xwomen', names)
Z = lambda names: P('xstout', names)
FEW = lambda *p: [N] * (len(p) * 2 + 1) + list(p)
# small heads get as many texels as large ones
KIDS = {'kids/boy': dict(dens=2.8), 'kids/girl': dict(dens=2.8)}

PACKS = dict(
    town=dict(size=2048, q=0.9, fdens=2.1, opts=KIDS, looks=[
        dict(set='man', body='town/commoner', heads=MEN[:4], wear=P('men', 'crop shag bowl') + ['heralds/straw', 'xmen/floppy'], props=FEW('pennant', 'tankard', 'scroll'), pal='common', w=2.2),
        dict(set='man', body='xmen/yeoman', heads=MEN[2:], wear=X('bycocket kettle') + P('men', 'part curls'), props=FEW('pennant', 'sign', 'tankard'), pal='common', w=2.4),
        dict(set='man', body='xmen/tradesman', heads=MEN[:3] + ['men/broad'], wear=['xmen/bald', 'men/crop', 'xmen/kettle'], props=FEW('scroll', 'pennant'), pal='trade', w=1.6),
        dict(set='man', body='xmen/traveller', heads=MEN[1:5], wear=X('hoodm bycocket') + ['men/shag'], props=FEW('pennant', 'scroll'), pal='common', w=1.4),
        dict(set='man', body='xmen/yeoman', heads=['men/old'], wear=['xmen/bald', 'xmen/kettle'], props=[N, 'cane'], pal='common', folk='old', w=0.7, s=0.96),
        dict(set='man', body='xmen/tradesman', heads=MEN[3:], wear=P('men', 'crop bowl'), props=['crate', 'sack', 'bread'], pal='trade', w=0.6, stand=0.3, walk=2.5),
        dict(set='man', body='town/noble', heads=MEN[1:], wear=P('men', 'slick bob') + ['town/beret', 'xmen/chaperon'], props=FEW('pennant', 'cane', 'banner'), pal='noble', w=1.6),
        dict(set='man', body='xmen/merchant', heads=MEN[2:], wear=X('chaperon tallhat') + ['town/beret'], props=FEW('cane', 'scroll'), pal='noble', w=1.5),
        dict(set='man', body='xmen/parti', heads=MEN[:4], wear=['xmen/bycocket', 'men/bowl', 'xmen/chaperon'], props=FEW('pennant', 'banner', 'balloons'), pal='parti', w=1.2),
        dict(set='man', body='xmen/friar', heads=['men/round', 'men/long'], wear=X('bald hoodm'), props=[N, N, 'scroll'], pal='robe', w=0.5),
        dict(set='stout', body='xstout/burgher', heads=Z('pomp jolly'), wear=Z('beret bald'), props=FEW('cane', 'goblet'), pal='noble', w=0.9, s=0.96),
        dict(set='stout', body='xstout/innkeeper', heads=Z('jolly pomp'), wear=Z('bald cap'), props=FEW('tankard', 'pennant'), pal='common', w=1.0, s=0.97),
        dict(set='stout', body='xstout/matron', heads=Z('dame'), wear=Z('coif bun'), props=FEW('pennant', 'goblet'), pal='common', w=1.0, s=0.92),
        dict(set='woman', body='gowns/commoner', heads=WOMEN[:3], wear=['women/plait', 'gowns/coif', 'xwomen/scarf'], props=FEW('basket', 'bouquet', 'kerchief'), pal='common', w=2),
        dict(set='woman', body='xwomen/goodwife', heads=WOMEN[1:], wear=Y('wimple scarf') + ['women/lowbun'], props=FEW('basket', 'kerchief'), pal='common', w=2),
        dict(set='woman', body='xwomen/milkmaid', heads=WOMEN[:4], wear=['women/pony', 'xwomen/sunhat', 'women/bob'], props=FEW('basket', 'pennant', 'bouquet'), pal='common', w=2),
        dict(set='woman', body='xwomen/flowergirl', heads=WOMEN[2:], wear=Y('garland ringlets') + ['women/waves'], props=FEW('bouquet', 'kerchief', 'sign'), pal='common', w=1.8),
        dict(set='woman', body='xwomen/goodwife', heads=['women/old'], wear=['xwomen/wimple', 'gowns/coif'], props=[N, 'basket'], pal='common', folk='old', w=0.7, s=0.95),
        dict(set='woman', body='gowns/noble', heads=WOMEN[:4], wear=P('women', 'bun updo') + ['xwomen/escoffion'], props=FEW('parasol', 'fan', 'bouquet'), pal='noble', w=1.6),
        dict(set='woman', body='xwomen/lady', heads=WOMEN[1:], wear=Y('hennin escoffion') + ['women/waves'], props=FEW('fan', 'kerchief'), pal='jewel', w=1.2),
        dict(set='kid', body='xkids/boy', heads=['kids/boy'], wear=P('xkids', 'mop cap'), props=[N, 'pennant', 'balloons'], pal='common', w=0.6, front=1),
        dict(set='kid', body='xkids/girl', heads=['kids/girl'], wear=P('xkids', 'bob tails'), props=[N, 'pennant', 'bouquet'], pal='common', w=0.6, front=1),
    ]),
    gala=dict(size=2048, q=0.92, fdens=2.1, looks=[
        dict(set='man', body='town/gala', heads=MEN, wear=['town/beret', 'men/slick', 'men/bob', 'xmen/tallhat'], props=FEW('goblet', 'cane'), pal='jewel', w=3),
        dict(set='man', body='xmen/courtier', heads=MEN, wear=['men/curls', 'men/part', 'town/beret', 'xmen/chaperon'], props=FEW('goblet', 'cane'), pal='court', w=3),
        dict(set='man', body='xmen/merchant', heads=MEN[2:], wear=X('chaperon tallhat'), props=FEW('cane', 'goblet'), pal='court', w=1.5),
        dict(set='man', body='xmen/parti', heads=MEN[:4], wear=['xmen/bycocket', 'men/slick'], props=FEW('goblet'), pal='parti', w=1),
        dict(set='man', body='xmen/merchant', heads=['men/old'], wear=['xmen/bald', 'town/beret'], props=[N, 'cane'], pal='jewel', folk='old', w=0.8),
        dict(set='man', body='town/livery', heads=MEN[:3], wear=['men/slick'], props=['tray'], pal='own', w=0.5),
        dict(set='stout', body='xstout/burgher', heads=Z('pomp jolly'), wear=Z('beret bald'), props=FEW('goblet', 'cane'), pal='jewel', w=1.3, s=0.97),
        dict(set='stout', body='xstout/dowager', heads=Z('dame'), wear=Z('tower bun'), props=FEW('goblet'), pal='jewel', w=1.1, s=0.92),
        dict(set='woman', body='gowns/gala', heads=WOMEN, wear=['women/updo', ['women/bun', 'gowns/circlet'], 'xwomen/ringlets'], props=FEW('fan', 'goblet'), pal='jewel', w=3),
        dict(set='woman', body='gowns/gala2', heads=WOMEN, wear=['women/waves', ['women/lowbun', 'gowns/circlet'], 'xwomen/escoffion'], props=FEW('fan', 'bouquet'), pal='jewel', w=3),
        dict(set='woman', body='xwomen/ballgown', heads=WOMEN, wear=['women/updo', 'ladies/updo', ['women/bun', 'gowns/circlet']], props=FEW('fan', 'goblet'), pal='jewel', w=3),
        dict(set='woman', body='xwomen/lady', heads=WOMEN, wear=Y('hennin escoffion') + ['women/waves'], props=FEW('fan'), pal='court', w=2),
        dict(set='woman', body='xwomen/ballgown', heads=WOMEN[:3], wear=['xwomen/ringlets', 'women/bob'], props=FEW('bouquet', 'fan'), pal='pastel', w=1.2),
        dict(set='woman', body='xwomen/lady', heads=['women/old'], wear=['women/updo', 'xwomen/escoffion'], props=[N, 'fan'], pal='jewel', folk='old', w=0.7),
    ]),
    works=dict(size=1024, q=0.8, looks=[
        dict(k=['elves'], set='small', body='elves/hazmat', bare=True, wear=['elves/hood'], props=[N, N, N, 'flask', 'mallet'], pal='own', w=5, walk=0.6),
        dict(k=['elves'], set='small', body='elves/hazmat', bare=True, wear=['elves/hood'], props=['bottles', 'crate'], pal='own', w=2, stand=0.15, walk=2),
        dict(k=['elves'], set='small', body='elves/hazmat', bare=True, wear=['elves/hood'], props=['ladle', 'broom', 'flask', 'mallet'], pal='own', w=0.01, stand=0, walk=0, crew=1),
        dict(k=['workers'], set='small', body='elves/worker', heads=P('elves', 'elf1 elf2 elf3'), wear=['elves/cap'], props=[N, N, N, 'flask', 'mallet'], pal='works', w=5, walk=0.6),
        dict(k=['workers'], set='small', body='elves/worker', heads=P('elves', 'elf1 elf2 elf3'), wear=['elves/cap'], props=['bottles', 'crate'], pal='works', w=2, stand=0.15, walk=2),
        dict(k=['workers'], set='small', body='elves/worker', heads=P('elves', 'elf1 elf2 elf3'), wear=['elves/cap'], props=['ladle', 'broom', 'flask', 'mallet'], pal='works', w=0.01, stand=0, walk=0, crew=1),
    ]),
    rough=dict(size=2048, q=0.85, looks=[
        dict(k=['mob'], set='man', body='heralds/mob', heads=P('heralds', 'lout yokel') + ['men/square', 'men/broad'], face=ANGRY, wear=P('men', 'shag bowl') + ['heralds/cowl', 'xmen/floppy'], props=['pitchfork', 'pitchfork', 'torch', N], pal='earth', w=4),
        dict(k=['mob'], set='man', body='heralds/mob2', heads=P('heralds', 'lout yokel') + ['men/square', 'men/broad'], face=ANGRY, wear=['heralds/straw', 'men/shag', 'heralds/cowl'], props=['pitchfork', 'torch', 'torch', N], pal='earth', w=4),
        dict(k=['guards'], set='man', body='guards/plate', bare=True, wear=['guards/closed'], props=['spear'], pal='own', w=3, s=1.06),
        dict(k=['guards'], set='man', body='guards/plate', bare=True, heads=['guards/g1', 'guards/g3'], face=STERN, wear=['guards/helm'], props=['spear', 'spear', N], pal='own', w=2, s=1.06),
        dict(k=['tavern'], set='man', body='rogues/pirate', heads=P('rogues', 'salt salt2'), wear=P('rogues', 'bandana tricorn2'), props=['tankard', 'tankard', N], pal='rogue', w=4),
        dict(k=['tavern'], set='man', body='heralds/mob', heads=['heralds/lout', 'men/square'], wear=['men/shag', 'heralds/cowl'], props=['tankard', N], pal='earth', w=2),
        dict(k=['tavern'], set='woman', body='ladies2/robe', heads=['ladies2/witch'], wear=['ladies2/hat'], props=[N, 'goblet'], pal='witch', folk='witch', w=2),
        dict(k=['tavern'], set='dwarf', body='dwarves/miner', heads=P('dwarves', 'smith1 smith2'), wear=['dwarves/lamp'], props=['tankard', N], pal='earth', folk='dwarves', w=1.5),
    ]),
)
