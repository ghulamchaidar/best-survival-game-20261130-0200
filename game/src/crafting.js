// Cinder Atoll — crafting and building. One job: every recipe, what it
// costs, and what it puts on the island. Gathering pays for crafting, and
// crafting answers the night: fire holds the dark back, walls hold the
// hounds, traps answer them, and a spear answers them harder.
import { WALL_MAX_HP, TRAP_MAX_HP, ISLAND_CX, ISLAND_CY, ISLAND_R } from './config.js';
import { hasItems, spendItems } from './player.js';

/** Every thing the player can make, its price, and its key. */
export const RECIPES = {
  campfire: { key: '1', label: 'Campfire', cost: { wood: 3, stone: 2 }, build: 'campfire' },
  wall: { key: '2', label: 'Wood wall', cost: { wood: 4 }, build: 'wall' },
  trap: { key: '3', label: 'Spike trap', cost: { wood: 2, fiber: 1 }, build: 'trap' },
  torch: { key: '4', label: 'Torch', cost: { wood: 1, fiber: 1 }, build: 'torch' },
  spear: { key: '5', label: 'Spear', cost: { wood: 2, stone: 1 }, build: null },
};

/** A short cost line for the HUD, like "3 wood + 2 stone". */
export function costText(cost) {
  return Object.entries(cost)
    .map(([item, n]) => `${n} ${item}`)
    .join(' + ');
}

/** True when the player can afford the recipe right now. */
export function canCraft(player, name) {
  const recipe = RECIPES[name];
  return recipe !== undefined && hasItems(player, recipe.cost);
}

/** Find a free spot near (x, y): on the island, clear of other things. */
export function findBuildSpot(world, x, y) {
  const dx = x - ISLAND_CX;
  const dy = y - ISLAND_CY;
  const d = Math.hypot(dx, dy);
  if (d > ISLAND_R - 50) return null;
  for (const r of world.resources) {
    if (Math.hypot(r.x - x, r.y - y) < 52) return null;
  }
  for (const s of world.structures) {
    if (s.hp > 0 && Math.hypot(s.x - x, s.y - y) < 56) return null;
  }
  if (Math.hypot(world.player.x - x, world.player.y - y) < 34) return null;
  return { x, y };
}

/**
 * Build or craft `name` at a spot near the player (toward `aimX, aimY`).
 * Returns the structure made, 'spear' when a spear was crafted, or null
 * when it cannot be afforded or placed.
 */
export function craft(world, name, aimX, aimY) {
  const recipe = RECIPES[name];
  if (!recipe) return null;
  const player = world.player;
  if (!hasItems(player, recipe.cost)) return null;

  if (recipe.build === null) {
    // The spear is carried, not placed.
    if (player.hasSpear) return null;
    spendItems(player, recipe.cost);
    player.hasSpear = true;
    player.inv.spear = 1;
    world.stats.built += 1;
    world.addFloat(player.x, player.y - 28, 'Spear crafted!', '#8fe388');
    world.audio?.craft();
    return 'spear';
  }

  // Place the structure a step ahead of the player, toward the aim.
  const dx = aimX - player.x;
  const dy = aimY - player.y;
  const d = Math.hypot(dx, dy) || 1;
  let spot = null;
  for (const step of [46, 78, 110, 30, 140]) {
    spot = findBuildSpot(world, player.x + (dx / d) * step, player.y + (dy / d) * step);
    if (spot) break;
  }
  if (!spot) return null;

  spendItems(player, recipe.cost);
  const structure = {
    kind: recipe.build,
    x: spot.x,
    y: spot.y,
    hp: recipe.build === 'wall' ? WALL_MAX_HP : recipe.build === 'trap' ? TRAP_MAX_HP : Infinity,
    maxHp: recipe.build === 'wall' ? WALL_MAX_HP : TRAP_MAX_HP,
    flicker: world.rng.range(0, Math.PI * 2),
  };
  world.structures.push(structure);
  world.stats.built += 1;
  world.addParticles(spot.x, spot.y, 10, '#e8cf9a');
  world.addFloat(spot.x, spot.y - 24, `${recipe.label} built!`, '#8fe388');
  world.audio?.craft();
  return structure;
}

/** Turn every raw berry in the pockets into a cooked meal, by a campfire. */
export function cookBerries(world) {
  const player = world.player;
  const nearFire = world.structures.some(
    (s) => s.kind === 'campfire' && s.hp > 0 && Math.hypot(s.x - player.x, s.y - player.y) < 150,
  );
  if (!nearFire || player.inv.berry <= 0) return 0;
  const cooked = player.inv.berry;
  player.inv.berry = 0;
  player.inv.cooked += cooked;
  world.stats.cooked += cooked;
  world.addFloat(player.x, player.y - 28, `Cooked ${cooked} meal${cooked > 1 ? 's' : ''}!`, '#ffb14e');
  world.audio?.cook();
  return cooked;
}
