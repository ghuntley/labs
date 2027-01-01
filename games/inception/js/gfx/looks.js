// Light and grade for each dream. Each level keeps its own palette, the way
// the film separates its layers: gunmetal rain, tungsten amber, cold white.
import { norm } from './kit.js';

export function cityEnv() {
  return {
    env: 'city',
    sunDir: norm([-0.5, 0.75, 0.42]), sunCol: [0.75, 0.8, 0.9], sunGlow: [0.04, 0.05, 0.06], sunSize: 0,
    ibl: 1.5, spec: 1.5, envTint: [0.94, 1.0, 1.1], skyGain: 1.5, skyTint: [0.93, 1.0, 1.1], skyHaze: 0.75,
    fogCol: [0.27, 0.31, 0.37], fogSun: [0.03, 0.03, 0.04], fog: [0.0045, 0.004, 22, 0.93], below: [0.1, 0.11, 0.13],
    misc: [0.85, 0.4, 0, 1], envRefl: 1.0, shadowR: 22, shadowSoft: 3.0, fgDark: 0.3, lightK: 0.8, coneK: 0.8, mistK: 0.8,
    fill: [0.12, 0.13, 0.15], key: [-0.5, 0.5, -0.7, 1.8], keyCol: [0.75, 0.85, 1.0], heroKey: [0.4, 0.43, 0.48],
    dof: [null, 16, 3, 0.6], aoK: 1.8, bloomThr: 1.2,
    post: { exposure: 1.15, bloom: 0.07, sat: 0.7, vig: 0.5, contrast: 0.4, grain: 0.025, lift: [0.008, 0.014, 0.022], gain: [0.96, 1.0, 1.05], gamma: [1.04, 1.0, 0.97], streak: 0.18, halation: 0.02 },
    storm: {
      sunCol: [0.3, 0.34, 0.42], ibl: 1.05, spec: 1.4, skyGain: 1.0, skyTint: [0.86, 0.96, 1.12], fogCol: [0.17, 0.2, 0.25], fog: [0.0075, 0.003, 16, 0.95],
      misc: [1, 0.7, 0, 1.3], lightK: 1.4, coneK: 1.4, mistK: 1.5, fill: [0.14, 0.15, 0.18], heroKey: [0.5, 0.55, 0.62],
      post: { exposure: 1.45, sat: 0.6, contrast: 0.45, gain: [0.93, 0.99, 1.08], lift: [0.008, 0.016, 0.028] },
    },
  };
}

export function hotelEnv() {
  return {
    env: 'hotel', noSky: true, clear: [0.008, 0.005, 0.003],
    sunDir: norm([-0.3, 0.85, 0.42]), sunCol: [0.28, 0.2, 0.13], sunGlow: [0, 0, 0], sunSize: 0,
    ibl: 0.9, spec: 1.2, envTint: [1.0, 1.0, 1.05], envRot: 2.2, bakeCol: [1.0, 0.62, 0.32],
    fogCol: [0.012, 0.008, 0.005], fogSun: [0, 0, 0], fog: [0.05, 0.0, 28, 0.92],
    misc: [0, 0.1, 0, 1], envRefl: 1, shadowR: 20, shadowSoft: 3, lightK: 0.8,
    fill: [0.16, 0.12, 0.09], key: [0.6, 0.6, -0.5, 1.8], keyCol: [1.0, 0.7, 0.42], heroKey: [0.6, 0.45, 0.32],
    vistaGain: 0.6, vistaRot: 0.0, vistaTilt: 0.02,
    dof: [null, 12, 3, 0.6], aoK: 1.8, bloomThr: 1.1,
    post: { exposure: 1.45, bloom: 0.08, sat: 0.85, vig: 0.5, contrast: 0.35, grain: 0.028, lift: [0.016, 0.009, 0.004], gain: [1.04, 0.99, 0.92], gamma: [1.0, 1.02, 1.06], streak: 0.15, halation: 0.05 },
  };
}

export function citadelEnv() {
  return {
    env: 'snow',
    sunDir: norm([-0.75, 0.42, 0.5]), sunCol: [1.9, 1.9, 1.95], sunGlow: [0.1, 0.1, 0.1], sunSize: 0,
    ibl: 0.62, spec: 0.8, envTint: [0.95, 1.0, 1.08], skyGain: 0.95, skyTint: [0.95, 1.0, 1.08], skyHaze: 0.8,
    fogCol: [0.5, 0.55, 0.62], fogSun: [0.08, 0.08, 0.08], fog: [0.0026, 0.004, 30, 0.85], below: [0.5, 0.55, 0.62], pano: [1.0, 0, 5], vistaGain: 0.9,
    misc: [0, 0.3, 1, 1], envRefl: 1, shadowR: 22, shadowSoft: 2.0, fgDark: 0.1, lightK: 0.6, bakeCol: [0.9, 0.92, 1.0], coneK: 0.6,
    edgeDark: 0.5, fill: [0.1, 0.105, 0.12], key: [0.6, 0.5, -0.6, 1.0], keyCol: [0.85, 0.92, 1.0], heroKey: [0.25, 0.26, 0.3],
    dof: [null, 16, 2.5, 0.6], aoK: 1.5, bloomThr: 1.8,
    post: { exposure: 0.95, bloom: 0.05, sat: 0.55, vig: 0.4, contrast: 0.38, grain: 0.025, lift: [0.01, 0.016, 0.026], gain: [0.97, 1.0, 1.04], gamma: [1.02, 1.0, 0.98], streak: 0.15, halation: 0.01 },
    inside: {
      sunCol: [0.3, 0.32, 0.35], ibl: 1.3, spec: 1.2, lightK: 1.0, fgDark: 0, edgeDark: 0, fog: [0.006, 0.0, 25, 0.9], fogCol: [0.08, 0.09, 0.1], coneK: 1,
      fill: [0.14, 0.145, 0.16], heroKey: [0.55, 0.57, 0.6], bloomThr: 1.2,
      post: { exposure: 1.4, sat: 0.65, bloom: 0.07 },
    },
    core: { ibl: 0.9, spec: 1.6, sunCol: [0.45, 0.47, 0.52], fill: [0.2, 0.21, 0.23], post: { exposure: 1.5, contrast: 0.45, sat: 0.6 } },
    alarm: { sunCol: [1.6, 1.35, 1.2], fogCol: [0.5, 0.48, 0.49], skyTint: [1.05, 0.98, 0.96], post: { gain: [1.03, 0.99, 0.97], contrast: 0.42 } },
  };
}

export function limboEnv() {
  return {
    env: 'limbo',
    sunDir: norm([0.85, 0.45, 0.25]), sunCol: [2.2, 2.1, 2.0], sunGlow: [0.2, 0.2, 0.2], sunSize: 0,
    ibl: 0.85, spec: 0.9, envTint: [0.95, 0.99, 1.06], skyGain: 0.85, skyTint: [0.95, 0.99, 1.06], skyHaze: 0.5,
    fogCol: [0.46, 0.49, 0.55], fogSun: [0.15, 0.14, 0.13], fog: [0.0015, 0.003, 40, 0.85], below: [0.3, 0.3, 0.32],
    misc: [0.5, 0.0, 0, 1], envRefl: 1, shadowR: 22, shadowSoft: 2, fgDark: 0.2,
    fill: [0.2, 0.2, 0.21], key: [-0.5, 0.4, -0.75, 1.8], keyCol: [1.0, 0.9, 0.8], heroKey: [0.45, 0.44, 0.44],
    dof: [null, 16, 2.5, 0.6], aoK: 1.6, bloomThr: 1.6,
    post: { exposure: 1.0, bloom: 0.06, sat: 0.65, vig: 0.45, contrast: 0.42, grain: 0.028, lift: [0.01, 0.013, 0.02], gain: [1.0, 1.0, 1.02], gamma: [1, 1, 1], streak: 0.15, halation: 0.02 },
  };
}
