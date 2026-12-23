// Keyboard and touch input. Held keys give steering and throttle each frame; one-shot
// presses (start, item, pause, mute) are queued as bit flags and taken once by the loop,
// so a press between two frames is never lost and never counted twice.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_ITEM = 4;

const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ShiftLeft: 'drift', ShiftRight: 'drift',
  Space: 'item', KeyX: 'item',
  Enter: 'confirm',
  KeyP: 'pause', Escape: 'pause',
  KeyM: 'mute',
};

export function createInput(canvas) {
  const held = new Set();
  const pressed = new Set();
  let touchSteer = 0;
  let touchThrottle = 0;

  function onKeyDown(event) {
    const name = KEYMAP[event.code];
    if (!name) return;
    event.preventDefault();
    if (!held.has(name)) pressed.add(name);
    held.add(name);
  }
  function onKeyUp(event) {
    const name = KEYMAP[event.code];
    if (name) held.delete(name);
  }
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', () => {
    held.clear();
    touchSteer = 0;
    touchThrottle = 0;
  });
  canvas.addEventListener('pointerdown', (event) => {
    // Touch: left half steers, right half is the throttle. A tap also confirms.
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    if (x < 0.5) touchSteer = x < 0.25 ? -1 : 1;
    else touchThrottle = 1;
    pressed.add('confirm');
  });
  canvas.addEventListener('pointerup', () => {
    touchSteer = 0;
    touchThrottle = 0;
  });

  return {
    /** -1 for left, 1 for right, 0 for neither or both (plus any touch steering). */
    direction() {
      let steer = 0;
      if (held.has('left')) steer -= 1;
      if (held.has('right')) steer += 1;
      return steer + touchSteer;
    },
    /** 1 for throttle, -1 for brake/reverse, 0 for neither (plus any touch throttle). */
    throttle() {
      let value = 0;
      if (held.has('up')) value += 1;
      if (held.has('down')) value -= 1;
      return value + touchThrottle;
    },
    drifting() {
      return held.has('drift');
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      let actions = 0;
      if (pressed.has('confirm')) actions |= ACTION_CONFIRM;
      if (pressed.has('pause')) actions |= ACTION_PAUSE;
      if (pressed.has('item')) actions |= ACTION_ITEM;
      pressed.clear();
      return actions;
    },
    mutePressed() {
      const hit = pressed.has('mute');
      pressed.delete('mute');
      return hit;
    },
  };
}
