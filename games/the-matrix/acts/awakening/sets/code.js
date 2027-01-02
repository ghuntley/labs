// The trace screen and the tunnel of code behind it. The screen faces -Z at z = 0; the tunnel runs toward +Z.
export default {
  id: 'awk-code', look: 'code', ambience: 'code', floor: 0, bounds: [-20, -20, -20, 20, 20, 200], colliders: [],
  anchors: { start: [0, 0, -8, 0] }, props: {},
  env: { sky: 'black', void: true, code: 0, autoExposure: false, exposure: 0.8, bloom: 0.22, bloomThreshold: 0.4, motionBlur: 0 },
  layout: { screen: [16, 9], tunnel: { w: 7, len: 160 } },
};
