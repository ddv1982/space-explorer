import * as THREE from 'three';
import { NOISE } from './sky';
import { screenPass } from './stage';

interface GlobeOptions {
  /** Dark ground, bright ground and cloud. */
  low: THREE.ColorRepresentation;
  high: THREE.ColorRepresentation;
  cloud: THREE.ColorRepresentation;
  air: THREE.ColorRepresentation;
  /** Towns on the night side. Leave out for an empty world. */
  lamps?: THREE.ColorRepresentation;
}

/** A world seen from orbit. Its surface is painted once; daylight, air and lamps are live. */
export function createGlobe(renderer: THREE.WebGLRenderer, radius: number, sun: THREE.Vector3, look: GlobeOptions) {
  const skin = new THREE.WebGLRenderTarget(2048, 1024, {
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
  });
  skin.texture.wrapS = THREE.RepeatWrapping;
  skin.texture.anisotropy = 8;
  // Red is height, green cloud, blue the towns.
  const paint = screenPass(
    /* glsl */ `varying vec2 at; ${NOISE}
    void main(){
      float lon=at.x*6.28318, lat=(at.y-.5)*3.14159;
      vec3 d=vec3(cos(lat)*cos(lon),sin(lat),cos(lat)*sin(lon));
      vec3 w=vec3(fbm3(d*5.+3.),fbm3(d*5.+19.),fbm3(d*5.+47.))-.5;
      float land=fbm3(d*7.+w*1.6);
      float ridge=1.-abs(2.*fbm3(d*21.+w*3.)-1.);
      float cloud=smoothstep(.47,.72,fbm3(d*vec3(6.,13.,6.)+w*4.2+8.))*(.55+.45*fbm3(d*46.+w*9.));
      float street=smoothstep(.6,.72,fbm3(d*17.+90.))*(smoothstep(.62,.8,n3(d*260.))+.5*smoothstep(.72,.9,n3(d*520.)));
      gl_FragColor=vec4(clamp(land*.72+.34*(ridge-.5)+.12,0.,1.),cloud,street,1.);
    }`,
    {}
  );
  paint.draw(renderer, skin);
  renderer.setRenderTarget(null);
  paint.material.dispose();
  const uniforms = {
    skin: { value: skin.texture },
    sun: { value: sun },
    low: { value: new THREE.Color(look.low) },
    high: { value: new THREE.Color(look.high) },
    cloud: { value: new THREE.Color(look.cloud) },
    air: { value: new THREE.Color(look.air) },
    lamps: { value: new THREE.Color(look.lamps ?? 0) },
    day: { value: 2.2 },
    drift: { value: 0 },
  };
  const vertexShader = `varying vec2 at; varying vec3 n, v, e, r;
    void main(){ at=uv; n=normalize(mat3(modelMatrix)*normal); vec4 p=modelMatrix*vec4(position,1.); v=normalize(cameraPosition-p.xyz);
      vec3 q=mat3(modelMatrix)*vec3(0.,1.,0.); e=normalize(cross(q,n)); r=cross(n,e); gl_Position=projectionMatrix*viewMatrix*p; }`;
  const ground = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 192, 96),
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader: /* glsl */ `varying vec2 at; varying vec3 n, v, e, r;
        uniform sampler2D skin; uniform vec3 sun, low, high, cloud, air, lamps; uniform float day, drift;
        void main(){
          vec2 q=vec2(1./2048.,0.); vec3 s=texture2D(skin,at).rgb; vec2 over=at+vec2(drift,0.);
          float hx=texture2D(skin,at+q.xy).r-texture2D(skin,at-q.xy).r, hy=texture2D(skin,at+q.yx*2.).r-texture2D(skin,at-q.yx*2.).r;
          vec3 m=normalize(n-(e*hx+r*hy)*2.6);
          float c=texture2D(skin,over).g, shade=texture2D(skin,over+vec2(dot(sun,e),dot(sun,r))*.0022).g;
          float up=dot(n,sun), light=smoothstep(-.12,.28,up)*max(0.,dot(m,sun)*.86+.14);
          vec3 lit=mix(vec3(1.),vec3(1.,.52,.26),exp(-max(0.,up)*6.));
          vec3 col=mix(low,high,smoothstep(.3,.72,s.r))*light*(1.-.62*shade);
          col=mix(col,cloud*smoothstep(-.1,.34,up)*(.5+.5*max(0.,up)),c*.92)*lit*day;
          col+=lamps*s.b*(1.-smoothstep(-.16,.06,up))*(1.-.8*c);
          float rim=1.-max(0.,dot(n,v));
          col=mix(col,air*smoothstep(-.3,.4,up)*lit*1.5,.82*pow(rim,3.2)); col+=air*pow(rim,5.)*smoothstep(-.35,.3,up)*.9;
          gl_FragColor=vec4(col,1.);
        }`,
    })
  );
  const halo = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 1.028, 128, 64),
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fragmentShader: /* glsl */ `varying vec3 n, v; uniform vec3 sun, air;
        void main(){ float g=max(0.,-dot(n,v)); float up=dot(n,sun);
          vec3 c=mix(vec3(1.,.5,.24),vec3(1.),smoothstep(-.05,.3,up))*air;
          gl_FragColor=vec4(c*pow(g*3.6,2.4)*smoothstep(-.32,.22,up)*.8,1.); }`,
    })
  );
  const mesh = new THREE.Group().add(ground, halo);
  return { mesh, uniforms, dispose: () => skin.dispose() };
}
