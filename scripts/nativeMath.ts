// Expose native functions as named bindings so the production minifier can
// share them across call sites. globalThis avoids injecting the module into itself.
export const { sin, cos, abs, max, min, PI, round, floor, atan2, exp, sqrt, hypot, sign, pow, tan, ceil } =
  globalThis.Math;
