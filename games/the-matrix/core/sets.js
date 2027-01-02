// Sets owned by the core.
export default {
  void: { id: 'void', look: 'code', ambience: 'code', bounds: [-50, -50, -50, 50, 50, 50], floor: 0, colliders: [], anchors: { start: [0, 0, 0, 0], center: [0, 0, 0, 0] }, env: { sky: 'black', void: true } },
  greybox: { id: 'greybox', look: 'neutral', bounds: [-30, -5, -30, 30, 20, 30], floor: 0,
    colliders: [{ box: [6, 1, 4, 2, 2, 2] }, { box: [-6, 0.5, 6, 3, 1, 3] }, { cyl: [0, 0, 12, 0.6, 5] }, { box: [-10, 2, -4, 0.4, 4, 10] }],
    anchors: { start: [0, 0, -6, 0], a: [3, 0, 4, Math.PI], b: [-3, 0, 4, Math.PI], c: [0, 0, 8, Math.PI], d: [8, 0, -4, -Math.PI / 2] } },
};
