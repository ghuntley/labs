// Shared layer presets.
export const FIRE_LIGHT = [1, 0.52, 0.2];
export const SOOT = [0.075, 0.068, 0.062];
export const DUST = [0.33, 0.27, 0.21];

export const smoke = o => ({ book: 'smoke_puff', life: [2, 3], size: [0.4, 1.2], color: [0.3, 0.3, 0.3], opacity: 0.6, drag: 1.2, wind: 0.6, fadeIn: 0.12, fadeOut: 0.6, erode: 0.25, from: [0, 0.3], vary: 0.12, ...o });
export const wisp = o => smoke({ book: 'smoke_wisp', opacity: 0.4, erode: 0.15, ...o });
export const sparks = o => ({ book: 'spark', count: 20, life: [0.3, 0.9], size: [0.025, 0.012], sizeVar: 0.4, speed: [3, 9], spread: 1.2, gravity: 9.8, drag: 0.8, stretch: 0.035, temp: [0.8, 1], temp1: 0.35, ramp: 'spark', gain: 3, hot: 0.5, collide: 'bounce', bounce: 0.35, fadeIn: 0, fadeOut: 0.4, ...o });
export const embers = o => ({ book: 'ember', group: 'embers', rate: 8, life: [1.2, 2.8], size: [0.014, 0.006], sizeVar: 0.5, speed: [0.8, 2], spread: 0.5, drag: 0.6, gravity: -0.6, turb: 3, turbF: 2, wind: 0.5, temp: [0.6, 0.9], temp1: 0.25, ramp: 'spark', gain: 3, hot: 0.3, flicker: 0.6, stretch: 0.03, fadeIn: 0.05, fadeOut: 0.5, ...o });
export const glow = o => ({ book: 'glow', count: 1, fixed: true, life: 0.25, size: [0.5, 0.8], gain: 2, fadeIn: 0, fadeOut: 1, grow: 3, hot: 0.6, ...o });
export const motes = o => ({ book: 'mote', count: 16, life: [0.5, 1.2], size: [0.04, 0.01], sizeVar: 0.5, speed: [1, 4], spread: 3.14, drag: 2, gain: 3, hot: 0.5, fadeIn: 0.05, fadeOut: 0.6, ...o });
export const light = o => ({ type: 'light', group: 'light', color: FIRE_LIGHT, intensity: 20, range: 10, ...o });
