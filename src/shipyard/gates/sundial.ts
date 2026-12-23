import * as THREE from 'three';
import { craftMaterials } from '../craft';

export const duskGlass = () => ({
  ...craftMaterials({
    shell: '#dfe6f6',
    coat: '#6478ae',
    accent: '#e59cc6',
    glow: '#ffc48a',
    hot: '#fff6e2',
    wear: 0.35,
    metalness: 0.35,
    calm: 0.5,
  }),
  gem: new THREE.MeshPhysicalMaterial({
    color: '#9cc8ff',
    roughness: 0.1,
    clearcoat: 1,
    emissive: '#2c5cc0',
    emissiveIntensity: 0.4,
    flatShading: true,
  }),
  rose: new THREE.MeshPhysicalMaterial({
    color: '#ffb3dc',
    roughness: 0.12,
    clearcoat: 1,
    emissive: '#a8387e',
    emissiveIntensity: 0.38,
    flatShading: true,
  }),
  pink: new THREE.MeshStandardMaterial({ color: '#000', emissive: '#ff7cba', emissiveIntensity: 2.6 }),
});
