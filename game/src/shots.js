// The staged screenshot scenes behind ?shot=start|play|kitchen|end. Each one plays
// the real rules forward from a fresh world for a fixed number of steps, steered by
// a simple autopilot (pick the lane clear furthest ahead, jump what cannot be
// dodged, dash on open ground, chase corn when it is safe), so the frame is what a
// short game really looks like — and the same seed always gives the same frame.
import { LANES, SHOT_END_LIMIT_SECONDS, SHOT_START_SECONDS, STEP } from './config.js';
import { EVENT_CAUGHT, EVENT_ESCAPED } from './world.js';

const SAMPLE = STEP;
const JUMPABLE = new Set(['hay', 'fence', 'pumpkin', 'crate', 'falling', 'emberlow', 'debris']);
// Hazards no jump clears: an oven or a fire wall in a lane is a reason to leave
// that lane, not a reason to jump. (A pendulum is not in this set — its blade
// swings, so the lane is sometimes safe to run through.)
const UNJUMPABLE = new Set(['oven', 'firewall']);

/** How far ahead (metres) the nearest hazard sits in each lane; Infinity when clear.
 * `danger` is the nearest OVEN / FIRE WALL / PENDULUM in the lane — the hazards
 * that cost a life and cannot be jumped. It is tracked SEPARATELY from the
 * nearest hazard of any kind: a pendulum hiding behind a jumpable hay bale
 * used to be invisible to the lane scoring until the hay was jumped, and then
 * the autopilot was already in the pendulum lane with 10 m to react. That
 * is why the kitchen bled lives on the cosmetic-stream layouts (7–23
 * pendulum contacts on seeds 2/7/11/23): the autopilot kept walking into
 * pendulum lanes it could not see. */
function laneClearance(state) {
  const turkeyZ = -state.distance;
  const clearance = LANES.map(() => Infinity);
  const cornIn = LANES.map(() => Infinity);
  const blocked = LANES.map(() => null);
  const danger = LANES.map(() => Infinity);
  const dangerKind = LANES.map(() => null);
  for (const e of state.entities) {
    const ahead = turkeyZ - e.z; // > 0 while the entity is still in front
    if (ahead < -2 || ahead > 45) continue;
    const laneIndex = LANES.reduce((best, lane, i) => (Math.abs(e.x - lane) < Math.abs(e.x - LANES[best]) ? i : best), 0);
    if (Math.abs(e.x - LANES[laneIndex]) > 1.3) continue;
    if (e.kind === 'corn' || e.kind === 'goldcorn' || e.kind === 'feather') {
      if (ahead >= 0) cornIn[laneIndex] = Math.min(cornIn[laneIndex], ahead);
      continue;
    }
    if (ahead >= 0 && ahead < clearance[laneIndex]) {
      clearance[laneIndex] = ahead;
      blocked[laneIndex] = e.kind;
    }
    if ((e.kind === 'oven' || e.kind === 'firewall' || e.kind === 'pendulum') && ahead >= 0 && ahead < danger[laneIndex]) {
      danger[laneIndex] = ahead;
      dangerKind[laneIndex] = e.kind;
    }
  }
  return { clearance, cornIn, blocked, danger, dangerKind };
}

/** The autopilot's controls for this step: steer, jump, dash. */
function autopilot(state) {
  const { clearance, cornIn, blocked, danger, dangerKind } = laneClearance(state);
  const tk = state.turkey;
  const currentLane = LANES.reduce((best, lane, i) => (Math.abs(tk.x - lane) < Math.abs(tk.x - LANES[best]) ? i : best), 0);

  // Pick the lane clear furthest ahead (no cap: a lane clear for 45 m beats one
  // clear for 25 m); a nearby corn breaks ties toward its lane. Switching lanes
  // costs forward travel, so a far lane pays for the metres it takes to get there.
  // HYSTERESIS: the greedy score flips its target as new rows come into range
  // (a lane that looked best 45 m out can look worst 15 m out), and the turkey
  // then swings across the whole track — straight through a pendulum lane at
  // y=0. So the autopilot keeps its previous target unless the new best beats
  // it by more than 4 points. The target is remembered on the state so it
  // survives across steps but resets with the run (distance 0).
  if (state.distance === 0) state.apTarget = undefined;
  let targetLane = currentLane;
  let bestScore = -Infinity;
  for (let i = 0; i < LANES.length; i++) {
    let score = clearance[i];
    if (cornIn[i] < 15 && clearance[i] > 10) score += 4;
    // A fire wall or oven ahead is a hard reason to leave the lane: it cannot
    // be jumped, and the free lane of a fire-wall row is the one with the low
    // ember strip — this is what breaks the tie between the three lanes of a
    // fire-wall row, all of which read "10 m clear" at first glance. A
    // pendulum is worse than an oven to the autopilot: its blade sweeps ±2.2 m
    // along the track on a phase the autopilot cannot time, so a jump over it
    // is a coin flip — avoid the lane outright whenever any other lane is
    // even remotely viable (-45 beats an oven lane at -30 and any jumpable
    // lane, so the autopilot only enters a pendulum lane when all three
    // lanes are bad and the jump is the last resort). The penalties read the
    // DANGER distance (nearest life-costing hazard), not the nearest hazard
    // of any kind — a pendulum behind a hay bale still counts.
    if (dangerKind[i] === 'pendulum' && danger[i] < 30) score -= 45;
    else if (UNJUMPABLE.has(dangerKind[i]) && danger[i] < 30) score -= 30;
    if (i === currentLane) score += 1.5; // do not swerve for nothing
    score -= Math.abs(LANES[i] - tk.x) * 1.2; // the switch's forward-travel cost
    if (score > bestScore) {
      bestScore = score;
      targetLane = i;
    }
  }
  // Hysteresis: do not flip-flop. Keep the previous target unless the new
  // best is clearly better — a 4-point margin is a whole lane-switch cost.
  if (state.apTarget !== undefined && state.apTarget !== targetLane) {
    let prevScore = clearance[state.apTarget];
    if (cornIn[state.apTarget] < 15 && clearance[state.apTarget] > 10) prevScore += 4;
    if (dangerKind[state.apTarget] === 'pendulum' && danger[state.apTarget] < 30) prevScore -= 45;
    else if (UNJUMPABLE.has(dangerKind[state.apTarget]) && danger[state.apTarget] < 30) prevScore -= 30;
    if (state.apTarget === currentLane) prevScore += 1.5;
    prevScore -= Math.abs(LANES[state.apTarget] - tk.x) * 1.2;
    if (bestScore - prevScore < 4) targetLane = state.apTarget;
  }
  state.apTarget = targetLane;
  const targetX = LANES[targetLane];
  // Bang-bang-ish steering: full speed until close, then ease in.
  const lateral = Math.max(-1, Math.min(1, (targetX - tk.x) * 1.2));

  // Jump on a TIME window, not a distance window. A jump lasts 0.77 s, so a
  // jump started 0.8 s before a hazard is already over when the turkey
  // arrives — the v2 widening to 8 m caused exactly that: three trips on
  // ember strips the turkey had jumped "too early" for. Jump 0.15–0.40 s
  // before a low hazard (airborne ≥0.75 m at the crossing), 0.30–0.48 s
  // before a pendulum blade. The pendulum window is NARROW and centred on
  // the jump's peak: the blade only hurts below 1.3 m, and the turkey is
  // above 1.3 m for ~0.35 s mid-jump — jumping 0.22 s early (the old window)
  // put it at ~0.9 m at the crossing, inside the blade. The window scales
  // with speed, so a dash does not break it. Jump when the hazard is in the
  // lane the turkey is steering toward, not only the lane it is standing in.
  let jump = false;
  const turkeyZ = -state.distance;
  const lead = state.speed || 10;
  for (const e of state.entities) {
    const isPendulum = e.kind === 'pendulum';
    const near = (isPendulum ? 0.30 : 0.15) * lead;
    const far = (isPendulum ? 0.48 : 0.4) * lead;
    const ahead = turkeyZ - e.z;
    if (ahead < near || ahead > far) continue;
    // In the way if the hazard is in the lane the turkey is standing in, the
    // lane it is steering toward, OR a lane it will cross on the way there.
    // The transit case is the killer: a turkey switching lanes enters a
    // pendulum's lane too late to jump (it is 1.4 m away, inside the jump
    // window's near edge, at y=0) — so the jump must fire while the turkey
    // is still in the safe lane, timed to the pendulum's z, not its own x.
    const inWay = Math.abs(e.x - tk.x) <= 1.2 || Math.abs(e.x - targetX) <= 1.2
      || (e.x > Math.min(tk.x, targetX) && e.x < Math.max(tk.x, targetX));
    if (!inWay) continue;
    if ((JUMPABLE.has(e.kind) || isPendulum) && tk.grounded) {
      jump = true;
      break;
    }
  }

  // Dash on long open ground (two rows clear): at dash speed a 12 m kitchen
  // row arrives in 0.6 s, too fast to switch lanes for the row after it.
  // The dash is NOT gated on danger: a "no dash near danger" variant was
  // tried and every run died CAUGHT (gap 0) instead — the dash is what pays
  // for the farmer's sprint (+0.54 m per dash, ~6.8 per 15 s cycle), and
  // without it the gap bleeds -1.6 m/cycle and the kitchen (45 s) eats it.
  // The dash stays; the hits it used to cause are fixed by the lane scoring
  // (danger-aware) and the pendulum jump window instead.
  const dash = clearance[currentLane] > 30 && state.dashCooldown <= 0;
  return { lateral, surge: 0, jump, dash, targetLane, targetX };
}

/**
 * Set `world` to the named scene and return the screen to draw over it and the
 * best score to show. start: the title over the farmyard. play: 26 s of good
 * play. kitchen: the kitchen stage, ovens and knives in view, farmer close.
 * end: good play all the way to the forest gate — the ESCAPED screen.
 * Every staged run also leaves window.__trace: one snapshot per second of
 * play (time, distance, farmer gap, lives, hits, lane, stage), so a failed
 * run can be diagnosed instead of guessed at.
 */
function snapTrace(state, ctrl) {
  // The nearest hazard in the turkey's own lane within 12 m, plus the turkey's
  // height — so a missed jump shows up as y=0 with a jumpable hazard 2 m ahead.
  // `ctrl` is the autopilot's output for this step (target lane, jump, dash),
  // so a wrong lane choice shows up as the target, not just the position.
  const turkeyZ = -state.distance;
  let near = null;
  for (const e of state.entities) {
    const ahead = turkeyZ - e.z;
    if (ahead < -2 || ahead > 12) continue;
    if (Math.abs(e.x - state.turkey.x) > 1.2) continue;
    if (!near || ahead < near.ahead) near = { kind: e.kind, ahead: Number(ahead.toFixed(1)), st: e.state ?? '' };
  }
  return {
    t: Number(state.time.toFixed(1)),
    dist: Math.floor(state.distance),
    gap: Number(state.farmerGap.toFixed(1)),
    lives: state.lives,
    hits: { ...state.hits },
    x: Number(state.turkey.x.toFixed(1)),
    y: Number(state.turkey.y.toFixed(2)),
    ctrl: ctrl ? { lat: Number(ctrl.lateral.toFixed(2)), jump: !!ctrl.jump, dash: !!ctrl.dash, tgt: ctrl.targetLane } : null,
    near,
    stage: state.stage,
  };
}

export function stageShot(name, world) {
  const trace = [];
  if (name === 'start') {
    world.stageTitleScene();
    for (let i = 0; i < SHOT_START_SECONDS / SAMPLE; i++) world.stepAttract(SAMPLE);
    window.__trace = trace;
    return { screen: 'title', best: 0 };
  }
  if (name === 'kitchen') {
    world.teleport(1050);
    for (let i = 0; i < 7 / SAMPLE; i++) {
      const events = world.step(SAMPLE, autopilot(world.state));
      if (i % 60 === 0) trace.push(snapTrace(world.state));
      if (events & (EVENT_CAUGHT | EVENT_ESCAPED)) break;
    }
    trace.push(snapTrace(world.state));
    bringFarmerIntoFrame(world);
    window.__trace = trace;
    return { screen: 'play', best: world.state.score };
  }
  if (name === 'end') {
    world.reset();
    for (let i = 0; i < SHOT_END_LIMIT_SECONDS / SAMPLE; i++) {
      const ctrl = autopilot(world.state);
      const events = world.step(SAMPLE, ctrl);
      // Fine sampling (4 Hz) through the barn entrance, where the v2 hazards
      // start — a missed jump is over in half a second and a 1 Hz trace hides it.
      // Also 4 Hz through the kitchen, where the pendulum/oven gauntlet is.
      const inBarnMouth = world.state.distance > 480 && world.state.distance < 620;
      const inKitchen = world.state.distance > 1000;
      if (i % (inBarnMouth || inKitchen ? 15 : 60) === 0) trace.push(snapTrace(world.state, ctrl));
      if (events & (EVENT_CAUGHT | EVENT_ESCAPED)) break;
    }
    trace.push(snapTrace(world.state, null));
    window.__trace = trace;
    const escaped = world.state.over === 'escaped';
    return { screen: escaped ? 'escaped' : 'caught', best: world.state.score };
  }
  // play (and any unknown name): the chase INSIDE the burning barn — teleport
  // 20 m past the barn gate and play 8 s, so the frame has fire walls, embers
  // and smoke around the turkey and the farmer's lantern right behind it.
  // (The farmyard storm is the cover's job; the barn fire is this shot's.)
  world.teleport(520);
  for (let i = 0; i < 8 / SAMPLE; i++) {
    const events = world.step(SAMPLE, autopilot(world.state));
    if (i % 60 === 0) trace.push(snapTrace(world.state));
    if (events & (EVENT_CAUGHT | EVENT_ESCAPED)) break;
  }
  trace.push(snapTrace(world.state));
  bringFarmerIntoFrame(world);
  window.__trace = trace;
  return { screen: 'play', best: world.state.score };
}

// The chase only reads as a chase when the farmer is in the frame. The camera
// sits ~8 m behind the turkey and looks down ~10°, so a pursuer only enters the
// bottom of the frame when he is about 4–5 m ahead of the camera — a gap of
// ~4.2 m, his straw hat looming right behind the turkey but leaving the turkey
// itself visible. That moment really happens in play (after a stumble, or
// mid-sprint), so the action shots use it.
function bringFarmerIntoFrame(world) {
  if (world.state.farmerGap > 4.2) {
    world.state.farmerGap = 4.2;
    world.updateVisuals(STEP);
  }
}
