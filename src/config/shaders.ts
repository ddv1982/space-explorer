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
    float plate = smoothstep(.10,.52,max(base.r,max(base.g,base.b)));
    vec3 colour = base * uAmbientLightColor * (.76 + .58 * plate);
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
            (base * facing * .88 + polish * (specTint * highlight * 1.46 + .62 * rim));
    }
    // A cold reflected horizon catches polished, sloping armour but not the black lip.
    float bevel = 1. - n.z;
    float reflection = max(0., 1. - abs(n.y + .42) * 3.8);
    colour += bevel * plate * (vec3(.41,.66,.91) * (.62 + .38 * max(0., n.y))
        + vec3(.32,.54,.73) * polish * reflection * reflection * n.z * 3.);
    colour = mix(colour, base * 1.28, hot);
    vec3 peak = max(colour - .84, 0.);
    return vec4((colour - peak + peak / (1. + 6.25 * peak)) * ink.a, ink.a);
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
uniform vec4 uCue; // sector, lead time, blade phase or clamp ordinate, bearing, site response
uniform vec3 uSignature; // width, reach and contrast in the tangent frame
uniform vec4 uCell;    // terrain swell, distance, span, aspect
uniform vec4 uTint;    // regional hue, coverage
uniform vec4 uStrike;  // cell position, energy, fork seed
uniform vec4 uTransit; // umbra position and radius, sun bearing along the limb
uniform vec4 uAir;     // high-cloud colour, atmospheric shear
uniform vec3 uNight;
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
 float vapour=0.;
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
   vapour=smoothstep(.32,.89,density);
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
     float swell=.36+.27*uCell.x+1.6*front*uCue.w;
     layer.rgb+=uTint.rgb*swell*(shape+.26*exp(-fold*10.))*(.21*edge+alpha)*(1.-smoothstep(-.24,.15,q.x));
   }
 }
 // Keep scattered light under the regional cues. Use the existing wind
 // sample to break the twilight line along the cloud tops.
 if(uCue.x>0. && edge>0.){
   float night=1.-smoothstep(-.23,.12,sun);
   float limb=1.-z;
   float shell=limb*limb;
   float dusk=1.-smoothstep(.0,.21,abs(sun));
   vec3 air=mix(mix(uAir.rgb,uTint.rgb,.49),uNight,night);
   layer.rgb+=edge*(air*shell*(.09+.27*shell)*(.38+.78*uSun.w)
       +uNight*night*vapour*.105+vec3(1.,.48,.21)*dusk*(.041+.15*vapour)*limb*uSun.w);
 }
 // Tangent frame at the centre of a weather system. Differential rotation
 // winds the eyewall faster than the outer rain bands.
 if(uTint.w>0.){
   float site=uCue.x, phase=uCue.y, activeSite=uCue.w;
   float width=uSignature.x, reach=uSignature.y, contrast=uSignature.z;
   float reveal=max(uCell.x,activeSite);
   vec2 local=rotateCS(uRot.zw,p)+vec2(uCell.y,0.);
   vec2 uv=vec2(-local.y,local.x/uCell.w)/uCell.z;
   float radius=length(uv);
   // Nacre parts the cloud deck at the clamp's projected height, even
   // when the clamp is far outside the little regional weather cell.
   float shelf=1.;
   if(site==13. && activeSite>0.){
     float gap=abs(p.y-phase+.055*sin(p.x*7.)-.036*p.x*p.x);
     shelf=mix(1.-contrast,1.,smoothstep(width,reach,gap));
     layer*=shelf;
   }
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
     // Wind distorts the fractured ice. The rotor uses the original
     // tangent frame for alignment with its actual blades.
     vec2 q=vec2(uv.x*(uCue.z==0.?1.:uCue.z),uv.y);
     float mask=1.-smoothstep(.66,1.,radius);
     if(site==2.){
       // A translucent dark moat separates the cyclone and the outer ice.
       float gap=smoothstep(width*.66,width,radius)*(1.-smoothstep(.63,reach,radius));
       colour*=1.-gap*contrast;
       colour+=uTint.rgb*activeSite*(1.-smoothstep(.0,.08,abs(radius-width)))*.32;
       layer.rgb*=1.-gap*.28;
     }else if(site==3.){
       float vein=abs(q.y+flow.x*.32+reach*sin(q.x*4.));
       float split=mask*activeSite*(1.-smoothstep(.0,width,vein));
       layer*=1.-contrast*split;
       a*=1.-.6*split;
       if(activeSite>.99){
         float sparks=smoothstep(.15,.43,flow.y+.13*sin(q.x*54.));
         colour+=vec3(1.,.72,.35)*sparks*split*1.35;
       }
     }else if(site==4. && reveal>.0){
       vec2 axis=rotateCS(vec2(uRot.z,-uRot.w),local);
       vec2 arm=rotateBy(-phase)*vec2(axis.x*uWorld.x,axis.y)/uCell.z;
       float gap=mask*reveal*smoothstep(.05,reach,abs(arm.y))*(1.-smoothstep(.0,width,abs(arm.x)));
       layer*=1.-contrast*gap;
       a*=1.-gap;
     }else if(site==5. && uCell.x>.001 && activeSite==0.){
       float stem=q.y+.19*q.x+.14*flow.x;
       float twig=abs(stem)-reach*max(0.,q.x+.24);
       float line=min(abs(stem),abs(twig)+.08*max(0.,-q.x-.24));
       colour+=uTint.rgb*mask*reveal*contrast*(1.-smoothstep(.0,width,line));
     }else if(site==7.){
       // No distant belt on the visitor pass. Only the approaching
       // storm gathers into a single violet fold above the gas bands.
       float fold=abs(q.y+reach*q.x+.09*sin(5.*q.x+flow.x));
       a*=contrast*uCell.x*(1.-smoothstep(width,2.*width,fold));
     }else if(site==8.){
       // A stationary silver edge. Cast no secondary moving shadow.
       float rim=1.-smoothstep(.0,width,abs(z-reach));
       colour*=contrast*(.58+rim);
       luminous=true;
     }else if(site==9. && activeSite>.0){
       float slit=activeSite*mask*(1.-smoothstep(width,width*1.8,abs(q.y-.07*q.x)));
       slit*=1.-smoothstep(.55,reach,abs(q.x));
       colour*=1.-contrast*slit;
       layer.rgb*=1.-contrast*slit;
     }else if(site==10.){
       // Recess the background vortex behind the single playable lens.
       colour*=1.-contrast*(1.-smoothstep(width,reach,radius));
     }else if(site==12. && reveal>.0){
       float split=abs(abs(q.x)-reach*(.45+.32*q.y))+.09*abs(flow.x);
       float glint=mask*reveal;
       layer.rgb*=1.-glint*.32;
       colour*=1.-glint*.5;
       colour+=uTint.rgb*contrast*glint*(1.-smoothstep(.0,width,split));
     }else if(site==13.){
       a*=shelf;
     }else if(site==14.){
       float seam=abs(fract((q.x+.17*q.y)/reach)-.5);
       colour*=1.-contrast*(.65+.35*reveal)*(1.-smoothstep(width,width*2.7,seam));
     }else if(uCell.x>.001 && (site==1. || site==6. || site==11.)){
       float light=1.-smoothstep(.0,.48,abs(q.x+.3*phase-.58));
       if(site==1.){
         float band=q.y+.32*q.x+.15*sin(4.*q.x+flow.x)+.14*phase-.34;
         light=exp(-abs(band)*8.);
       }else if(site==11.){
         light=pow(.5+.5*cos(17.*q.y/(1.4+q.x)+phase),3.);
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
 if(uTransit.z>0. && sun>0.){
   if(uTransit.y>0.){
     // Project into the plane perpendicular to the actual light baked into
     // the terrain. The penumbra stretches across slopes near the terminator.
     vec3 tangent=vec3(-.581,.814,0.);
     vec2 plane=vec2(dot(tangent,n),dot(cross(tangent,uSun.xyz),n));
     vec2 delta=plane-vec2(uTransit.x,.56);
     float r=uTransit.y*uTransit.y;
     float umbra=(1.-smoothstep(.46*r,1.95*r,dot(delta,delta)))*edge*smoothstep(.0,.28,sun);
     layer=mix(layer,vec4(.013,.023,.064,1.),umbra*.4);
   }
   // Thin grazing light over the crest and a broader, broken silver
   // lining on the windward cloud bank. Neither changes terrain cues.
   float grazing=smoothstep(.68,.99,dot(-p,uTransit.zw));
   float fringe=1.-smoothstep(.08,.36,z);
   layer.rgb+=uTint.rgb*grazing*edge*fringe*(.12+.16*vapour);
 }
 // Keep the fork beneath the deck. Thick cloud hides the filament,
 // spreading its light into the surrounding banks at the moving wind UV.
 if(uStrike.z>0. && edge>0. && dot(p-uStrike.xy,p-uStrike.xy)<.18){
   vec2 cell=rotateCS(uRot.zw,p-uStrike.xy);
   vec2 d=vec2(-cell.y,cell.x*1.4);
   float fog=exp(-dot(d,d)*48.);
   vec3 spark=wind(d*1.34+uStrike.w);
   float centre=.043*(spark.b-.5)+.1*(wind(vec2(d.x*.72,uStrike.w)).g-.5);
   float fork=abs(abs(d.y-centre)-abs(d.x)*(.32+.39*spark.g));
   float bolt=exp(-abs(d.y-centre)*370.)+.62*exp(-fork*465.);
   float flash=bolt*(.89-.68*vapour)+(.24+.54*vapour)*(.6+.58*spark.r);
   layer.rgb+=mix(vec3(.46,.61,1.),uTint.rgb,.27)*flash*fog*uStrike.z*edge;
 }
 gl_FragColor=layer*uWorld.y;
}`;

export const shaders = { hullLighting: shaderSource(hullLighting), atmosphere: shaderSource(atmosphere) };
