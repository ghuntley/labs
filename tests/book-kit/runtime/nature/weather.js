// Surface weather. Follows fx.weatherState or direct calls and eases wetness, snow and dust in engine.env.
import { TUNING } from './tuning.js';
import { clamp } from './util.js';

export const WEATHER = {
  clear: {}, rain: { rain: 1, wind: 5 }, storm: { rain: 1, wind: 14 }, drizzle: { rain: 0.35, wind: 2 }, snow: { snowfall: 1, wind: 2 }, blizzard: { snowfall: 1.5, wind: 16 },
  sleet: { rain: 0.6, snowfall: 0.4, wind: 6 }, fog: { rain: 0.05, wet: 0.3 }, mist: { wet: 0.15 }, dust: { dust: 0.6, wind: 8 }, sandstorm: { dust: 1, wind: 18 }, ash: { dust: 0.5, wind: 3 }, wind: { wind: 10 },
};

export function createWeather(ctx) {
  const env = ctx.engine.env;
  const state = { kind: 'clear', k: 0, rain: 0, snowfall: 0, wet: 0, snow: 0, dust: 0 };
  let target = null, active = false, rate = 1;
  const toward = (v, t, up, down, dt) => (t > v ? Math.min(t, v + dt / up * rate) : Math.max(t, v - dt / down * rate));
  return {
    state,
    set(kind, k = 1, o = {}) {
      if (typeof kind === 'object') {
        for (const f of ['wet', 'snow', 'dust', 'rain']) if (kind[f] !== undefined) { env[f] = state[f] = clamp(kind[f]); }
        if (kind.wind) { if (typeof kind.wind === 'number') env.wind.setLength(kind.wind); else env.wind.fromArray(kind.wind.toArray ? kind.wind.toArray() : kind.wind); }
        ctx.shared.uWeatherN.value.x = env.dust || 0;
        if (target) Object.assign(target, { wet: env.wet, snow: env.snow, dust: env.dust || 0 });
        return state;
      }
      const W = WEATHER[kind] || {}; active = true; state.kind = kind; state.k = k;
      rate = o.blendS !== undefined ? (o.blendS <= 0 ? 1e9 : TUNING.wetUpS / o.blendS) : 1;
      target = { rain: clamp((W.rain || 0) * k), snowfall: (W.snowfall || 0) * k, wet: clamp(Math.max(W.wet || 0, (W.rain || 0) * 1.5) * k), snow: clamp((W.snowfall || 0) * k), dust: clamp((W.dust || 0) * k) };
      if (o.wind || W.wind) { if (o.wind?.length) env.wind.fromArray(o.wind); else { if (env.wind.lengthSq() < 1e-6) env.wind.set(1, 0, 0.3); env.wind.setLength((typeof o.wind === 'number' ? o.wind : W.wind) * Math.max(0.3, k)); } }
      if (o.immediate || rate > 1e8) { rate = 1e9; this.update(1); rate = 1; }
      return state;
    },
    update(dt) {
      const fx = ctx.options.followFx !== false && ctx.engine.services.fx?.weatherState;
      let T = target;
      if (fx && !active) {
        const any = (fx.rain || 0) + (fx.snow || 0) + (fx.dust || 0) + (fx.ash || 0);
        if (any > 0 || state.following) { state.following = true; state.kind = fx.kind || 'clear'; state.k = fx.k ?? 1; T = { rain: fx.rain || 0, snowfall: fx.snow || 0, wet: clamp((fx.rain || 0) * 1.5), snow: clamp(fx.snow || 0), dust: clamp((fx.dust || 0) + (fx.ash || 0) * 0.5) }; }
      }
      if (T) {
        state.rain = toward(state.rain, T.rain, 3, 3, dt); state.snowfall = T.snowfall;
        env.rain = state.rain;
        env.wet = state.wet = toward(env.wet || 0, T.wet, TUNING.wetUpS, TUNING.wetDownS, dt);
        env.snow = state.snow = toward(env.snow || 0, T.snow, TUNING.snowUpS, TUNING.snowDownS, dt);
        env.dust = state.dust = toward(env.dust || 0, T.dust, 30, 200, dt);
      }
      ctx.shared.uWeatherN.value.x = env.dust || 0;
    },
  };
}
