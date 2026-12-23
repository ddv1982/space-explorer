// The same world projection keeps the masonry planted when a dune
// moves or a suspended chassis rises. uRig.y is the local axle baseline.
export const geology = `
if(world==WORLD_BEACON || world==WORLD_WINDOWS || world==WORLD_GRAVITY){
  vec2 street=vec2(uRig.x+uv.x*uRig.z*uLight.w,uRig.y+uRig.w+(uv.y-1.)*uRig.z);
  float near=street.x-uTrail.w;
  vec3 amber=vec3(1.,.51,.16);
  if(world==WORLD_BEACON){
    // Sandstone houses with overhanging stepped cornices. The last belts
    // of sand slip off the roofs as the moving dune loses height.
    float town=1.-smoothstep(530.,1140.,abs(street.x-11180.));
    float id=floor(street.x/158.);
    float row=fract(id*.618);
    float wing=fract(id*.3127);
    float x=(fract(street.x/158.)-.5)*158.+9.*(row-.5);
    float y=street.y+107.-49.*row;
    float width=43.+21.*wing;
    float rim=max(abs(x)-width,y);
    float parapet=max(abs(x)-width-5.,abs(y+3.)-4.);
    float chimney=abs(x-58.*(wing-.5));
    float stack=max(chimney-6.,y-8.-14.*wing);
    float crown=max(abs(y-6.-14.*wing)-2.,chimney-9.);
    float stone=min(min(rim,parapet),min(crown,stack));
    float edge=1.-smoothstep(-1.,1.,stone+1.6*grain);
    float light=smoothstep(.03,.78,uResponse+.2*row);
    float face=smoothstep(-width+11.,-width+13.,x);
    float pitch=19.+8.*row;
    float bay=floor((x+4.)/pitch);
    float slit=abs(x+4.-(bay+.5)*pitch);
    float arch=max(slit-4.,abs(y+32.+3.*row)-12.+.62*slit);
    float window=(1.-smoothstep(-1.,.4,arch))*step(abs(x),width-12.);
    float band=step(0.,parapet)*step(0.,stack);
    float grit=air(street*.011).g;
    float course=smoothstep(.35,1.8,abs(mod(y+.91*grit,8.)-4.));
    vec3 rock=mix(vec3(.19,.084,.085),vec3(.69,.31,.16),.18+.34*face+.25*grain+.2*grit);
    rock*=(.34+.68*day)*(.54+.42*band+.27*step(-1.,y));
    rock*=(.68+.26*course)*(.5+.5*smoothstep(-14.,-10.,abs(y+9.)-14.));
    rock+=amber*(.11+.28*day)*exp(-abs(stone+1.));
    float lamp=fract(bay*.714+id*.43);
    rock*=1.-.55*window;
    rock+=amber*window*(.10+.72*light)*smoothstep(.06,.41,lamp)*(.79+.21*grit);
    // A little moving silhouette crosses one of the lit arches.
    float walker=abs(x-35.*sin(t*.72+id));
    rock*=1.-.7*window*light*(1.-smoothstep(1.,3.,walker))*step(y,-28.);
    float sand=y+8.+12.*sin(.037*street.x+t*.13)+25.*grain+56.*light;
    float bank=(1.-smoothstep(4.,33.,sand))*.79;
    rock=mix(rock,vec3(.64,.32,.16)*(.31+.64*day),bank);
    c=mix(c,rock,town*edge*(.47+.52*light));
    float veil=exp(-.051*abs(sand-32.))*air(vec2(street.x*.003-t*.047,y*.034)).r;
    c+=town*veil*amber*(.12+.27*day);
  }
  if(world==WORLD_WINDOWS){
    // Slender, recessed arches sit behind the viaduct. Hearth lamps
    // and drifting scraps rise together in the last shaft of light.
    float hall=1.-smoothstep(740.,1340.,abs(street.x-15525.));
    float x=(mod(street.x,344.)-172.);
    float y=street.y-347.;
    float radius=length(vec2(abs(x)+34.,max(0.,y)*1.16));
    float band=abs(radius-198.)-8.;
    float capital=max(183.-abs(x)-34.,abs(y)-6.);
    float edge=1.-smoothstep(-1.,1.,min(band,capital)+grain*1.3);
    float highlight=exp(-.65*abs(radius-190.))+.4*exp(-abs(radius-195.));
    float trim=exp(-.8*abs(capital+2.));
    float stone=sin(.22*y+.12*abs(x));
    vec3 pier=mix(vec3(.022,.021,.065),vec3(.19,.13,.21),day)*(.64+.54*grain+.14*stone);
    c=mix(c,pier,edge*hall*.89);
    c+=vec3(.49,.34,.49)*hall*(highlight+trim)*(.23+.41*day);
    float id=floor(street.x/344.);
    float lift=uResponse*(1.-smoothstep(35.,440.,abs(near)));
    float lamp=y-46.-62.*lift-4.*sin(id+1.1*t);
    // Each hangs on a chain from the crown of its arch.
    float swing=lift*7.*sin(t+id)*clamp((168.-y)/120.,0.,1.);
    float dx=abs(x+swing);
    float chain=(1.-smoothstep(.5,1.7,dx))*step(9.,lamp)*step(y,163.)*(.6+.4*sin(y*1.3));
    float body=max(dx-5.+.14*abs(lamp),abs(lamp)-9.);
    float glow=exp(-length(vec2(dx,lamp))*.056);
    float lid=max(dx-9.,abs(abs(lamp)-9.)-1.6);
    float brass=1.-smoothstep(.0,1.5,min(lid,body-1.8));
    c=mix(c,vec3(.11,.055,.08),max(brass,chain*.9)*hall);
    c+=hall*amber*(.41+.42*lift)*(.53*glow+.68*(1.-smoothstep(-.5,1.5,body))*(.45+.9*exp(-.035*(dx*dx+.4*lamp*lamp))));
    for(int i=0;i<3;i++){
      float k=float(i);
      vec2 q=vec2(x-75.+k*39.,y+56.+k*15.-lift*(60.+k*23.));
      q+=vec2(12.,9.)*sin(t*1.37+id+k*9.+vec2(1.,4.));
      float swish=q.y+q.x*.46*sin(t+k);
      float leaf=abs(q.x)+2.7*abs(swish);
      c+=hall*lift*vec3(.96,.54,.27)*(1.-smoothstep(4.,6.,leaf));
    }
  }
  if(world==WORLD_GRAVITY){
    // A broken gallery circles the floating island. Let it recede
    // into the painted skyline between the two turnarounds.
    float along=abs(street.x-9000.);
    vec2 arc=vec2(max(0.,along-716.),(uv.y-.5)*uRig.z);
    float radius=length(arc);
    if(abs(radius-112.)<39.){
      float lane=min(along,716.)+112.*atan(arc.x,abs(arc.y)+.001);
      float bend=smoothstep(530.,824.,along);
      float lit=smoothstep(.0,.32,arc.y>0.?.73:uResponse-.57*lane/920.);
      vec2 patina=air(vec2(street.x*.002,radius*.008)).rg;
      float shell=abs(radius-112.+patina.x*6.-3.);
      float ruin=smoothstep(.31,.77,patina.y+.37*bend);
      float edge=(1.-smoothstep(5.,15.,shell))*ruin;
      vec3 hue=mix(vec3(.32,.68,.94),amber,step(0.,arc.y));
      float rib=abs(fract(lane*.061)-.5);
      float crack=exp(-abs(shell-6.)*.87);
      float glints=smoothstep(.32,.47,rib)*smoothstep(.48,.79,patina.x);
      vec3 rock=mix(vec3(.055,.042,.11),vec3(.31,.23,.29),patina.y);
      c=mix(c,rock,edge*(.31+.46*bend));
      c+=hue*lit*edge*(.14+.69*bend)*(.76*crack+.34*glints)*(1.-clamp(c,.0,1.));
    }
    // The upper grit and its warmer counterpart fall in opposite
    // directions. During the hang, silver dartfish cross the divide.
    float y=(uv.y-.5)*uRig.z;
    for(int i=0;i<2;i++){
      float side=float(i)*2.-1.;
      vec2 q=vec2(street.x+21.*sin(.016*y+side*t*.6),y-side*t*42.+side*83.)/61.;
      vec2 tile=floor(q);
      vec2 seed=fract(tile*mat2(.236,.514,.473,.182)+side*.17);
      vec2 speck=abs(fract(q)-.21-.58*seed);
      float trail=1.-smoothstep(.01,.033,length(speck*vec2(1.,.36)));
      c+=mix(amber,vec3(.26,.65,1.),float(i))*trail*(.17+.46*uResponse)*(.25+.75*seed.y);
      float pos=mod(street.x*.8+side*t*45.,400.)-200.;
      float arc=y-side*(39.+23.*sin(t*.72+.014*street.x)+.16*pos);
      float tail=smoothstep(2.,14.,pos*side);
      arc+=sin(t*4.+side)*tail*3.;
      float fin=min(abs(arc)+.36*abs(pos),abs(abs(arc)-tail*4.)+.24*abs(pos-side*15.)+1.45);
      c+=vec3(.22,.62,.74)*uResponse*(1.-smoothstep(1.,3.,fin));
    }
  }
}
`;
