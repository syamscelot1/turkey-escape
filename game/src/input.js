// Keyboard + mouse input. Keys are read as a held set every frame; one-shot actions
// (confirm, pause, jump, dash, restart) are queued and taken by the loop with takeActions().
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_JUMP = 4;
export const ACTION_DASH = 8;
export const ACTION_RESTART = 16;

export function createInput(canvas) {
  const keys = new Set();
  let queued = 0;
  let pointerX = null; // 0..1 across the canvas, or null when the mouse is idle
  let pointerDown = false;

  function keyName(event) {
    return event.code;
  }

  function onKeyDown(event) {
    const code = keyName(event);
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(code)) event.preventDefault();
    if (event.repeat) return;
    keys.add(code);
    if (code === 'Enter' || code === 'Space') queued |= ACTION_CONFIRM;
    if (code === 'Space') queued |= ACTION_JUMP;
    if (code === 'KeyP' || code === 'Escape') queued |= ACTION_PAUSE;
    if (code === 'ShiftLeft' || code === 'ShiftRight') queued |= ACTION_DASH;
    if (code === 'KeyR') queued |= ACTION_RESTART;
  }

  function onKeyUp(event) {
    keys.delete(keyName(event));
  }

  function onPointerMove(event) {
    const rect = canvas.getBoundingClientRect();
    pointerX = (event.clientX - rect.left) / Math.max(1, rect.width);
  }

  function onPointerDown(event) {
    onPointerMove(event);
    pointerDown = true;
    queued |= ACTION_JUMP;
    queued |= ACTION_CONFIRM;
  }

  function onPointerUp() {
    pointerDown = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointerleave', () => {
    pointerX = null;
  });

  return {
    // -1 (left) .. 0 .. +1 (right): keys first, mouse steering when no key is held.
    lateral() {
      const left = keys.has('KeyA') || keys.has('ArrowLeft');
      const right = keys.has('KeyD') || keys.has('ArrowRight');
      if (left && !right) return -1;
      if (right && !left) return 1;
      if (pointerX !== null) {
        const target = (pointerX - 0.5) * 2; // -1..1
        if (Math.abs(target) > 0.08) return Math.max(-1, Math.min(1, target * 1.6));
      }
      return 0;
    },
    // -1 (slow down a little) .. +1 (hurry a little), from up/down keys.
    surge() {
      if (keys.has('KeyW') || keys.has('ArrowUp')) return 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) return -1;
      return 0;
    },
    pointerHeld() {
      return pointerDown;
    },
    takeActions() {
      const actions = queued;
      queued = 0;
      return actions;
    },
  };
}
