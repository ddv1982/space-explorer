import * as nightLetters from './nightLetters.ts';
import * as frontierEvents from './frontierEvents.ts';
import * as surfaces from './surfaces.ts';
import * as regions from './regions.ts';
import * as sights from './sights.ts';
import * as trails from './trails.ts';
import * as water from './water.ts';
import * as surfaceLighting from './surfaceLighting.ts';
import * as surfaceShaders from './surfaceShaders.ts';
import * as undercarriage from './undercarriage.ts';
import * as fieldGuide from './fieldGuide.ts';

// Vite generates the matching empty exports and the JSON from the same
// modules. These containers stay live for the lifetime of the application.
export const destinationModules = {
  surfaces,
  regions,
  sights,
  trails,
  water,
  surfaceLighting,
  surfaceShaders,
  undercarriage,
  fieldGuide,
  frontierEvents,
  nightLetters,
};
type Tables = (typeof destinationModules)[keyof typeof destinationModules];
type Combine<T> = (T extends unknown ? (value: T) => void : never) extends (value: infer U) => void ? U : never;
export const destinations: Combine<Tables> = Object.assign({}, ...Object.values(destinationModules));
export const surfaceUrl: string = '';
export const surfaceIntegrity: string = '';
