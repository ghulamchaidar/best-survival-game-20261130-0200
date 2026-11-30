// Cinder Atoll — the game loop. One job: own the screens (title, play,
// game over), turn keyboard and mouse into the world's input, and draw
// every frame. With ?shot=day|night|build|hunt in the URL it stages that
// scene instead, for screenshots, and says so on window.__shotReady.
import { createWorld, worldStep, STEP } from './world.js';
import {
  drawGame,
  drawTitle,
  drawGameOver,
  hudLayout,
  SCREEN_TITLE,
  SCREEN_PLAY,
  SCREEN_OVER,
} from './render.js';
import { createInput, moveVector, consumePresses, consumeClick } from './input.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = parseInt(params.get('seed') || '1', 10) || 1;

let world = createWorld(seed);
world.audio = createAudio();
let screen = SCREEN_TITLE;
let lastCam = { x: 0, y: 0 };

// A staged scene: play the rules forward, draw one frame, and report.
if (shotName) {
  const staged = stageShot(shotName, world);
  screen = staged.screen;
  lastCam = drawGame(ctx, world);
  window.__shotReady = true;
  window.__world = world;
} else {
  const input = createInput(canvas);
  let last = performance.now();
  let acc = 0;
  let pendingAction = null;
  let pendingBuild = null;

  function toWorld(sx, sy) {
    return { x: sx + lastCam.x, y: sy + lastCam.y };
  }

  function handleClick(click) {
    world.audio.ensure();
    if (screen === SCREEN_TITLE) {
      world = createWorld((Math.random() * 1000000000) | 0);
      world.audio = inputAudio;
      screen = SCREEN_PLAY;
      return;
    }
    if (screen === SCREEN_OVER) {
      world = createWorld((Math.random() * 1000000000) | 0);
      world.audio = inputAudio;
      screen = SCREEN_PLAY;
      return;
    }
    // The HUD's build buttons and the berry pocket are clickable too.
    const { slots, buttons } = hudLayout();
    for (const button of buttons) {
      if (click.x >= button.x && click.x <= button.x + button.w && click.y >= button.y && click.y <= button.y + button.h) {
        const w = toWorld(click.x, click.y);
        pendingBuild = { name: button.name, x: w.x, y: w.y };
        return;
      }
    }
    for (const slot of slots) {
      if (slot.item === 'berry' && click.x >= slot.x && click.x <= slot.x + slot.w && click.y >= slot.y && click.y <= slot.y + slot.h) {
        pendingAction = { eat: true };
        return;
      }
    }
    const w = toWorld(click.x, click.y);
    pendingAction = { action: 'use', actionX: w.x, actionY: w.y };
  }

  // The audio object lives on the world, so a fresh world keeps its sound.
  let inputAudio = world.audio;

  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    window.__world = world;

    if (input.anyPressed) {
      world.audio.ensure();
      input.anyPressed = false;
    }
    world.audio.tick(dt);

    let click = consumeClick(input);
    while (click) {
      handleClick(click);
      click = consumeClick(input);
    }
    const presses = consumePresses(input);
    if (presses.mute) world.audio.toggleMute();
    if (presses.build) {
      const aim = input.mouse.inside ? toWorld(input.mouse.x, input.mouse.y) : { x: world.player.x + 60, y: world.player.y };
      pendingBuild = { name: presses.build, x: aim.x, y: aim.y };
    }

    if (screen === SCREEN_PLAY) {
      const { mx, my } = moveVector(input);
      const stepInput = { mx, my };
      if (pendingAction) {
        Object.assign(stepInput, pendingAction);
        pendingAction = null;
      }
      if (pendingBuild) {
        stepInput.build = pendingBuild.name;
        stepInput.actionX = pendingBuild.x;
        stepInput.actionY = pendingBuild.y;
        pendingBuild = null;
      }
      if (presses.eat) stepInput.eat = true;
      if (presses.cook) stepInput.cook = true;
      acc += dt;
      let guard = 0;
      while (acc >= STEP && guard < 8) {
        // The one-shot intents ride only the first fixed step of the frame.
        worldStep(world, STEP, guard === 0 ? stepInput : { mx, my });
        acc -= STEP;
        guard += 1;
      }
      if (acc > STEP * 8) acc = 0;
      if (world.over) screen = SCREEN_OVER;
      lastCam = drawGame(ctx, world);
    } else if (screen === SCREEN_OVER) {
      world.time += dt * 0.4;
      drawGameOver(ctx, world);
    } else {
      world.time += dt * 0.4;
      drawTitle(ctx, world);
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
