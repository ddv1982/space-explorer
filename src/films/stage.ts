import * as THREE from 'three';

/** Full-screen passes share one triangle and one camera. */
const TRIANGLE = new THREE.BufferGeometry();
TRIANGLE.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
const FLAT = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

export function screenPass(fragmentShader: string, uniforms: Record<string, THREE.IUniform>) {
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: 'varying vec2 at; void main(){ at=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader,
    depthTest: false,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(TRIANGLE, material);
  mesh.frustumCulled = false;
  const scene = new THREE.Scene().add(mesh);
  return {
    uniforms,
    material,
    draw(renderer: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget | null) {
      renderer.setRenderTarget(target);
      renderer.render(scene, FLAT);
    },
  };
}

const buffer = (options: THREE.RenderTargetOptions = {}) =>
  new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false, ...options });

const DOWN = /* glsl */ `
varying vec2 at; uniform sampler2D source; uniform vec2 texel; uniform float first;
vec3 tap(vec2 o){ vec3 c=min(texture2D(source,at+o*texel).rgb,vec3(60.)); if(first<.5) return c;
  float l=max(c.r,max(c.g,c.b)); c*=smoothstep(1.,2.4,l); return c/(1.+.035*l); }
void main(){
  vec3 c=tap(vec2(0.))*.125;
  c+=(tap(vec2(-1.,-1.))+tap(vec2(1.,-1.))+tap(vec2(-1.,1.))+tap(vec2(1.,1.)))*.125;
  c+=(tap(vec2(-2.,0.))+tap(vec2(2.,0.))+tap(vec2(0.,-2.))+tap(vec2(0.,2.)))*.0625;
  c+=(tap(vec2(-2.,-2.))+tap(vec2(2.,-2.))+tap(vec2(-2.,2.))+tap(vec2(2.,2.)))*.03125;
  gl_FragColor=vec4(c,1.);
}`;
const UP = /* glsl */ `
varying vec2 at; uniform sampler2D source; uniform vec2 texel; uniform float gain;
void main(){
  vec3 c=texture2D(source,at).rgb*4.;
  c+=(texture2D(source,at+vec2(-1.,0.)*texel).rgb+texture2D(source,at+vec2(1.,0.)*texel).rgb
    +texture2D(source,at+vec2(0.,-1.)*texel).rgb+texture2D(source,at+vec2(0.,1.)*texel).rgb)*2.;
  c+=texture2D(source,at-texel).rgb+texture2D(source,at+texel).rgb
    +texture2D(source,at+vec2(-1.,1.)*texel).rgb+texture2D(source,at+vec2(1.,-1.)*texel).rgb;
  gl_FragColor=vec4(c/16.*gain,1.);
}`;
/** Joins the far scene, the weather in front of it and the near ships. The lens folds all three. */
const JOIN = /* glsl */ `
varying vec2 at; uniform sampler2D far, veil, near; uniform vec4 lens; uniform vec2 veilPixel; uniform float aspect, focus;
// Blur one premultiplied layer before joining, so a bright sky cannot bleed across a sharp hull.
vec4 layer(sampler2D source,vec2 uv,float radius){
  vec4 c=texture2D(source,uv);
  if(radius<=0.) return c;
  vec2 e=vec2(radius/aspect,radius)*.0015;
  for(int i=0;i<6;i++){
    float a=float(i)*1.0472;
    c+=texture2D(source,uv+vec2(cos(a),sin(a))*e);
  }
  return c/7.;
}
void main(){
  vec2 q=(at-lens.xy)*vec2(aspect,1.); float r=length(q);
  float pull=1.+lens.z/(r*r+.012+lens.z*.05);
  float turn=lens.w*exp(-r*3.2); q=mat2(cos(turn),-sin(turn),sin(turn),cos(turn))*q;
  vec2 uv=lens.xy+q*pull/vec2(aspect,1.);
  // Past the frame, space mirrors itself and falls dark around the closing point.
  float inside=exp(-max(0.,r*pull-1.05)*2.1);
  uv=1.-abs(1.-mod(uv,2.));
  // The weather is marched at half size with a fixed dither. A small tent removes it.
  vec2 e=veilPixel*(1.+max(0.,focus)); vec4 v=texture2D(veil,uv)*.25;
  v+=(texture2D(veil,uv+vec2(e.x,0.))+texture2D(veil,uv-vec2(e.x,0.))+texture2D(veil,uv+vec2(0.,e.y))+texture2D(veil,uv-vec2(0.,e.y)))*.125;
  v+=(texture2D(veil,uv+e)+texture2D(veil,uv-e)+texture2D(veil,uv+vec2(e.x,-e.y))+texture2D(veil,uv+vec2(-e.x,e.y)))*.0625;
  vec4 n=layer(near,uv,-focus);
  vec3 c=layer(far,uv,focus).rgb*v.a+v.rgb;
  gl_FragColor=vec4((c*(1.-n.a)+n.rgb)*inside,1.);
}`;
const DEVELOP = /* glsl */ `
varying vec2 at; uniform sampler2D source, bloom; uniform float aspect, clock, fade, glow; uniform vec3 flash;
vec3 film(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
float grain(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
void main(){
  vec2 q=at-.5; vec2 fringe=q*dot(q,q)*.0055;
  vec3 c=vec3(texture2D(source,at-fringe).r,texture2D(source,at).g,texture2D(source,at+fringe).b);
  c+=texture2D(bloom,at).rgb*glow+flash;
  c*=1.-.5*smoothstep(.2,.95,length(q*vec2(mix(1.,aspect,.35),1.)));
  c=film(c*.88);
  float l=dot(c,vec3(.21,.72,.07));
  // Keep the toe neutral at black. Colour the reflected light, not the void.
  float middle=4.*l*(1.-l);
  c=mix(vec3(l),c,1.06+.14*middle);
  c+=mix(vec3(-.007,.001,.019),vec3(.014,.004,-.009),l)*middle;
  c+=vec3(.0,.001,.006)*(1.-l);
  c=pow(max(c,0.),vec3(1./2.2));
  c+=(grain(gl_FragCoord.xy+fract(clock)*611.)-.5)*.022;
  gl_FragColor=vec4(c*fade,1.);
}`;

const MIPS = 6;

/** Renderer, camera and film look shared by every 3D film. Combat never loads this file. */
export function createStage(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.setClearColor(0x000000, 0);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 4000);
  /** Behind the weather, and in front of it. */
  const far = new THREE.Scene();
  const near = new THREE.Scene();
  const farTarget = buffer({ depthBuffer: true, samples: 4, depthTexture: new THREE.DepthTexture(2, 2) });
  const nearTarget = buffer({ depthBuffer: true, samples: 4 });
  const joined = buffer();
  const veil = buffer();
  const mips = Array.from({ length: MIPS }, () => buffer());
  const texel = new THREE.Vector2();
  const down = screenPass(DOWN, { source: { value: null }, texel: { value: texel }, first: { value: 0 } });
  const up = screenPass(UP, { source: { value: null }, texel: { value: texel }, gain: { value: 1 } });
  up.material.blending = THREE.AdditiveBlending;
  const lens = new THREE.Vector4(0.5, 0.5, 0, 0);
  const join = screenPass(JOIN, {
    far: { value: farTarget.texture },
    veil: { value: veil.texture },
    near: { value: nearTarget.texture },
    lens: { value: lens },
    focus: { value: 0 },
    veilPixel: { value: new THREE.Vector2() },
    aspect: { value: 1 },
  });
  const flash = new THREE.Color(0, 0, 0);
  const develop = screenPass(DEVELOP, {
    source: { value: joined.texture },
    bloom: { value: mips[0].texture },
    aspect: { value: 1 },
    clock: { value: 0 },
    fade: { value: 1 },
    glow: { value: 0.12 },
    flash: { value: flash },
  });
  let width = 2,
    height = 2,
    density = 1,
    scale = 1,
    slow = 0;

  function size() {
    renderer.setPixelRatio(1);
    const w = Math.max(2, Math.round(width * density * scale));
    const h = Math.max(2, Math.round(height * density * scale));
    renderer.setSize(w, h, false);
    for (const target of [farTarget, nearTarget, joined]) target.setSize(w, h);
    veil.setSize(Math.ceil(w * 0.5), Math.ceil(h * 0.5));
    join.uniforms.veilPixel.value.set(0.62 / veil.width, 0.62 / veil.height);
    mips.forEach((mip, i) => mip.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1))));
    camera.aspect = w / h;
    join.uniforms.aspect.value = develop.uniforms.aspect.value = w / h;
  }

  return {
    renderer,
    camera,
    far,
    near,
    lens,
    /** Positive holds focus on the foreground, negative on the distance. */
    focus: join.uniforms.focus,
    flash,
    develop: develop.uniforms,
    depth: farTarget.depthTexture!,
    get width() {
      return width;
    },
    get height() {
      return height;
    },
    resize(w: number, h: number, dpr: number) {
      width = w;
      height = h;
      // Films carry fine hull detail, but a phone's third pixel only costs heat.
      density = Math.min(dpr, w < 900 ? 1.75 : 2, Math.sqrt(3_700_000 / (w * h)));
      size();
    },
    /** Drop resolution before subjects when a frame takes too long. */
    pace(dt: number) {
      slow = Math.max(0, slow + (dt > 1 / 42 ? 1 : -0.5));
      if (slow < 24 || scale < 0.5) return;
      slow = 0;
      scale *= 0.82;
      size();
    },
    render(clock: number, weather?: (target: THREE.WebGLRenderTarget) => void) {
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      renderer.setRenderTarget(farTarget);
      renderer.clear();
      renderer.render(far, camera);
      if (weather) weather(veil);
      else {
        renderer.setClearColor(0x000000, 1);
        renderer.setRenderTarget(veil);
        renderer.clear();
        renderer.setClearColor(0x000000, 0);
      }
      renderer.setRenderTarget(nearTarget);
      renderer.clear();
      renderer.render(near, camera);
      join.draw(renderer, joined);
      renderer.autoClear = false;
      let source = joined;
      for (const [i, mip] of mips.entries()) {
        down.uniforms.source.value = source.texture;
        down.uniforms.first.value = i ? 0 : 1;
        texel.set(1 / source.width, 1 / source.height);
        down.draw(renderer, mip);
        source = mip;
      }
      for (let i = MIPS - 1; i > 0; i--) {
        up.uniforms.source.value = mips[i].texture;
        texel.set(1 / mips[i].width, 1 / mips[i].height);
        up.draw(renderer, mips[i - 1]);
      }
      develop.uniforms.clock.value = clock;
      develop.draw(renderer, null);
      renderer.autoClear = true;
    },
    dispose() {
      for (const target of [farTarget, nearTarget, joined, veil, ...mips]) target.dispose();
      farTarget.depthTexture?.dispose();
      for (const pass of [down, up, join, develop]) pass.material.dispose();
      for (const scene of [far, near])
        scene.traverse((part) => {
          if (part instanceof THREE.InstancedMesh || part instanceof THREE.Light) part.dispose();
          if (!(part instanceof THREE.Mesh)) return;
          part.geometry.dispose();
          for (const material of [part.material].flat()) (material as THREE.Material).dispose();
        });
      renderer.dispose();
      // Browsers cap live contexts, and combat needs the memory now.
      renderer.forceContextLoss();
    },
  };
}
export type Stage = ReturnType<typeof createStage>;

export const smooth = (a: number, b: number, x: number) => {
  const u = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return u * u * (3 - 2 * u);
};
export const mix = (a: number, b: number, u: number) => a + (b - a) * u;
