// Cinder Atoll — the renderer. One job: draw everything the player sees.
// The island, its trees and fires, the hounds, Wren, the night's darkness
// and its pools of firelight, and the HUD — all drawn procedurally on one
// canvas, in the same hand-drawn palette. It reads the world; it never
// changes it.
import {
  VIEW_W,
  VIEW_H,
  WORLD_W,
  WORLD_H,
  ISLAND_CX,
  ISLAND_CY,
  ISLAND_R,
  CYCLE_SECONDS,
  DAY_SECONDS,
  NIGHT_SECONDS,
  CAMPFIRE_LIGHT_RADIUS,
  TORCH_LIGHT_RADIUS,
  PLAYER_LIGHT_RADIUS,
  PALETTE,
} from './config.js';
import { daylightFactor, isNight, timeLabel, worldScore } from './world.js';
import { RECIPES, costText } from './crafting.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_OVER = 'over';

/** Where the HUD puts things, so clicks can find the same rectangles. */
export function hudLayout() {
  const slots = [];
  const items = ['wood', 'stone', 'fiber', 'berry', 'cooked', 'spear'];
  items.forEach((item, i) => {
    slots.push({ item, x: 16 + i * 62, y: VIEW_H - 64, w: 54, h: 54 });
  });
  const buttons = [];
  const names = ['campfire', 'wall', 'trap', 'torch', 'spear'];
  names.forEach((name, i) => {
    buttons.push({ name, x: 470 + i * 158, y: VIEW_H - 64, w: 148, h: 54 });
  });
  return { slots, buttons };
}

function cameraOf(world) {
  return {
    x: Math.max(0, Math.min(WORLD_W - VIEW_W, world.player.x - VIEW_W / 2)),
    y: Math.max(0, Math.min(WORLD_H - VIEW_H, world.player.y - VIEW_H / 2)),
  };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function bar(ctx, x, y, w, h, frac, fill, label) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  roundRect(ctx, x, y, w, h, 6);
  ctx.fill();
  ctx.fillStyle = fill;
  const fw = Math.max(0, Math.min(1, frac)) * (w - 4);
  if (fw > 0) {
    roundRect(ctx, x + 2, y + 2, fw, h - 4, 4);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(247,239,220,0.7)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, h, 6);
  ctx.stroke();
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + 8, y + h / 2 + 0.5);
}

function drawSeaAndSand(ctx, cam, world) {
  // The teal sea, with slow travelling wave rings.
  const seaGrad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  seaGrad.addColorStop(0, PALETTE.sea);
  seaGrad.addColorStop(1, PALETTE.seaDeep);
  ctx.fillStyle = seaGrad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.strokeStyle = 'rgba(255,255,255,0.10)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 5; i += 1) {
    const r = ISLAND_R + 40 + ((world.time * 12 + i * 90) % 420);
    ctx.beginPath();
    ctx.arc(ISLAND_CX - cam.x, ISLAND_CY - cam.y, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  // The sand disc, speckled.
  ctx.fillStyle = PALETTE.sand;
  ctx.beginPath();
  ctx.arc(ISLAND_CX - cam.x, ISLAND_CY - cam.y, ISLAND_R, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.sandDark;
  for (const d of world.decor) {
    const x = d.x - cam.x;
    const y = d.y - cam.y;
    if (x < -20 || x > VIEW_W + 20 || y < -20 || y > VIEW_H + 20) continue;
    if (d.kind === 'tuft') {
      ctx.strokeStyle = PALETTE.grass;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x - 4, y);
      ctx.lineTo(x - 6, y - 8 * d.s);
      ctx.moveTo(x, y);
      ctx.lineTo(x, y - 10 * d.s);
      ctx.moveTo(x + 4, y);
      ctx.lineTo(x + 6, y - 8 * d.s);
      ctx.stroke();
    } else if (d.kind === 'shell') {
      ctx.fillStyle = '#fff4e0';
      ctx.beginPath();
      ctx.arc(x, y, 3 * d.s, 0, Math.PI * 2);
      ctx.fill();
    } else if (d.kind === 'flower') {
      ctx.fillStyle = '#e88bb0';
      ctx.beginPath();
      ctx.arc(x, y, 3.5 * d.s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffd23e';
      ctx.beginPath();
      ctx.arc(x, y, 1.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = PALETTE.sandDark;
      ctx.beginPath();
      ctx.arc(x, y, 2.5 * d.s, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawTree(ctx, x, y, hp, maxHp, t) {
  const sway = Math.sin(t * 1.2 + x * 0.05) * 3;
  ctx.fillStyle = PALETTE.treeTrunk;
  ctx.fillRect(x - 4, y - 26, 8, 30);
  ctx.fillStyle = PALETTE.treeLeaf;
  ctx.beginPath();
  ctx.arc(x + sway, y - 34, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.treeLeafLight;
  ctx.beginPath();
  ctx.arc(x - 6 + sway, y - 40, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x + 8 + sway, y - 38, 10, 0, Math.PI * 2);
  ctx.fill();
  // A coconut or two marks a tree still standing.
  ctx.fillStyle = '#6b4a2a';
  ctx.beginPath();
  ctx.arc(x - 4 + sway, y - 22, 3, 0, Math.PI * 2);
  ctx.arc(x + 5 + sway, y - 20, 3, 0, Math.PI * 2);
  ctx.fill();
  drawDamageTicks(ctx, x, y - 58, hp, maxHp);
}

function drawRock(ctx, x, y, hp, maxHp) {
  ctx.fillStyle = PALETTE.rockDark;
  ctx.beginPath();
  ctx.ellipse(x, y + 4, 22, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.rock;
  ctx.beginPath();
  ctx.ellipse(x - 3, y, 18, 12, -0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#b9b9c2';
  ctx.beginPath();
  ctx.ellipse(x - 7, y - 5, 7, 4, -0.3, 0, Math.PI * 2);
  ctx.fill();
  drawDamageTicks(ctx, x, y - 20, hp, maxHp);
}

function drawBush(ctx, x, y, hp, maxHp, t) {
  const sway = Math.sin(t * 1.6 + y * 0.06) * 2;
  ctx.fillStyle = PALETTE.grassDark;
  ctx.beginPath();
  ctx.arc(x - 10 + sway, y, 13, 0, Math.PI * 2);
  ctx.arc(x + 10 + sway, y, 13, 0, Math.PI * 2);
  ctx.arc(x + sway, y - 8, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.berry;
  for (let i = 0; i < 5; i += 1) {
    const bx = x - 12 + i * 6 + sway;
    const by = y - 10 + (i % 2) * 7;
    ctx.beginPath();
    ctx.arc(bx, by, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  drawDamageTicks(ctx, x, y - 28, hp, maxHp);
}

function drawDamageTicks(ctx, x, y, hp, maxHp) {
  if (hp >= maxHp) return;
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.fillRect(x - 14, y, 28, 5);
  ctx.fillStyle = '#ffd23e';
  ctx.fillRect(x - 14, y, 28 * (hp / maxHp), 5);
}

function drawCampfire(ctx, x, y, flicker) {
  const f = 1 + Math.sin(flicker * 3) * 0.12;
  ctx.fillStyle = '#5d4126';
  ctx.fillRect(x - 16, y + 6, 32, 6);
  ctx.fillRect(x - 14, y + 1, 28, 5);
  // Stones ring the fire.
  ctx.fillStyle = PALETTE.rock;
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * 20, y + 4 + Math.sin(a) * 8, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  // The flame: three tongues, flickering.
  ctx.fillStyle = PALETTE.fireOuter;
  ctx.beginPath();
  ctx.moveTo(x - 11 * f, y + 4);
  ctx.quadraticCurveTo(x - 8, y - 18 * f, x, y - 26 * f);
  ctx.quadraticCurveTo(x + 8, y - 18 * f, x + 11 * f, y + 4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.fireMid;
  ctx.beginPath();
  ctx.moveTo(x - 7 * f, y + 4);
  ctx.quadraticCurveTo(x - 5, y - 12 * f, x, y - 18 * f);
  ctx.quadraticCurveTo(x + 5, y - 12 * f, x + 7 * f, y + 4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.fireCore;
  ctx.beginPath();
  ctx.ellipse(x, y - 2, 4 * f, 7 * f, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawWall(ctx, x, y, hp, maxHp) {
  ctx.fillStyle = '#8a6a42';
  ctx.fillRect(x - 22, y - 16, 44, 26);
  ctx.strokeStyle = '#6b4f2c';
  ctx.lineWidth = 2;
  for (let i = -1; i <= 1; i += 1) {
    ctx.beginPath();
    ctx.moveTo(x + i * 14, y - 16);
    ctx.lineTo(x + i * 14, y + 10);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(x - 22, y - 4);
  ctx.lineTo(x + 22, y - 4);
  ctx.stroke();
  if (hp < maxHp) drawDamageTicks(ctx, x, y - 24, hp, maxHp);
}

function drawTrap(ctx, x, y) {
  ctx.fillStyle = '#3d2c1c';
  ctx.beginPath();
  ctx.ellipse(x, y + 2, 18, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#d8d2c2';
  for (let i = -1; i <= 1; i += 1) {
    ctx.beginPath();
    ctx.moveTo(x + i * 9 - 3, y + 2);
    ctx.lineTo(x + i * 9, y - 10);
    ctx.lineTo(x + i * 9 + 3, y + 2);
    ctx.closePath();
    ctx.fill();
  }
}

function drawTorch(ctx, x, y, flicker) {
  ctx.fillStyle = '#6b4a2a';
  ctx.fillRect(x - 3, y - 14, 6, 20);
  const f = 1 + Math.sin(flicker * 4) * 0.15;
  ctx.fillStyle = PALETTE.fireMid;
  ctx.beginPath();
  ctx.ellipse(x, y - 18, 5 * f, 8 * f, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.fireCore;
  ctx.beginPath();
  ctx.ellipse(x, y - 17, 2.5 * f, 4.5 * f, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawHound(ctx, x, y, hound, t) {
  const bob = Math.sin(hound.phase) * 2;
  const run = hound.state === 'hunt' ? Math.sin(hound.phase * 2) * 3 : 0;
  // A low shadow body with a hunched back.
  ctx.fillStyle = '#241d33';
  ctx.beginPath();
  ctx.ellipse(x, y + bob, 20, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2e2444';
  ctx.beginPath();
  ctx.arc(x + 14, y - 6 + bob, 9, 0, Math.PI * 2);
  ctx.fill();
  // Horns and ears.
  ctx.fillStyle = '#171226';
  ctx.beginPath();
  ctx.moveTo(x + 10, y - 12 + bob);
  ctx.lineTo(x + 8, y - 22 + bob);
  ctx.lineTo(x + 14, y - 13 + bob);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x + 18, y - 12 + bob);
  ctx.lineTo(x + 20, y - 21 + bob);
  ctx.lineTo(x + 22, y - 12 + bob);
  ctx.closePath();
  ctx.fill();
  // Legs, mid-stride when hunting.
  ctx.strokeStyle = '#171226';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x - 10, y + 6 + bob);
  ctx.lineTo(x - 12 + run, y + 14);
  ctx.moveTo(x + 8, y + 6 + bob);
  ctx.lineTo(x + 10 - run, y + 14);
  ctx.stroke();
  // The eyes are the tell: two embers in the dark.
  ctx.fillStyle = '#ff5a3c';
  ctx.beginPath();
  ctx.arc(x + 15, y - 8 + bob, 2.2, 0, Math.PI * 2);
  ctx.arc(x + 20, y - 8 + bob, 2.2, 0, Math.PI * 2);
  ctx.fill();
  // A thin health bar over a wounded hound.
  if (hound.hp < hound.maxHp) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(x - 16, y - 30, 32, 5);
    ctx.fillStyle = '#ff6b5e';
    ctx.fillRect(x - 16, y - 30, 32 * (hound.hp / hound.maxHp), 5);
  }
  if (hound.state === 'chew') {
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('gnaw!', x, y - 34);
  }
}

function drawPlayer(ctx, x, y, player, t) {
  const bob = player.moving ? Math.sin(player.walkPhase) * 2 : Math.sin(t * 2) * 1;
  const legSwing = player.moving ? Math.sin(player.walkPhase) * 4 : 0;
  // Legs.
  ctx.strokeStyle = '#4a3626';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x - 4, y + 4);
  ctx.lineTo(x - 5 + legSwing, y + 16);
  ctx.moveTo(x + 4, y + 4);
  ctx.lineTo(x + 5 - legSwing, y + 16);
  ctx.stroke();
  // The cartographer's cloak, teal with a sand hem.
  ctx.fillStyle = '#2f6f6a';
  ctx.beginPath();
  ctx.moveTo(x - 12, y + 8);
  ctx.quadraticCurveTo(x - 14, y - 12 + bob, x, y - 14 + bob);
  ctx.quadraticCurveTo(x + 14, y - 12 + bob, x + 12, y + 8);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.sand;
  ctx.fillRect(x - 12, y + 5, 24, 3);
  // A satchel on the hip, and a rolled map on the back.
  ctx.fillStyle = '#8a6a42';
  ctx.fillRect(x + (player.face >= 0 ? 6 : -12), y - 4, 6, 8);
  ctx.fillStyle = '#f2e0b6';
  ctx.fillRect(x - 3, y - 16 + bob, 6, 4);
  // Head and wide-brimmed hat.
  ctx.fillStyle = '#e8b98d';
  ctx.beginPath();
  ctx.arc(x, y - 18 + bob, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#7a5230';
  ctx.beginPath();
  ctx.ellipse(x, y - 22 + bob, 12, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(x - 6, y - 30 + bob, 12, 8);
  // The spear, when carried, rests over the shoulder.
  if (player.hasSpear) {
    ctx.strokeStyle = '#8a6a42';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x - 12, y + 10);
    ctx.lineTo(x + 14, y - 26 + bob);
    ctx.stroke();
    ctx.fillStyle = '#c9c9d2';
    ctx.beginPath();
    ctx.moveTo(x + 14, y - 26 + bob);
    ctx.lineTo(x + 19, y - 20 + bob);
    ctx.lineTo(x + 14, y - 16 + bob);
    ctx.closePath();
    ctx.fill();
  }
}

function drawItemIcon(ctx, item, x, y) {
  if (item === 'wood') {
    ctx.fillStyle = '#8a6a42';
    ctx.fillRect(x - 8, y - 3, 16, 7);
    ctx.fillStyle = '#6b4f2c';
    ctx.fillRect(x - 8, y - 3, 3, 7);
    ctx.fillStyle = '#c89b6a';
    ctx.beginPath();
    ctx.arc(x + 8, y, 3.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (item === 'stone') {
    ctx.fillStyle = PALETTE.rock;
    ctx.beginPath();
    ctx.ellipse(x, y, 9, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#b9b9c2';
    ctx.beginPath();
    ctx.ellipse(x - 2, y - 2, 4, 3, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (item === 'fiber') {
    ctx.strokeStyle = PALETTE.grass;
    ctx.lineWidth = 2;
    for (let i = -2; i <= 2; i += 1) {
      ctx.beginPath();
      ctx.moveTo(x + i * 3, y + 7);
      ctx.quadraticCurveTo(x + i * 4, y - 4, x + i * 5, y - 8);
      ctx.stroke();
    }
  } else if (item === 'berry') {
    ctx.fillStyle = PALETTE.berry;
    ctx.beginPath();
    ctx.arc(x - 4, y + 1, 4.5, 0, Math.PI * 2);
    ctx.arc(x + 4, y - 1, 4.5, 0, Math.PI * 2);
    ctx.arc(x, y - 5, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.grassDark;
    ctx.fillRect(x - 1, y - 10, 2, 4);
  } else if (item === 'cooked') {
    ctx.fillStyle = '#8a6a42';
    ctx.beginPath();
    ctx.ellipse(x, y + 2, 10, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8542a';
    ctx.beginPath();
    ctx.arc(x - 3, y - 2, 3, 0, Math.PI * 2);
    ctx.arc(x + 4, y - 3, 3, 0, Math.PI * 2);
    ctx.fill();
  } else if (item === 'spear') {
    ctx.strokeStyle = '#8a6a42';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x - 9, y + 8);
    ctx.lineTo(x + 8, y - 9);
    ctx.stroke();
    ctx.fillStyle = '#c9c9d2';
    ctx.beginPath();
    ctx.moveTo(x + 8, y - 9);
    ctx.lineTo(x + 12, y - 4);
    ctx.lineTo(x + 7, y - 3);
    ctx.closePath();
    ctx.fill();
  }
}

// The night's darkness, pooled around every light, on a spare canvas.
let lightCanvas = null;
function drawLighting(ctx, world, cam) {
  const daylight = daylightFactor(world);
  if (daylight > 0.97) return;
  if (!lightCanvas) {
    lightCanvas = document.createElement('canvas');
    lightCanvas.width = VIEW_W;
    lightCanvas.height = VIEW_H;
  }
  const lctx = lightCanvas.getContext('2d');
  lctx.clearRect(0, 0, VIEW_W, VIEW_H);
  lctx.globalCompositeOperation = 'source-over';
  lctx.fillStyle = `rgba(5, 8, 34, ${(1 - daylight) * 0.86})`;
  lctx.fillRect(0, 0, VIEW_W, VIEW_H);
  lctx.globalCompositeOperation = 'destination-out';
  const hole = (x, y, r) => {
    const g = lctx.createRadialGradient(x, y, r * 0.15, x, y, r);
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(0.75, 'rgba(0,0,0,0.85)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    lctx.fillStyle = g;
    lctx.beginPath();
    lctx.arc(x, y, r, 0, Math.PI * 2);
    lctx.fill();
  };
  hole(world.player.x - cam.x, world.player.y - cam.y, PLAYER_LIGHT_RADIUS);
  for (const s of world.structures) {
    if (s.kind === 'campfire') hole(s.x - cam.x, s.y - cam.y, CAMPFIRE_LIGHT_RADIUS);
    if (s.kind === 'torch') hole(s.x - cam.x, s.y - cam.y, TORCH_LIGHT_RADIUS);
  }
  ctx.drawImage(lightCanvas, 0, 0);
  // A warm halo stays over each fire even in the dark.
  for (const s of world.structures) {
    if (s.kind !== 'campfire' && s.kind !== 'torch') continue;
    const r = s.kind === 'campfire' ? CAMPFIRE_LIGHT_RADIUS : TORCH_LIGHT_RADIUS;
    const g = ctx.createRadialGradient(s.x - cam.x, s.y - cam.y, 4, s.x - cam.x, s.y - cam.y, r);
    g.addColorStop(0, 'rgba(255, 150, 50, 0.20)');
    g.addColorStop(1, 'rgba(255, 150, 50, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(s.x - cam.x, s.y - cam.y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawWeather(ctx, world, cam) {
  const daylight = daylightFactor(world);
  // Clouds drift over the island by day.
  if (daylight > 0.3) {
    ctx.fillStyle = `rgba(255, 255, 255, ${0.5 * daylight})`;
    for (const c of world.clouds) {
      const x = c.x - cam.x;
      const y = c.y - cam.y;
      if (x < -c.s || x > VIEW_W + c.s || y < -60 || y > VIEW_H + 60) continue;
      ctx.beginPath();
      ctx.ellipse(x, y, c.s * 0.55, c.s * 0.2, 0, 0, Math.PI * 2);
      ctx.ellipse(x + c.s * 0.3, y + 6, c.s * 0.4, c.s * 0.16, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Rain, when it comes, falls in slanted streaks.
  if (world.time < world.rainUntil) {
    ctx.strokeStyle = 'rgba(180, 210, 255, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < 70; i += 1) {
      const rx = ((i * 173 + world.time * 260) % (VIEW_W + 40)) - 20;
      const ry = ((i * 97 + world.time * 420) % (VIEW_H + 40)) - 20;
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 5, ry + 14);
    }
    ctx.stroke();
  }
  // Fireflies wake after dark.
  if (daylight < 0.4) {
    for (let i = 0; i < 14; i += 1) {
      const fx = world.player.x + Math.sin(world.time * 0.5 + i * 2.4) * 180 + Math.cos(i * 7.3) * 60;
      const fy = world.player.y + Math.cos(world.time * 0.4 + i * 1.7) * 140 + Math.sin(i * 3.1) * 50;
      const glow = 0.35 + 0.35 * Math.sin(world.time * 3 + i * 1.9);
      ctx.fillStyle = `rgba(190, 255, 130, ${Math.max(0, glow)})`;
      ctx.beginPath();
      ctx.arc(fx - cam.x, fy - cam.y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** The one-line hint that tells the player what to do next. */
export function hintFor(world) {
  const player = world.player;
  const hasFire = world.structures.some((s) => s.kind === 'campfire');
  if (player.hunger < 30) return 'Hungry! Press F to eat a berry — cook it by a campfire for more.';
  if (isNight(world)) {
    if (!hasFire) return 'Night! Gloomhounds are coming — build a campfire (1) before they reach you.';
    return 'Night! Stay inside the firelight — gloomhounds fear it. Click a hound to strike it.';
  }
  if (!hasFire) return 'Click a tree to chop wood, a rock for stone — build a campfire (1) before nightfall.';
  if (!player.hasSpear) return 'You have fire. Craft a spear (5) to fight the hounds that come tonight.';
  return 'Gather, build, survive. Click a resource to harvest, click a hound to strike.';
}

function drawHUD(ctx, world) {
  const player = world.player;
  const { day, phase, pct } = timeLabel(world);
  // Top bar.
  ctx.fillStyle = PALETTE.hudPanel;
  roundRect(ctx, 12, 10, 1256, 58, 10);
  ctx.fill();
  ctx.strokeStyle = PALETTE.hudBorder;
  ctx.lineWidth = 1.5;
  roundRect(ctx, 12, 10, 1256, 58, 10);
  ctx.stroke();

  bar(ctx, 26, 22, 230, 18, player.hp / player.maxHp, '#e8542a', `Health ${Math.ceil(player.hp)}`);
  bar(ctx, 26, 46, 230, 14, player.hunger / player.maxHunger, '#ffb14e', `Hunger ${Math.ceil(player.hunger)}`);

  // The day arc: the sun climbs by day, the moon by night.
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`Day ${day} — ${phase} ${pct}%`, 640, 26);
  ctx.strokeStyle = 'rgba(247,239,220,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(640, 62, 16, Math.PI, 0);
  ctx.stroke();
  const frac = phase === 'Day' ? pct / 100 : pct / 100;
  const ang = Math.PI + frac * Math.PI;
  const ox = 640 + Math.cos(ang) * 16;
  const oy = 62 + Math.sin(ang) * 16;
  ctx.fillStyle = phase === 'Day' ? '#ffd23e' : '#dfe6ff';
  ctx.beginPath();
  ctx.arc(ox, oy, 6, 0, Math.PI * 2);
  ctx.fill();

  ctx.textAlign = 'right';
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText(`Score ${worldScore(world)}`, 1254, 26);
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillStyle = '#c9b8a0';
  ctx.fillText(
    `${world.stats.built} built · ${world.stats.kills} hounds beaten · ${world.stats.gathered} gathered`,
    1254,
    48,
  );

  // The hint line.
  ctx.textAlign = 'center';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillStyle = '#f7efdc';
  ctx.fillText(hintFor(world), 640, 716);

  // Bottom bar: pockets on the left, building on the right.
  ctx.fillStyle = PALETTE.hudPanel;
  roundRect(ctx, 12, VIEW_H - 70, 1256, 62, 10);
  ctx.fill();
  ctx.strokeStyle = PALETTE.hudBorder;
  roundRect(ctx, 12, VIEW_H - 70, 1256, 62, 10);
  ctx.stroke();

  const { slots, buttons } = hudLayout();
  const labels = { wood: 'Wood', stone: 'Stone', fiber: 'Fiber', berry: 'Berry', cooked: 'Meal', spear: 'Spear' };
  for (const slot of slots) {
    const count = player.inv[slot.item] || 0;
    ctx.fillStyle = count > 0 ? 'rgba(232,207,154,0.16)' : 'rgba(0,0,0,0.35)';
    roundRect(ctx, slot.x, slot.y, slot.w, slot.h, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(247,239,220,0.4)';
    ctx.lineWidth = 1;
    roundRect(ctx, slot.x, slot.y, slot.w, slot.h, 8);
    ctx.stroke();
    drawItemIcon(ctx, slot.item, slot.x + 27, slot.y + 18);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${count}`, slot.x + 27, slot.y + 38);
    ctx.font = '10px system-ui, sans-serif';
    ctx.fillStyle = '#c9b8a0';
    ctx.fillText(labels[slot.item], slot.x + 27, slot.y + 50);
  }

  for (const button of buttons) {
    const recipe = RECIPES[button.name];
    const affordable =
      button.name === 'spear'
        ? !player.hasSpear && player.inv.wood >= 2 && player.inv.stone >= 1
        : Object.entries(recipe.cost).every(([item, n]) => (player.inv[item] || 0) >= n);
    ctx.fillStyle = affordable ? 'rgba(143,227,136,0.22)' : 'rgba(0,0,0,0.35)';
    roundRect(ctx, button.x, button.y, button.w, button.h, 8);
    ctx.fill();
    ctx.strokeStyle = affordable ? '#8fe388' : 'rgba(247,239,220,0.4)';
    ctx.lineWidth = 1.5;
    roundRect(ctx, button.x, button.y, button.w, button.h, 8);
    ctx.stroke();
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`[${recipe.key}] ${recipe.label}`, button.x + 10, button.y + 17);
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillStyle = affordable ? '#8fe388' : '#c9b8a0';
    ctx.fillText(costText(recipe.cost), button.x + 10, button.y + 37);
  }
}

/** Draw the whole game: world, light, weather, HUD. */
export function drawGame(ctx, world) {
  const cam = cameraOf(world);
  const t = world.time;
  drawSeaAndSand(ctx, cam, world);
  for (const r of world.resources) {
    const x = r.x - cam.x;
    const y = r.y - cam.y;
    if (x < -60 || x > VIEW_W + 60 || y < -80 || y > VIEW_H + 60) continue;
    if (r.kind === 'tree') drawTree(ctx, x, y, r.hp, r.kind === 'tree' ? 3 : r.hp, t);
    else if (r.kind === 'rock') drawRock(ctx, x, y, r.hp, 3);
    else drawBush(ctx, x, y, r.hp, 2, t);
  }
  for (const s of world.structures) {
    const x = s.x - cam.x;
    const y = s.y - cam.y;
    if (x < -60 || x > VIEW_W + 60 || y < -80 || y > VIEW_H + 60) continue;
    if (s.kind === 'campfire') drawCampfire(ctx, x, y, t + s.flicker);
    else if (s.kind === 'wall') drawWall(ctx, x, y, s.hp, s.maxHp);
    else if (s.kind === 'trap') drawTrap(ctx, x, y);
    else if (s.kind === 'torch') drawTorch(ctx, x, y, t + s.flicker);
  }
  for (const h of world.hounds) {
    const x = h.x - cam.x;
    const y = h.y - cam.y;
    if (x < -60 || x > VIEW_W + 60 || y < -60 || y > VIEW_H + 60) continue;
    drawHound(ctx, x, y, h, t);
  }
  drawPlayer(ctx, world.player.x - cam.x, world.player.y - cam.y, world.player, t);
  for (const p of world.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x - cam.x, p.y - cam.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (const f of world.floats) {
    ctx.globalAlpha = Math.min(1, f.life);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x - cam.x, f.y - cam.y);
  }
  ctx.globalAlpha = 1;
  drawLighting(ctx, world, cam);
  drawWeather(ctx, world, cam);
  drawHUD(ctx, world);
  return cam;
}

function overlay(ctx, alpha) {
  ctx.fillStyle = `rgba(6, 10, 28, ${alpha})`;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(12, 20, 36, 0.88)';
  roundRect(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = PALETTE.hudBorder;
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h, 14);
  ctx.stroke();
}

/** The title screen: the game's name, its story, and how to play. */
export function drawTitle(ctx, world) {
  drawGame(ctx, world);
  overlay(ctx, 0.55);
  panel(ctx, 290, 130, 700, 540);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 56px Georgia, serif';
  ctx.fillText('CINDER ATOLL', 640, 210);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'italic 20px Georgia, serif';
  ctx.fillText('A cartographer\'s survival', 640, 248);
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillStyle = '#e8dcc0';
  const lines = [
    'Wren washed ashore with nothing but a map case and a lamp.',
    'By day, gather wood, stone, fibre and berries from the island.',
    'By night, gloomhounds hunt in the dark — firelight holds them back.',
    'Build campfires, walls and traps. Cook your berries. Craft a spear.',
    'How many dawns can you see?',
  ];
  lines.forEach((line, i) => ctx.fillText(line, 640, 300 + i * 26));
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillStyle = '#8fe388';
  ctx.fillText('WASD / arrows — move      Click — chop, gather, strike', 640, 462);
  ctx.fillText('1 campfire · 2 wall · 3 trap · 4 torch · 5 spear', 640, 490);
  ctx.fillText('F eat · E cook by the fire · M mute', 640, 518);
  const pulse = 0.6 + 0.4 * Math.sin(world.time * 4);
  ctx.fillStyle = `rgba(255, 210, 62, ${pulse})`;
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('— Click to begin —', 640, 590);
  ctx.fillStyle = '#c9b8a0';
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText('An original game. All art and sound drawn and synthesized in code.', 640, 640);
}

/** The end screen: the run's story, told in numbers. */
export function drawGameOver(ctx, world) {
  drawGame(ctx, world);
  overlay(ctx, 0.6);
  panel(ctx, 340, 180, 600, 440);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff6b5e';
  ctx.font = 'bold 44px Georgia, serif';
  ctx.fillText('THE ATOLL CLAIMS YOU', 640, 260);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'italic 18px Georgia, serif';
  ctx.fillText(world.overReason, 640, 300);
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillStyle = '#ffd23e';
  ctx.fillText(`Score ${worldScore(world)}`, 640, 356);
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillStyle = '#e8dcc0';
  ctx.fillText(`Survived ${world.day - 1} night${world.day - 1 === 1 ? '' : 's'} · ${world.stats.built} things built`, 640, 392);
  ctx.fillText(`${world.stats.kills} gloomhounds beaten · ${world.stats.gathered} harvests · ${world.stats.cooked} meals cooked`, 640, 420);
  const pulse = 0.6 + 0.4 * Math.sin(world.time * 4);
  ctx.fillStyle = `rgba(255, 210, 62, ${pulse})`;
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('— Click to try again —', 640, 500);
  ctx.fillStyle = '#c9b8a0';
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText('Wren\'s map ends here. The atoll keeps its secrets.', 640, 560);
}
