// Cinder Atoll — input. One job: read the keyboard and the mouse and hand
// the game loop clean intents. WASD or arrows move; a click acts where it
// lands; 1-5 build and craft; F eats; E cooks by a fire; M mutes.
import { RECIPES } from './crafting.js';

const MOVE_KEYS = {
  KeyW: [0, -1],
  ArrowUp: [0, -1],
  KeyS: [0, 1],
  ArrowDown: [0, 1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
};

/** Wire the canvas and the window; returns the live input state. */
export function createInput(canvas) {
  const input = {
    keys: new Set(),
    mouse: { x: 0, y: 0, inside: false },
    clickQueue: [],
    buildKey: null,
    eatPressed: false,
    cookPressed: false,
    mutePressed: false,
    anyPressed: false,
  };

  function canvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (event.clientX - rect.left) * scaleX,
      y: (event.clientY - rect.top) * scaleY,
    };
  }

  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
    if (event.repeat) return;
    input.keys.add(event.code);
    input.anyPressed = true;
    for (const name of Object.keys(RECIPES)) {
      if (event.code === `Digit${RECIPES[name].key}`) input.buildKey = name;
    }
    if (event.code === 'KeyF') input.eatPressed = true;
    if (event.code === 'KeyE') input.cookPressed = true;
    if (event.code === 'KeyM') input.mutePressed = true;
  });
  window.addEventListener('keyup', (event) => {
    input.keys.delete(event.code);
  });
  window.addEventListener('blur', () => {
    input.keys.clear();
  });

  canvas.addEventListener('mousemove', (event) => {
    const p = canvasPoint(event);
    input.mouse.x = p.x;
    input.mouse.y = p.y;
    input.mouse.inside = true;
  });
  canvas.addEventListener('mouseleave', () => {
    input.mouse.inside = false;
  });
  canvas.addEventListener('mousedown', (event) => {
    input.anyPressed = true;
    const p = canvasPoint(event);
    input.clickQueue.push({ x: p.x, y: p.y, button: event.button });
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return input;
}

/** The movement vector from the keys held right now, -1..1 on each axis. */
export function moveVector(input) {
  let mx = 0;
  let my = 0;
  for (const code of input.keys) {
    const dir = MOVE_KEYS[code];
    if (!dir) continue;
    mx += dir[0];
    my += dir[1];
  }
  return { mx, my };
}

/** Take and clear the one-shot intents (build key, eat, cook, mute). */
export function consumePresses(input) {
  const out = {
    build: input.buildKey,
    eat: input.eatPressed,
    cook: input.cookPressed,
    mute: input.mutePressed,
  };
  input.buildKey = null;
  input.eatPressed = false;
  input.cookPressed = false;
  input.mutePressed = false;
  return out;
}

/** Take the oldest queued click, or null when there is none. */
export function consumeClick(input) {
  return input.clickQueue.shift() || null;
}
