// Quality tiers. `level` 0..4 orders them. `min` exists for software rendering and automated tests.
export const QUALITY = {
  min: { level: 0, scale: 0.5, maxPixels: 2.5e5, shadows: 0, lights: 2, texture: 256, pom: 0, post: false, ao: false, particles: 0.15, debris: 8, crowd: 4, detail: 0, city: 0.3, msaa: 0 },
  low: { level: 1, scale: 0.75, maxPixels: 7e5, shadows: 1024, lights: 4, texture: 512, pom: 8, post: true, ao: false, particles: 0.4, debris: 24, crowd: 8, detail: 1, city: 0.5, msaa: 0 },
  medium: { level: 2, scale: 1, maxPixels: 1.4e6, shadows: 2048, lights: 6, texture: 1024, pom: 14, post: true, ao: true, particles: 0.7, debris: 48, crowd: 14, detail: 2, city: 0.75, msaa: 0 },
  high: { level: 3, scale: 1, maxPixels: 2.4e6, shadows: 2048, lights: 8, texture: 2048, pom: 24, post: true, ao: true, particles: 1, debris: 90, crowd: 22, detail: 3, city: 1, msaa: 4 },
  ultra: { level: 4, scale: 1, maxPixels: 4.5e6, shadows: 4096, lights: 12, texture: 4096, pom: 32, post: true, ao: true, particles: 1.4, debris: 140, crowd: 30, detail: 3, city: 1.3, msaa: 4 },
};
export const tier = name => ({ name: QUALITY[name] ? name : 'medium', ...(QUALITY[name] || QUALITY.medium) });
