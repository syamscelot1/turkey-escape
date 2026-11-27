// The world: game state, the farmer's AI, spawning, collisions, scenery, sky and
// camera. The turkey runs toward -Z; its z is -distance, the camera chases behind
// it, and the farmer runs gap metres behind the turkey. Everything is stepped in
// fixed 1/60 s steps by main.js (or by shots.js for the staged screenshots).
import * as THREE from 'three';
import {
  BASE_SPEED, CORN_PUSHBACK, CORN_SCORE, DASH_BOOST, DASH_COOLDOWN, DASH_TIME,
  DESPAWN_BEHIND, FARMER_HIT_COST, FARMER_MAX_GAP, FARMER_PASSIVE_DRIFT,
  FARMER_SEARCH_EVERY, FARMER_SEARCH_TIME, FARMER_SPRINT_TIME, FARMER_START_GAP,
  FARMER_TRIP_COST, GOAL_DISTANCE, GOLD_CORN_PUSHBACK, GOLD_CORN_SCORE, GRAVITY,
  INVULN_TIME, JUMP_VELOCITY, LANES, LATERAL_SPEED, LIVES, MAX_SPEED, ROW_GAP,
  SPAWN_AHEAD, STAGE_BARN_AT, STAGE_KITCHEN_AT, TRACK_HALF,
} from './config.js';
import { buildTurkey, animateTurkey } from './turkey.js';
import { buildFarmer, animateFarmer } from './farmer.js';
import {
  KIND_CORN, KIND_CRATE, KIND_FALLING, KIND_FEATHER, KIND_FENCE, KIND_GOLD_CORN,
  KIND_HAY, KIND_OVEN, KIND_PENDULUM, KIND_PUMPKIN, HITBOX, animateHazard, buildHazard,
} from './hazards.js';

export const EVENT_NONE = 0;
export const EVENT_TRIP = 1;
export const EVENT_HIT = 2;
export const EVENT_PICKUP = 4;
export const EVENT_GOLD = 8;
export const EVENT_SHIELD = 16;
export const EVENT_SPOTTED = 32;
export const EVENT_CAUGHT = 64;
export const EVENT_ESCAPED = 128;

export function stageFor(distance) {
  if (distance < STAGE_BARN_AT) return 'farmyard';
  if (distance < STAGE_KITCHEN_AT) return 'barn';
  return 'kitchen';
}

export const STAGE_NAMES = { farmyard: 'FARMYARD', barn: 'THE BARN', kitchen: 'THE KITCHEN' };

// Sky / fog / ground colours per stage, blended as the turkey crosses between them.
const SKY = {
  farmyard: new THREE.Color(0xffd9a0),
  barn: new THREE.Color(0xe07a3a),
  kitchen: new THREE.Color(0x141c33),
};
const FOGC = {
  farmyard: new THREE.Color(0xf2c98a),
  barn: new THREE.Color(0xc97a4a),
  kitchen: new THREE.Color(0x1c2233),
};
const GROUND = {
  farmyard: new THREE.Color(0x7a9a4a),
  barn: new THREE.Color(0x8a7a3a),
  kitchen: new THREE.Color(0x6a4a2a),
};

function blendColor(out, a, b, t) {
  out.copy(a).lerp(b, t);
  return out;
}

export function createWorld(scene, random) {
  // ---- lights ---------------------------------------------------------------
  const hemi = new THREE.HemisphereLight(0xffe0b0, 0x5a3a1a, 0.9);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffd9a0, 1.4);
  sun.position.set(6, 12, 4);
  scene.add(sun);
  scene.fog = new THREE.Fog(0xf2c98a, 30, 130);
  scene.background = new THREE.Color(0xffd9a0);

  // ---- ground + dirt path (they follow the turkey) ---------------------------
  const groundMat = new THREE.MeshLambertMaterial({ color: 0x7a9a4a });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 600), groundMat);
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);
  const pathMat = new THREE.MeshLambertMaterial({ color: 0xb98a4a });
  const path = new THREE.Mesh(new THREE.PlaneGeometry(11, 600), pathMat);
  path.rotation.x = -Math.PI / 2;
  path.position.y = 0.01;
  scene.add(path);

  // ---- side props: maple trees, fences, hay bales, lamps, counters -----------
  // The kind fits the stage the prop stands in: lamps and counters only in the
  // kitchen, trees and fences out on the farm.
  function propKindFor(z) {
    const stage = stageFor(-z);
    if (stage === 'kitchen') return random.pick(['lamp', 'counter', 'counter', 'lamp', 'fence']);
    if (stage === 'barn') return random.pick(['fence', 'hay', 'tree', 'fence']);
    return random.pick(['tree', 'fence', 'hay', 'tree']);
  }
  function makeProp(kind) {
    const g = new THREE.Group();
    if (kind === 'tree') {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, 2.2, 8), new THREE.MeshLambertMaterial({ color: 0x6b4a2a }));
      trunk.position.y = 1.1;
      g.add(trunk);
      const leaves = new THREE.Mesh(new THREE.SphereGeometry(1.6, 10, 8), new THREE.MeshLambertMaterial({ color: random.pick([0xe86a10, 0xd94f04, 0xf59a1b]) }));
      leaves.position.y = 3.0;
      leaves.scale.y = 0.85;
      g.add(leaves);
    } else if (kind === 'fence') {
      const wood = new THREE.MeshLambertMaterial({ color: 0x8a5a2a });
      for (const dz of [-0.9, 0.9]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 4), wood);
        rail.position.set(0, 0.7, dz);
        g.add(rail);
      }
      for (const dz of [-1.8, 0, 1.8]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.1, 0.14), wood);
        post.position.set(0, 0.55, dz);
        g.add(post);
      }
    } else if (kind === 'hay') {
      const bale = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 1.2, 12), new THREE.MeshLambertMaterial({ color: 0xd9a441 }));
      bale.rotation.z = Math.PI / 2;
      bale.position.y = 0.8;
      g.add(bale);
    } else if (kind === 'lamp') {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.4, 8), new THREE.MeshLambertMaterial({ color: 0x2a2a2a }));
      pole.position.y = 1.7;
      g.add(pole);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffd98a }));
      lamp.position.y = 3.5;
      g.add(lamp);
    } else {
      const counter = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.0, 1.0), new THREE.MeshLambertMaterial({ color: 0x7a5a3a }));
      counter.position.y = 0.5;
      g.add(counter);
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.25, 0.35, 10), new THREE.MeshLambertMaterial({ color: 0x888888 }));
      pot.position.set(-0.5, 1.2, 0);
      g.add(pot);
    }
    return g;
  }
  const propPool = [];
  for (let i = 0; i < 30; i++) {
    const z = -random.range(0, 260);
    const g = makeProp(propKindFor(z));
    const side = random.chance(0.5) ? -1 : 1;
    g.position.set(side * random.range(7.5, 16), 0, z);
    scene.add(g);
    propPool.push(g);
  }

  // ---- landmarks: the red barn, the kitchen arch, the forest gate ------------
  function makeBarn() {
    const g = new THREE.Group();
    const walls = new THREE.Mesh(new THREE.BoxGeometry(10, 6, 8), new THREE.MeshLambertMaterial({ color: 0xa32a1a }));
    walls.position.y = 3;
    g.add(walls);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(7.5, 3.5, 4), new THREE.MeshLambertMaterial({ color: 0x5a2a1a }));
    roof.position.y = 7.5;
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(1, 1, 0.8);
    g.add(roof);
    const door = new THREE.Mesh(new THREE.BoxGeometry(3, 4, 0.2), new THREE.MeshLambertMaterial({ color: 0x6b2a10 }));
    door.position.set(0, 2, 4.05);
    g.add(door);
    return g;
  }
  const barn = makeBarn();
  barn.position.set(16, 0, -600);
  scene.add(barn);

  function makeGate() {
    const g = new THREE.Group();
    const wood = new THREE.MeshLambertMaterial({ color: 0x4a6a2a });
    for (const dx of [-6, 6]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.7, 9, 10), wood);
      post.position.set(dx, 4.5, 0);
      g.add(post);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(14, 1, 1), new THREE.MeshLambertMaterial({ color: 0x6a8a3a }));
    beam.position.y = 9;
    g.add(beam);
    return g;
  }
  const gate = makeGate();
  gate.position.set(0, 0, -GOAL_DISTANCE);
  scene.add(gate);

  // ---- falling leaves --------------------------------------------------------
  const leafGeo = new THREE.PlaneGeometry(0.3, 0.4);
  const leafMat = new THREE.MeshBasicMaterial({ color: 0xe86a10, side: THREE.DoubleSide, transparent: true, opacity: 0.85 });
  const leaves = [];
  for (let i = 0; i < 70; i++) {
    const leaf = new THREE.Mesh(leafGeo, leafMat);
    leaf.position.set(random.range(-16, 16), random.range(0, 9), random.range(-120, 10));
    leaf.rotation.set(random.range(0, 3), random.range(0, 3), 0);
    scene.add(leaf);
    leaves.push({ mesh: leaf, speed: random.range(1, 2.2), sway: random.range(0.5, 1.5), phase: random.range(0, 6) });
  }

  // ---- the actors ------------------------------------------------------------
  const turkey = buildTurkey();
  scene.add(turkey.group);
  const farmer = buildFarmer();
  scene.add(farmer.group);

  // ---- state -----------------------------------------------------------------
  const state = {
    time: 0,
    distance: 0,
    speed: BASE_SPEED,
    score: 0,
    cornBonus: 0,
    lives: LIVES,
    shield: false,
    farmerGap: FARMER_START_GAP,
    farmerMode: 'chase',
    farmerTimer: 0,
    searchIn: FARMER_SEARCH_EVERY,
    dashTimer: 0,
    dashCooldown: 0,
    tripTimer: 0,
    invuln: 0,
    over: null, // 'caught' | 'escaped' | null
    stage: 'farmyard',
    message: '',
    messageTimer: 0,
    turkey: { x: 0, y: 0, vy: 0, grounded: true },
    farmerX: 0,
    entities: [],
    spawnCursor: -24,
    gobbles: 0,
    hits: { oven: 0, pendulum: 0, falling: 0, trip: 0 },
  };

  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 400);

  function clearEntities() {
    for (const e of state.entities) scene.remove(e.group);
    state.entities.length = 0;
  }

  function spawnRow(z) {
    const stage = stageFor(-z);
    const gap = ROW_GAP[stage];
    const roll = random.next();
    const blocked = [];
    const shuffled = [...LANES].sort(() => random.next() - 0.5);
    const blockCount = stage === 'farmyard' ? (roll < 0.55 ? 1 : 2) : stage === 'barn' ? 2 : 2;
    for (let i = 0; i < blockCount; i++) blocked.push(shuffled[i]);
    const freeLane = LANES.find((l) => !blocked.includes(l));

    if (stage === 'kitchen') {
      // Kitchen rows: an oven in one lane and a knife in another, or a knife alone.
      const ovenLane = blocked[0];
      const oven = buildHazard(KIND_OVEN, ovenLane, z, random);
      state.entities.push(oven);
      scene.add(oven.group);
      const knifeKind = random.chance(0.5) ? KIND_PENDULUM : KIND_FALLING;
      const knife = buildHazard(knifeKind, blocked[1], z - 4, random);
      state.entities.push(knife);
      scene.add(knife.group);
      if (random.chance(0.4)) {
        const corn = buildHazard(KIND_CORN, freeLane, z - 8, random);
        state.entities.push(corn);
        scene.add(corn.group);
      }
    } else {
      // Farmyard / barn rows: hay, fences, pumpkins, crates.
      const kinds = stage === 'farmyard'
        ? [KIND_HAY, KIND_FENCE, KIND_PUMPKIN]
        : [KIND_CRATE, KIND_FENCE, KIND_HAY, KIND_PUMPKIN];
      for (const lane of blocked) {
        const e = buildHazard(random.pick(kinds), lane, z, random);
        state.entities.push(e);
        scene.add(e.group);
      }
      // Corn trail down the free lane, sometimes gold, sometimes a feather.
      if (random.chance(0.55)) {
        const kind = random.chance(0.08) ? KIND_GOLD_CORN : KIND_CORN;
        for (let i = 0; i < 3; i++) {
          const corn = buildHazard(kind, freeLane, z - 2 - i * 3, random);
          state.entities.push(corn);
          scene.add(corn.group);
        }
      } else if (random.chance(0.06)) {
        const feather = buildHazard(KIND_FEATHER, freeLane, z - 3, random);
        state.entities.push(feather);
        scene.add(feather.group);
      }
    }
    return gap;
  }

  function setMessage(text, seconds = 2.2) {
    state.message = text;
    state.messageTimer = seconds;
  }

  function hitTurkey(cost, event, text) {
    if (state.invuln > 0 || state.over) return event;
    if (state.shield) {
      state.shield = false;
      state.invuln = INVULN_TIME;
      setMessage('🪶 Feather shield saved you!');
      return EVENT_SHIELD;
    }
    state.lives -= 1;
    state.farmerGap = Math.max(0, state.farmerGap - cost);
    state.invuln = INVULN_TIME;
    state.tripTimer = 0.5;
    setMessage(text);
    if (state.lives <= 0) {
      state.over = 'caught';
      return event | EVENT_CAUGHT;
    }
    return event;
  }

  function reset() {
    clearEntities();
    state.time = 0;
    state.distance = 0;
    state.speed = BASE_SPEED;
    state.score = 0;
    state.cornBonus = 0;
    state.lives = LIVES;
    state.shield = false;
    state.farmerGap = FARMER_START_GAP;
    state.farmerMode = 'chase';
    state.farmerTimer = 0;
    state.searchIn = FARMER_SEARCH_EVERY;
    state.dashTimer = 0;
    state.dashCooldown = 0;
    state.tripTimer = 0;
    state.invuln = 0;
    state.over = null;
    state.stage = 'farmyard';
    state.message = '';
    state.messageTimer = 0;
    state.turkey = { x: 0, y: 0, vy: 0, grounded: true };
    state.farmerX = 0;
    state.spawnCursor = -24;
    state.gobbles = 0;
    turkey.group.position.set(0, 0, 0);
    farmer.group.position.set(0, 0, FARMER_START_GAP);
    ground.position.z = -250;
    path.position.z = -250;
    for (const prop of propPool) {
      const side = random.chance(0.5) ? -1 : 1;
      prop.position.set(side * random.range(7.5, 16), 0, -random.range(0, 260));
    }
  }

  // Jump the run to a distance (used by the kitchen screenshot): fresh entities,
  // the farmer close behind, and the stage set from the distance.
  function teleport(distance) {
    reset();
    state.distance = distance;
    state.stage = stageFor(distance);
    state.spawnCursor = -distance - 24;
    state.farmerGap = 6;
    state.speed = BASE_SPEED + (MAX_SPEED - BASE_SPEED) * (distance / GOAL_DISTANCE);
  }

  // One fixed step. `controls` is { lateral: -1..1, surge: -1..1, jump: bool, dash: bool }.
  // Returns an event bitmask for main.js (sounds, HUD, screens).
  function step(dt, controls) {
    if (state.over) return EVENT_NONE;
    state.time += dt;
    const t = state.time;
    const tk = state.turkey;

    // --- turkey movement -----------------------------------------------------
    tk.x += controls.lateral * LATERAL_SPEED * dt;
    tk.x = Math.max(-TRACK_HALF, Math.min(TRACK_HALF, tk.x));
    if (controls.jump && tk.grounded) {
      tk.vy = JUMP_VELOCITY;
      tk.grounded = false;
    }
    tk.vy -= GRAVITY * dt;
    tk.y += tk.vy * dt;
    if (tk.y <= 0) {
      tk.y = 0;
      tk.vy = 0;
      tk.grounded = true;
    }

    // --- speed ---------------------------------------------------------------
    let targetSpeed = BASE_SPEED + (MAX_SPEED - BASE_SPEED) * (state.distance / GOAL_DISTANCE);
    targetSpeed += controls.surge * 1.6;
    if (state.dashCooldown > 0) state.dashCooldown -= dt;
    if (controls.dash && state.dashCooldown <= 0 && state.dashTimer <= 0) {
      state.dashTimer = DASH_TIME;
      state.dashCooldown = DASH_COOLDOWN;
    }
    if (state.dashTimer > 0) {
      state.dashTimer -= dt;
      targetSpeed += DASH_BOOST;
      state.farmerGap = Math.min(FARMER_MAX_GAP, state.farmerGap + 0.6 * dt);
    }
    if (state.tripTimer > 0) {
      state.tripTimer -= dt;
      targetSpeed *= 0.55;
    }
    state.speed += (targetSpeed - state.speed) * Math.min(1, dt * 3);
    state.distance += state.speed * dt;
    state.score = Math.floor(state.distance) + state.cornBonus;
    state.stage = stageFor(state.distance);
    if (state.invuln > 0) state.invuln -= dt;
    if (state.messageTimer > 0) state.messageTimer -= dt;

    // --- the farmer ----------------------------------------------------------
    state.searchIn -= dt;
    if (state.farmerMode === 'chase' && state.searchIn <= 0) {
      state.farmerMode = 'search';
      state.farmerTimer = FARMER_SEARCH_TIME;
      setMessage('🔍 Farmer Hodge is searching…', 2.4);
    } else if (state.farmerMode === 'search') {
      state.farmerTimer -= dt;
      state.farmerGap = Math.min(FARMER_MAX_GAP, state.farmerGap + 1.6 * dt);
      if (state.farmerTimer <= 0) {
        state.farmerMode = 'sprint';
        state.farmerTimer = FARMER_SPRINT_TIME;
        setMessage('🏃 He spotted you! SPRINTING!', 2.4);
      }
    } else if (state.farmerMode === 'sprint') {
      state.farmerTimer -= dt;
      state.farmerGap = Math.max(0, state.farmerGap - 1.8 * dt);
      if (state.farmerTimer <= 0) {
        state.farmerMode = 'chase';
        state.searchIn = FARMER_SEARCH_EVERY;
      }
    } else {
      state.farmerGap = Math.max(0, state.farmerGap - FARMER_PASSIVE_DRIFT * dt);
      if (state.speed > 12) state.farmerGap = Math.min(FARMER_MAX_GAP, state.farmerGap + 0.2 * dt);
    }
    if (state.farmerGap <= 0) {
      state.over = 'caught';
      setMessage('CAUGHT!', 3);
      return EVENT_CAUGHT;
    }

    // --- spawning + despawning ----------------------------------------------
    const turkeyZ = -state.distance;
    while (state.spawnCursor > turkeyZ - SPAWN_AHEAD) {
      const gap = spawnRow(state.spawnCursor);
      state.spawnCursor -= gap;
    }
    for (let i = state.entities.length - 1; i >= 0; i--) {
      const e = state.entities[i];
      if (e.z > turkeyZ + DESPAWN_BEHIND) {
        scene.remove(e.group);
        state.entities.splice(i, 1);
      }
    }

    // --- collisions ----------------------------------------------------------
    let events = EVENT_NONE;
    for (let i = state.entities.length - 1; i >= 0; i--) {
      const e = state.entities[i];
      const dz = e.z - turkeyZ;
      if (dz < -4 || dz > 4) continue;
      const dx = Math.abs(e.x - tk.x);
      if (e.kind === KIND_CORN || e.kind === KIND_GOLD_CORN || e.kind === KIND_FEATHER) {
        if (Math.abs(dz) < 1.2 && dx < 1.1 && tk.y < 2.2) {
          if (e.kind === KIND_CORN) {
            state.cornBonus += CORN_SCORE;
            state.farmerGap = Math.min(FARMER_MAX_GAP, state.farmerGap + CORN_PUSHBACK);
            events |= EVENT_PICKUP;
          } else if (e.kind === KIND_GOLD_CORN) {
            state.cornBonus += GOLD_CORN_SCORE;
            state.farmerGap = Math.min(FARMER_MAX_GAP, state.farmerGap + GOLD_CORN_PUSHBACK);
            setMessage('🌽 GOLDEN CORN! Farmer Hodge backs off!', 2.2);
            events |= EVENT_GOLD;
          } else {
            state.shield = true;
            setMessage('🪶 Feather shield! One free hit!', 2.2);
            events |= EVENT_SHIELD;
          }
          scene.remove(e.group);
          state.entities.splice(i, 1);
        }
        continue;
      }
      const box = HITBOX[e.kind];
      if (!box) continue;
      if (e.kind !== KIND_PENDULUM && (Math.abs(dz) > 1.1 || dx > box.half + 0.45)) continue;
      if (e.kind === KIND_PENDULUM) {
        // The blade sweeps along the track in its own lane; its z is the swing's reach.
        const bladeZ = e.z + Math.sin(t * e.swingSpeed + e.phase) * 2.2;
        if (Math.abs(bladeZ - turkeyZ) > 1.0 || dx > 0.7 || tk.y > 1.3) continue;
        state.hits.pendulum += 1;
        events |= hitTurkey(FARMER_HIT_COST, EVENT_HIT, '🔪 The carving knife! GOBBLE!');
        if (state.over) return events | EVENT_CAUGHT;
      } else if (e.kind === KIND_FALLING) {
        if (e.state === 'dropping') {
          if (e.blade.position.y > 1.0 || tk.y > 1.0) continue;
          state.hits.falling += 1;
          events |= hitTurkey(FARMER_HIT_COST, EVENT_HIT, '🔪 A knife fell from the sky!');
        } else if (e.state === 'stuck') {
          // The stuck blade is a low obstacle: jump it, or stumble over it.
          if (Math.abs(dz) > 1.0 || dx > 0.7 || tk.y >= 0.5) continue;
          if (state.invuln <= 0) {
            state.hits.trip += 1;
            state.farmerGap = Math.max(0, state.farmerGap - FARMER_TRIP_COST);
            state.tripTimer = 0.6;
            state.invuln = 0.9;
            setMessage('💥 Tripped over a fallen knife!');
            events |= EVENT_TRIP;
          }
        } else continue;
        if (state.over) return events | EVENT_CAUGHT;
      } else if (e.kind === KIND_OVEN) {
        // Ovens are 2.2 m tall: no jump clears them — dodge the lane, not the oven.
        state.hits.oven += 1;
        events |= hitTurkey(FARMER_HIT_COST, EVENT_HIT, '🔥 HOT! The oven burned you!');
        if (state.over) return events | EVENT_CAUGHT;
        scene.remove(e.group);
        state.entities.splice(i, 1);
      } else {
        // Hay, fence, pumpkin, crate: jumpable, otherwise a stumble.
        if (tk.y >= box.height - 0.15) continue;
        if (state.invuln <= 0) {
          state.hits.trip += 1;
          state.farmerGap = Math.max(0, state.farmerGap - FARMER_TRIP_COST);
          state.tripTimer = 0.6;
          state.invuln = 0.9;
          setMessage('💥 Tripped! He is gaining on you!');
          events |= EVENT_TRIP;
        }
        scene.remove(e.group);
        state.entities.splice(i, 1);
      }
    }

    // --- goal ------------------------------------------------------------------
    if (state.distance >= GOAL_DISTANCE) {
      state.over = 'escaped';
      return events | EVENT_ESCAPED;
    }

    // --- visuals ---------------------------------------------------------------
    updateVisuals(dt);
    return events;
  }

  function updateVisuals(dt) {
    const t = state.time;
    const tk = state.turkey;
    const turkeyZ = -state.distance;

    // Turkey + farmer.
    turkey.group.position.set(tk.x, tk.y, turkeyZ);
    const panic = 1 - Math.min(1, state.farmerGap / FARMER_MAX_GAP);
    animateTurkey(turkey, t, state.speed, tk.y, 0, panic);
    state.farmerX += (tk.x * 0.75 - state.farmerX) * Math.min(1, dt * 2);
    farmer.group.position.set(state.farmerX, 0, turkeyZ + state.farmerGap);
    animateFarmer(farmer, t, state.farmerMode, state.speed);
    farmer.group.visible = state.farmerGap < 30;

    // Flashing while invulnerable.
    turkey.group.visible = state.invuln <= 0 || Math.floor(t * 12) % 2 === 0;

    // Ground follows the turkey; path stays centred on the track. The planes
    // run 550 m ahead, past the fog, so no edge is ever visible.
    ground.position.z = turkeyZ - 250;
    path.position.z = turkeyZ - 250;

    // Side props recycle ahead, rebuilt for the stage they land in.
    for (let i = 0; i < propPool.length; i++) {
      const prop = propPool[i];
      if (prop.position.z > turkeyZ + 15) {
        scene.remove(prop);
        const z = prop.position.z - 270;
        const next = makeProp(propKindFor(z));
        const side = random.chance(0.5) ? -1 : 1;
        next.position.set(side * random.range(7.5, 16), 0, z);
        scene.add(next);
        propPool[i] = next;
      }
    }

    // Leaves drift around the camera and recycle.
    for (const leaf of leaves) {
      leaf.mesh.position.y -= leaf.speed * dt;
      leaf.mesh.position.x += Math.sin(t * leaf.sway + leaf.phase) * dt * 0.8;
      leaf.mesh.rotation.x += dt;
      leaf.mesh.rotation.y += dt * 0.7;
      if (leaf.mesh.position.y < 0) {
        leaf.mesh.position.y = random.range(7, 9);
        leaf.mesh.position.x = tk.x + random.range(-16, 16);
        leaf.mesh.position.z = turkeyZ - random.range(0, 90);
      }
    }

    // Entities animate (pendulums swing, knives drop, corn bobs).
    for (const e of state.entities) animateHazard(e, t, dt, turkeyZ, tk.x);

    // Sky / fog / ground blend between stages.
    const d = state.distance;
    let from = 'farmyard';
    let to = 'farmyard';
    let mix = 0;
    if (d < STAGE_BARN_AT - 60) { from = 'farmyard'; to = 'farmyard'; }
    else if (d < STAGE_BARN_AT + 60) { from = 'farmyard'; to = 'barn'; mix = (d - (STAGE_BARN_AT - 60)) / 120; }
    else if (d < STAGE_KITCHEN_AT - 60) { from = 'barn'; to = 'barn'; }
    else if (d < STAGE_KITCHEN_AT + 60) { from = 'barn'; to = 'kitchen'; mix = (d - (STAGE_KITCHEN_AT - 60)) / 120; }
    else { from = 'kitchen'; to = 'kitchen'; }
    blendColor(scene.background, SKY[from], SKY[to], mix);
    blendColor(scene.fog.color, FOGC[from], FOGC[to], mix);
    blendColor(groundMat.color, GROUND[from], GROUND[to], mix);
    const night = to === 'kitchen' ? mix : from === 'kitchen' ? 1 - mix : 0;
    hemi.intensity = 0.9 - night * 0.45;
    sun.intensity = 1.4 - night * 0.8;
    sun.color.setHex(night > 0.5 ? 0x9ab0ff : 0xffd9a0);

    // Chase camera: close behind and above, swaying with the run, shaking on a
    // trip. Close enough that the turkey fills the frame — and the farmer, when
    // he is within ~8 m, looms in shot right behind it.
    const shake = state.tripTimer > 0 ? 0.12 : 0;
    camera.position.set(
      tk.x * 0.55 + (shake ? (random.next() - 0.5) * shake : 0),
      4.3 + Math.sin(t * 13) * 0.05 + tk.y * 0.25,
      turkeyZ + 8.0,
    );
    camera.lookAt(tk.x * 0.7, 1.3 + tk.y * 0.3, turkeyZ - 10);
  }

  // Idle attract mode for the title screen: the turkey stands in the farmyard
  // while leaves fall and the world breathes. No running, no farmer, no danger.
  function stepAttract(dt) {
    state.time += dt;
    updateVisuals(dt);
  }

  return {
    state, camera, reset, teleport, step, stepAttract, updateVisuals,
  };
}
