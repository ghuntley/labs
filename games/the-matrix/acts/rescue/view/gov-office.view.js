import { buildOffice } from './office.js';
import { makeCity } from './city.js';
import { pairDriver } from './pairs.js';
import { stage, envFrom, bare, occluder, disposeTree } from './kit.js';
import { OFFICE_CITY } from '../looks.js';
import { OFFICE as O } from '../layout.js';

export async function build(ctx) {
  const { R, root } = ctx;
  const env = bare(R) ? envFrom(R, 'office', ({ panel, shell }) => {
    shell(0x3a4440, 0.8); panel(16, 8, [0, 1, -15], 0xd8ecf0, 5); panel(10, 10, [0, 12, 0], 0xd0f0e0, 1.6); panel(30, 30, [0, -10, 0], 0x151816, 1);
    panel(3, 2, [-12, 2, -8], 0xffe0b0, 3); panel(3, 2, [12, 2, -8], 0xffe0b0, 3);
  }) : null;
  const S = stage(R, root, { env, envK: 0.5, hemi: 0.4, sky: 0xcfe0d8, ground: 0x2a302c, bg: 0x9fb0a8 });
  const city = makeCity(R, { tower: 'hole', env: OFFICE_CITY, expo: S.on ? 1 : 0.62, fog: 0.001, glow: 0.4 }); root.add(city);
  if (!S.on) root.add(occluder([[-12, O.cove + 0.05, -7.6, 14, 8, 16], [-12, -4, -7.6, 14, -0.05, 16], [-12, 0, -6.2, O.x0 - 0.25, O.cove, 16], [O.corr.x1 + 0.25, 0, -6.2, 14, O.cove, 16],
    [O.bay.x, 0, -6.4, O.corr.x0, O.cove, -6.25], [O.x0 - 0.3, 0, -6.4, -O.bay.x, O.cove, -6.25], [O.x0, 0, O.z1 + 0.25, O.x1, O.cove, 16]]));
  const off = await buildOffice(ctx, { env, onMood: (m, w) => { if (S.on) { S.hemi.intensity = 0.4 * (1 - m * 0.6); R.scene.environmentIntensity = 0.5 * (1 - m * 0.5) + w * 0.1; } } });
  const pairs = pairDriver(ctx.V || {});
  return {
    cache: true, noPlaceholders: true, props: off.props,
    resume() { S.apply(); },
    onProp: off.onProp, onBreak: off.onBreak, onRestore: off.onRestore,
    update(dt, rdt, g) { pairs(dt, rdt, g); off.update(dt, rdt, g); city.userData.update(dt); },
    dispose() { off.dispose(); S.dispose(); disposeTree(root); },
  };
}
