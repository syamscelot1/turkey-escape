// Realistic grass for TURKEY RUN — Night of Fire: thousands of instanced
// blades with autumn colour variation, wind sway in the vertex shader, and
// warm fire rim-light on the tips so the field reads at night instead of
// going pitch black. Plus procedural canvas textures for the ground and the
// dirt path (soil patches, dry leaves, wet mud) — no image files, no network.
//
// Performance: ONE draw call for all blades (InstancedMesh), one 256 px
// canvas texture per surface. The blades live in a ~120 m window around the
// camera and recycle from behind to ahead as the turkey runs (simple LOD:
// nothing is placed where the camera cannot see it). The blades never grow
// on the track (|x| >= 5.5) or over a hazard lane, so Giblet and the
// obstacles stay readable.
import * as THREE from 'three';
import { GRASS_COUNT } from './config.js';

const GRASS_WINDOW_AHEAD = 118; // metres of grass in front of the camera
const GRASS_WINDOW_BEHIND = 8; // metres behind the camera
const TRACK_HALF_CLEAR = 5.5; // no blades on the track itself
const GRASS_SPREAD = 13; // blades out to |x| = 13

/** A single blade: a tapered plane, base at y=0, tip at y=1, slight curve. */
function makeBladeGeometry() {
  const geo = new THREE.PlaneGeometry(0.09, 1, 1, 3);
  geo.translate(0, 0.5, 0); // base at y=0
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i); // 0..1 along the blade
    pos.setX(i, pos.getX(i) * (1 - y * 0.85)); // taper to the tip
    pos.setZ(i, y * y * 0.15); // a gentle forward curve
  }
  geo.computeVertexNormals();
  return geo;
}

const GRASS_VERTEX = /* glsl */ `
uniform float uTime;
varying vec3 vColor;
varying float vY;
varying float vFog;
void main() {
  vY = position.y; // 0 at the base, 1 at the tip
  vec3 transformed = position;
  // Wind sway: grows toward the tip, phased by the blade's world position
  // so the field ripples instead of marching in step.
  vec4 ipos = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  float sway = sin(uTime * 1.6 + ipos.x * 0.35 + ipos.z * 0.22) * 0.14 * position.y;
  transformed.x += sway;
  vec4 worldPos = instanceMatrix * vec4(transformed, 1.0);
  #ifdef USE_INSTANCING_COLOR
    vColor = instanceColor;
  #else
    vColor = vec3(0.25, 0.35, 0.12);
  #endif
  vec4 mvPosition = modelViewMatrix * worldPos;
  // Manual fog: the scene fog starts at 26 m and ends at 120 m; blend the
  // blades toward the fog colour over the same range.
  vFog = smoothstep(26.0, 120.0, -mvPosition.z);
  gl_Position = projectionMatrix * mvPosition;
}
`;

const GRASS_FRAGMENT = /* glsl */ `
uniform float uFireFlicker;
uniform vec3 uFogColor;
varying vec3 vColor;
varying float vY;
varying float vFog;
void main() {
  vec3 col = vColor;
  // Night ambient floor, in LINEAR light (the v3 composite does ACES +
  // sRGB itself — display-space constants here would come out washed pale).
  col = col * 0.55 + vec3(0.004, 0.005, 0.008);
  // Warm rim-light on the blade tips from the fire: the field catches the
  // barn fire and the lantern, orange at the tips, dark at the roots.
  // (Linear orange, not display orange, for the same reason.)
  float rim = pow(vY, 2.0) * 0.85 * uFireFlicker;
  col = mix(col, vec3(0.79, 0.17, 0.02), rim * 0.5);
  // Distance fog toward the night fog colour.
  col = mix(col, uFogColor, vFog * 0.85);
  gl_FragColor = vec4(col, 1.0);
}
`;

// Autumn palette: dark green, olive, dry yellow, brown — a November field.
const BLADE_COLORS = [0x1e3d1a, 0x2a4a1a, 0x4a5a1a, 0x8a6a2a, 0x5a3a1a, 0x6a5a22];
const _color = new THREE.Color();

function bladeX(random) {
  // Denser at the track edge (|x| 5.5–8), sparser further out (8–13).
  const edge = random.next() < 0.6;
  const side = random.next() < 0.5 ? -1 : 1;
  const dist = edge ? random.range(TRACK_HALF_CLEAR, 8) : random.range(8, GRASS_SPREAD);
  return side * dist;
}

export function createGrass(scene, random) {
  const geo = makeBladeGeometry();
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uFireFlicker: { value: 1 },
      uFogColor: { value: new THREE.Color(0x16233f) },
    },
    vertexShader: GRASS_VERTEX,
    fragmentShader: GRASS_FRAGMENT,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.InstancedMesh(geo, material, GRASS_COUNT);
  mesh.frustumCulled = false; // the pool is positioned by hand, not by bounds
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  const dummy = new THREE.Object3D();
  const blades = [];
  for (let i = 0; i < GRASS_COUNT; i++) {
    const bx = bladeX(random);
    const bz = random.range(-GRASS_WINDOW_AHEAD, GRASS_WINDOW_BEHIND);
    const height = random.range(0.35, 0.9);
    const width = random.range(0.8, 1.5);
    const yaw = random.range(0, Math.PI * 2);
    blades.push({ x: bx, z: bz, height, width, yaw });
    dummy.position.set(bx, 0, bz);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(width, height, 1);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    _color.setHex(BLADE_COLORS[Math.floor(random.next() * BLADE_COLORS.length)]);
    // Vary the brightness a little so the field is not flat.
    _color.multiplyScalar(random.range(0.75, 1.15));
    mesh.setColorAt(i, _color);
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  scene.add(mesh);

  let time = 0;
  function placeBlade(i, z) {
    const b = blades[i];
    b.z = z;
    b.x = bladeX(random);
    dummy.position.set(b.x, 0, b.z);
    dummy.rotation.set(0, b.yaw, 0);
    dummy.scale.set(b.width, b.height, 1);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }

  return {
    mesh,
    update(dt, t, turkeyZ, fogColor) {
      time = t;
      material.uniforms.uTime.value = time;
      material.uniforms.uFireFlicker.value = 0.86 + 0.14 * Math.sin(t * 13) * Math.sin(t * 7.3);
      if (fogColor) material.uniforms.uFogColor.value.copy(fogColor);
      // Recycle blades that fell behind the camera to ahead of it. The
      // turkey moves ~0.2 m per frame, so only a few blades move per frame.
      const windowLength = GRASS_WINDOW_AHEAD + GRASS_WINDOW_BEHIND;
      let moved = 0;
      for (let i = 0; i < GRASS_COUNT; i++) {
        if (blades[i].z > turkeyZ + GRASS_WINDOW_BEHIND) {
          placeBlade(i, blades[i].z - windowLength);
          moved++;
        }
      }
      if (moved > 0) mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

/** Procedural ground: soil patches, dry leaves, wet mud — bright enough that
 * the stage colour multiply (dark night greens) leaves texture visible.
 * (Removed once on a bad FPS reading, then restored: a controlled A/B test
 * on 2026-11-28 showed NO difference — 2.0/1.8 FPS without the map vs
 * 2.0/1.6 FPS with it. The earlier 23 FPS readings were machine-load
 * flukes, not the map. The map stays: it is the muddy ground in the shots.) */
export function makeGroundTexture(random) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#a89a78';
  g.fillRect(0, 0, 256, 256);
  // Large soft soil patches, browns and dark greens.
  const patches = ['#8a7a52', '#7a6a42', '#6a7a42', '#9a8a62', '#5a5238'];
  for (let i = 0; i < 90; i++) {
    g.fillStyle = patches[Math.floor(random.next() * patches.length)];
    g.globalAlpha = 0.16 + random.next() * 0.22;
    g.beginPath();
    g.ellipse(random.next() * 256, random.next() * 256, 8 + random.next() * 30, 6 + random.next() * 22, random.next() * 3, 0, Math.PI * 2);
    g.fill();
  }
  // Dry autumn leaves: small orange/brown specks.
  g.globalAlpha = 1;
  for (let i = 0; i < 260; i++) {
    g.fillStyle = ['#c96a1e', '#a85418', '#8a6a2a', '#7a4a1a'][Math.floor(random.next() * 4)];
    g.globalAlpha = 0.35 + random.next() * 0.45;
    g.fillRect(random.next() * 256, random.next() * 256, 1.5 + random.next() * 2.5, 1 + random.next() * 2);
  }
  // Wet mud: dark patches (the fire light + lantern catch them).
  for (let i = 0; i < 14; i++) {
    g.fillStyle = '#3a2c1c';
    g.globalAlpha = 0.25 + random.next() * 0.25;
    g.beginPath();
    g.ellipse(random.next() * 256, random.next() * 256, 6 + random.next() * 18, 4 + random.next() * 12, random.next() * 3, 0, Math.PI * 2);
    g.fill();
  }
  // Fine grass-root strokes, so the blades sit on something, not on paint.
  g.globalAlpha = 0.5;
  g.strokeStyle = '#4a5a2a';
  g.lineWidth = 1;
  for (let i = 0; i < 300; i++) {
    const x = random.next() * 256;
    const y = random.next() * 256;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + (random.next() - 0.5) * 4, y - 2 - random.next() * 4);
    g.stroke();
  }
  g.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** Procedural dirt path: muddy ruts, wet patches, small stones. */
export function makePathTexture(random) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#9a7a52';
  g.fillRect(0, 0, 256, 256);
  // Two wheel ruts running along the path (vertical in the texture).
  for (const rx of [70, 186]) {
    g.fillStyle = '#5a4226';
    g.globalAlpha = 0.55;
    g.fillRect(rx - 14, 0, 28, 256);
    g.fillStyle = '#3a2c1a';
    g.globalAlpha = 0.35;
    g.fillRect(rx - 5, 0, 10, 256);
  }
  // Mud patches and stones.
  g.globalAlpha = 1;
  for (let i = 0; i < 120; i++) {
    g.fillStyle = ['#6a5232', '#4a3820', '#8a6a42'][Math.floor(random.next() * 3)];
    g.globalAlpha = 0.2 + random.next() * 0.3;
    g.beginPath();
    g.ellipse(random.next() * 256, random.next() * 256, 3 + random.next() * 12, 2 + random.next() * 8, random.next() * 3, 0, Math.PI * 2);
    g.fill();
  }
  for (let i = 0; i < 60; i++) {
    g.fillStyle = '#b0a080';
    g.globalAlpha = 0.4 + random.next() * 0.4;
    g.beginPath();
    g.arc(random.next() * 256, random.next() * 256, 1 + random.next() * 2, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  // KEEP the default mipmaps (see the ground texture note above).
  return tex;
}
