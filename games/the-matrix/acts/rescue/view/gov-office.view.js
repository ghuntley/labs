import { buildOffice } from './office.js';
import { makeCity } from './city.js';
import { stage, envFrom, bare } from './kit.js';

export async function build(ctx) {
  const { R, root } = ctx;
  const env = bare(R) ? envFrom(R, 'office', ({ panel, shell }) => {
    shell(0x3a4440, 0.8); panel(16, 8, [0, 1, -15], 0xd8ecf0, 5); panel(10, 10, [0, 12, 0], 0xd0f0e0, 1.6); panel(30, 30, [0, -10, 0], 0x151816, 1);
    panel(3, 2, [-12, 2, -8], 0xffe0b0, 3); panel(3, 2, [12, 2, -8], 0xffe0b0, 3);
  }) : null;
  const S = stage(R, root, { env, envK: 0.5, hemi: 0.4, sky: 0xcfe0d8, ground: 0x2a302c, bg: 0x9fb0a8 });
  const city = makeCity(R, { tower: 'hole', sun: [-0.55, 0.6, 0.55], expo: 1.1 }); root.add(city);
  const off = await buildOffice(ctx, { env, onMood: (m, w) => { if (S.on) { S.hemi.intensity = 0.4 * (1 - m * 0.6); R.scene.environmentIntensity = 0.5 * (1 - m * 0.5) + w * 0.1; } } });
  return {
    cache: true, noPlaceholders: true, props: off.props,
    resume() { S.apply(); },
    onProp: off.onProp, onBreak: off.onBreak, onRestore: off.onRestore,
    update(dt, rdt, g) { off.update(dt, rdt, g); city.userData.update(dt); },
    dispose() { off.dispose(); S.dispose(); },
  };
}
