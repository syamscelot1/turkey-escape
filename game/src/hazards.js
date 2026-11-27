// Every thing the turkey can run into, jump over, or grab — all from Three.js
// primitives. Kinds: hay (jumpable), fence (jumpable), pumpkin (jumpable),
// crate (jumpable), oven (Kitchen: tall, glowing, costs a life), pendulum knife
// (Kitchen: swings across the track), falling knife (drops when you get close),
// corn (+10), golden corn (+50, shoves the farmer back), feather (shield, 1 hit).
import * as THREE from 'three';

export const KIND_HAY = 'hay';
export const KIND_FENCE = 'fence';
export const KIND_PUMPKIN = 'pumpkin';
export const KIND_CRATE = 'crate';
export const KIND_OVEN = 'oven';
export const KIND_PENDULUM = 'pendulum';
export const KIND_FALLING = 'falling';
export const KIND_CORN = 'corn';
export const KIND_GOLD_CORN = 'goldcorn';
export const KIND_FEATHER = 'feather';

// Half-width the turkey must clear, and the height a jump must beat.
export const HITBOX = {
  [KIND_HAY]: { half: 0.9, height: 1.0 },
  [KIND_FENCE]: { half: 0.9, height: 1.1 },
  [KIND_PUMPKIN]: { half: 0.7, height: 0.7 },
  [KIND_CRATE]: { half: 0.8, height: 1.0 },
  [KIND_OVEN]: { half: 1.1, height: 2.2 },
  [KIND_PENDULUM]: { half: 0.9, height: 1.6 },
  [KIND_FALLING]: { half: 0.7, height: 2.4 },
};

function mat(color) {
  return new THREE.MeshLambertMaterial({ color });
}

function buildHay() {
  const g = new THREE.Group();
  const bale = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 1.1, 12), mat(0xd9a441));
  bale.rotation.z = Math.PI / 2;
  bale.position.y = 0.75;
  g.add(bale);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.05, 6, 16), mat(0x8a5a1a));
  band.rotation.y = Math.PI / 2;
  band.position.y = 0.75;
  g.add(band);
  return g;
}

function buildFence() {
  const g = new THREE.Group();
  const wood = mat(0x8a5a2a);
  for (const dz of [-0.35, 0.35]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.12, 0.08), wood);
    rail.position.set(0, 0.55, dz);
    g.add(rail);
  }
  for (const dx of [-0.8, 0, 0.8]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.0, 0.12), wood);
    post.position.set(dx, 0.5, 0);
    g.add(post);
  }
  return g;
}

function buildPumpkin() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.65, 14, 12), mat(0xe86a10));
  body.scale.set(1, 0.85, 1);
  body.position.y = 0.55;
  g.add(body);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 0.3, 8), mat(0x4a6a1a));
  stem.position.y = 1.15;
  stem.rotation.z = 0.3;
  g.add(stem);
  return g;
}

function buildCrate() {
  const g = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.0, 1.0), mat(0xa97a3a));
  box.position.y = 0.5;
  g.add(box);
  const edge = mat(0x6b4a1a);
  for (const dy of [0.08, 0.92]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.08, 1.04), edge);
    bar.position.y = dy;
    g.add(bar);
  }
  return g;
}

function buildOven() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.0, 2.1, 1.1), mat(0x3a3a42));
  body.position.y = 1.05;
  g.add(body);
  // Glowing door: the mouth of the beast.
  const door = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 1.1, 0.06),
    new THREE.MeshBasicMaterial({ color: 0xff7a1a }),
  );
  door.position.set(0, 1.0, 0.58);
  g.add(door);
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.3, 0.04), mat(0x222228));
  doorFrame.position.set(0, 1.0, 0.56);
  g.add(doorFrame);
  // Chimney + heat shimmer cone.
  const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.8, 10), mat(0x55555e));
  chimney.position.set(0.6, 2.4, -0.2);
  g.add(chimney);
  const glow = new THREE.Mesh(
    new THREE.ConeGeometry(0.9, 1.6, 10, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xff9a2a, transparent: true, opacity: 0.22, side: THREE.DoubleSide }),
  );
  glow.position.set(0, 1.2, 0.9);
  g.add(glow);
  return { group: g, door, glow };
}

function buildPendulum() {
  const g = new THREE.Group();
  // A wooden gallows frame over the track.
  const wood = mat(0x6b4a1a);
  for (const dx of [-1.3, 1.3]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.2, 0.18), wood);
    post.position.set(dx, 1.6, 0);
    g.add(post);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.18, 0.18), wood);
  beam.position.set(0, 3.1, 0);
  g.add(beam);
  // The swinging arm + the carving knife itself.
  const pivot = new THREE.Group();
  pivot.position.set(0, 3.1, 0);
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 8), mat(0x333333));
  arm.position.y = -1.1;
  pivot.add(arm);
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.3, 0.42), new THREE.MeshLambertMaterial({ color: 0xd8dce2 }));
  blade.position.y = -2.5;
  pivot.add(blade);
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.35, 0.16), mat(0x3a1c08));
  handle.position.y = -1.8;
  pivot.add(handle);
  g.add(pivot);
  return { group: g, pivot };
}

function buildFalling() {
  const g = new THREE.Group();
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.4, 0.5), new THREE.MeshLambertMaterial({ color: 0xd8dce2 }));
  blade.position.y = 5.5;
  g.add(blade);
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.4, 0.18), mat(0x3a1c08));
  handle.position.y = 6.35;
  g.add(handle);
  // A faint glint marker on the ground so the drop is fair.
  const marker = new THREE.Mesh(
    new THREE.CircleGeometry(0.7, 16),
    new THREE.MeshBasicMaterial({ color: 0xff4040, transparent: true, opacity: 0.35 }),
  );
  marker.rotation.x = -Math.PI / 2;
  marker.position.y = 0.03;
  g.add(marker);
  return { group: g, blade, handle, marker };
}

function buildCorn(golden) {
  const g = new THREE.Group();
  const cob = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.16, 0.7, 10),
    new THREE.MeshLambertMaterial({ color: golden ? 0xffd700 : 0xffc93c, emissive: golden ? 0x664400 : 0x000000 }),
  );
  cob.rotation.z = Math.PI / 2;
  cob.position.y = 0.9;
  g.add(cob);
  const husk = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.5, 8), mat(0x4a8a2a));
  husk.rotation.z = -Math.PI / 2.4;
  husk.position.set(0.45, 0.9, 0);
  g.add(husk);
  return g;
}

function buildFeather() {
  const g = new THREE.Group();
  const feather = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.9, 6), new THREE.MeshLambertMaterial({ color: 0xf2ead8 }));
  feather.scale.set(1, 1, 0.3);
  feather.position.y = 0.9;
  g.add(feather);
  const glow = new THREE.Mesh(
    new THREE.SphereGeometry(0.5, 12, 10),
    new THREE.MeshBasicMaterial({ color: 0xfff2b0, transparent: true, opacity: 0.25 }),
  );
  glow.position.y = 0.9;
  g.add(glow);
  return g;
}

/** Build one entity of `kind` at (x, z). Returns { kind, x, z, group, ...extra }. */
export function buildHazard(kind, x, z, random) {
  let built;
  if (kind === KIND_OVEN) built = buildOven();
  else if (kind === KIND_PENDULUM) built = buildPendulum();
  else if (kind === KIND_FALLING) built = buildFalling();
  else if (kind === KIND_CORN) built = { group: buildCorn(false) };
  else if (kind === KIND_GOLD_CORN) built = { group: buildCorn(true) };
  else if (kind === KIND_FEATHER) built = { group: buildFeather() };
  else if (kind === KIND_HAY) built = { group: buildHay() };
  else if (kind === KIND_FENCE) built = { group: buildFence() };
  else if (kind === KIND_PUMPKIN) built = { group: buildPumpkin() };
  else built = { group: buildCrate() };
  const group = built.group;
  group.position.set(x, 0, z);
  const entity = { kind, x, z, group, phase: random ? random.range(0, Math.PI * 2) : 0, state: 'idle', timer: 0, ...built };
  if (kind === KIND_PENDULUM) entity.swingSpeed = 1.6 + (random ? random.range(-0.3, 0.3) : 0);
  return entity;
}

/** Animate the moving parts of one entity (pendulum swing, falling knife, bobbing pickups). */
export function animateHazard(entity, t, dt, turkeyZ, turkeyX) {
  const g = entity.group;
  if (entity.kind === KIND_PENDULUM) {
    // The blade swings along the track (in z), staying in its own lane — so
    // dodging sideways is always a fair answer to it.
    entity.pivot.rotation.x = Math.sin(t * entity.swingSpeed + entity.phase) * 0.85;
  } else if (entity.kind === KIND_FALLING) {
    // The knife drops only when the turkey is actually in its lane — crossing
    // the lane mid-switch is never punished for a knife aimed elsewhere.
    const dist = turkeyZ - entity.z; // > 0 while the knife is still ahead
    if (entity.state === 'idle' && dist < 10 && dist > 0 && Math.abs(turkeyX - entity.x) < 1.6) {
      entity.state = 'dropping';
      entity.timer = 0;
    }
    if (entity.state === 'dropping') {
      entity.timer += dt;
      const fall = Math.min(1, entity.timer / 0.32);
      const y = 5.5 * (1 - fall * fall) - 0.4 * fall;
      entity.blade.position.y = Math.max(-0.35, y);
      entity.handle.position.y = entity.blade.position.y + 0.85;
      if (fall >= 1) {
        entity.state = 'stuck';
        entity.timer = 0;
      }
    } else if (entity.state === 'stuck') {
      entity.timer += dt;
      entity.marker.material.opacity = 0.1;
      if (entity.timer > 1.4) entity.state = 'done';
    }
  } else if (entity.kind === KIND_CORN || entity.kind === KIND_GOLD_CORN || entity.kind === KIND_FEATHER) {
    g.position.y = Math.sin(t * 3 + entity.phase) * 0.12;
    g.rotation.y = t * 1.5 + entity.phase;
  } else if (entity.kind === KIND_OVEN) {
    // The glow breathes like a furnace.
    entity.glow.material.opacity = 0.16 + Math.sin(t * 4 + entity.phase) * 0.08;
    entity.door.material.color.setHSL(0.06, 1, 0.5 + Math.sin(t * 4 + entity.phase) * 0.08);
  }
}
