// The staged screenshot scenes behind ?shot=start|play|kitchen|end. Each one plays
// the real rules forward from a fresh world for a fixed number of steps, steered by
// a simple autopilot (pick the lane clear furthest ahead, jump what cannot be
// dodged, dash on open ground, chase corn when it is safe), so the frame is what a
// short game really looks like — and the same seed always gives the same frame.
import { LANES, SHOT_END_LIMIT_SECONDS, SHOT_PLAY_SECONDS, SHOT_START_SECONDS, STEP } from './config.js';
import { EVENT_CAUGHT, EVENT_ESCAPED } from './world.js';

const SAMPLE = STEP;
const JUMPABLE = new Set(['hay', 'fence', 'pumpkin', 'crate', 'falling']);

/** How far ahead (metres) the nearest hazard sits in each lane; Infinity when clear. */
function laneClearance(state) {
  const turkeyZ = -state.distance;
  const clearance = LANES.map(() => Infinity);
  const cornIn = LANES.map(() => Infinity);
  for (const e of state.entities) {
    const ahead = turkeyZ - e.z; // > 0 while the entity is still in front
    if (ahead < -2 || ahead > 45) continue;
    const laneIndex = LANES.reduce((best, lane, i) => (Math.abs(e.x - lane) < Math.abs(e.x - LANES[best]) ? i : best), 0);
    if (Math.abs(e.x - LANES[laneIndex]) > 1.3) continue;
    if (e.kind === 'corn' || e.kind === 'goldcorn' || e.kind === 'feather') {
      if (ahead >= 0) cornIn[laneIndex] = Math.min(cornIn[laneIndex], ahead);
      continue;
    }
    if (ahead >= 0) clearance[laneIndex] = Math.min(clearance[laneIndex], ahead);
  }
  return { clearance, cornIn };
}

/** The autopilot's controls for this step: steer, jump, dash. */
function autopilot(state) {
  const { clearance, cornIn } = laneClearance(state);
  const tk = state.turkey;
  const currentLane = LANES.reduce((best, lane, i) => (Math.abs(tk.x - lane) < Math.abs(tk.x - LANES[best]) ? i : best), 0);

  // Pick the lane clear furthest ahead (no cap: a lane clear for 45 m beats one
  // clear for 25 m); a nearby corn breaks ties toward its lane. Switching lanes
  // costs forward travel, so a far lane pays for the metres it takes to get there.
  let targetLane = currentLane;
  let bestScore = -Infinity;
  for (let i = 0; i < LANES.length; i++) {
    let score = clearance[i];
    if (cornIn[i] < 15 && clearance[i] > 10) score += 4;
    if (i === currentLane) score += 1.5; // do not swerve for nothing
    score -= Math.abs(LANES[i] - tk.x) * 1.2; // the switch's forward-travel cost
    if (score > bestScore) {
      bestScore = score;
      targetLane = i;
    }
  }
  const targetX = LANES[targetLane];
  // Bang-bang-ish steering: full speed until close, then ease in.
  const lateral = Math.max(-1, Math.min(1, (targetX - tk.x) * 1.2));

  // Jump the nearest jumpable hazard in the turkey's own lane when it is close.
  let jump = false;
  const turkeyZ = -state.distance;
  for (const e of state.entities) {
    const ahead = turkeyZ - e.z;
    if (ahead < 1.5 || ahead > 6.5) continue;
    if (Math.abs(e.x - tk.x) > 1.2) continue;
    if (JUMPABLE.has(e.kind) && tk.grounded) {
      jump = true;
      break;
    }
  }

  // Dash only on long open ground (two rows clear): at dash speed a 12 m kitchen
  // row arrives in 0.6 s, too fast to switch lanes for the row after it.
  const dash = clearance[currentLane] > 30 && state.dashCooldown <= 0;
  return { lateral, surge: 0, jump, dash };
}

/**
 * Set `world` to the named scene and return the screen to draw over it and the
 * best score to show. start: the title over the farmyard. play: 26 s of good
 * play. kitchen: the kitchen stage, ovens and knives in view, farmer close.
 * end: good play all the way to the forest gate — the ESCAPED screen.
 */
export function stageShot(name, world) {
  if (name === 'start') {
    world.reset();
    for (let i = 0; i < SHOT_START_SECONDS / SAMPLE; i++) world.stepAttract(SAMPLE);
    return { screen: 'title', best: 0 };
  }
  if (name === 'kitchen') {
    world.teleport(1050);
    for (let i = 0; i < 7 / SAMPLE; i++) {
      const events = world.step(SAMPLE, autopilot(world.state));
      if (events & (EVENT_CAUGHT | EVENT_ESCAPED)) break;
    }
    bringFarmerIntoFrame(world);
    return { screen: 'play', best: world.state.score };
  }
  if (name === 'end') {
    world.reset();
    for (let i = 0; i < SHOT_END_LIMIT_SECONDS / SAMPLE; i++) {
      const events = world.step(SAMPLE, autopilot(world.state));
      if (events & (EVENT_CAUGHT | EVENT_ESCAPED)) break;
    }
    const escaped = world.state.over === 'escaped';
    return { screen: escaped ? 'escaped' : 'caught', best: world.state.score };
  }
  // play (and any unknown name)
  world.reset();
  for (let i = 0; i < SHOT_PLAY_SECONDS / SAMPLE; i++) {
    const events = world.step(SAMPLE, autopilot(world.state));
    if (events & (EVENT_CAUGHT | EVENT_ESCAPED)) break;
  }
  bringFarmerIntoFrame(world);
  return { screen: 'play', best: world.state.score };
}

// The chase only reads as a chase when the farmer is in the frame. The camera
// sits ~8 m behind the turkey and looks down ~10°, so a pursuer only enters the
// bottom of the frame when he is about 4–5 m ahead of the camera — a gap of
// ~3.5 m, his straw hat looming right behind the turkey. That moment really
// happens in play (after a stumble, or mid-sprint), so the action shots use it.
function bringFarmerIntoFrame(world) {
  if (world.state.farmerGap > 3.5) {
    world.state.farmerGap = 3.5;
    world.updateVisuals(STEP);
  }
}
