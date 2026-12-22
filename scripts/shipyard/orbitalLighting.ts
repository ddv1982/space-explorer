import * as THREE from 'three';
import type { livingSkin } from '../../src/shipyard/makes/veil';
import { PLATING, plateOf, plateShader } from '../../src/shipyard/plating';

/** Linear HDR panorama. A blue planetary horizon sweeps across polished panels as the ship rolls. */
export function orbitalSky() {
  const width = 512,
    height = width / 2;
  const pixels = new Float32Array(width * height * 4);
  const sun = new THREE.Vector3(-60, 48, 48).normalize();
  const planet = new THREE.Vector3(0.82, -0.5, -0.28).normalize();
  const direction = new THREE.Vector3();
  for (let y = 0; y < height; y++) {
    const lat = ((y + 0.5) / height - 0.5) * Math.PI;
    for (let x = 0; x < width; x++) {
      const lon = ((x + 0.5) / width - 0.5) * Math.PI * 2;
      direction.set(Math.cos(lon) * Math.cos(lat), Math.sin(lat), Math.sin(lon) * Math.cos(lat));
      const incidence = Math.max(0, direction.dot(sun));
      const star = 90 * incidence ** 850 + 3 * incidence ** 16;
      const altitude = direction.dot(planet) - 0.37;
      const limb = 5 * Math.exp(-Math.abs(altitude) * 32) + Math.max(0, altitude);
      const i = (y * width + x) * 4;
      pixels[i] = 0.035 + star + 0.19 * limb;
      pixels[i + 1] = 0.055 + 0.88 * star + 0.58 * limb;
      pixels[i + 2] = 0.105 + 0.73 * star + 1.4 * limb;
      pixels[i + 3] = 1;
    }
  }
  const sky = new THREE.DataTexture(pixels, width, height, THREE.RGBAFormat, THREE.FloatType);
  sky.mapping = THREE.EquirectangularReflectionMapping;
  sky.needsUpdate = true;
  return sky;
}

// One orthographic prepass gives both visible emissive radiance and the surface heights.
// Sample a spiral in model units so the same recess looks the same at every export density.
const indirect = `
  vec2 uv = gl_FragCoord.xy / bakeSize;
  float occlusion = 0.0;
  vec3 bloom = vec3(0.0);
  vec2 dir = vec2(1.0,0.0);
  for (int i=0; i<48; i++) {
    dir = mat2(-0.73737,0.67549,-0.67549,-0.73737)*dir;
    float radius = 0.15 + float(i)*0.065;
    vec2 delta = dir*radius;
    vec2 sampleUv = uv + delta/hullSize;
    float dz = (gl_FragCoord.z-texture2D(hullDepth,sampleUv).r)*depthRange;
    vec3 ray = vec3(delta,dz);
    occlusion += max(0.0,dot(normal,normalize(ray))-0.06)*(1.0-smoothstep(2.0,6.0,length(ray)));
    bloom += texture2D(emission,sampleUv).rgb * exp(-0.45*radius*radius);
  }
  float visibility = max(0.16,1.0-3.5*occlusion/48.0);
  // A thin contact shadow grounds raised panels even where the key reaches the joint.
  reflectedLight.directDiffuse *= mix(0.64,1.0,visibility);
  reflectedLight.directSpecular *= mix(0.72,1.0,visibility);
  reflectedLight.indirectDiffuse *= visibility;
  reflectedLight.indirectSpecular *= visibility;
  totalEmissiveRadiance += bloom*0.018;
  // Darken the outer bevel against a sunlit limb without expanding the silhouette.
  float lip = smoothstep(0.0,0.48,normal.z);
  reflectedLight.indirectDiffuse *= 0.48+0.52*lip;
  reflectedLight.directDiffuse *= 0.48+0.52*lip;
`;

export function createHullBake(renderer: THREE.WebGLRenderer, camera: THREE.OrthographicCamera) {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const mask = new THREE.WebGLRenderTarget(size.x, size.y, {
    type: THREE.HalfFloatType,
    depthTexture: new THREE.DepthTexture(size.x, size.y),
  });
  const materials = new Map<THREE.MeshStandardMaterial, THREE.MeshBasicMaterial>();
  function prepare(material: THREE.MeshStandardMaterial) {
    const glow = new THREE.MeshBasicMaterial({
      color: material.emissive.clone().multiplyScalar(material.emissiveIntensity),
    });
    materials.set(material, glow);
    const plate = plateOf(material);
    const skin: typeof livingSkin | undefined = material.userData.skin;
    material.onBeforeCompile = (shader) => {
      if (plate) plateShader(shader, plate);
      skin?.(shader, material);
      Object.assign(shader.uniforms, {
        hullDepth: { value: mask.depthTexture },
        emission: { value: mask.texture },
        bakeSize: { value: size },
        hullSize: { value: new THREE.Vector2(camera.right - camera.left, camera.top - camera.bottom) },
        depthRange: { value: camera.far - camera.near },
      });
      // Keep fine brushed streaks fixed to each plate during banking.
      shader.vertexShader =
        'varying vec3 localPoint;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nlocalPoint=position;');
      shader.fragmentShader =
        `varying vec3 localPoint;
        uniform sampler2D hullDepth, emission;
        uniform vec2 bakeSize, hullSize;
        uniform float depthRange;
        float alloy(vec2 p) {
          vec3 q = fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
          q += dot(q,q.yzx+33.33);
          return fract((q.x+q.y)*q.z);
        }
        ` +
        shader.fragmentShader
          .replace(
            '#include <roughnessmap_fragment>',
            `
          #include <roughnessmap_fragment>
          float grain = sin(dot(localPoint,vec3(19.2,0.78,4.2))) * sin(dot(localPoint,vec3(7.7,1.3,2.1)));
          // Stagger armour courses on the model, so markings don't swim between bank frames.
          vec2 uvPlate = vec2(localPoint.x+localPoint.z*.23,localPoint.y+localPoint.z*.61)/vec2(2.6,4.8);
          uvPlate.y += floor(uvPlate.x)*.37;
          vec2 cell = fract(uvPlate);
          vec2 edge = min(cell,1.-cell)*vec2(2.6,4.8);
          float panel = alloy(floor(uvPlate));
          float coats = ${plate || skin ? '0.' : 'smoothstep(.05,.33,roughnessFactor)'} * step(length(totalEmissiveRadiance),.01);
          float seam = 1.-smoothstep(.01,.075,min(edge.x,edge.y));
          float dust = alloy(floor(localPoint.xy*5.));
          float scratch = step(.93,dust)*smoothstep(.45,.95,panel);
          diffuseColor.rgb *= 1. + coats*((panel-.5)*.24 - .38*seam + .065*grain);
          diffuseColor.rgb += coats*scratch*.085;
          roughnessFactor = clamp(roughnessFactor + .13 * grain * metalness + coats*(.20*seam+.10*(dust-.5)),.06,1.);
        `
          )
          .replace('#include <aomap_fragment>', indirect);
    };
    return glow;
  }
  return (scene: THREE.Scene, model: THREE.Object3D) => {
    const original = new Map<THREE.Mesh, THREE.MeshStandardMaterial>();
    model.traverse((part) => {
      if (!(part instanceof THREE.Mesh)) return;
      const material = part.material;
      if (!(material instanceof THREE.MeshStandardMaterial)) throw new Error('Expected a PBR hull material');
      original.set(part, material);
      part.material = materials.get(material) ?? prepare(material);
    });
    renderer.setRenderTarget(mask);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    for (const [part, material] of original) part.material = material;
  };
}

// Visible faces need only normal.xy. Store a material response in the spare channel:
// matte through polished in [0, .65], emissive at 1. No third runtime texture.
export function createSurfacePass(renderer: THREE.WebGLRenderer, camera: THREE.OrthographicCamera) {
  const materials = new Map<THREE.MeshStandardMaterial, THREE.ShaderMaterial>();
  return (scene: THREE.Scene, model: THREE.Object3D) => {
    const originals = new Map<THREE.Mesh, THREE.MeshStandardMaterial>();
    model.traverse((part) => {
      if (!(part instanceof THREE.Mesh)) return;
      const source = part.material as THREE.MeshStandardMaterial;
      originals.set(part, source);
      let surface = materials.get(source);
      if (!surface) {
        const plate = plateOf(source);
        const emissive = source.emissiveIntensity > 0.3 && source.emissive.getHex() !== 0;
        const polish = (1 - source.roughness) * (0.54 + 0.46 * source.metalness);
        surface = new THREE.ShaderMaterial({
          uniforms: {
            plate: { value: [plate?.bay ?? 0, plate?.depth ?? 0, plate?.calm ?? 0] },
            response: { value: emissive ? 1 : Math.min(0.65, polish) },
          },
          vertexShader: `
            varying vec3 viewNormal, point, face;
            void main(){
              viewNormal=normalMatrix * normal; point=position; face=normal;
              gl_Position=projectionMatrix * modelViewMatrix * vec4(position,1.);
            }`,
          fragmentShader: `
            varying vec3 viewNormal, point, face;
            uniform mat3 normalMatrix;
            uniform float response;
            uniform vec3 plate;
            ${PLATING}
            void main(){
              vec3 n=plate.x>0.?normalMatrix*plateBump(point,normalize(face),plate.x,plate.y,plate.z):viewNormal;
              gl_FragColor=vec4(normalize(n).xy*.5+.5,response,1.);
            }`,
        });
        materials.set(source, surface);
      }
      part.material = surface;
    });
    renderer.render(scene, camera);
    for (const [part, material] of originals) part.material = material;
  };
}
