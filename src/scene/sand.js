import * as THREE from 'three';

// Bruit GLSL partagé.
export const NOISE_GLSL = /* glsl */ `
float sHash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float sNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(sHash(i), sHash(i + vec2(1.0, 0.0)), u.x),
             mix(sHash(i + vec2(0.0, 1.0)), sHash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float sFbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * sNoise(p); p = p * 2.03 + 17.1; a *= 0.5; }
  return v;
}
`;

/**
 * Matériau sable : grain, rides de vent, sable mouillé près de l'eau,
 * paillettes au soleil couchant. Basé sur MeshStandardMaterial (ombres,
 * brouillard et éclairage conservés).
 *
 * options.packedAttr : utilise l'attribut `aPacked` (0 = sable sec et meuble,
 * 1 = fond de piste tassé et lissé).
 * options.shoreZ : coordonnée z de la ligne d'eau (sable mouillé en dessous).
 */
export function createSandMaterial({ packedAttr = false, shoreZ = -52, color = 0xf3dcb4, ripple = 1 } = {}) {
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.97, metalness: 0 });
  const uniforms = {
    uShoreZ: { value: shoreZ },
    uRipple: { value: ripple },
  };
  mat.userData.uniforms = uniforms;
  if (packedAttr) mat.defines = { SAND_PACKED: 1 };
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vSandW;
varying float vPacked;
#ifdef SAND_PACKED
attribute float aPacked;
#endif`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vSandW = (modelMatrix * vec4(transformed, 1.0)).xyz;
#ifdef SAND_PACKED
vPacked = aPacked;
#else
vPacked = 0.0;
#endif`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vSandW;
varying float vPacked;
uniform float uShoreZ;
uniform float uRipple;
${NOISE_GLSL}
float sandH(vec2 p, float packed) {
  float grain = sNoise(p * 31.0) * 0.6 + sNoise(p * 77.0) * 0.4;
  vec2 w = p + vec2(sFbm(p * 0.11), sFbm(p * 0.13 + 4.0)) * 6.0;
  float rip = sin(w.x * 2.6 + w.y * 0.9);
  rip = 1.0 - abs(rip);
  rip = rip * rip;
  float lumps = sFbm(p * 1.7);
  return grain * mix(0.35, 0.05, packed) + rip * 0.55 * uRipple * (1.0 - packed) + lumps * mix(0.5, 0.08, packed);
}
vec3 sandPerturb(vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDir) {
  vec3 vSigmaX = normalize(dFdx(surf_pos.xyz));
  vec3 vSigmaY = normalize(dFdy(surf_pos.xyz));
  vec3 R1 = cross(vSigmaY, surf_norm);
  vec3 R2 = cross(surf_norm, vSigmaX);
  float fDet = dot(vSigmaX, R1) * faceDir;
  vec3 vGrad = sign(fDet) * (dHdxy.x * R1 + dHdxy.y * R2);
  return normalize(abs(fDet) * surf_norm - vGrad);
}`
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
vec2 sp = vSandW.xz;
float wet = smoothstep(uShoreZ + 7.0, uShoreZ - 1.0, vSandW.z);
float tone = sFbm(sp * 0.35);
float speck = mix(sNoise(sp * 55.0), 0.5, vPacked * 0.8);
vec3 sandCol = diffuseColor.rgb * (0.86 + tone * 0.26) * (0.92 + speck * 0.14);
// grains sombres épars
sandCol *= 1.0 - step(0.93, sHash(floor(sp * 70.0))) * 0.3 * (1.0 - vPacked);
// fond de piste tassé : un peu plus foncé, légèrement humide
sandCol = mix(sandCol, vec3(0.8, 0.62, 0.45) * (0.9 + tone * 0.2), vPacked * 0.85);
sandCol = mix(sandCol, sandCol * vec3(0.55, 0.47, 0.4), wet);
diffuseColor.rgb = sandCol;`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, 0.35, wet);
roughnessFactor = mix(roughnessFactor, 0.8, vPacked * 0.5);`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
{
  float hS = sandH(sp, vPacked);
  float fade = 1.0 - smoothstep(18.0, 70.0, length(vViewPosition));
  vec2 dH = vec2(dFdx(hS), dFdy(hS)) * 0.9 * fade * (1.0 - wet * 0.7);
  normal = sandPerturb(-vViewPosition, normal, dH, faceDirection);
}`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
{
  // paillettes de quartz qui accrochent le soleil couchant
  float g = sHash(floor(sp * 90.0) + 3.1);
  float tw = step(0.9975, g) * (1.0 - smoothstep(4.0, 14.0, length(vViewPosition))) * (1.0 - vPacked);
  totalEmissiveRadiance += vec3(1.0, 0.85, 0.6) * tw * 0.45;
}`
      );
  };
  mat.customProgramCacheKey = () => (packedAttr ? 'sand-packed' : 'sand');
  return mat;
}
