import type * as THREE from 'three';

/**
 * Hull detail drawn in model space: panel seams, hatches, vents, rivets, wear and lit ports.
 * The sprite baker and the films share it, so both show the same ship.
 */
export const PLATING = /* glsl */ `
float plateHash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float plateNoise(vec2 p){ vec2 i=floor(p),u=fract(p); u=u*u*(3.-2.*u);
  return mix(mix(plateHash(i),plateHash(i+vec2(1.,0.)),u.x),mix(plateHash(i+vec2(0.,1.)),plateHash(i+1.),u.x),u.y); }
// Split a bay into unequal panels. Returns distance to the seam, panel id, position across the panel.
vec4 panelAt(vec2 p, float bay){
  vec2 cell=floor(p/bay), lo=cell*bay, size=vec2(bay); float id=plateHash(cell+3.7);
  for(int i=0;i<4;i++){
    float cut=.28+.44*plateHash(vec2(id*91.7,float(i)+.5));
    if(i>1 && plateHash(vec2(id*37.1,float(i)))<.35) break;
    bool wide=size.x>size.y*.8; float at=wide?(p.x-lo.x)/size.x:(p.y-lo.y)/size.y; bool far=at>cut;
    if(wide){ lo.x+=far?cut*size.x:0.; size.x*=far?1.-cut:cut; } else { lo.y+=far?cut*size.y:0.; size.y*=far?1.-cut:cut; }
    id=plateHash(vec2(id*57.3+(far?1.7:.3),float(i)+9.));
  }
  vec2 u=(p-lo)/size, d=min(u,1.-u)*size;
  return vec4(min(d.x,d.y),id,u);
}
vec2 plateSpace(vec3 p, vec3 n){ n=abs(n); return n.z>.45?p.xy:n.x>n.y?p.yz*vec2(1.,1.3)+17.:p.xz*vec2(1.,1.3)+41.; }
// Relief above the armour, in model units.
float plateRelief(vec2 p, float bay, float calm){
  vec4 a=panelAt(p,bay);
  float h=(a.y-.5)*.05-.11*(1.-smoothstep(.02,.10-.05*calm,a.x));
  float kind=fract(a.y*17.3)*(1.+calm*2.2);
  if(kind<.13) h-=.10*step(.16,a.x)*smoothstep(.25,.4,abs(fract(p.y*2.6)-.5));       // louvres
  else if(kind<.24) h+=.09*smoothstep(.20,.26,a.x);                                    // raised hatch
  else if(kind<.31) h-=.12*smoothstep(.22,.28,a.x);                                    // sunk bay
  vec4 fine=panelAt(p+31.,bay*.36);
  h-=.032*(1.-smoothstep(.01,.05,fine.x))*step(.45,fract(a.y*7.1))*(1.-calm);
  vec2 stud=abs(fract(p*2.4)-.5); h+=.03*(1.-smoothstep(.08,.16,length(stud)))*step(a.x,.26)*step(.12,a.x)*(1.-.7*calm);
  return h;
}
vec3 plateBump(vec3 p, vec3 n, float bay, float depth, float calm){
  vec2 e=vec2(.03,0.), q=plateSpace(p,n); float h=plateRelief(q,bay,calm);
  vec2 g=vec2(plateRelief(q+e.xy,bay,calm)-h,plateRelief(q+e.yx,bay,calm)-h)/e.x*depth;
  vec3 m=abs(n); vec3 slope=m.z>.45?vec3(g,0.):m.x>m.y?vec3(0.,g):vec3(g.x,0.,g.y);
  return normalize(n-slope+n*dot(slope,n));
}`;

export interface Plate {
  /** Size of a panel bay in model units. */
  bay?: number;
  depth?: number;
  /** 0–1: chipped edges and soot. */
  wear?: number;
  /** Lit ports: share of panels, and their colour. */
  ports?: number;
  portColour?: THREE.ColorRepresentation;
  /** 0 is dense industrial plating, 1 a smooth painted skin with fine seams. */
  calm?: number;
}

const plates = new WeakMap<THREE.Material, Required<Omit<Plate, 'portColour'>> & { portColour: THREE.Color }>();
export const plateOf = (material: THREE.Material) => plates.get(material);

export function plated<M extends THREE.MeshStandardMaterial>(
  material: M,
  { bay = 5, depth = 1, wear = 0.6, ports = 0, portColour = '#ffc27a', calm = 0 }: Plate = {}
): M {
  const settings = { bay, depth, wear, ports, calm, portColour: material.color.clone().set(portColour) };
  plates.set(material, settings);
  material.onBeforeCompile = (shader) => plateShader(shader, settings);
  material.customProgramCacheKey = () => 'plated';
  return material;
}

export function plateShader(
  shader: Pick<THREE.WebGLProgramParametersWithUniforms, 'uniforms' | 'vertexShader' | 'fragmentShader'>,
  { bay, depth, wear, ports, calm, portColour }: NonNullable<ReturnType<typeof plateOf>>
) {
  Object.assign(shader.uniforms, {
    plate: { value: [bay, depth, wear, ports] },
    portColour: { value: portColour },
    calm: { value: calm },
  });
  shader.vertexShader =
    'varying vec3 platePoint, plateFace;\n' +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nplatePoint=position; plateFace=normal;'
    );
  shader.fragmentShader =
    `varying vec3 platePoint, plateFace; uniform vec4 plate; uniform vec3 portColour; uniform float calm; uniform mat3 normalMatrix;\n${PLATING}\n` +
    shader.fragmentShader
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        vec3 plateN=normalize(plateFace);
        vec2 plateQ=plateSpace(platePoint,plateN);
        vec4 plateA=panelAt(plateQ,plate.x);
        float plateSoot=plateNoise(plateQ*.55)*.6+plateNoise(plateQ*vec2(2.6,.7))*.4;
        float plateChip=plateNoise(plateQ*7.)*.65+plateNoise(plateQ*17.)*.35;
        float plateEdge=1.-smoothstep(.05,.24,plateA.x);
        diffuseColor.rgb*=mix(.74+.44*fract(plateA.y*5.3),.93+.12*fract(plateA.y*5.3),calm);
        diffuseColor.rgb*=1.-plate.z*.62*smoothstep(.42,.86,plateSoot);
        diffuseColor.rgb*=mix(.58,.8,calm)+mix(.42,.2,calm)*smoothstep(.015,.085-.045*calm,plateA.x);
        diffuseColor.rgb*=1.+(.5-.38*calm)*plateEdge*smoothstep(.07,.12,plateA.x);
        float plateBare=plate.z*plateEdge*smoothstep(.58,.70,plateChip)*step(.05,plateA.x);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.40,.38,.37),plateBare);
        roughnessFactor=clamp(roughnessFactor+(fract(plateA.y*9.1)-.5)*.22+.28*plate.z*smoothstep(.4,.8,plateSoot)-.2*plateBare,.12,1.);`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        normal=normalize(normalMatrix*plateBump(platePoint,plateN,plate.x,plate.y,calm))*(gl_FrontFacing?1.:-1.);`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        if(plate.w>0. && fract(plateA.y*23.7)<plate.w && plateN.z>.2){
          vec2 port=abs(fract(plateQ*vec2(1.7,2.5))-.5);
          float lit=step(port.x,.24)*step(port.y,.17)*step(.3,plateA.x)*step(.35,plateHash(floor(plateQ*vec2(1.7,2.5))));
          totalEmissiveRadiance+=portColour*lit*2.4; diffuseColor.rgb*=1.-lit;
        }`
      );
}
