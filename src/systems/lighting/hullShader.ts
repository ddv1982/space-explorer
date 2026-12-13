import type Phaser from 'phaser';

// The shipyard packs the camera-facing normal in RG. Blue runs from matte to
// polished (0..0.65), then emissive (1). Alpha is coverage, premultiplied by WebGL.
const hullLighting = `
vec4 shadeHull(vec4 ink, vec2 uv) {
    // A combat sprite covers four source texels per axis. Average premultiplied
    // colour and surface coverage before lighting once, even on rotated edges.
    #ifdef HULL_AA
    vec2 dx = dFdx(uv) * 0.25;
    vec2 dy = dFdy(uv) * 0.25;
    ink = applyTint(0.25 * (getTexture(uv-dx-dy) + getTexture(uv+dx-dy)
        + getTexture(uv-dx+dy) + getTexture(uv+dx+dy)));
    vec4 sampleData = 0.25 * (texture2D(uNormSampler, uv-dx-dy) + texture2D(uNormSampler, uv+dx-dy)
        + texture2D(uNormSampler, uv-dx+dy) + texture2D(uNormSampler, uv+dx+dy));
    #else
    vec4 sampleData = texture2D(uNormSampler, uv);
    #endif
    if (ink.a <= 0.0 || outTintEffect.a == 1.0) return ink;
    vec3 surface = sampleData.rgb / max(sampleData.a, 0.001);
    vec2 xy = surface.rg * 2.0 - 1.0;
    vec3 n = normalize(outInverseRotationMatrix * vec3(xy, sqrt(max(0.001, 1.0 - dot(xy, xy)))));
    float polish = min(surface.b * 1.54, 1.0);
    float hot = smoothstep(0.69, 0.96, surface.b);
    vec3 base = ink.rgb / ink.a;
    vec3 colour = base * uAmbientLightColor;
    for (int i = 0; i < kMaxLights; ++i) {
        if (i >= uLightCount) break;
        Light lamp = uLights[i];
        vec3 ray = lamp.position - vec3(gl_FragCoord.xy, 0.0);
        float radius = max(1.0, lamp.radius * uCamera.w);
        float falloff = max(0.0, 1.0 - dot(ray,ray) / (radius * radius));
        vec3 l = normalize(ray);
        float facing = max(dot(n,l),0.0);
        vec3 halfVector = normalize(l + vec3(0.,0.,1.));
        float highlight = pow(max(dot(n,halfVector),0.0), mix(9., 54., polish));
        float rim = (1.0 - n.z) * facing;
        vec3 reflection = mix(vec3(0.55), base + 0.28, 0.55) * highlight;
        colour += lamp.color * lamp.intensity * falloff *
            (base * facing * 0.83 + polish * (reflection + 0.24 * rim));
    }
    return vec4(mix(colour, base * 1.12, hot) * ink.a, ink.a);
}`;

/** Reuse Phaser's quad batch, light uniforms and texture bindings. No screen-sized render pass. */
export function installHullLighting(renderer: Phaser.Renderer.WebGL.WebGLRenderer): void {
  const quad = renderer.renderNodes.getNode('BatchHandlerQuad') as Phaser.Renderer.WebGL.RenderNodes.BatchHandlerQuad;
  const programs = quad.programManager;
  programs.removeAddition('NormalMap');
  programs.replaceAddition('ApplyLighting', {
    name: 'ApplyLighting',
    tags: ['LIGHTING'],
    disable: true,
    additions: {
      ...(renderer.standardDerivativesExtension
        ? {
            extensions: '#extension GL_OES_standard_derivatives : enable',
            fragmentDefine: '#define HULL_AA',
          }
        : {}),
      fragmentHeader: hullLighting,
      fragmentProcess: 'fragColor = shadeHull(fragColor, texCoord);',
    },
  });
}
