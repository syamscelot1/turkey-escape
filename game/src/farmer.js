// Farmer Hodge, built from Three.js primitives: straw hat, red checked shirt,
// blue overalls, big boots — and a very determined expression. He runs behind the
// turkey, pauses to search (scratching his head), then sprints. A floating "?"
// appears over his head while he searches.
// v2 (Night of Fire): he carries a storm lantern. Its warm spotlight sweeps
// the track ahead of him and its visible light shaft is the chase's second
// light source — in the dark, the beam is how you know he is coming.
import * as THREE from 'three';

function mat(color) {
  return new THREE.MeshLambertMaterial({ color });
}

export function buildFarmer() {
  const group = new THREE.Group();

  // The farmer chases toward -Z, so his body must face -Z. The body parts
  // are built facing +Z (nose, moustache, chest straps at +Z), so they live
  // in an inner group turned 180° around Y. The lantern, spotlight, target
  // and light shaft stay on the outer group: their -Z aim (spot target at
  // z=-12, shaft at z=-6) is already correct in world space and must not
  // flip with the body.
  const body = new THREE.Group();
  body.rotation.y = Math.PI;
  group.add(body);

  // Legs (blue overalls) + boots.
  const legGeo = new THREE.CylinderGeometry(0.13, 0.15, 0.7, 10);
  const legMat = mat(0x2e4a7a);
  const legL = new THREE.Mesh(legGeo, legMat);
  legL.position.set(-0.2, 0.45, 0);
  const legR = legL.clone();
  legR.position.x = 0.2;
  body.add(legL, legR);
  const bootGeo = new THREE.BoxGeometry(0.24, 0.16, 0.45);
  const bootMat = mat(0x4a2c14);
  const bootL = new THREE.Mesh(bootGeo, bootMat);
  bootL.position.set(-0.2, 0.08, 0.08);
  const bootR = bootL.clone();
  bootR.position.x = 0.2;
  body.add(bootL, bootR);

  // Torso: red checked shirt (two tones of red boxes suggest the check).
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.85, 0.45), mat(0xb03030));
  torso.position.set(0, 1.25, 0);
  body.add(torso);
  const strapGeo = new THREE.BoxGeometry(0.14, 0.8, 0.02);
  const strapMat = mat(0x2e4a7a);
  const strapL = new THREE.Mesh(strapGeo, strapMat);
  strapL.position.set(-0.22, 1.28, 0.24);
  const strapR = strapL.clone();
  strapR.position.x = 0.22;
  body.add(strapL, strapR);

  // Arms, pumping while he runs.
  const armGeo = new THREE.CylinderGeometry(0.1, 0.1, 0.65, 8);
  const armMat = mat(0xb03030);
  const armL = new THREE.Mesh(armGeo, armMat);
  armL.position.set(-0.48, 1.25, 0);
  const armR = armL.clone();
  armR.position.x = 0.48;
  body.add(armL, armR);

  // Head + nose + moustache.
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 12), mat(0xe8b98a));
  head.position.set(0, 1.95, 0);
  body.add(head);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), mat(0xd99a6a));
  nose.position.set(0, 1.92, 0.28);
  body.add(nose);
  const moustache = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.06, 0.06), mat(0x6b4a2a));
  moustache.position.set(0, 1.83, 0.27);
  body.add(moustache);

  // Straw hat: brim disc + dome.
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.5, 0.05, 16), mat(0xe8c95a));
  brim.position.set(0, 2.16, 0);
  body.add(brim);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xe8c95a));
  dome.position.set(0, 2.16, 0);
  body.add(dome);

  // Blob shadow.
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.65, 20),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3 }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  body.add(shadow);

  // The storm lantern, in his right hand: a little cage with a hot core, a
  // real spotlight aimed down the track, and a visible shaft of warm light
  // (a translucent additive cone) so the beam reads even in a still frame.
  const lantern = new THREE.Group();
  lantern.position.set(0.55, 0.85, 0.15);
  const cage = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.3, 0.22), mat(0x2a2a2a));
  lantern.add(cage);
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.1, 10, 8),
    // v3: HDR core — the lantern is a bloom source, not just a yellow dot.
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc46a).multiplyScalar(2.5) }),
  );
  lantern.add(core);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.02, 6, 12, Math.PI), mat(0x2a2a2a));
  handle.position.y = 0.2;
  lantern.add(handle);
  group.add(lantern);
  const spot = new THREE.SpotLight(0xffc46a, 60, 30, 0.42, 0.55, 1.4);
  spot.position.set(0.55, 0.85, 0.15);
  // v3: the lantern casts the chase's second shadow map — 1024, tight, so
  // the turkey's shadow stretches ahead of it in the beam. (The barn fire
  // lights stay shadowless: a point-light shadow is a 6-face cubemap each.)
  spot.castShadow = true;
  spot.shadow.mapSize.set(1024, 1024);
  spot.shadow.camera.near = 0.5;
  spot.shadow.camera.far = 30;
  spot.shadow.bias = -0.002;
  spot.shadow.normalBias = 0.02;
  const spotTarget = new THREE.Object3D();
  spotTarget.position.set(0, 0.4, -12);
  group.add(spotTarget);
  spot.target = spotTarget;
  group.add(spot);
  const shaft = new THREE.Mesh(
    new THREE.ConeGeometry(1.9, 12, 12, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xffc46a, transparent: true, opacity: 0.035,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false,
    }),
  );
  shaft.rotation.x = Math.PI / 2 - 0.12; // apex at the lantern, widening forward
  shaft.position.set(0.55, 0.7, -6);
  group.add(shaft);

  return { group, legL, legR, armL, armR, head, shadow, lantern, spot, shaft, core };
}

// Per-frame farmer pose: `mode` is 'chase' | 'search' | 'sprint', `t` world time.
export function animateFarmer(parts, t, mode, speed) {
  const run = mode === 'search' ? 0 : Math.min(1, speed / 10);
  const swing = Math.sin(t * 11) * 0.8 * run;
  parts.legL.rotation.x = swing;
  parts.legR.rotation.x = -swing;
  parts.armL.rotation.x = mode === 'search' ? -2.4 : -swing * 0.9; // scratching his head
  parts.armR.rotation.x = mode === 'search' ? 0.2 : swing * 0.9;
  parts.group.position.y = Math.abs(Math.sin(t * 11)) * 0.12 * run;
  parts.head.rotation.y = mode === 'search' ? Math.sin(t * 3) * 0.9 : Math.sin(t * 1.4) * 0.15;
  // The lantern swings with the run, sweeps side to side while he searches,
  // and burns brightest when he sprints — the beam is the warning.
  const sweep = mode === 'search' ? Math.sin(t * 2.2) * 0.7 : Math.sin(t * 1.4) * 0.12;
  parts.lantern.rotation.z = -swing * 0.4;
  parts.lantern.rotation.y = sweep;
  parts.spot.intensity = mode === 'sprint' ? 90 : mode === 'search' ? 45 : 60;
  parts.shaft.material.opacity = mode === 'sprint' ? 0.05 : mode === 'search' ? 0.025 : 0.035;
  parts.shaft.rotation.y = sweep;
  const flick = 0.9 + Math.sin(t * 11 + 1) * 0.1;
  parts.core.scale.setScalar(flick);
}
