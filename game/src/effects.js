// Very-high visual effects for TURKEY RUN — Night of Fire: drifting embers,
// smoke columns, storm rain, lightning with a real flash + bolt, flickering
// fire lights, and god-ray light shafts. Everything is Three.js primitives +
// runtime-generated canvas textures — no image files, no network, no build step.
// Budgets are in config.js (EMBER_COUNT / SMOKE_COUNT / RAIN_COUNT); the
// module is built to stay cheap in headless SwiftShader: one Points cloud for
// the embers, one LineSegments for the rain, sprites for smoke, three
// PointLights at most, and no shadow maps.
import * as THREE from 'three';
import { EMBER_COUNT, RAIN_COUNT, SMOKE_COUNT } from './config.js';

/** A soft round dot, drawn once at runtime and reused by every particle. */
function makeDotTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.7)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  return tex;
}

export function createEffects(scene, random) {
  const dot = makeDotTexture();

  // ---- embers: one additive Points cloud, orange, rising + swaying ---------
  const emberPos = new Float32Array(EMBER_COUNT * 3);
  const emberVel = [];
  for (let i = 0; i < EMBER_COUNT; i++) {
    emberPos[i * 3] = random.range(-22, 22);
    emberPos[i * 3 + 1] = random.range(0, 10);
    emberPos[i * 3 + 2] = random.range(-100, 10);
    emberVel.push({
      vy: random.range(1.2, 3.4),
      sway: random.range(0.4, 1.4),
      phase: random.range(0, Math.PI * 2),
      size: random.range(0.18, 0.5),
    });
  }
  const emberGeo = new THREE.BufferGeometry();
  emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
  const emberMat = new THREE.PointsMaterial({
    size: 0.32, map: dot, transparent: true, opacity: 0.95,
    blending: THREE.AdditiveBlending, depthWrite: false,
    // v3: HDR embers — they bloom instead of just glowing flat.
    color: new THREE.Color(0xffa030).multiplyScalar(1.6),
    sizeAttenuation: true,
  });
  const embers = new THREE.Points(emberGeo, emberMat);
  embers.frustumCulled = false;
  scene.add(embers);

  // ---- smoke: big soft dark sprites, rising and swelling --------------------
  const smokeSprites = [];
  const smokeMat = new THREE.SpriteMaterial({
    map: dot, color: 0x14141c, transparent: true, opacity: 0.16, depthWrite: false,
  });
  for (let i = 0; i < SMOKE_COUNT; i++) {
    const s = new THREE.Sprite(smokeMat.clone());
    s.position.set(random.range(-20, 20), random.range(2, 12), random.range(-100, 10));
    s.scale.set(random.range(6, 10), random.range(6, 10), 1);
    s.userData = { vy: random.range(0.7, 1.6), grow: random.range(0.25, 0.6) };
    scene.add(s);
    smokeSprites.push(s);
  }

  // ---- rain: one LineSegments cloud, slanted streaks ------------------------
  const rainPos = new Float32Array(RAIN_COUNT * 6);
  const rainDrop = [];
  for (let i = 0; i < RAIN_COUNT; i++) {
    rainDrop.push({
      x: random.range(-18, 18), y: random.range(0, 14), z: random.range(-80, 10),
      speed: random.range(24, 34),
    });
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rainMat = new THREE.LineBasicMaterial({
    color: 0x9ab0d8, transparent: true, opacity: 0.4,
  });
  const rain = new THREE.LineSegments(rainGeo, rainMat);
  rain.frustumCulled = false;
  scene.add(rain);

  // ---- lightning: a jagged bolt + a flash that lights the whole scene -------
  // Three parallel jagged lines, so the bolt reads as a thick strike even in a
  // 1280 px still — a single 1 px line disappears in a JPEG.
  const boltGeo = new THREE.BufferGeometry();
  boltGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9 * 3), 3));
  const boltMat = new THREE.LineBasicMaterial({
    // v3: HDR bolt — lightning must bloom, not just draw a white line.
    color: new THREE.Color(0xe8f0ff).multiplyScalar(2.0),
    transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
  });
  const bolt = new THREE.Line(boltGeo, boltMat);
  bolt.frustumCulled = false;
  scene.add(bolt);
  const bolt2 = new THREE.Line(boltGeo, boltMat.clone());
  bolt2.frustumCulled = false;
  bolt2.position.x = 0.4;
  scene.add(bolt2);
  const bolt3 = new THREE.Line(boltGeo, boltMat.clone());
  bolt3.frustumCulled = false;
  bolt3.position.x = -0.4;
  scene.add(bolt3);

  // ---- fire lights: three flickering orange point lights, at most -----------
  const barnLight = new THREE.PointLight(0xff6a1a, 0, 70, 1.6);
  scene.add(barnLight);
  const wallLight = new THREE.PointLight(0xff7a20, 0, 34, 1.6);
  scene.add(wallLight);
  const gateLight = new THREE.PointLight(0xff9a40, 0, 46, 1.6);
  scene.add(gateLight);

  // ---- god-ray: a warm shaft falling from the burning barn roof -------------
  const shaftGeo = new THREE.ConeGeometry(7, 30, 12, 1, true);
  const shaftMat = new THREE.MeshBasicMaterial({
    color: 0xff8a2a, transparent: true, opacity: 0.045,
    blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false,
  });
  const barnShaft = new THREE.Mesh(shaftGeo, shaftMat);
  barnShaft.position.set(16, 14, -600);
  scene.add(barnShaft);

  let flash = 0; // 0..1, the lightning flash still lighting the scene
  let struck = false; // set true on a strike; world consumes it for thunder
  let nextStrikeIn = 5 + random.next() * 6;
  let flashBoost = 0; // extra light the world adds to hemi/sun this frame

  function strike(turkeyZ) {
    flash = 1;
    struck = true;
    // A jagged bolt from the storm sky down toward the track ahead — close
    // and low enough to be IN the frame (a bolt 60 m out is above the camera's
    // field of view and reads as nothing at all).
    const bx = random.range(-12, 12);
    const bz = turkeyZ - random.range(25, 40);
    const pos = boltGeo.attributes.position.array;
    let x = bx + random.range(-6, 6);
    let z = bz;
    for (let i = 0; i < 9; i++) {
      const f = i / 8;
      pos[i * 3] = x + random.range(-2.5, 2.5) * (1 - f * 0.5);
      pos[i * 3 + 1] = 30 - f * 30;
      pos[i * 3 + 2] = z + random.range(-2, 2);
    }
    boltGeo.attributes.position.needsUpdate = true;
  }

  // stage: 'farmyard' | 'barn' | 'kitchen'. turkeyZ is negative distance.
  function update(dt, t, turkeyZ, stage) {
    // Embers: rise, sway, recycle around the camera. Denser in the barn.
    const emberDensity = stage === 'barn' ? 1 : stage === 'kitchen' ? 0.7 : 0.35;
    emberMat.opacity = 0.95 * emberDensity;
    const pos = emberGeo.attributes.position.array;
    for (let i = 0; i < EMBER_COUNT; i++) {
      const v = emberVel[i];
      pos[i * 3 + 1] += v.vy * dt * emberDensity;
      pos[i * 3] += Math.sin(t * v.sway + v.phase) * dt * 0.9;
      if (pos[i * 3 + 1] > 11) {
        pos[i * 3 + 1] = 0.2;
        pos[i * 3] = random.range(-22, 22);
        pos[i * 3 + 2] = turkeyZ - random.range(10, 95);
      }
      if (pos[i * 3 + 2] > turkeyZ + 12) pos[i * 3 + 2] = turkeyZ - random.range(60, 95);
    }
    emberGeo.attributes.position.needsUpdate = true;

    // Smoke: rise, swell, recycle.
    for (const s of smokeSprites) {
      s.position.y += s.userData.vy * dt;
      const sc = s.scale.x + s.userData.grow * dt;
      s.scale.set(sc, sc, 1);
      s.material.opacity = stage === 'farmyard' ? 0.08 : 0.16;
      if (s.position.y > 16) {
        s.position.y = 1.5;
        s.position.x = random.range(-20, 20);
        s.position.z = turkeyZ - random.range(10, 95);
        s.scale.set(random.range(5, 8), random.range(5, 8), 1);
      }
      if (s.position.z > turkeyZ + 12) s.position.z = turkeyZ - random.range(60, 95);
    }

    // Rain: fast slanted streaks, heavy in the farmyard storm, lighter in the
    // barn, gone in the kitchen. The drops fall around the camera, not the world.
    const rainAmt = stage === 'farmyard' ? 1 : stage === 'barn' ? 0.35 : 0;
    rainMat.opacity = 0.4 * rainAmt;
    rain.visible = rainAmt > 0;
    if (rain.visible) {
      for (let i = 0; i < RAIN_COUNT; i++) {
        const d = rainDrop[i];
        d.y -= d.speed * dt;
        if (d.y < 0) {
          d.y = random.range(11, 14);
          d.x = random.range(-18, 18);
          d.z = turkeyZ - random.range(0, 85);
        }
        if (d.z > turkeyZ + 10) d.z = turkeyZ - random.range(60, 85);
        rainPos[i * 6] = d.x;
        rainPos[i * 6 + 1] = d.y;
        rainPos[i * 6 + 2] = d.z;
        rainPos[i * 6 + 3] = d.x - 0.35;
        rainPos[i * 6 + 4] = d.y - 1.1;
        rainPos[i * 6 + 5] = d.z;
      }
      rainGeo.attributes.position.needsUpdate = true;
    }

    // Lightning: a strike every 7–15 s of storm, only out in the open stages.
    nextStrikeIn -= dt;
    if (nextStrikeIn <= 0 && (stage === 'farmyard' || stage === 'barn')) {
      strike(turkeyZ);
      nextStrikeIn = 7 + random.next() * 8;
    }
    if (flash > 0) {
      flash = Math.max(0, flash - dt * 1.4); // slow decay: the flash is still bright in the cover frame
      boltMat.opacity = flash * 0.9;
      bolt2.material.opacity = flash * 0.7;
      bolt3.material.opacity = flash * 0.7;
      flashBoost = flash;
    } else {
      flashBoost = 0;
      boltMat.opacity = 0;
      bolt2.material.opacity = 0;
      bolt3.material.opacity = 0;
    }

    // Fire lights flicker like real flame (two sines beating against each other).
    const flick = (p) => 0.86 + 0.14 * Math.sin(t * 13 + p) * Math.sin(t * 7.3 + p * 2);
    barnLight.intensity = (stage === 'barn' || stage === 'farmyard' ? 26 : 14) * flick(0);
    wallLight.intensity = (stage === 'barn' ? 20 : 0) * flick(2.1);
    wallLight.position.set(0, 3, turkeyZ - 28);
    gateLight.intensity = 10 * flick(4.2);
    gateLight.position.set(0, 5, -1495);
    barnShaft.material.opacity = 0.045 * flick(1.2);
  }

  return {
    update,
    strike,
    flashLevel() { return flashBoost; },
    // True once after a strike; the caller clears it by reading it.
    takeStruck() {
      const s = struck;
      struck = false;
      return s;
    },
    setBarnFire(x, z) {
      barnLight.position.set(x, 6, z);
      barnShaft.position.set(x, 14, z);
    },
  };
}
