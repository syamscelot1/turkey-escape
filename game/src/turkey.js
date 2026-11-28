// Giblet the turkey, built from Three.js primitives only: a brown body, a fan of
// autumn-coloured tail feathers, a red wattle, orange beak and skinny legs. The group
// is animated by the world each step: bobbing while running, leaning into turns,
// wings spread on a jump, feathers flared when the farmer gets close.
import * as THREE from 'three';

const BODY_BROWN = 0x7a4a21;
const DARK_BROWN = 0x5a3416;
const TAIL_COLORS = [0xd94f04, 0xf59a1b, 0xffd25e, 0x8c2f39, 0xc96a1e];

function mat(color) {
  return new THREE.MeshLambertMaterial({ color });
}

export function buildTurkey() {
  const group = new THREE.Group();

  // Body: a plump ellipsoid, tilted slightly forward.
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.62, 20, 16), mat(BODY_BROWN));
  body.scale.set(1, 0.95, 1.25);
  body.position.set(0, 0.95, 0);
  body.rotation.x = 0.18;
  group.add(body);

  // Belly patch, lighter.
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.45, 16, 12), mat(0xa97a4a));
  belly.scale.set(0.85, 0.8, 0.9);
  belly.position.set(0, 0.82, 0.28);
  group.add(belly);

  // Tail fan: five flattened cones fanned behind, autumn colours.
  const tail = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const feather = new THREE.Mesh(new THREE.ConeGeometry(0.22, 1.15, 6), mat(TAIL_COLORS[i]));
    feather.scale.set(1, 1, 0.28);
    const angle = (i - 2) * 0.42;
    feather.position.set(Math.sin(angle) * 0.55, 1.15 + Math.cos(angle) * 0.35, -0.62);
    feather.rotation.set(-0.5, 0, -angle);
    tail.add(feather);
  }
  tail.position.set(0, 0.25, 0);
  group.add(tail);

  // Wings: flattened spheres at the sides.
  const wingGeo = new THREE.SphereGeometry(0.34, 12, 10);
  const wingL = new THREE.Mesh(wingGeo, mat(DARK_BROWN));
  wingL.scale.set(0.35, 0.9, 1.15);
  wingL.position.set(-0.58, 1.0, 0.05);
  const wingR = wingL.clone();
  wingR.position.x = 0.58;
  group.add(wingL, wingR);

  // Neck + head.
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.5, 10), mat(0xc96a4a));
  neck.position.set(0, 1.55, 0.42);
  neck.rotation.x = 0.25;
  group.add(neck);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 12), mat(0xd97b52));
  head.position.set(0, 1.88, 0.52);
  group.add(head);

  // Beak + wattle (the red dangly bit).
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.3, 8), mat(0xf5a623));
  beak.rotation.x = Math.PI / 2;
  beak.position.set(0, 1.86, 0.8);
  group.add(beak);
  const wattle = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), mat(0xd21f2b));
  wattle.scale.set(1, 1.6, 0.7);
  wattle.position.set(0, 1.68, 0.72);
  group.add(wattle);

  // Eyes.
  const eyeGeo = new THREE.SphereGeometry(0.055, 8, 8);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1a0d05 });
  const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
  eyeL.position.set(-0.12, 1.94, 0.72);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.12;
  group.add(eyeL, eyeR);

  // Skinny legs.
  const legGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.55, 8);
  const legMat = mat(0xf5a623);
  const legL = new THREE.Mesh(legGeo, legMat);
  legL.position.set(-0.2, 0.28, 0);
  const legR = legL.clone();
  legR.position.x = 0.2;
  group.add(legL, legR);

  // Cheap blob shadow (no shadow map needed).
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.7, 20),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3 }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  group.add(shadow);

  // The turkey runs toward -Z, away from the chase camera (camera sits at
  // turkeyZ + 8 looking toward turkeyZ - 10). The model is built facing +Z
  // (beak at z=+0.80, tail at z=-0.62), so turn the whole group around Y —
  // otherwise it runs backwards, face toward the camera. animateTurkey only
  // touches rotation.z (lean), which still works on top of this.
  group.rotation.y = Math.PI;

  return { group, body, tail, wingL, wingR, legL, legR, head, shadow };
}

// Per-frame turkey pose: `t` is world time, `speed` m/s, `y` height above ground,
// `lean` -1..1 from steering, `panic` 0..1 as the farmer closes in.
export function animateTurkey(parts, t, speed, y, lean, panic) {
  const run = Math.min(1, speed / 10);
  const bob = Math.sin(t * 13) * 0.06 * run;
  parts.body.position.y = 0.95 + bob;
  parts.body.rotation.z = -lean * 0.18;
  parts.group.rotation.z = -lean * 0.08;
  // Legs pump while running; tuck up in the air.
  const swing = Math.sin(t * 13) * 0.7 * run;
  parts.legL.rotation.x = y > 0.05 ? -0.9 : swing;
  parts.legR.rotation.x = y > 0.05 ? 0.9 : -swing;
  // Wings flap on a jump, flare with panic.
  const flap = (y > 0.05 ? 0.9 : 0) + panic * 0.35;
  parts.wingL.rotation.z = 0.25 + flap;
  parts.wingR.rotation.z = -0.25 - flap;
  // Tail fans wider the closer the farmer is.
  parts.tail.scale.setScalar(1 + panic * 0.25);
  parts.head.rotation.y = Math.sin(t * 2.2) * 0.25; // nervous glances back
  parts.shadow.scale.setScalar(Math.max(0.4, 1 - y * 0.25));
  parts.shadow.material.opacity = Math.max(0.08, 0.3 - y * 0.08);
}
