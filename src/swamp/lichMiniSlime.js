import { CombatEnemy } from '../vfx/lab/combatEnemy.js';
import { boxCenter, circleTouchesBox, playerFeetBox, slimeBox, toward } from '../vfx/lab/combatGeometry.js';
import { slimeHopPose } from '../vfx/lab/slimeEnemy.js';

export const LICH_MINI_SLIME = {
  hp: 3, damage: 1, contactCooldown: 1500, speed: 46, radius: 5,
  restMs: 520, hopMs: 540, deathMs: 260,
};

function updateMiniSlime(actor, player, dt) {
  const { enemy, terrain, bout } = actor;
  const { restMs, hopMs, speed, radius, contactCooldown, damage } = LICH_MINI_SLIME;
  if (actor.phase !== 'hop') {
    if (actor.elapsed >= restMs) {
      actor.phase = 'hop';
      actor.elapsed = 0;
    }
    return;
  }

  const hopStep = Math.min(dt, Math.max(0, hopMs - (actor.elapsed - dt)));
  const target = toward(enemy, player, hopStep * speed / 1000);
  actor.moveGround(terrain.move(enemy, target));
  enemy.poseMs = slimeHopPose(Math.min(1, actor.elapsed / hopMs));
  const feet = playerFeetBox(player);
  if (!actor.contactMs && circleTouchesBox(enemy, radius, feet) && actor.canContact(player)) {
    actor.contactMs = contactCooldown;
    bout.hurt(damage, boxCenter(feet));
  }
  if (actor.elapsed >= hopMs) {
    actor.phase = 'idle';
    actor.elapsed = 0;
    enemy.poseMs = 500;
  }
}

export function createLichMiniSlime(bout, terrain, point) {
  const actor = new CombatEnemy(bout, 'lich-mini-slime', -2, point, {
    maxHp: LICH_MINI_SLIME.hp, size: .4, poseMs: 500, deathMs: LICH_MINI_SLIME.deathMs,
    box: slimeBox, update: updateMiniSlime,
  });
  actor.terrain = terrain;
  return actor;
}
