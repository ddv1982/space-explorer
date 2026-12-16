// The production build ships these sources in the lazy destinations catalogue.
const ground = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 outTexCoord;
uniform sampler2D uProfile;
uniform sampler2D uStone;
uniform sampler2D uSky;
uniform sampler2D uFront;
uniform float uBlend;
uniform vec4 uPatch;
uniform vec2 uStrip; // half a height sample, circumference
uniform float uTime;
uniform float uShade;
uniform float uWake;
uniform vec4 uLamp;
uniform vec4 uDay;
uniform vec4 uRock;
uniform vec4 uView;
void main(){
  vec2 p=vec2(outTexCoord.x,1.-outTexCoord.y)*uPatch.xy+uPatch.zw;
  vec3 row=texture2D(uProfile,vec2(fract((p.x+uStrip.x)/uStrip.y),.5)).rgb;
  float depth=p.y+row.r*255.-128.;
  if(depth<0.) discard;
  float horizon=mix(row.g,row.b,step(.5,uDay.x));
  float direct=smoothstep(horizon-.08,horizon+.07,uDay.y)*uDay.z*uShade;
  vec2 uv=vec2(p.x*(10./uStrip.y)+sin(depth*.018)*.035,depth*.00112+p.y*.00053+sin(p.x*(39.*6.2831853/uStrip.y))*.045);
  float grain=texture2D(uStone,abs(fract(uv)*2.-1.)).r;
  grain=.7*grain+.3*texture2D(uStone,abs(fract(uv*vec2(-1.8,1.51)+.38)*2.-1.)).r;
  float edge=1./(1.+depth*.074);
  float d=(p.x-uLamp.x)*uLamp.y;
  float cone=smoothstep(32.,70.,d)*(1.-smoothstep(80.,225.,d))*(1.-smoothstep(4.,38.,depth));
  float spec=pow(grain,4.)*edge;
  vec3 sun=mix(vec3(1.,.98,.93),vec3(1.,.57,.22),uDay.w);
  vec3 c=uRock.rgb*(.25+grain)*(.46+.52*uDay.z+.46*direct);
  c+=sun*direct*(grain*.43*edge+spec*1.3);
  if(uRock.w>0.){
    // Keep a blue horizon on the cheap tier too. Only the detailed surface
    // samples the regional painting, which is always supplied in daylight.
    float night=(1.-uDay.z)*(1.-.7*uDay.w);
    float swell=sin(p.x*(73.*6.2831853/uStrip.y)+p.y*.083+uTime*.76);
    float ripple=sin(p.y*.59+grain*4.+uTime*1.7+swell*2.);
    float crest=smoothstep(.72,1.,ripple)*(.55+.45*swell);
    vec3 reflection=uRock.rgb*(.18+.34*uDay.z+.13*grain+.04*ripple);
    if(uRock.w>.75){
      vec2 sampleUV=vec2(outTexCoord.x+.003*ripple,1.-uLamp.z+depth*.0011+grain*.018+.012*ripple+.006*swell);
      vec2 uvSky=clamp(sampleUV*uView.xy+uView.zw,0.,1.);
      float blend=smoothstep(.28,.72,uBlend+outTexCoord.x*.62);
      vec3 bounced=texture2D(uSky,uvSky).rgb;
      if(blend>0.) bounced=mix(bounced,texture2D(uFront,uvSky).rgb,blend);
      reflection=mix(reflection,bounced*(.36+.5*uDay.z)*sun,.62);
    }
    float light=dot(reflection,vec3(.27,.58,.15));
    vec3 moon=vec3(.008,.025,.066)+light*vec3(.34,.72,1.42);
    c=mix(reflection,moon,night);
    c+=mix(sun,vec3(.53,.73,1.),night)*crest*(.045+.53*light)*(.52+edge);
    // Break the specular headlight path into travelling crests.
    c+=vec3(1.,.81,.51)*uLamp.w*crest*smoothstep(20.,60.,d)*(1.-smoothstep(80.,225.,d))*edge;
    if(uWake>0. && d<0.){
      float foam=smoothstep(15.,70.,-d)*(1.-smoothstep(80.,290.,-d));
      float ridge=depth+.14*d+3.*ripple;
      c+=vec3(.47,.81,1.)*foam*uWake*(.18+.65*uDay.z)*(.25+grain)/(1.+ridge*ridge*.016);
    }
    grain=.35+.17*ripple;
  }
  c+=vec3(1.,.76,.36)*cone*(.26+grain)*uLamp.w;
  vec3 rim=mix(uRock.rgb,vec3(.09,.23,.48),step(.25,uRock.w)*(1.-uDay.z));
  c+=rim*edge*.6+vec3(.29,.34,.45)*exp(-depth*.58);
  gl_FragColor=vec4(mix(c,vec3(.012,.024,.062),smoothstep(14.,305.,depth)),1.);
}`;

// Shade a single atlas cell in local game units. This pass is shared by the
// 2D and World3D surfaces. All colour operations preserve premultiplied alpha.
const landmark = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 outTexCoord;
uniform sampler2D uArt;
uniform sampler2D uStone;
uniform vec4 uCell;    // Atlas column, row from bottom, baseline and display span
uniform vec4 uLight;   // Daylight, twilight, sun offset and restored flag
uniform vec4 uLamp;    // Offset from headlight, direction and deployment
uniform vec4 uSoil;    // Local bedrock colour and half-width of footing
void main(){
  vec2 uv=outTexCoord;
  vec4 art=texture2D(uArt,(uCell.xy+clamp(uv,.002,.998))/vec2(3.,2.));
  vec2 p=vec2(uv.x-.5,uv.y-uCell.z)*uCell.w;
  float day=uLight.x;
  float dusk=uLight.y;
  float side=uLight.z*(uv.x-.5);
  vec3 sky=mix(vec3(.20,.33,.54),vec3(.99,1.,1.),day);
  sky=mix(sky,vec3(1.,.62,.45),dusk*(.42+side));
  sky*=.84+.23*uv.y+side*.36;
  vec2 ray=p+uLamp.xy;
  float d=max(0.,ray.x*uLamp.z);
  float beam=smoothstep(0.,18.,d)*(1.-smoothstep(70.,196.,d))*uLamp.w;
  beam*=1.-smoothstep(.1,1.,abs(ray.y+.08*d)/(10.+.47*d));
  vec3 light=sky+vec3(1.,.81,.49)*beam*(1.12-.91*day);
  float hot=abs(art.g-art.r);
  float emit=smoothstep(.22,.62,hot)*smoothstep(.58,.93,max(art.g,art.r));
  vec3 c=art.rgb*(light+emit*(1.-day)*.7);
  c+=art.rgb*vec3(.09,.27,.19)*uLight.w;
  float edge=abs(p.x)/uSoil.w;
  float shade=(1.-smoothstep(.42,1.19,edge))*(1.-smoothstep(0.,12.,abs(p.y+1.)));
  float contact=exp(-abs(p.y+1.)*.37)*(1.-smoothstep(.46,1.1,edge));
  c*=1.-.39*contact;
  c+=art.rgb*vec3(.09,.14,.18)*uv.y*(1.-day);
  float rock=texture2D(uStone,vec2(uv.x*.74+.12,uv.y*1.6)).r;
  float lip=(1.-smoothstep(rock*13.-4.,rock*13.,p.y))*shade;
  vec3 soil=(uSoil.rgb+.10)*(.35+rock*2.)*light;
  vec4 base=vec4(soil*lip*(1.-.52*contact),lip);
  vec4 surface=vec4(c,art.a)+vec4(.008,.015,.025,1.)*shade*.76*(1.-art.a);
  gl_FragColor=base+surface*(1.-base.a);
}`;

export const surfaceShaders = { ground, landmark };
