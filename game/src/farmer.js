// Farmer Hodge, built from Three.js primitives: straw hat, red checked shirt,
// blue overalls, big boots — and a very determined expression. He runs behind the
// turkey, pauses to search (scratching his head), then sprints. A floating "?"
// appears over his head while he searches.
import * as THREE from 'three';

function mat(color) {
  return new THREE.MeshLambertMaterial({ color });
}

export function buildFarmer() {
  const group = new THREE.Group();

  // Legs (blue overalls) + boots.
  const legGeo = new THREE.CylinderGeometry(0.13, 0.15, 0.7, 10);
  const legMat = mat(0x2e4a7a);
  const legL = new THREE.Mesh(legGeo, legMat);
  legL.position.set(-0.2, 0.45, 0);
  const legR = legL.clone();
  legR.position.x = 0.2;
  group.add(legL, legR);
  const bootGeo = new THREE.BoxGeometry(0.24, 0.16, 0.45);
  const bootMat = mat(0x4a2c14);
  const bootL = new THREE.Mesh(bootGeo, bootMat);
  bootL.position.set(-0.2, 0.08, 0.08);
  const bootR = bootL.clone();
  bootR.position.x = 0.2;
  group.add(bootL, bootR);

  // Torso: red checked shirt (two tones of red boxes suggest the check).
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.85, 0.45), mat(0xb03030));
  torso.position.set(0, 1.25, 0);
  group.add(torso);
  const strapGeo = new THREE.BoxGeometry(0.14, 0.8, 0.02);
  const strapMat = mat(0x2e4a7a);
  const strapL = new THREE.Mesh(strapGeo, strapMat);
  strapL.position.set(-0.22, 1.28, 0.24);
  const strapR = strapL.clone();
  strapR.position.x = 0.22;
  group.add(strapL, strapR);

  // Arms, pumping while he runs.
  const armGeo = new THREE.CylinderGeometry(0.1, 0.1, 0.65, 8);
  const armMat = mat(0xb03030);
  const armL = new THREE.Mesh(armGeo, armMat);
  armL.position.set(-0.48, 1.25, 0);
  const armR = armL.clone();
  armR.position.x = 0.48;
  group.add(armL, armR);

  // Head + nose + moustache.
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 12), mat(0xe8b98a));
  head.position.set(0, 1.95, 0);
  group.add(head);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), mat(0xd99a6a));
  nose.position.set(0, 1.92, 0.28);
  group.add(nose);
  const moustache = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.06, 0.06), mat(0x6b4a2a));
  moustache.position.set(0, 1.83, 0.27);
  group.add(moustache);

  // Straw hat: brim disc + dome.
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.5, 0.05, 16), mat(0xe8c95a));
  brim.position.set(0, 2.16, 0);
  group.add(brim);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xe8c95a));
  dome.position.set(0, 2.16, 0);
  group.add(dome);

  // Blob shadow.
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.65, 20),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3 }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  group.add(shadow);

  return { group, legL, legR, armL, armR, head, shadow };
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
}
