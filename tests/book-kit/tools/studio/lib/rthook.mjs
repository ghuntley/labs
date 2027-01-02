// Preloaded into tests/realtime/serve.mjs so `ws` resolves from a folder outside the checkout.
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';
const from = process.env.STUDIO_RT_MODULES;
if (from && registerHooks) {
  const parentURL = pathToFileURL(from + '/x.mjs').href;
  registerHooks({
    resolve(spec, ctx, next) {
      try { return next(spec, ctx); } catch (e) {
        if (/^[./#]|:/.test(spec)) throw e;
        return next(spec, { ...ctx, parentURL });
      }
    },
  });
}
