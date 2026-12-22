import * as THREE from 'three';
import { createSeededRandom } from '../../utils/seededRandom';

const NOISE = /* glsl */ `
float natHash(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float natNoise(vec3 p){ vec3 i=floor(p),u=fract(p); u=u*u*(3.-2.*u); vec2 e=vec2(0.,1.);
  return mix(mix(mix(natHash(i),natHash(i+e.yxx),u.x),mix(natHash(i+e.xyx),natHash(i+e.yyx),u.x),u.y),
             mix(mix(natHash(i+e.xxy),natHash(i+e.yxy),u.x),mix(natHash(i+e.xyy),natHash(i+1.),u.x),u.y),u.z); }
float natFbm(vec3 p){ return natNoise(p)*.55+natNoise(p*2.1+7.)*.28+natNoise(p*4.3+3.)*.17; }
`;

type Shader = Pick<THREE.WebGLProgramParametersWithUniforms, 'uniforms' | 'vertexShader' | 'fragmentShader'>;

/** `userData.skin` tells the baker to leave its armour courses off this surface. */
function natural<M extends THREE.MeshStandardMaterial>(material: M, name: string, body: string, top: string) {
  const crown = new THREE.Color(top);
  material.userData.skin = (shader: Shader) => {
    shader.uniforms.crown = { value: crown };
    shader.vertexShader =
      'varying vec3 natAt, natUp;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nnatAt=position; natUp=normal;');
    shader.fragmentShader =
      `varying vec3 natAt, natUp; uniform vec3 crown;\n${NOISE}\n` +
      shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n${body}`);
  };
  material.customProgramCacheKey = () => name;
  return material;
}

/** Stone the weather has polished: soft beds, stains running down, and growth on whatever faces the sky. */
export const weathered = (color: string, growth: string, roughness = 0.6) =>
  natural(
    new THREE.MeshPhysicalMaterial({ color, roughness, clearcoat: 0.25, clearcoatRoughness: 0.5 }),
    'weathered',
    `float bed=natFbm(natAt*vec3(.16,.5,.16)), stain=natFbm(natAt*vec3(.9,.13,.9));
     diffuseColor.rgb*=.72+.5*bed;
     diffuseColor.rgb*=1.-.34*smoothstep(.5,.78,stain);
     float line=abs(natFbm(natAt*.34+4.)-.5);
     diffuseColor.rgb*=1.-.3*(1.-smoothstep(.0,.018,line));
     diffuseColor.rgb=mix(diffuseColor.rgb,crown*(.6+.7*natNoise(natAt*2.4)),
       smoothstep(.5,.78,normalize(natUp).y+(natFbm(natAt*.8)-.5)*.9));`,
    growth
  );

/** Old ice: blue where it is thick, white along the cracks, snow on the ledges. */
export const glacier = (color: string, light: string) =>
  natural(
    new THREE.MeshPhysicalMaterial({
      color,
      roughness: 0.16,
      clearcoat: 1,
      clearcoatRoughness: 0.12,
      emissive: light,
      emissiveIntensity: 0.42,
      flatShading: true,
      side: THREE.DoubleSide,
    }),
    'glacier',
    `float deep=natFbm(natAt*.11+2.), band=natFbm(natAt*vec3(.1,.7,.1)+natFbm(natAt*.2)*2.);
     diffuseColor.rgb*=mix(vec3(.4,.62,.86),vec3(1.22,1.12,1.04),smoothstep(.25,.72,deep));
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.78,.93,1.),.42*smoothstep(.55,.72,band));
     float crack=abs(natFbm(natAt*.27+9.)-.5);
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.92,.98,1.),.75*(1.-smoothstep(.002,.012,crack)));
     float ledge=smoothstep(.34,.52,normalize(natUp).y+(natFbm(natAt*.6)-.5)*.5);
     diffuseColor.rgb=mix(diffuseColor.rgb,crown,ledge);`,
    '#f4faff'
  );

/** Cast or woven in one piece: no seams at all. */
export const seamless = (color: string, metalness: number, roughness: number) =>
  natural(
    new THREE.MeshStandardMaterial({ color, metalness, roughness, side: THREE.DoubleSide }),
    'seamless',
    '',
    '#000'
  );

/** A rock with broken faces, wide at the foot. */
export function crag(x: number, y: number, z: number, r: number, seed: string, skin: THREE.Material) {
  const random = createSeededRandom(seed);
  const cuts = Array.from({ length: 13 }, () => ({
    face: new THREE.Vector3(random() - 0.5, random() - 0.35, random() - 0.4).normalize(),
    at: 0.62 + random() * 0.3,
  }));
  const geometry = new THREE.IcosahedronGeometry(1, 12);
  const at = geometry.attributes.position as THREE.BufferAttribute;
  const p = new THREE.Vector3();
  for (let i = 0; i < at.count; i++) {
    p.fromBufferAttribute(at, i);
    for (const { face, at: deep } of cuts) {
      const over = p.dot(face) - deep;
      if (over > 0) p.addScaledVector(face, -over);
    }
    at.setXYZ(i, p.x * r * 1.15 + x, p.y * r + y, p.z * r * 0.9 + z);
  }
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, skin);
}
