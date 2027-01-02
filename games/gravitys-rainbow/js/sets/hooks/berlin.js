// Säure's costume leaves its stand once Slothrop puts it on.
export default async function hook(engine, set) {
  return {
    event(name, args) {
      if (name === 'costume') set.show('costume', false);
      if (name === 'scene' && args?.[0] && args[0] !== "Säure's cellar") set.show('costume', false);
    },
  };
}
