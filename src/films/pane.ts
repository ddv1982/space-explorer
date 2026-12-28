import * as THREE from 'three';
import { NOISE } from './sky';

export function createPane(glove: THREE.Texture) {
  const uniforms = {
    glove: { value: glove },
    aspect: { value: 1 },
    beat: { value: 0 },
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
      fragmentShader: /* glsl */ `varying vec2 at; uniform float aspect, beat, voice, clock; uniform sampler2D glove; ${NOISE}
        float ridge(vec2 p,float f){
          float n=n3(vec3(p*f,f+3.));
          return pow(1.-abs(n*2.-1.),4.);
        }
        void main(){
          vec2 p=vec2(at.x*aspect,at.y)*.5/min(1.,aspect*1.52);
          vec2 uv=(p-vec2(.02,.31))/vec2(.64,.96)+vec2(.5,1.);
          float rim=length(at*vec2(.86,.92));
          float lace=fbm3(vec3(p*6.,1.));
          vec2 vein=p+vec2(lace,-lace)*.12;
          float grain=.53*ridge(vein,14.)+.32*ridge(vein,41.)+.22*ridge(vein,120.);
          float thick=clamp(.61+.28*smoothstep(.15,1.1,rim)+.78*(lace-.5)+.38*grain,0.,.99);
          // Sample the contact pose even after the moving glove has left the glass.
          float press=smoothstep(.35,.52,beat);
          float pad=smoothstep(.49,.57,uv.y)*smoothstep(.0,.08,beat-.35-.24*(1.-uv.y));
          float melt=smoothstep(.56,1.,beat);
          float drip=pow(n3(vec3(p.x*33.,p.y*2.+clock*.34,6.)),4.)*melt*(1.-smoothstep(.5,.8,uv.y));
          vec2 wet=uv+vec2(.007*(lace-.5),drip*.23);
          float contact=textureLod(glove,wet,2.4).a;
          float bleed=textureLod(glove,wet,4.+melt*2.7).a*(1.-smoothstep(.97,1.045,uv.y));
          float clear=pad*clamp(contact*.91+bleed*melt*1.35,0.,1.);
          float edge=4.*bleed*(1.-bleed)*pad;
          float a=thick*(1.-clear);
          vec3 ice=mix(vec3(.012,.036,.075),vec3(.39,.66,.85),grain*.39+lace*.31);
          vec3 glow=vec3(1.,.51,.18)*voice;
          vec3 col=ice*a+glow*(.17*grain*a+.08*edge);
          vec2 drops=vec2(p.x*39.,p.y*16.+clock*.55);
          vec2 bead=fract(drops)-.5;
          float radius=length(bead*vec2(1.,1.35));
          col+=clear*melt*step(.74,h31(vec3(floor(drops),3.)))*smoothstep(.06,.13,radius)*(1.-smoothstep(.13,.19,radius))*max(.0,bead.y)*2.;
          float strut=abs(at.x)-(.87+.09*at.y);
          float sill=-at.y-.81-.12*at.x*at.x;
          float frame=smoothstep(-.015,.035,max(strut,sill));
          vec3 rail=vec3(.006,.011,.024)+vec3(.07,.16,.2)*exp(-abs(max(strut,sill)-.05)*82.);
          col=mix(col,rail,frame);
          a=mix(a,1.,frame);
          float reach=smoothstep(.075,.35,beat);
          float lift=smoothstep(.54,.79,beat);
          float away=1.-reach+lift;
          vec2 hand=uv+vec2(-.28,1.15)*away;
          hand.x+=(hand.y-.48)*.24*away;
          hand.y+=.045*(1.-press+lift)*(1.-smoothstep(.45,.88,hand.y));
          // On tall screens ease the sleeve towards the last texel instead of smearing it below the cuff.
          if(hand.y<.15) hand.y=.15/(2.-hand.y/.15);
          vec4 ink=texture2D(glove,hand);
          ink.a*=1.-smoothstep(.83,1.,away);
          vec3 suit=ink.rgb*(.82+.42*voice)+glow*.11*smoothstep(.47,1.,hand.y)*press;
          col=mix(col,suit,ink.a);
          gl_FragColor=vec4(col,mix(a,1.,ink.a));
        }`,
    })
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 10;
  return { mesh, uniforms };
}
