// Cinder Atoll — the player: Wren, the stranded cartographer. One job:
// the player's body, health, hunger and pockets. Movement and collisions
// live in world.js, which can see the island; this file only knows the
// player itself.
import {
  PLAYER_MAX_HP,
  PLAYER_MAX_HUNGER,
  BERRY_HUNGER,
  COOKED_HUNGER,
  HUNGER_DRAIN_PER_SECOND,
  STARVE_DAMAGE_PER_SECOND,
} from './config.js';

/** A fresh player standing at (x, y) with full health and a full belly. */
export function createPlayer(x, y) {
  return {
    x,
    y,
    hp: PLAYER_MAX_HP,
    maxHp: PLAYER_MAX_HP,
    hunger: PLAYER_MAX_HUNGER,
    maxHunger: PLAYER_MAX_HUNGER,
    // Pockets: wood, stone, fiber, berry, cooked meals, spears.
    inv: { wood: 0, stone: 0, fiber: 0, berry: 0, cooked: 0, spear: 0 },
    hasSpear: false,
    attackCd: 0,
    face: 1,
    moving: false,
    walkPhase: 0,
  };
}

/** Add `n` of `item` to the player's pockets. */
export function addItem(player, item, n) {
  player.inv[item] = (player.inv[item] || 0) + n;
}

/** True when the pockets hold at least the given amounts. */
export function hasItems(player, cost) {
  for (const key of Object.keys(cost)) {
    if ((player.inv[key] || 0) < cost[key]) return false;
  }
  return true;
}

/** Take the given amounts out of the pockets (call only after hasItems). */
export function spendItems(player, cost) {
  for (const key of Object.keys(cost)) {
    player.inv[key] -= cost[key];
  }
}

/** Hunger drains with time; an empty belly eats health instead. */
export function drainHunger(player, dt) {
  player.hunger -= HUNGER_DRAIN_PER_SECOND * dt;
  if (player.hunger <= 0) {
    player.hunger = 0;
    player.hp -= STARVE_DAMAGE_PER_SECOND * dt;
  }
}

/** Eat one raw berry, if there is one. Returns true when eaten. */
export function eatBerry(player) {
  if (player.inv.berry <= 0) return false;
  player.inv.berry -= 1;
  player.hunger = Math.min(player.maxHunger, player.hunger + BERRY_HUNGER);
  return true;
}

/** Eat one cooked meal, if there is one. Returns true when eaten. */
export function eatCooked(player) {
  if (player.inv.cooked <= 0) return false;
  player.inv.cooked -= 1;
  player.hunger = Math.min(player.maxHunger, player.hunger + COOKED_HUNGER);
  return true;
}
