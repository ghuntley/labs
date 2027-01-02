export async function streetProp(R, kind) { return R.box(0.3, kind === 'lamp' ? 4.5 : 1, 0.3, 'iron').translateY(kind === 'lamp' ? 2.25 : 0.5); }
export const STREET_PROPS = [];
