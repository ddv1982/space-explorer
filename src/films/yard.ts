import * as THREE from 'three';
import { MODEL_BUILDERS } from '../shipyard';
import { filmHull, flare } from './hulls';
import { createStar } from './star';

/** The Architect's yard: two golden halves held around a star, like hands around a match. */
export function createYard() {
  const star = createStar(5.2, '#ffd98a', '#e0661a');
  star.root.position.z = -8;
  const half = filmHull(MODEL_BUILDERS['architect-shell'](0), 0.1, 4);
  half.children[0].rotation.x = 0;
  const halves = [half, half.clone()].map((part, i) => {
    const hinge = new THREE.Group();
    hinge.scale.x = i ? -1 : 1;
    part.position.x = -5.8;
    hinge.add(part);
    return hinge;
  });
  /** Fourteen lamps on the rim, one for every world. */
  const wards = Array.from({ length: 14 }, (_, i) => {
    const ward = flare('#ffffff');
    const a = (i / 14) * Math.PI * 2 + 0.2;
    ward.mesh.position.set(Math.cos(a) * 9.4, Math.sin(a) * 9.4, 1.4);
    ward.uniforms.size.value = 3.4;
    ward.uniforms.streak.value = 1.1;
    return ward;
  });
  const root = new THREE.Group().add(star.root, ...halves, ...wards.map(({ mesh }) => mesh));
  return {
    root,
    star: star.uniforms,
    /** `gap` is how far each half has moved out, in film units. */
    open(gap: number) {
      halves.forEach((hinge, i) => {
        const side = i ? 1 : -1;
        hinge.position.x = side * (0.35 + gap);
        hinge.rotation.y = side * Math.min(1, gap / 5) * -0.5;
      });
    },
    ward(colour: THREE.ColorRepresentation, power: (i: number) => number) {
      wards.forEach(({ uniforms }, i) => {
        uniforms.colour.value.set(colour);
        uniforms.power.value = power(i);
      });
    },
  };
}
