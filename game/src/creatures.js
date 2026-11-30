// Cinder Atoll — the gloomhounds. One job: the night's threat. A hound
// spawns after dark at the island's edge, hunts the player, will not step
// into firelight, chews through walls that stand in its way, and dies to a
// trap or a spear.
import {
  HOUND_HP,
  HOUND_HP_PER_DAY,
  HOUND_SPEED,
  HOUND_SPEED_PER_DAY,
  HOUND_MAX_SPEED,
  HOUND_DAMAGE,
  HOUND_ATTACK_COOLDOWN,
  HOUND_RADIUS,
  HOUND_TRAP_DAMAGE,
  CAMPFIRE_LIGHT_RADIUS,
  TORCH_LIGHT_RADIUS,
  ISLAND_CX,
  ISLAND_CY,
  ISLAND_R,
} from './config.js';

/** A fresh hound at (x, y), tougher on later days. */
export function createHound(x, y, day) {
  return {
    x,
    y,
    hp: HOUND_HP + (day - 1) * HOUND_HP_PER_DAY,
    maxHp: HOUND_HP + (day - 1) * HOUND_HP_PER_DAY,
    speed: Math.min(HOUND_MAX_SPEED, HOUND_SPEED + (day - 1) * HOUND_SPEED_PER_DAY),
    attackCd: 0,
    growlCd: 0,
    phase: 0,
    state: 'hunt',
  };
}

/** Pick a spawn point on the island's dark edge, away from the player. */
export function spawnHound(world) {
  const rng = world.rng;
  for (let tries = 0; tries < 12; tries += 1) {
    const angle = rng.angle();
    const r = ISLAND_R - rng.range(30, 90);
    const x = ISLAND_CX + Math.cos(angle) * r;
    const y = ISLAND_CY + Math.sin(angle) * r;
    const dx = x - world.player.x;
    const dy = y - world.player.y;
    if (dx * dx + dy * dy > 420 * 420) {
      return createHound(x, y, world.day);
    }
  }
  const angle = rng.angle();
  return createHound(
    ISLAND_CX + Math.cos(angle) * (ISLAND_R - 60),
    ISLAND_CY + Math.sin(angle) * (ISLAND_R - 60),
    world.day,
  );
}

/** The lit circles on the island: campfires, torches, and the player's lamp. */
export function litCircles(world) {
  const circles = [];
  for (const s of world.structures) {
    if (s.kind === 'campfire') circles.push({ x: s.x, y: s.y, r: CAMPFIRE_LIGHT_RADIUS });
    if (s.kind === 'torch') circles.push({ x: s.x, y: s.y, r: TORCH_LIGHT_RADIUS });
  }
  return circles;
}

function insideAnyCircle(x, y, circles) {
  for (const c of circles) {
    const dx = x - c.x;
    const dy = y - c.y;
    if (dx * dx + dy * dy < c.r * c.r) return c;
  }
  return null;
}

/** Move every hound one step: hunt, fear fire, chew walls, spring traps. */
export function updateHounds(world, dt) {
  const player = world.player;
  const circles = litCircles(world);
  for (const hound of world.hounds) {
    if (hound.hp <= 0) continue;
    hound.phase += dt * 6;
    hound.attackCd = Math.max(0, hound.attackCd - dt);
    hound.growlCd -= dt;

    const dx = player.x - hound.x;
    const dy = player.y - hound.y;
    const dist = Math.hypot(dx, dy) || 1;
    const nx = dx / dist;
    const ny = dy / dist;

    // A hound caught inside firelight bolts back out into the dark.
    const fire = insideAnyCircle(hound.x, hound.y, circles);
    if (fire) {
      const fx = hound.x - fire.x;
      const fy = hound.y - fire.y;
      const fd = Math.hypot(fx, fy) || 1;
      hound.x += (fx / fd) * hound.speed * 1.15 * dt;
      hound.y += (fy / fd) * hound.speed * 1.15 * dt;
      hound.state = 'flee';
      continue;
    }

    // A wall between hound and player gets chewed, not walked through.
    let blocked = null;
    for (const s of world.structures) {
      if (s.kind !== 'wall' || s.hp <= 0) continue;
      const wx = s.x - hound.x;
      const wy = s.y - hound.y;
      const wd = Math.hypot(wx, wy);
      if (wd < 44 && wx * nx + wy * ny > 0) {
        blocked = s;
        break;
      }
    }
    if (blocked) {
      hound.state = 'chew';
      if (hound.attackCd <= 0) {
        blocked.hp -= HOUND_DAMAGE;
        hound.attackCd = HOUND_ATTACK_COOLDOWN;
        world.addFloat(blocked.x, blocked.y - 18, '-wall', '#ffb14e');
        world.addParticles(blocked.x, blocked.y, 6, '#c89b6a');
        world.audio?.bite();
        if (blocked.hp <= 0) {
          world.addParticles(blocked.x, blocked.y, 14, '#c89b6a');
        }
      }
      continue;
    }

    // A trap underfoot springs: heavy damage, and the trap is spent.
    for (const s of world.structures) {
      if (s.kind !== 'trap' || s.hp <= 0) continue;
      const tx = s.x - hound.x;
      const ty = s.y - hound.y;
      if (tx * tx + ty * ty < 26 * 26) {
        s.hp = 0;
        hound.hp -= HOUND_TRAP_DAMAGE;
        world.addParticles(hound.x, hound.y, 16, '#ff6b5e');
        world.addFloat(hound.x, hound.y - 20, `-${HOUND_TRAP_DAMAGE}`, '#ff6b5e');
        world.audio?.trap();
        if (hound.hp <= 0) {
          world.killHound(hound);
        }
        break;
      }
    }
    if (hound.hp <= 0) continue;

    // Close enough to bite the player.
    if (dist < 30) {
      hound.state = 'attack';
      if (hound.attackCd <= 0) {
        player.hp -= HOUND_DAMAGE;
        hound.attackCd = HOUND_ATTACK_COOLDOWN;
        world.addParticles(player.x, player.y, 8, '#ff6b5e');
        world.addFloat(player.x, player.y - 26, `-${HOUND_DAMAGE}`, '#ff6b5e');
        world.audio?.hurt();
        // A bite shoves the player a step back.
        player.x += nx * 14;
        player.y += ny * 14;
      }
      continue;
    }

    // Otherwise, run the player down — but stop at the fire's edge.
    hound.state = 'hunt';
    const step = hound.speed * dt;
    const nextX = hound.x + nx * step;
    const nextY = hound.y + ny * step;
    const edge = insideAnyCircle(nextX, nextY, circles);
    if (edge) {
      // Pace along the rim of the light instead of stepping into it.
      const ex = nextX - edge.x;
      const ey = nextY - edge.y;
      const ed = Math.hypot(ex, ey) || 1;
      const px = -ey / ed;
      const py = ex / ed;
      const dir = (px * nx + py * ny >= 0 ? 1 : -1);
      hound.x += px * dir * step * 0.7;
      hound.y += py * dir * step * 0.7;
    } else {
      hound.x = nextX;
      hound.y = nextY;
    }
    if (hound.growlCd <= 0) {
      hound.growlCd = 4 + world.rng.range(0, 3);
      world.audio?.growl();
    }
  }
  world.hounds = world.hounds.filter((h) => h.hp > 0);
}
