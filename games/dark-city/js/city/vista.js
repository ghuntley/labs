export async function streetProp(R, kind) { return R.box(0.3, kind === 'lamp' ? 4.5 : 1, 0.3, 'iron').translateY(kind === 'lamp' ? 2.25 : 0.5); }
export async function createVista(R, kind, o = {}) { const root = new R.THREE.Group(); (o.parent || R.world).add(root); return { root, set() {}, update() {}, dispose() { root.removeFromParent(); } }; }
