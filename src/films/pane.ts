import * as THREE from 'three';
import { NOISE } from './sky';

/** The canopy from the inside: frost across the whole view, and the print a warm hand leaves in it. */
export function createPane() {
  const uniforms = {
    aspect: { value: 1 },
    touch: { value: 0 },
    melt: { value: 0 },
    voice: { value: 0 },
    clock: { value: 0 },
  };
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'varying vec2 at; void main(){ at=position.xy; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: /* glsl */ `varying vec2 at; uniform float aspect, touch, melt, voice, clock; ${NOISE}
        float limb(vec2 p, vec2 a, vec2 b, float ra, float rb){ vec2 q=p-a, d=b-a; float t=clamp(dot(q,d)/dot(d,d),0.,1.); return length(q-d*t)-mix(ra,rb,t); }
        float blend(float a, float b, float k){ float t=max(k-abs(a-b),0.)/k; return min(a,b)-t*t*k*.25; }
        // A right hand, fingers a little apart. Pressed skin never touches everywhere.
        float hand(vec2 p){
          float d=limb(p,vec2(-.050,-.085),vec2(.055,-.075),.088,.080);
          d=blend(d,limb(p,vec2(-.070,.010),vec2(.060,.000),.050,.044),.06);
          d=blend(d,limb(p,vec2(-.098,.085),vec2(-.142,.232),.029,.024),.012);
          d=blend(d,limb(p,vec2(-.036,.100),vec2(-.048,.290),.031,.025),.012);
          d=blend(d,limb(p,vec2(.026,.094),vec2(.042,.268),.030,.024),.012);
          d=blend(d,limb(p,vec2(.084,.062),vec2(.126,.190),.026,.020),.012);
          return blend(d,limb(p,vec2(-.120,-.080),vec2(-.232,.035),.040,.027),.05);
        }
        // Frost grows in feathers: fine ridges, bent by a slower flow.
        float ridge(vec2 p, float f){ vec2 w=vec2(n3(vec3(p*f*.45,f)),n3(vec3(p*f*.45+9.,f)))-.5;
          float a=1.-abs(2.*n3(vec3((p+w*1.5/f)*f,f+3.))-1.); return a*a*a; }
        void main(){
          float tall=min(1.,aspect); vec2 p=vec2(at.x*aspect,at.y)*.5/mix(1.,tall,.55);
          float rim=length(at*vec2(.86,.92));
          float grain=.42*ridge(p,9.)+.36*ridge(p+3.,23.)+.30*ridge(p+7.,58.)+.22*ridge(p+5.,140.), sheet=fbm3(vec3(p*3.2,1.));
          float thick=clamp(.74+.30*smoothstep(.2,1.1,rim)+.75*(sheet-.5)+.30*(grain-.4),0.,.985);
          vec2 c=mat2(.985,.174,-.174,.985)*(p-vec2(.015,-.035)); float d=hand(c)+.010*(fbm3(vec3(p*24.,4.))-.5);
          // First the skin, then its warmth runs outwards and the drops run down.
          float skin=touch*(1.-smoothstep(-.010,.012,d))*(.80+.20*(1.-smoothstep(.3,.7,fbm3(vec3(p*34.,2.)))));
          float drop=pow(n3(vec3(p.x*26.,p.y*1.5+clock*.05,6.)),3.)*step(c.y,.1);
          float warm=melt*(1.-smoothstep(-.03,.17*melt+.02,d-drop*.16*melt));
          float clear=clamp(max(skin,warm*.92),0.,1.);
          float a=thick*(1.-clear);
          // Light from outside catches in the crystals, most where the ice is thinnest.
          float edge=exp(-abs(d)*46.)*touch, near=exp(-length(p)*2.6);
          vec3 ice=mix(vec3(.010,.040,.066),vec3(.20,.40,.52),clamp((grain*.85+.30*smoothstep(.45,1.2,rim))*mix(.35,1.15,smoothstep(.35,.62,sheet))*thick,0.,1.));
          vec3 glow=vec3(1.,.55,.22)*voice*(near*(.16+.80*grain)*.85+edge*.60*(.4+grain));
          // Struts of the canopy, close and out of focus.
          float bar=(1.-smoothstep(.0,.055,abs(abs(at.x)-(.93+.05*at.y))-.045))*step(1.,aspect);
          float sill=(1.-smoothstep(-.98,-.80,at.y+.05*at.x*at.x));
          float frame=clamp(max(bar,sill),0.,1.);
          vec3 col=ice*a+glow*max(a,.06*clear);
          gl_FragColor=vec4(mix(col,vec3(.006,.010,.014)+glow*.05,frame),mix(a*.96,1.,frame));
        }`,
    })
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 10;
  return {
    mesh,
    draw(aspect: number, touch: number, melt: number, voice: number, clock: number) {
      uniforms.aspect.value = aspect;
      uniforms.touch.value = touch;
      uniforms.melt.value = melt;
      uniforms.voice.value = voice;
      uniforms.clock.value = clock;
    },
  };
}
