// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. Screens: title, play, paused, caught, escaped.
//
// ?seed=N fixes the farm's layout. ?shot=start|play|kitchen|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import * as THREE from 'three';
import { BEST_KEY, GOAL_DISTANCE, STEP } from './config.js';
import { createRandom } from './random.js';
import {
  EVENT_CAUGHT, EVENT_DAWN, EVENT_ESCAPED, EVENT_GOLD, EVENT_HIT, EVENT_LIGHTNING,
  EVENT_PICKUP, EVENT_SHIELD, EVENT_SPOTTED, EVENT_TRIP, createWorld,
} from './world.js';
import {
  ACTION_CONFIRM, ACTION_DASH, ACTION_JUMP, ACTION_PAUSE, ACTION_RESTART, createInput,
} from './input.js';
import { createAudio } from './audio.js';
import { createHud } from './hud.js';
import { stageShot } from './shots.js';
import { createPost } from './post.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const noPost = params.has('nopost'); // debug + perf A/B: plain direct render
const noShadow = params.has('noshadow'); // debug + low-end fallback: skip shadow maps
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
// v3: real shadow maps (PCFSoft, 2048 moon + 1024 lantern — see world.js /
// farmer.js) and NO in-scene tone mapping: the composite pass in post.js
// does ACES itself, so nothing is tone-mapped twice.
renderer.shadowMap.enabled = !noShadow;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.NoToneMapping;

const scene = new THREE.Scene();
const world = createWorld(scene, createRandom(seed));
const hud = createHud();
const audio = createAudio();
const input = createInput(canvas);

// v3 post: HDR bloom + fake depth of field + ACES grade (post.js). The DoF
// focus is the turkey — one point, updated every frame below.
const post = createPost(renderer, { enabled: !noPost });
const focusPoint = new THREE.Vector3();
function updateFocus() {
  focusPoint.set(world.state.turkey.x, world.state.turkey.y + 1.0, -world.state.distance);
}

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h, false);
  world.camera.aspect = w / h;
  world.camera.updateProjectionMatrix();
  post.resize();
}
window.addEventListener('resize', resize);
resize();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const sceneShot = stageShot(name, world);
  hud.showPlay();
  if (sceneShot.screen === 'title') hud.showTitle(sceneShot.best);
  if (sceneShot.screen === 'escaped' || sceneShot.screen === 'caught') {
    hud.showEnd(sceneShot.screen === 'escaped', world.state.score, Math.max(sceneShot.best, world.state.score), world.state.distance, world.state.overReason);
  }
  hud.update(world.state);
  let painted = 0;
  updateFocus();
  function paint() {
    post.render(scene, world.camera, focusPoint);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let screen = 'title'; // title | play | paused | caught | escaped
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let stepSoundAt = 0;

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.unlock();
    world.reset();
    accumulator = 0;
    screen = 'play';
    hud.showPlay();
    audio.gobble();
    announce(`Playing. Run ${GOAL_DISTANCE} metres before dawn — 06:00. 3 lives.`);
  }

  function endGame(escaped) {
    screen = escaped ? 'escaped' : 'caught';
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    hud.showEnd(escaped, world.state.score, best, world.state.distance, world.state.overReason);
    if (escaped) audio.win();
    else audio.lose();
    announce(escaped ? `Escaped! Score ${world.state.score}.` : `Caught! Score ${world.state.score}.`);
  }

  function handleActions(actions) {
    if (actions & ACTION_RESTART && screen !== 'title') {
      startGame();
      return;
    }
    if (actions & ACTION_CONFIRM && (screen === 'title' || screen === 'caught' || screen === 'escaped')) {
      startGame();
      return;
    }
    if (actions & ACTION_PAUSE && screen === 'play') {
      screen = 'paused';
      hud.showPause();
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === 'paused') {
      screen = 'play';
      hud.hidePause();
      announce('Playing.');
    }
  }

  function step(actions) {
    if (screen === 'title') {
      world.stepAttract(STEP);
      return;
    }
    if (screen !== 'play') return;
    const events = world.step(STEP, {
      lateral: input.lateral(),
      surge: input.surge(),
      jump: Boolean(actions & ACTION_JUMP),
      dash: Boolean(actions & ACTION_DASH),
    });
    const now = world.state.time;
    if (now - stepSoundAt > 0.32 && world.state.turkey.grounded) {
      audio.step();
      stepSoundAt = now;
    }
    // Fire crackle near the burning barn (and in the kitchen, where the ovens
    // roar): a quiet burst every couple of seconds, never a loop.
    if ((world.state.stage === 'barn' || world.state.stage === 'kitchen') && Math.random() < 0.012) {
      audio.crackle();
    }
    if (events & EVENT_LIGHTNING) audio.thunder();
    if (events & EVENT_DAWN) announce('Dawn broke — the table is set…');
    if (events & EVENT_PICKUP) audio.pickup();
    if (events & EVENT_GOLD) audio.golden();
    if (events & EVENT_SHIELD) audio.pickup();
    if (events & EVENT_TRIP) {
      audio.thud();
      announce('Tripped! The farmer is gaining!');
    }
    if (events & EVENT_HIT) {
      audio.thud();
      if (world.state.lives === 1) announce('Hit! 1 life left!');
      else announce(`Hit! ${world.state.lives} lives left.`);
    }
    if (events & EVENT_SPOTTED) audio.spotted();
    if (events & EVENT_ESCAPED) endGame(true);
    else if (events & EVENT_CAUGHT) endGame(false);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = input.takeActions();
    handleActions(actions);
    if (screen === 'title' || screen === 'play') {
      let firstStep = true;
      while (accumulator >= STEP && (screen === 'title' || screen === 'play')) {
        step(firstStep ? actions : 0);
        firstStep = false;
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    if (screen === 'play' || screen === 'title') hud.update(world.state);
    updateFocus();
    post.render(scene, world.camera, focusPoint);
  }

  // Buttons on the overlays.
  document.getElementById('playbtn').addEventListener('click', () => {
    if (screen === 'title') startGame();
  });
  document.getElementById('againbtn').addEventListener('click', () => {
    if (screen === 'caught' || screen === 'escaped') startGame();
  });
  document.getElementById('resumebtn').addEventListener('click', () => {
    if (screen === 'paused') {
      screen = 'play';
      hud.hidePause();
    }
  });

  // Leaving the tab pauses a running game rather than letting the farmer catch up unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === 'play') {
      screen = 'paused';
      hud.showPause();
      announce('Paused.');
    }
  });

  hud.showTitle(best);
  announce('Turkey Run. Press Enter or click to play.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();

// A tiny probe hook for local testing (headless screenshots, playtests): the
// page's state, read-only, so a test can tell a caught run from an escaped one.
window.__debug = () => ({
  ready: window.__shotReady === true,
  distance: Math.floor(world.state.distance),
  score: world.state.score,
  lives: world.state.lives,
  farmerGap: Number(world.state.farmerGap.toFixed(1)),
  over: world.state.over,
  overReason: world.state.overReason,
  stage: world.state.stage,
  dawnLeft: Number(world.state.dawnLeft.toFixed(1)),
  hits: world.state.hits,
  hitLog: world.state.hitLog,
  entities: world.state.entities.length,
});
