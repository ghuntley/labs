"""Which baked models ship, and which stand in for variants that were not rebuilt."""
SKIP = set()
# id: {variant: 'variant' or 'id.variant'}
ALIAS = {
    'toilet': {'poor': 'plain'},
    'shoes': {'poor': 'plain'},
}
# id: variants in order, the first being the default for ids the first generation lacks
FIRST = {}
# id: {variant: ('id.variant', turn about Y, (x, y, z), extra metadata)} reusing another model's file
HANG = dict(mount='held', grip='hang', axis=[0, -1, 0])
MOVED = {
    'h:suitcase': {'plain': ('suitcase.plain', 1.5707963, (.03, -.444, 0), HANG), 'brown': ('suitcase.brown', 1.5707963, (.03, -.444, 0), HANG)},
    'h:doctorBag': {'plain': ('doctorBag.plain', 1.5707963, (0, -.292, 0), HANG)},
}
