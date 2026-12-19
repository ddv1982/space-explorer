import { signals } from './recognition.ts';
import { shaderSource } from './shaderSource.ts';
import { RING } from './planetSelectors.ts';

// The shipyard packs the camera-facing normal in RG. Blue runs from matte to
// polished (0..0.65), then emissive (1). Alpha is coverage, premultiplied by WebGL.
const hullLighting = `
vec4 shadeHull(vec4 ink, vec2 uv) {
    // A combat sprite covers four source texels per axis. Supersample premultiplied
    // colour on edges for crisp rotated silhouettes; normal maps are smooth interiors
    // and already mipmapped at 4x density, so a single normal tap suffices.
    #ifdef HULL_AA
    vec2 dx = dFdx(uv) * 0.25;
    vec2 dy = dFdy(uv) * 0.25;
    ink = applyTint(0.25 * (getTexture(uv-dx-dy) + getTexture(uv+dx-dy)
        + getTexture(uv-dx+dy) + getTexture(uv+dx+dy)));
    #endif
    if (ink.a <= 0.0 || outTintEffect.a == 1.0) return ink;
    vec4 sampleData = texture2D(uNormSampler, uv);
    vec3 surface = sampleData.rgb / max(sampleData.a, 0.001);
    vec2 xy = surface.rg * 2.0 - 1.0;
    vec3 n = normalize(outInverseRotationMatrix * vec3(xy, sqrt(max(0.001, 1.0 - dot(xy, xy)))));
    float polish = min(surface.b * 1.54, 1.0);
    float hot = smoothstep(0.69, 0.96, surface.b);
    vec3 base = ink.rgb / ink.a;
    vec3 colour = base * uAmbientLightColor;
    float shininess = mix(9., 64., polish);
    vec3 specTint = mix(vec3(0.55), base + 0.28, 0.55);
    for (int i = 0; i < kMaxLights; ++i) {
        if (i >= uLightCount) break;
        Light lamp = uLights[i];
        vec3 ray = lamp.position - vec3(gl_FragCoord.xy, 0.0);
        float radius = max(1.0, lamp.radius * uCamera.w);
        float distSq = dot(ray, ray);
        float radSq = radius * radius;
        if (distSq >= radSq) continue;
        float falloff = 1.0 - distSq / radSq;
        vec3 l = ray * inversesqrt(max(distSq, 1e-6));
        float facing = max(dot(n, l), 0.0);
        if (facing <= 0.0) continue;
        vec3 halfVector = normalize(l + vec3(0., 0., 1.));
        float highlight = pow(max(dot(n, halfVector), 0.0), shininess);
        float rim = (1.0 - n.z) * facing;
        colour += lamp.color * lamp.intensity * falloff *
            (base * facing * 0.83 + polish * (specTint * highlight * 1.18 + 0.3 * rim));
    }
    // Soft sky fill on side and lower bevels. Keep the upper key and the dark outer lip.
    colour += vec3(.15,.24,.32) * (.46 + .54 * max(0., n.y)) * (1. - n.z);
    return vec4(mix(colour, base * 1.12, hot) * ink.a, ink.a);
}`;

// One bounded quad over the surface, below the near rings. The same program also
// renders distant atmospheres without sampling the regional sheet.
const light = (hue: number) => `vec3(${hue >> 16}.,${(hue >> 8) & 255}.,${hue & 255}.)/255.`;
const atmosphere = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 outTexCoord;
uniform sampler2D uWind;
uniform sampler2D uRegion;
uniform vec4 uSun;     // unit light vector, cloudiness
uniform vec4 uRing;    // plane normal, incidence
uniform vec4 uWorld;   // mirror, exposure, field type, signal strength
uniform vec4 uTime;    // wind, cyclone rotation, intensity, regional emission
uniform vec4 uCue; // sector, lead time or blade phase, bearing, site response
uniform vec4 uCell;    // terrain swell, distance, span, aspect
uniform vec4 uTint;    // regional hue, coverage
uniform vec4 uStrike;  // cell position, energy, fork seed
uniform vec4 uAir;     // high-cloud colour, atmospheric shear
uniform vec4 uRot;     // cos(lat), sin(lat), cos(-cell), sin(-cell)

mat2 rotateBy(float a){
 float c=cos(a),s=sin(a);
 return mat2(c,s,-s,c);
}
vec2 rotateCS(vec2 cs,vec2 v){
 return vec2(cs.x*v.x-cs.y*v.y,cs.y*v.x+cs.x*v.y);
}
// The power-of-two wind map wraps in hardware. fract() here would invalidate
// derivatives at every tile boundary, drawing seams in the mipmapped clouds.
vec3 wind(vec2 p){return texture2D(uWind,p).rgb;}
float band(float r,float a,float b){
 return smoothstep(a,a+8.,r)*(1.-smoothstep(b-8.,b,r));
}
float transmission(vec3 n){
 if(uRing.w==0.)return 1.;
 float t=-dot(n,uRing.xyz)/uRing.w;
 if(t<=0.)return 1.;
 float r=length(n+t*uSun.xyz)*${RING.radius / RING.span};
 return 1.-.37*((${RING.bands.map(([inner, outer]) => 'band(r,' + inner + '.,' + outer + '.)').join('+')})*(r>680.?.46:smoothstep(462.,540.,r)));
}
void main(){
 vec2 p=(vec2(outTexCoord.x,1.-outTexCoord.y)*2.-1.)*vec2(uWorld.x,1.)*(uWorld.z==4.?1.16:1.01);
 float rr=dot(p,p);
 float field=uWorld.z;
 if(rr>1. && field!=4.)discard;
 float z=sqrt(max(.0,1.-rr));
 vec3 n=vec3(p,z);
 float sun=dot(n,uSun.xyz);
 float day=sun>0.?sqrt(sun)*transmission(n):0.;
 float edge=1.-smoothstep(.988,1.,rr);
 float t=uTime.x;
 vec4 layer=vec4(0.);
 // Two pressure levels travel at different speeds on a curved surface.
 if(uSun.w>0. && edge>0.){
   vec2 q=rotateCS(uRot.xy,p);
   vec2 map=vec2(q.x/(.66+z),asin(clamp(q.y,-1.,1.)))*.55;
   vec2 low=map*vec2(1.,uAir.w);
   low.x+=t*.006+.033*sin(t*.097+q.y*11.);
   vec2 curl=wind(low*.63+vec2(.001*t,0.)).gb-.5;
   low+=curl*vec2(.106,.06);
   vec3 deck=wind(low);
   vec3 high=wind(map*vec2(1.62,2.1)+curl*.12+vec2(.011*t,.002*t));
   float density=deck.r*.79+high.r*.38+.15*(deck.g-.5);
   float cover=smoothstep(.43,.88,density)*uSun.w*edge;
   float haze=smoothstep(.54,.91,high.r)*.35*uSun.w*edge;
   float shade=day>0.?wind(low+uSun.xy*(.004+.008*(1.-day))).r:0.;
   float shadow=smoothstep(.44,.8,shade)*.43*uSun.w*edge*day;
   float alpha=cover+haze*(1.-cover);
   vec3 snow=uAir.rgb*(.06+day*(.8+.45*(deck.r-shade)+.22*high.r));
   // Reuse the cloud shadow to separate thick blue interiors from
   // thin sunlit edges. Preserve portraits and the Mira and Omega skies.
   if(uTint.w>0. && uCue.x>0. && uCue.x!=2. && uCue.x!=10.){
     float thickness=smoothstep(.48,.98,density+.18*shade);
     float silver=(1.-thickness)*max(0.,deck.r-shade)*day;
     snow=mix(snow,snow*vec3(.69,.8,.93),thickness*(1.-.6*day));
     snow+=silver*vec3(.5,.4,.22);
   }
   layer=vec4(snow*alpha,alpha+shadow*(1.-alpha));
   // The reflection follows a high cloud contour inside the limb.
   // The only rideable belt is the separate foreground object.
   if(uTint.w>0. && uCue.x==1.){
     float fold=abs(q.y-.29+.19*q.x*q.x+.062*curl.g+.038*sin(12.*q.x));
     float shape=1.-smoothstep(.0,.038,fold);
     float front=1.-smoothstep(.0,.26,abs(q.x+.86-1.08*(1.-uCue.w)));
     float swell=.26+.36*uWorld.w+.27*uCell.x+1.6*front*uCue.w;
     layer.rgb+=uTint.rgb*swell*(shape+.26*exp(-fold*10.))*(.21*edge+alpha)*(1.-smoothstep(-.24,.15,q.x));
   }
 }
 // Tangent frame at the centre of a weather system. Differential rotation
 // winds the eyewall faster than the outer rain bands.
 if(uTint.w>0.){
   vec2 local=rotateCS(uRot.zw,p)+vec2(uCell.y,0.);
   vec2 uv=vec2(-local.y,local.x/uCell.w)/uCell.z;
   float radius=length(uv);
   if(radius<1.){
     vec2 flow=wind(.37*uv+vec2(t*.012,-.006*t)).rg-.5;
     if(field==1.){
       float turn=-uTime.y-.76*sin(t*.31+radius*5.)*radius-.22*sin(t*.7)*exp(-9.*radius*radius);
       uv=rotateBy(turn)*uv*(1.+.037*sin(radius*13.-t*.52))+flow*.092*radius;
     }else{
       uv+=flow*vec2(.095,.12)+vec2(.047*sin(t*.28+uv.y*5.),.025*cos(t*.46+uv.x*4.));
     }
     vec2 tile=clamp(.5+.5*uv,.002,.998);
     vec4 base=texture2D(uRegion,tile*vec2(.5,1.));
     vec4 glow=texture2D(uRegion,vec2(.5+.5*tile.x,tile.y));
     float a=(1.-smoothstep(.84,1.,radius))*uTint.w*uTime.z;
     if(field!=4.)a*=edge;
     if(uCue.x==6.)a*=1.-uCue.w*.73;
     bool luminous=field>=2.;
     vec3 colour=(base.rgb*(luminous?1.:.29+.82*day)+glow.rgb*uTime.w)*uTint.rgb;
     // A hint of the approaching terrain travels through the weather
     // painting. Keep the opaque limb and the playable field separate.
     if(uCell.x>.001){
       // Paint within the existing cloud alpha. Never project a second piece of cover.
       float site=uCue.x, lead=uCue.y;
       vec2 q=vec2(uv.x*uCue.z,uv.y);
       float sweep=q.x+.3*lead-.58;
       float light=1.-smoothstep(.0,.48,abs(sweep));
       if(site==1. || site==7.){
         float band=q.y+.32*q.x+.15*sin(4.*q.x+flow.x)+.14*lead-.34;
         light=exp(-abs(band)*8.);
         if(site==7.)light*=.63+.37*cos(lead*3.14);
       }else if(site==2. || site==3.){
         float seam=abs(flow.x+.35*sweep+.08*sin(q.y*13.));
         light=1.-smoothstep(.0,.12,seam);
       }else if(site==4.){
         vec2 axis=rotateCS(vec2(uRot.z,-uRot.w),local);
         vec2 arm=rotateBy(-lead)*vec2(axis.x*uWorld.x,axis.y)/uCell.z;
         light=(.25+.75*smoothstep(.22,.62,abs(arm.x)))*exp(-6.*abs(arm.y));
       }else if(site==5. || site==11.){
         light=pow(.5+.5*cos(17.*q.y/(1.4+q.x)+lead),3.);
       }else if(site==9. || site==14.){
         light*=.6+.4*cos(32.*q.x+6.*q.y);
       }else if(site==12.){
         light=exp(-9.*abs(abs(q.x)-.13*abs(lead)));
       }else if(site==13.){
         light=exp(-8.*abs(q.y-.48*sweep*sweep+.27));
       }
       colour+=uCell.x*uTint.rgb*(.12+.96*light)*(.31*base.rgb+glow.rgb);
     }
     layer=layer*(1.-(luminous?0.:a*base.a))+vec4(colour*a,luminous?0.:base.a*a);
   }
 }
 // The final dust clears around an asymmetric pair of windows.
 // Scale in projected planet radii and mirror with the painted scar.
 if(uTint.w>0. && uCue.w>0.){
   if(uCue.x==6.){
     vec2 b=p+vec2(.72,.12);
     float big=length(b*vec2(.67,1.));
     float small=length((b-vec2(.09,-.025))*vec2(.78,1.));
     float lamps=1.-smoothstep(.0,.031,big)+.86*(1.-smoothstep(.0,.019,small));
     float haze=exp(-19.*big)+.61*exp(-26.*small);
     layer.rgb+=${light(signals.beacon.hue)}*edge*uCue.w*(.76+.65*uWorld.w)*(lamps+.31*haze);
   }else if(uCue.x==11.){
     // A flash from below, through the ochre dust, after a ruin breaks.
     vec2 b=(p+vec2(.57,.3))*vec2(1.,4.);
     layer.rgb+=${light(signals.garden.hue)}*edge*uCue.w*.39*(1.-smoothstep(.0,.43,length(b)));
   }
 }
 // Discharges light only the cloud underneath them. A different ridge is
 // selected for each cell, with thin offshoots on either side of the main bolt.
 if(uStrike.z>0. && edge>0. && dot(p-uStrike.xy,p-uStrike.xy)<.18){
   vec2 cell=rotateCS(uRot.zw,p-uStrike.xy);
   vec2 d=vec2(-cell.y,cell.x*1.4);
   float fog=exp(-dot(d,d)*48.);
   vec3 spark=wind(d*1.34+uStrike.w);
   float centre=.043*(spark.b-.5)+.1*(wind(vec2(d.x*.72,uStrike.w)).g-.5);
   float fork=abs(abs(d.y-centre)-abs(d.x)*(.32+.39*spark.g));
   float bolt=exp(-abs(d.y-centre)*370.)+.62*exp(-fork*465.);
   layer.rgb+=vec3(.57,.76,1.)*(bolt+.52+.37*spark.r)*fog*uStrike.z*edge;
 }
 gl_FragColor=layer*uWorld.y;
}`;

export const shaders = { hullLighting: shaderSource(hullLighting), atmosphere: shaderSource(atmosphere) };
