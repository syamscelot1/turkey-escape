// Post-processing for TURKEY RUN v3: HDR bloom + fake depth of field + ACES
// filmic grade, in one custom composite pass. No extra libraries: plain
// THREE core classes (WebGLRenderTarget, ShaderMaterial, DepthTexture) +
// raw GLSL, all already vendored. Zero network, file://-safe.
//
// Pipeline (per frame):
//   1. scene -> sceneRT (HalfFloat + depth texture, linear HDR, NO tone
//      mapping in the scene render — the composite does ACES itself, so
//      nothing is tone-mapped twice)
//   2. bright pass: sceneRT -> quarter-res bloom buffer (threshold 1.0 in
//      linear HDR: only things brighter than white bloom — flames, lantern,
//      lightning-lit sky, golden corn)
//   3. separable 9-tap Gaussian blur, H then V, at quarter res
//   4. depth-of-field buffer: sceneRT downsampled to quarter res, blurred
//      the same way
//   5. composite -> canvas: sharp scene mixed toward the blurred image by a
//      circle-of-confusion from the depth texture (focus = the turkey),
//      bloom added, then ACES + exposure + sRGB encode.
//
// The DoF is FAKE, honestly: one pre-blurred level, blended by depth —
// not a true per-pixel variable-radius blur. It reads as "near sharp, far
// soft" in a still and in motion, at a quarter of the cost of real DoF.
// Tunables live in config.js (BLOOM_THRESHOLD / BLOOM_STRENGTH /
// DOF_STRENGTH / EXPOSURE). Pass { enabled: false } (or ?nopost=1) for a
// plain direct render — the A/B switch for the perf check.
import * as THREE from 'three';
import { BLOOM_STRENGTH, BLOOM_THRESHOLD, DOF_STRENGTH, EXPOSURE } from './config.js';

const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

// Bright pass: 4-tap box downsample (a quarter-res texel covers 4x4
// full-res pixels) minus the threshold — only the hot part survives.
const BRIGHT_FRAG = /* glsl */ `
uniform sampler2D tDiffuse;
uniform vec2 uTexel;
uniform float uThreshold;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(tDiffuse, vUv + vec2(-0.5, -0.5) * uTexel).rgb
         + texture2D(tDiffuse, vUv + vec2( 0.5, -0.5) * uTexel).rgb
         + texture2D(tDiffuse, vUv + vec2(-0.5,  0.5) * uTexel).rgb
         + texture2D(tDiffuse, vUv + vec2( 0.5,  0.5) * uTexel).rgb;
  c *= 0.25;
  gl_FragColor = vec4(max(vec3(0.0), c - vec3(uThreshold)), 1.0);
}
`;

// Plain 4-tap downsample for the DoF buffer (no threshold).
const DOWNSAMPLE_FRAG = /* glsl */ `
uniform sampler2D tDiffuse;
uniform vec2 uTexel;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(tDiffuse, vUv + vec2(-0.5, -0.5) * uTexel).rgb
         + texture2D(tDiffuse, vUv + vec2( 0.5, -0.5) * uTexel).rgb
         + texture2D(tDiffuse, vUv + vec2(-0.5,  0.5) * uTexel).rgb
         + texture2D(tDiffuse, vUv + vec2( 0.5,  0.5) * uTexel).rgb;
  gl_FragColor = vec4(c * 0.25, 1.0);
}
`;

// 9-tap Gaussian, one axis at a time (uDirection = (1,0) or (0,1)).
const BLUR_FRAG = /* glsl */ `
uniform sampler2D tDiffuse;
uniform vec2 uTexel;
uniform vec2 uDirection;
varying vec2 vUv;
void main() {
  vec2 d = uDirection * uTexel;
  vec3 c = texture2D(tDiffuse, vUv).rgb * 0.227027;
  c += texture2D(tDiffuse, vUv + d * 1.384615).rgb * 0.316216;
  c += texture2D(tDiffuse, vUv - d * 1.384615).rgb * 0.316216;
  c += texture2D(tDiffuse, vUv + d * 3.230769).rgb * 0.070270;
  c += texture2D(tDiffuse, vUv - d * 3.230769).rgb * 0.070270;
  gl_FragColor = vec4(c, 1.0);
}
`;

// Composite: DoF blend (depth-masked) + bloom add + ACES + sRGB.
const COMPOSITE_FRAG = /* glsl */ `
uniform sampler2D tScene;
uniform sampler2D tBloom;
uniform sampler2D tDof;
uniform sampler2D tDepth;
uniform float uNear;
uniform float uFar;
uniform float uFocus; // metres from the camera to the turkey
uniform float uExposure;
uniform float uBloomStrength;
uniform float uDofStrength;
varying vec2 vUv;

// three.js perspectiveDepthToViewZ, inlined: depth buffer -> view-space z.
float depthToViewZ(float depth) {
  return (uNear * uFar) / ((uFar - uNear) * depth - uFar);
}
vec3 aces(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}
vec3 toSrgb(vec3 x) {
  return mix(x * 12.92, 1.055 * pow(x, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, x));
}
void main() {
  vec3 sharp = texture2D(tScene, vUv).rgb;
  float depth = texture2D(tDepth, vUv).x;
  float linearDepth = -depthToViewZ(depth);
  // Far: soft past focus+6 m, fully soft past focus+26 m. Near: soft
  // closer than focus-1 m, fully soft closer than focus-4 m.
  float cocFar = smoothstep(uFocus + 6.0, uFocus + 26.0, linearDepth);
  float cocNear = 1.0 - smoothstep(uFocus - 4.0, uFocus - 1.0, linearDepth);
  float coc = clamp(max(cocFar, cocNear) * uDofStrength, 0.0, 1.0);
  vec3 col = mix(sharp, texture2D(tDof, vUv).rgb, coc);
  col += texture2D(tBloom, vUv).rgb * uBloomStrength;
  col = aces(col * uExposure);
  gl_FragColor = vec4(toSrgb(col), 1.0);
}
`;

function makeTarget(w, h, type) {
  return new THREE.WebGLRenderTarget(w, h, {
    type,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    depthBuffer: true,
    stencilBuffer: false,
  });
}

export function createPost(renderer, opts = {}) {
  const enabled = opts.enabled !== false;
  // HalfFloat holds HDR values > 1 (the whole point of the bloom
  // threshold). WebGL2 only in practice; without it, fall back to bytes
  // and a lower threshold so hot colours still bloom.
  const floatOK = renderer.capabilities.isWebGL2;
  const type = floatOK ? THREE.HalfFloatType : THREE.UnsignedByteType;
  const threshold = floatOK ? BLOOM_THRESHOLD : 0.85;

  const sceneRT = makeTarget(2, 2, type);
  sceneRT.depthTexture = new THREE.DepthTexture(2, 2, THREE.UnsignedShortType);
  const bloomA = makeTarget(2, 2, type);
  const bloomB = makeTarget(2, 2, type);
  const dofA = makeTarget(2, 2, type);
  const dofB = makeTarget(2, 2, type);

  const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quadScene = new THREE.Scene();
  const quad = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: DOWNSAMPLE_FRAG }),
  );
  quad.frustumCulled = false;
  quadScene.add(quad);

  const brightMat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: BRIGHT_FRAG,
    uniforms: { tDiffuse: { value: null }, uTexel: { value: new THREE.Vector2(1, 1) }, uThreshold: { value: threshold } },
  });
  const downMat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: DOWNSAMPLE_FRAG,
    uniforms: { tDiffuse: { value: null }, uTexel: { value: new THREE.Vector2(1, 1) } },
  });
  const blurMat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: BLUR_FRAG,
    uniforms: {
      tDiffuse: { value: null },
      uTexel: { value: new THREE.Vector2(1, 1) },
      uDirection: { value: new THREE.Vector2(1, 0) },
    },
  });
  const compMat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: COMPOSITE_FRAG,
    uniforms: {
      tScene: { value: null },
      tBloom: { value: null },
      tDof: { value: null },
      tDepth: { value: null },
      uNear: { value: 0.1 },
      uFar: { value: 400 },
      uFocus: { value: 8.5 },
      uExposure: { value: EXPOSURE },
      uBloomStrength: { value: BLOOM_STRENGTH },
      uDofStrength: { value: DOF_STRENGTH },
    },
  });

  const size = new THREE.Vector2();
  function pass(mat, target) {
    quad.material = mat;
    renderer.setRenderTarget(target);
    renderer.render(quadScene, quadCam);
  }

  function resize() {
    renderer.getDrawingBufferSize(size);
    const w = Math.max(2, size.x | 0);
    const h = Math.max(2, size.y | 0);
    const qw = Math.max(2, Math.ceil(w / 4));
    const qh = Math.max(2, Math.ceil(h / 4));
    sceneRT.setSize(w, h);
    bloomA.setSize(qw, qh);
    bloomB.setSize(qw, qh);
    dofA.setSize(qw, qh);
    dofB.setSize(qw, qh);
    brightMat.uniforms.uTexel.value.set(1 / w, 1 / h);
    downMat.uniforms.uTexel.value.set(1 / w, 1 / h);
    blurMat.uniforms.uTexel.value.set(1 / qw, 1 / qh);
  }
  resize();

  const focus = new THREE.Vector3();
  function render(scene, camera, focusPoint) {
    if (!enabled) {
      renderer.setRenderTarget(null);
      renderer.render(scene, camera);
      return;
    }
    // 1. Scene into the HDR target (linear, no tone mapping here).
    renderer.setRenderTarget(sceneRT);
    renderer.render(scene, camera);
    // 2. Bright pass at quarter res.
    brightMat.uniforms.tDiffuse.value = sceneRT.texture;
    pass(brightMat, bloomA);
    // 3. Bloom blur, H then V, quarter res.
    blurMat.uniforms.tDiffuse.value = bloomA.texture;
    blurMat.uniforms.uDirection.value.set(1, 0);
    pass(blurMat, bloomB);
    blurMat.uniforms.tDiffuse.value = bloomB.texture;
    blurMat.uniforms.uDirection.value.set(0, 1);
    pass(blurMat, bloomA);
    // 4. DoF buffer: downsample, then the same H+V blur.
    downMat.uniforms.tDiffuse.value = sceneRT.texture;
    pass(downMat, dofA);
    blurMat.uniforms.tDiffuse.value = dofA.texture;
    blurMat.uniforms.uDirection.value.set(1, 0);
    pass(blurMat, dofB);
    blurMat.uniforms.tDiffuse.value = dofB.texture;
    blurMat.uniforms.uDirection.value.set(0, 1);
    pass(blurMat, dofA);
    // 5. Composite to the canvas.
    focus.copy(focusPoint);
    compMat.uniforms.tScene.value = sceneRT.texture;
    compMat.uniforms.tBloom.value = bloomA.texture;
    compMat.uniforms.tDof.value = dofA.texture;
    compMat.uniforms.tDepth.value = sceneRT.depthTexture;
    compMat.uniforms.uNear.value = camera.near;
    compMat.uniforms.uFar.value = camera.far;
    compMat.uniforms.uFocus.value = camera.position.distanceTo(focus);
    pass(compMat, null);
  }

  return { render, resize, enabled, floatOK };
}
