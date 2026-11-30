// Cinder Atoll — the screenshot scenes behind ?shot=day|night|build|hunt.
// Each one plays the real rules forward from a fresh world for a fixed
// number of steps, steered by a simple autopilot (walk to the nearest
// resource the plan still needs, harvest it, build when affordable, eat
// when hungry, strike a hound that comes close), so the frame is what a
// short game really looks like — and the same seed always gives the same
// frame. The pattern is the kit starter's: simulate, don't pose.
import { STEP, worldStep, isNight } from './world.js';
import { canCraft } from './crafting.js';
import { SCREEN_PLAY } from './render.js';

const SECONDS = {
  day: 45,
  night: 104,
  build: 165,
  hunt: 112,
};

/** The total of each resource a plan needs: its targets plus its builds. */
function totalNeeds(plan) {
  const need = { wood: plan.targets.wood || 0, stone: plan.targets.stone || 0, fiber: plan.targets.fiber || 0, berry: plan.targets.berry || 0 };
  const costs = {
    campfire: { wood: 3, stone: 2 },
    wall: { wood: 4 },
    trap: { wood: 2, fiber: 1 },
    torch: { wood: 1, fiber: 1 },
    spear: { wood: 2, stone: 1 },
  };
  for (const name of plan.builds) {
    const cost = costs[name];
    for (const key of Object.keys(cost)) need[key] += cost[key];
  }
  return need;
}

/** Which resource kind the plan still needs most, or null when stocked. */
function neededKind(world, plan) {
  const need = totalNeeds(plan);
  const inv = world.player.inv;
  if (inv.wood < need.wood) return 'tree';
  if (inv.stone < need.stone) return 'rock';
  if (inv.fiber < need.fiber) return 'bush';
  if (inv.berry < need.berry) return 'bush';
  return null;
}

function nearestResource(world, kind) {
  const player = world.player;
  let best = null;
  let bestD = Infinity;
  for (const r of world.resources) {
    if (r.kind !== kind) continue;
    const d = Math.hypot(r.x - player.x, r.y - player.y);
    if (d < bestD) {
      best = r;
      bestD = d;
    }
  }
  return best;
}

function nearestHound(world) {
  const player = world.player;
  let best = null;
  let bestD = Infinity;
  for (const h of world.hounds) {
    const d = Math.hypot(h.x - player.x, h.y - player.y);
    if (d < bestD) {
      best = h;
      bestD = d;
    }
  }
  return { hound: best, dist: bestD };
}

function moveToward(input, fromX, fromY, toX, toY) {
  const dx = toX - fromX;
  const dy = toY - fromY;
  const d = Math.hypot(dx, dy);
  if (d < 4) return;
  input.mx = dx / d;
  input.my = dy / d;
}

/**
 * One autopilot decision: eat when hungry, fight a close hound, build when
 * the next build is affordable, otherwise walk to the nearest needed
 * resource and harvest it. When nothing is needed, wait by the campfire.
 */
function pilotInput(world, plan) {
  const player = world.player;
  const input = { mx: 0, my: 0 };
  plan.buildCd = Math.max(0, (plan.buildCd || 0) - STEP);

  if (player.hunger < 45 && (player.inv.berry > 0 || player.inv.cooked > 0)) {
    input.eat = true;
  }

  // A hound close by gets struck — always on the hunt scene, only when it
  // is on top of the player on the other scenes.
  const { hound, dist } = nearestHound(world);
  if (hound && (plan.fight || dist < 70)) {
    const range = player.hasSpear ? 110 : 84;
    if (dist < range - 6) {
      input.action = 'use';
      input.actionX = hound.x;
      input.actionY = hound.y;
    } else {
      moveToward(input, player.x, player.y, hound.x, hound.y);
    }
    return input;
  }

  // Build the next thing on the list as soon as it can be afforded. The
  // aim circles slowly so a crowded spot does not stall the build. Builds
  // cluster around the campfire when one stands: the pilot walks back to
  // it first, so the homestead reads as one place, not a scattered trail.
  const nextBuild = plan.builds[0];
  if (nextBuild && plan.buildCd <= 0 && canCraft(player, nextBuild)) {
    const fire = world.structures.find((s) => s.kind === 'campfire');
    if (fire && nextBuild !== 'campfire' && Math.hypot(player.x - fire.x, player.y - fire.y) > 150) {
      moveToward(input, player.x, player.y, fire.x + 80, fire.y + 40);
      return input;
    }
    const angle = (world.time * 1.3) % (Math.PI * 2);
    input.build = nextBuild;
    input.actionX = player.x + Math.cos(angle) * 60;
    input.actionY = player.y + Math.sin(angle) * 60;
    plan.buildCd = 0.5;
    // Only drop it from the list once the pockets show it was paid for.
    const before = player.inv.wood + player.inv.stone + player.inv.fiber;
    plan.paidCheck = { name: nextBuild, before };
    return input;
  }
  if (plan.paidCheck) {
    const after = player.inv.wood + player.inv.stone + player.inv.fiber;
    if (after < plan.paidCheck.before) {
      plan.builds.shift();
    } else if (plan.buildCd <= 0) {
      // The build did not take (no free spot): stop queuing it for a while.
      plan.buildCd = 2;
    }
    plan.paidCheck = null;
  }

  // Once every build is done, a settling plan stops gathering and waits
  // by the fire instead of wandering off with its pockets.
  const kind = plan.settle && plan.builds.length === 0 ? null : neededKind(world, plan);
  if (!kind) {
    const fire = world.structures.find((s) => s.kind === 'campfire');
    if (fire) {
      moveToward(input, player.x, player.y, fire.x + 90, fire.y + 50);
    }
    return input;
  }
  const resource = nearestResource(world, kind);
  if (!resource) return input;
  const d = Math.hypot(resource.x - player.x, resource.y - player.y);
  if (d < 70) {
    input.action = 'use';
    input.actionX = resource.x;
    input.actionY = resource.y;
  } else {
    moveToward(input, player.x, player.y, resource.x, resource.y);
  }
  return input;
}

const PLANS = {
  // A bright morning of gathering: pockets full of wood, stone and berries.
  day: { targets: { wood: 9, stone: 3, berry: 4 }, builds: [], fight: false, settle: false },
  // Gather, raise a campfire, and stand in its light as the hounds close in.
  night: { targets: { wood: 6, berry: 4 }, builds: ['campfire'], fight: false, settle: false },
  // The full homestead: fire, two walls, a trap, a torch, and a spear.
  build: { targets: { wood: 8, stone: 4, fiber: 5, berry: 4 }, builds: ['campfire', 'wall', 'wall', 'trap', 'torch', 'spear'], fight: false, settle: true },
  // Spear in hand, torch lit, hunting the hounds in the dark.
  hunt: { targets: { wood: 5, stone: 3 }, builds: ['campfire', 'spear', 'torch'], fight: true, settle: true },
};

/**
 * Set `world` to the named scene (day, night, build or hunt; any other
 * name is day) and return the screen to draw over it.
 */
export function stageShot(name, world) {
  const plan = PLANS[name] || PLANS.day;
  const seconds = SECONDS[name] || SECONDS.day;
  world.reset();
  const run = { ...plan, targets: { ...plan.targets }, builds: [...plan.builds], buildCd: 0, paidCheck: null };
  const steps = Math.floor(seconds / STEP);
  for (let index = 0; index < steps; index += 1) {
    if (world.over) break;
    // The build scene ends the moment the last thing is built and the
    // builder is standing back by the fire, with the homestead in frame.
    if (name === 'build' && run.builds.length === 0) {
      const fire = world.structures.find((s) => s.kind === 'campfire');
      if (fire && Math.hypot(world.player.x - fire.x, world.player.y - fire.y) < 180) break;
    }
    // The night scene ends once the hounds have closed in on the firelight.
    if (name === 'night' && isNight(world) && world.hounds.length >= 2) {
      const { dist } = nearestHound(world);
      if (dist < 280) break;
    }
    // The hunt scene ends with a hound inside the spear's reach, wounded.
    if (name === 'hunt' && isNight(world) && world.hounds.length >= 1) {
      const { hound, dist } = nearestHound(world);
      if (dist < 130 && hound.hp < hound.maxHp) break;
    }
    worldStep(world, STEP, pilotInput(world, run));
  }
  return { screen: SCREEN_PLAY };
}
