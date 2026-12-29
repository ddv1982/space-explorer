import * as THREE from 'three';

export async function illustration(name: 'goodnight' | 'gauntlet' | 'lookouts' | 'pilot') {
  const image = new Image();
  image.src = `/assets/${name === 'pilot' ? 'radio' : 'films'}/${name}.webp`;
  await image.decode();
  const texture = new THREE.Texture(image);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}
