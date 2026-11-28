// The DOM HUD: score, distance, stage, speed, hearts, the farmer-distance bar,
// comic toast messages, and the top-down minimap (turkey, farmer, next hazards,
// the forest gate). Screens (title / end / pause) are shown and hidden here too.
// v2 (Night of Fire): a dawn countdown — the clock to 06:00, the run's deadline.
import {
  DAWN_END_MINUTES, DAWN_SECONDS, DAWN_START_MINUTES, FARMER_MAX_GAP, GOAL_DISTANCE,
  STAGE_BARN_AT, STAGE_KITCHEN_AT,
} from './config.js';
import { STAGE_NAMES } from './world.js';

export function createHud() {
  const $ = (id) => document.getElementById(id);
  const hud = $('hud');
  const scoreEl = $('score');
  const distEl = $('dist');
  const stageEl = $('stage');
  const speedEl = $('speed');
  const livesEl = $('lives');
  const dawnEl = $('dawn');
  const farmerFill = $('farmerfill');
  const farmerNote = $('farmernote');
  const toastEl = $('toast');
  const minimap = $('minimap');
  const mapCtx = minimap.getContext('2d');
  const titleEl = $('title');
  const endEl = $('end');
  const pauseEl = $('pause');
  const endTitle = $('endtitle');
  const endText = $('endtext');
  const endScore = $('endscore');
  const bestLine = $('bestline');

  let lastToast = '';

  function showTitle(best) {
    hud.classList.remove('on');
    endEl.classList.add('hidden');
    pauseEl.classList.add('hidden');
    titleEl.classList.remove('hidden');
    bestLine.textContent = `Best score: ${best}`;
  }

  function showPlay() {
    titleEl.classList.add('hidden');
    endEl.classList.add('hidden');
    pauseEl.classList.add('hidden');
    hud.classList.add('on');
  }

  function showPause() {
    pauseEl.classList.remove('hidden');
  }

  function hidePause() {
    pauseEl.classList.add('hidden');
  }

  function showEnd(escaped, score, best, distance, reason) {
    hud.classList.remove('on');
    pauseEl.classList.add('hidden');
    titleEl.classList.add('hidden');
    endEl.classList.remove('hidden');
    if (escaped) {
      endTitle.textContent = '🎉 ESCAPED!';
      endText.textContent = `Dawn breaks over the forest gate — Giblet slipped through at ${Math.floor(distance)} m, out of the fire and into the morning! Farmer Hodge is still searching the burning barn.`;
    } else if (reason === 'dawn') {
      endTitle.textContent = '🌅 DAWN BROKE…';
      endText.textContent = 'The sun came up before the gate did — and the table is already set. Outrun the night next time!';
    } else {
      endTitle.textContent = '😱 CAUGHT!';
      endText.textContent = 'Farmer Hodge got you… tonight you are the main course. Gobble one last time, then run again!';
    }
    endScore.textContent = `Score ${score} · Best ${best} · Distance ${Math.floor(distance)} m / ${GOAL_DISTANCE} m`;
  }

  // The dawn clock: 03:30 at the start line, 06:00 at the deadline. The game
  // clock runs 150 game-minutes over DAWN_SECONDS of real play.
  function dawnClock(dawnLeft) {
    const used = Math.max(0, DAWN_SECONDS - dawnLeft);
    const minutes = DAWN_START_MINUTES + (used / DAWN_SECONDS) * (DAWN_END_MINUTES - DAWN_START_MINUTES);
    const hh = Math.floor(minutes / 60);
    const mm = Math.floor(minutes % 60);
    return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  }

  function update(state) {
    scoreEl.textContent = String(state.score);
    distEl.textContent = `${Math.floor(state.distance)} m / ${GOAL_DISTANCE} m`;
    stageEl.textContent = STAGE_NAMES[state.stage] ?? state.stage;
    speedEl.textContent = `${Math.round(state.speed * 3.6)} km/h`;
    livesEl.textContent = '♥'.repeat(Math.max(0, state.lives)) + '♡'.repeat(Math.max(0, 3 - state.lives));
    if (dawnEl) {
      dawnEl.textContent = `🌅 ${dawnClock(state.dawnLeft)} / 06:00`;
      dawnEl.classList.toggle('urgent', state.dawnLeft < 30);
    }
    const gapRatio = Math.max(0, Math.min(1, state.farmerGap / FARMER_MAX_GAP));
    farmerFill.style.width = `${Math.round(gapRatio * 100)}%`;
    farmerNote.textContent = state.farmerMode === 'search'
      ? '🔍 He lost you… searching!'
      : state.farmerMode === 'sprint'
        ? '🏃 SPRINTING! RUN!'
        : state.farmerGap < 5
          ? '⚠️ He is RIGHT behind you!'
          : state.farmerGap < 12
            ? 'He is gaining on you…'
            : 'You are pulling away — keep going!';
    if (state.message && state.messageTimer > 0) {
      if (state.message !== lastToast) {
        toastEl.textContent = state.message;
        lastToast = state.message;
      }
    } else if (lastToast !== '') {
      toastEl.textContent = '';
      lastToast = '';
    }
    drawMinimap(state);
  }

  // Top-down strip: the next 200 m of track. Turkey = yellow dot, farmer = red
  // dot behind, hazards = red squares, corn = yellow dots, the gate = a flag.
  function drawMinimap(state) {
    const w = minimap.width;
    const h = minimap.height;
    mapCtx.clearRect(0, 0, w, h);
    mapCtx.fillStyle = '#2b1608';
    mapCtx.fillRect(0, 0, w, h);
    const range = 200;
    const toY = (z) => h + ((z + state.distance) / range) * h; // ahead = above
    const toX = (x) => w / 2 + (x / 12) * (w / 2 - 8);
    // Track.
    mapCtx.fillStyle = '#6a4a2a';
    mapCtx.fillRect(toX(-5), 0, toX(5) - toX(-5), h);
    // Stage bands.
    mapCtx.fillStyle = 'rgba(232, 122, 58, 0.25)';
    const barnY = toY(-STAGE_BARN_AT);
    const kitchenY = toY(-STAGE_KITCHEN_AT);
    if (barnY > 0) mapCtx.fillRect(0, barnY, w, h - barnY);
    mapCtx.fillStyle = 'rgba(20, 28, 51, 0.35)';
    if (kitchenY > 0) mapCtx.fillRect(0, kitchenY, w, h - kitchenY);
    // Forest gate flag.
    const gateY = toY(-GOAL_DISTANCE);
    if (gateY >= 0 && gateY <= h) {
      mapCtx.fillStyle = '#ffd25e';
      mapCtx.fillRect(w / 2 - 2, gateY - 8, 4, 10);
      mapCtx.beginPath();
      mapCtx.moveTo(w / 2 + 2, gateY - 8);
      mapCtx.lineTo(w / 2 + 14, gateY - 5);
      mapCtx.lineTo(w / 2 + 2, gateY - 2);
      mapCtx.fill();
    }
    // Hazards ahead.
    for (const e of state.entities) {
      const y = toY(e.z);
      if (y < 0 || y > h) continue;
      const isPickup = e.kind === 'corn' || e.kind === 'goldcorn' || e.kind === 'feather';
      mapCtx.fillStyle = isPickup ? '#ffd25e' : '#ff4040';
      mapCtx.fillRect(toX(e.x) - 3, y - 3, 6, 6);
    }
    // Farmer (red) behind the turkey (yellow).
    const farmerY = toY(-state.distance + state.farmerGap);
    mapCtx.fillStyle = '#ff3b30';
    mapCtx.beginPath();
    mapCtx.arc(toX(state.farmerX), Math.min(h - 6, farmerY), 5, 0, Math.PI * 2);
    mapCtx.fill();
    mapCtx.fillStyle = '#ffd25e';
    mapCtx.beginPath();
    mapCtx.arc(toX(state.turkey.x), h - 8, 6, 0, Math.PI * 2);
    mapCtx.fill();
    mapCtx.strokeStyle = '#fff';
    mapCtx.stroke();
  }

  return { showTitle, showPlay, showPause, hidePause, showEnd, update };
}
