// Cinder Atoll — the world. One job: the island itself. It grows the trees,
// rocks and berry bushes from a seed, runs the day-night cycle, moves the
// player, harvests what is clicked, spawns the night's hounds, and keeps
// the score. The renderer draws this state; it never changes it.
import {
  WORLD_W,
  WORLD_H,
  ISLAND_CX,
  ISLAND_CY,
  ISLAND_R,
  SPAWN_X,
  SPAWN_Y,
  DAY_SECONDS,
  NIGHT_SECONDS,
  CYCLE_SECONDS,
  TWILIGHT_SECONDS,
  PLAYER_SPEED,
  PLAYER_RADIUS,
  HARVEST_RANGE,
  ATTACK_RANGE,
  ATTACK_COOLDOWN,
  HAND_DAMAGE,
  SPEAR_DAMAGE,
  SPEAR_RANGE_BONUS,
  TREE_COUNT,
  ROCK_COUNT,
  BUSH_COUNT,
  TREE_HITS,
  ROCK_HITS,
  BUSH_HITS,
  TREE_WOOD,
  ROCK_STONE,
  BUSH_FIBER,
  BUSH_BERRIES,
  HOUND_SPAWN_INTERVAL,
  HOUND_FIRST_SPAWN_DELAY,
} from './config.js';
import { createRng } from './random.js';
import { createPlayer, drainHunger, addItem, eatBerry, eatCooked } from './player.js';
import { spawnHound, updateHounds } from './creatures.js';
import { craft, cookBerries } from './crafting.js';

const STEP = 1 / 60;

/** 1 in full daylight, 0 in deep night, with dawn and dusk ramps. */
export function daylightFactor(world) {
  const pos = world.time % CYCLE_SECONDS;
  if (pos < DAY_SECONDS - TWILIGHT_SECONDS) return 1;
  if (pos < DAY_SECONDS) return 1 - (pos - (DAY_SECONDS - TWILIGHT_SECONDS)) / TWILIGHT_SECONDS;
  if (pos < CYCLE_SECONDS - TWILIGHT_SECONDS) return 0;
  return (pos - (CYCLE_SECONDS - TWILIGHT_SECONDS)) / TWILIGHT_SECONDS;
}

/** True once the sun is down. */
export function isNight(world) {
  return (world.time % CYCLE_SECONDS) >= DAY_SECONDS;
}

/** "Day 2 — Night" and the like, for the HUD. */
export function timeLabel(world) {
  const pos = world.time % CYCLE_SECONDS;
  const phase = pos < DAY_SECONDS ? 'Day' : 'Night';
  const span = pos < DAY_SECONDS ? DAY_SECONDS : NIGHT_SECONDS;
  const start = pos < DAY_SECONDS ? 0 : DAY_SECONDS;
  const pct = Math.round(((pos - start) / span) * 100);
  return { day: world.day, phase, pct };
}

/** The score: days lived, things built, hounds beaten, food gathered. */
export function worldScore(world) {
  return (
    (world.day - 1) * 100 +
    world.stats.built * 10 +
    world.stats.kills * 15 +
    world.stats.gathered * 2 +
    world.stats.cooked * 5
  );
}

function placeResource(rng, kind, taken) {
  for (let tries = 0; tries < 40; tries += 1) {
    const angle = rng.angle();
    const r = 120 + rng.next() * (ISLAND_R - 220);
    const x = ISLAND_CX + Math.cos(angle) * r;
    const y = ISLAND_CY + Math.sin(angle) * r;
    if (Math.hypot(x - SPAWN_X, y - SPAWN_Y) < 130) continue;
    let clear = true;
    for (const t of taken) {
      if (Math.hypot(t.x - x, t.y - y) < 78) {
        clear = false;
        break;
      }
    }
    if (!clear) continue;
    return { kind, x, y, hp: kind === 'tree' ? TREE_HITS : kind === 'rock' ? ROCK_HITS : BUSH_HITS };
  }
  return null;
}

function initWorld(world, seed) {
  world.seed = seed;
  world.rng = createRng(seed);
  world.time = 0;
  world.day = 1;
  world.player = createPlayer(SPAWN_X, SPAWN_Y);
  world.resources = [];
  world.structures = [];
  world.hounds = [];
  world.particles = [];
  world.floats = [];
  world.respawnQueue = [];
  world.stats = { gathered: 0, built: 0, kills: 0, cooked: 0 };
  world.over = false;
  world.overReason = '';
  world.spawnTimer = HOUND_FIRST_SPAWN_DELAY;
  world.rainUntil = -1;
  world.nextRain = world.rng.range(80, 140);
  world.clouds = [];
  for (let i = 0; i < 7; i += 1) {
    world.clouds.push({
      x: world.rng.range(0, WORLD_W),
      y: world.rng.range(0, WORLD_H),
      s: world.rng.range(90, 190),
      v: world.rng.range(6, 14),
    });
  }
  world.decor = [];
  for (let i = 0; i < 90; i += 1) {
    const angle = world.rng.angle();
    const r = world.rng.next() * (ISLAND_R - 40);
    world.decor.push({
      x: ISLAND_CX + Math.cos(angle) * r,
      y: ISLAND_CY + Math.sin(angle) * r,
      kind: world.rng.pick(['tuft', 'shell', 'flower', 'pebble']),
      s: world.rng.range(0.7, 1.3),
    });
  }
  const taken = [{ x: SPAWN_X, y: SPAWN_Y }];
  for (let i = 0; i < TREE_COUNT; i += 1) {
    const spot = placeResource(world.rng, 'tree', taken);
    if (spot) {
      world.resources.push(spot);
      taken.push(spot);
    }
  }
  for (let i = 0; i < ROCK_COUNT; i += 1) {
    const spot = placeResource(world.rng, 'rock', taken);
    if (spot) {
      world.resources.push(spot);
      taken.push(spot);
    }
  }
  for (let i = 0; i < BUSH_COUNT; i += 1) {
    const spot = placeResource(world.rng, 'bush', taken);
    if (spot) {
      world.resources.push(spot);
      taken.push(spot);
    }
  }
}

/** A fresh island from a seed. */
export function createWorld(seed) {
  const world = {
    audio: null,
    reset() {
      initWorld(this, this.seed);
    },
    addParticles(x, y, n, color) {
      for (let i = 0; i < n; i += 1) {
        const a = this.rng.angle();
        const sp = this.rng.range(30, 120);
        this.particles.push({
          x,
          y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 30,
          life: this.rng.range(0.4, 0.9),
          maxLife: 0.9,
          color,
          size: this.rng.range(2, 5),
        });
      }
    },
    addFloat(x, y, text, color) {
      this.floats.push({ x, y, text, life: 1.4, color });
    },
    killHound(hound) {
      hound.hp = 0;
      this.stats.kills += 1;
      addItem(this.player, 'fiber', 2);
      this.addParticles(hound.x, hound.y, 18, '#5a4a7a');
      this.addFloat(hound.x, hound.y - 24, '+2 fiber', '#c9b8ff');
      this.audio?.houndDown();
    },
  };
  initWorld(world, seed);
  return world;
}

/** Push the player out of solid things: trees, rocks, walls, fires. */
function collide(player, world) {
  const solids = [];
  for (const r of world.resources) solids.push({ x: r.x, y: r.y, r: 20 });
  for (const s of world.structures) {
    if (s.hp <= 0) continue;
    solids.push({ x: s.x, y: s.y, r: s.kind === 'wall' ? 22 : 15 });
  }
  for (const s of solids) {
    const dx = player.x - s.x;
    const dy = player.y - s.y;
    const d = Math.hypot(dx, dy);
    const min = PLAYER_RADIUS + s.r;
    if (d > 0.01 && d < min) {
      player.x = s.x + (dx / d) * min;
      player.y = s.y + (dy / d) * min;
    }
  }
  // The sea is the island's edge: stay on the sand.
  const dx = player.x - ISLAND_CX;
  const dy = player.y - ISLAND_CY;
  const d = Math.hypot(dx, dy);
  const max = ISLAND_R - 24;
  if (d > max) {
    player.x = ISLAND_CX + (dx / d) * max;
    player.y = ISLAND_CY + (dy / d) * max;
  }
  player.x = Math.max(PLAYER_RADIUS, Math.min(WORLD_W - PLAYER_RADIUS, player.x));
  player.y = Math.max(PLAYER_RADIUS, Math.min(WORLD_H - PLAYER_RADIUS, player.y));
}

function harvestAt(world, wx, wy) {
  const player = world.player;
  if (player.attackCd > 0) return;
  let best = null;
  let bestD = Infinity;
  for (const r of world.resources) {
    const dClick = Math.hypot(r.x - wx, r.y - wy);
    const dPlayer = Math.hypot(r.x - player.x, r.y - player.y);
    if (dPlayer < HARVEST_RANGE && dClick < 70 && dClick < bestD) {
      best = r;
      bestD = dClick;
    }
  }
  if (!best) return;
  player.attackCd = ATTACK_COOLDOWN;
  best.hp -= 1;
  world.audio?.chop();
  world.addParticles(best.x, best.y - 10, 5, best.kind === 'tree' ? '#5da24f' : best.kind === 'rock' ? '#9a9aa2' : '#d6455a');
  if (best.hp > 0) return;
  world.resources = world.resources.filter((r) => r !== best);
  if (best.kind === 'tree') {
    addItem(player, 'wood', TREE_WOOD);
    world.addFloat(best.x, best.y - 24, `+${TREE_WOOD} wood`, '#e8cf9a');
  } else if (best.kind === 'rock') {
    addItem(player, 'stone', ROCK_STONE);
    world.addFloat(best.x, best.y - 24, `+${ROCK_STONE} stone`, '#c9c9d2');
  } else {
    addItem(player, 'fiber', BUSH_FIBER);
    addItem(player, 'berry', BUSH_BERRIES);
    world.addFloat(best.x, best.y - 24, `+${BUSH_FIBER} fiber +${BUSH_BERRIES} berry`, '#ff8fa0');
  }
  world.stats.gathered += 1;
  world.audio?.pickup();
  world.respawnQueue.push({ kind: best.kind, at: world.time + 45 });
}

function attackAt(world, wx, wy) {
  const player = world.player;
  if (player.attackCd > 0) return;
  const range = ATTACK_RANGE + (player.hasSpear ? SPEAR_RANGE_BONUS : 0);
  let best = null;
  let bestD = Infinity;
  for (const h of world.hounds) {
    const dClick = Math.hypot(h.x - wx, h.y - wy);
    const dPlayer = Math.hypot(h.x - player.x, h.y - player.y);
    if (dPlayer < range && dClick < 70 && dClick < bestD) {
      best = h;
      bestD = dClick;
    }
  }
  if (!best) return;
  player.attackCd = ATTACK_COOLDOWN;
  const dmg = player.hasSpear ? SPEAR_DAMAGE : HAND_DAMAGE;
  best.hp -= dmg;
  world.audio?.swing();
  world.addParticles(best.x, best.y, 7, '#ffd23e');
  world.addFloat(best.x, best.y - 22, `-${dmg}`, '#ffd23e');
  const dx = best.x - player.x;
  const dy = best.y - player.y;
  const d = Math.hypot(dx, dy) || 1;
  best.x += (dx / d) * 10;
  best.y += (dy / d) * 10;
  if (best.hp <= 0) world.killHound(best);
}

/**
 * Advance the world one fixed step. `input` is the player's intent this
 * step: { mx, my, actionX, actionY, action, build, eat, cook }.
 */
export function worldStep(world, dt, input) {
  if (world.over) return;
  const player = world.player;
  const prevDay = world.day;
  world.time += dt;
  world.day = Math.floor(world.time / CYCLE_SECONDS) + 1;
  if (world.day !== prevDay) {
    world.addFloat(player.x, player.y - 40, `Day ${world.day} — you survived the night!`, '#8fe388');
    world.audio?.dawn();
    // Dawn breaks the hunt: the surviving hounds melt back into the dark.
    for (const h of world.hounds) world.addParticles(h.x, h.y, 10, '#5a4a7a');
    world.hounds = [];
  }

  // Move.
  const mx = input.mx || 0;
  const my = input.my || 0;
  const len = Math.hypot(mx, my);
  if (len > 0.01) {
    const nx = mx / Math.max(1, len);
    const ny = my / Math.max(1, len);
    player.x += nx * PLAYER_SPEED * dt;
    player.y += ny * PLAYER_SPEED * dt;
    player.face = nx < -0.1 ? -1 : nx > 0.1 ? 1 : player.face;
    player.moving = true;
    player.walkPhase += dt * 10;
    collide(player, world);
  } else {
    player.moving = false;
  }
  player.attackCd = Math.max(0, player.attackCd - dt);

  // Act: one click harvests a resource or strikes a hound.
  if (input.action === 'use' && input.actionX !== undefined) {
    attackAt(world, input.actionX, input.actionY);
    harvestAt(world, input.actionX, input.actionY);
  }
  if (input.build) {
    craft(world, input.build, input.actionX ?? player.x + 50, input.actionY ?? player.y);
  }
  if (input.eat) {
    if (!eatBerry(player)) eatCooked(player);
    else world.audio?.eat();
  }
  if (input.cook) cookBerries(world);

  // Hunger and starvation.
  drainHunger(player, dt);

  // The night brings hounds.
  if (isNight(world)) {
    world.spawnTimer -= dt;
    const cap = Math.min(2 + world.day, 6);
    if (world.spawnTimer <= 0 && world.hounds.length < cap) {
      world.hounds.push(spawnHound(world));
      world.spawnTimer = HOUND_SPAWN_INTERVAL;
      world.audio?.growl();
    }
  } else {
    world.spawnTimer = HOUND_FIRST_SPAWN_DELAY;
  }
  updateHounds(world, dt);
  world.structures = world.structures.filter((s) => s.hp > 0);

  // Resources grow back, so a long run never runs dry.
  for (const q of world.respawnQueue) {
    if (world.time < q.at) continue;
    const taken = world.resources.concat(world.structures);
    const spot = placeResource(world.rng, q.kind, taken);
    if (spot) world.resources.push(spot);
  }
  world.respawnQueue = world.respawnQueue.filter((q) => world.time < q.at);

  // Weather: clouds drift, rain comes and goes.
  for (const c of world.clouds) {
    c.x += c.v * dt;
    if (c.x - c.s > WORLD_W) c.x = -c.s;
  }
  if (world.time >= world.nextRain) {
    world.rainUntil = world.time + 12;
    world.nextRain = world.time + world.rng.range(100, 170);
  }

  // Particles and floating text fade.
  for (const p of world.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 60 * dt;
  }
  world.particles = world.particles.filter((p) => p.life > 0);
  for (const f of world.floats) {
    f.life -= dt;
    f.y -= 22 * dt;
  }
  world.floats = world.floats.filter((f) => f.life > 0);

  // Death ends the run.
  if (player.hp <= 0) {
    player.hp = 0;
    world.over = true;
    world.overReason = player.hunger <= 0 ? 'Starved on Cinder Atoll.' : 'Taken by the gloomhounds.';
    world.audio?.gameOver();
  }
}

export { STEP };
