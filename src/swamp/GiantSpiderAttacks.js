import { boxCenter, circleTouchesBox, clamp, playerBox, playerFeetBox, rayEnd, segmentContact, toward } from '../vfx/lab/combatGeometry.js';
import { createCombatSpace, readFootObstacles, rectangleFootObstacle } from '../maps/footCollision.js';
import { traceCombatProjectile } from '../vfx/lab/defensiveSkills.js';
import { STEPHEN } from './lichStephen.js';
import { SWAMP_PLAYER_FOOT_RADIUS } from './mobConfig.js';

export const SPIDER_ATTACKS = {
  footRadius: 19,
  bite: { triggerRange: 88, reach: 60, width: 13, front: 16, damage: 12, windup: 380, active: 110, recovery: 290 },
  jump: { range: 275, height: 66, radius: 36, damage: 18, windup: 430, flight: 680, recovery: 500 },
  web: { speed: 420, range: 350, radius: 7, damage: 0, slowSpeed: 0.4, slowMs: 2000, windup: 360, recovery: 310 },
  // Warn as the trap arms, then allow a narrow walking escape from its center.
  combo: { interval: 460, flight: 790 },
  barrage: { windup: 2000, speed: 600, interval: 90, wavePause: 260, predictionMs: 480,
    recovery: 310, spread: 70, minSpacing: 38, radius: 25, lifetime: 10000 },
};

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const facingDeadZone = 10;

export function spiderBiteDirection(from, target, bite) {
  const dx = target.x - from.x, dy = target.y - from.y;
  return Math.abs(dx) >= 18 && Math.abs(dy) <= Math.min(20, Math.abs(dx) * .55) &&
    distance(from, target) <= bite.triggerRange ? Math.sign(dx) : 0;
}

function biteLane(from, direction, bite) {
  return {
    front: { x: from.x + direction * bite.front, y: from.y },
    tip: { x: from.x + direction * bite.reach, y: from.y },
  };
}

const frames = { bite: [0, 1, 2], jump: [3, 4, 5], web: [6, 7], barrage: [6, 7] };
const shotsPerWave = 4;
const barrageAngles = [[0, 1.36, -2.46], [0, -.88, 1.71, 2.67]];
const angleOptions = [0, .38, -.38, .82, -.82, 1.38, -1.38, Math.PI];
// Tiled object for the fallen central wall. The 2D collision shapes have no height.
const lowWallId = 24;
const vaultLiftTime = .18;
const minimumBlockedJump = 24;
const temporarySpaces = new WeakMap();

export function spiderJumpTerrain(source, bounds) {
  const obstacles = low => readFootObstacles({ layers: source.layers.map(layer =>
    layer.name === 'Collision' && layer.type === 'objectgroup'
      ? { ...layer, objects: layer.objects.filter(({ id }) => (id === lowWallId) === low) }
      : layer) });
  const low = obstacles(true);
  if (!low.length) return null;
  return {
    low: createCombatSpace(low, bounds),
    tall: createCombatSpace(obstacles(false), bounds),
    frontDepth: Math.max(...low.flatMap(obstacle => obstacle.points.map(point => point.y))) + 1,
  };
}

function temporaryTrace(bout, from, to, radius) {
  let result = { point: to, blocked: false };
  for (const { rect } of [bout.raisedObstacle, bout.icePillar].filter(obstacle => obstacle?.rect)) {
    if (!temporarySpaces.has(rect)) {
      temporarySpaces.set(rect, createCombatSpace([rectangleFootObstacle(rect)], STEPHEN.arena));
    }
    const hit = temporarySpaces.get(rect).trace(from, result.point, radius);
    if (hit.blocked) result = hit;
  }
  return result;
}

export function traceSpiderGround(bout, from, to, radius) {
  const { left, right, top, bottom } = STEPHEN.arena;
  const inBounds = ({ x, y }) => x >= left + radius && x <= right - radius &&
    y >= top + radius && y <= bottom - radius;
  if (!inBounds(from) || !inBounds(to)) return { point: from, blocked: true };
  const ground = bout.space.trace(from, to, radius);
  const prop = temporaryTrace(bout, from, ground.point, radius);
  return { point: prop.point, blocked: ground.blocked || prop.blocked };
}

export function spiderLanding(bout, from, aim, config = SPIDER_ATTACKS, terrain) {
  const { footRadius } = config;
  const { left, right, top, bottom } = STEPHEN.arena;
  const target = toward(from, {
    x: clamp(aim.x, left + footRadius, right - footRadius),
    y: clamp(aim.y, top + footRadius, bottom - footRadius),
  }, config.jump.range);
  if (bout.space.trace(from, from, footRadius).blocked) return null;
  const trace = (terrain?.tall ?? bout.space).trace(from, target, footRadius);
  const prop = temporaryTrace(bout, from, trace.point, footRadius);
  const blocked = trace.blocked || prop.blocked;
  const aimPoint = blocked ? toward(from, prop.point, Math.max(0, distance(from, prop.point) - 2)) : target;
  if ((!blocked || distance(from, aimPoint) >= minimumBlockedJump) &&
      !bout.space.trace(aimPoint, aimPoint, footRadius).blocked) return aimPoint;
  // Felipe's smaller foot collider can stand where the spider cannot land.
  // If the aim is just across the low wall, look farther along the same arc.
  if (!blocked && terrain?.low.trace(from, target, footRadius).blocked &&
      !bout.space.trace(target, target).blocked) {
    const reach = distance(from, target);
    for (let extra = 4; extra <= 52 && reach + extra <= config.jump.range; extra += 4) {
      const candidate = rayEnd(from, target, reach + extra);
      if (candidate.x < left + footRadius || candidate.x > right - footRadius ||
          candidate.y < top + footRadius || candidate.y > bottom - footRadius) break;
      if (terrain.tall.trace(from, candidate, footRadius).blocked ||
          temporaryTrace(bout, from, candidate, footRadius).blocked) break;
      if (!bout.space.trace(candidate, candidate, footRadius).blocked &&
          bout.clearLine(candidate, target)) return candidate;
    }
  }
  // A clipped destination may lie in the low wall itself. Fall back to the
  // near side, or cancel if the only available hop would be almost vertical.
  const ground = bout.space.trace(from, aimPoint, footRadius);
  const landing = toward(from, ground.point, Math.max(0, distance(from, ground.point) - 2));
  return distance(from, landing) >= minimumBlockedJump ? landing : null;
}

export class GiantSpiderAttacks {
  lift = 0;
  facing = -1;
  projectiles = [];
  barrageCount = 0;

  constructor(bout, point, config = SPIDER_ATTACKS, jumpTerrain = null) {
    this.bout = bout;
    this.point = { x: point.x, y: point.y };
    this.config = config;
    this.jumpTerrain = jumpTerrain;
  }

  get projectile() { return this.projectiles[0] ?? null; }
  get busy() { return Boolean(this.attack || this.deathFromAbove || this.projectiles.length); }
  get frame() {
    if (this.deathFromAbove) return this.deathFromAbove.frame;
    if (!this.attack) return null;
    const { kind, phase } = this.attack;
    if (kind === 'barrage') {
      if (phase === 'windup') return Math.floor(this.attack.age / 240) % 2 ? 7 : 6;
      return phase === 'volley' ? 7 : 6;
    }
    return frames[kind][phase === 'windup' ? 0 : phase === 'recovery' && kind !== 'web' ? 2 : 1];
  }
  get warning() {
    const attack = this.attack;
    if ((attack?.phase === 'flight' && !attack.retreating) ||
        (attack?.comboJump && attack.phase === 'windup')) return attack.landing;
    return null;
  }
  get jumpConfig() {
    return this.attack?.comboJump ? { ...this.config.jump, flight: this.config.combo.flight } : this.config.jump;
  }
  get airborneDepth() {
    const { point, jumpTerrain } = this;
    if (this.lift > 0 && this.attack?.vault && jumpTerrain.low.trace(point, point, this.config.footRadius).blocked) {
      return Math.max(point.y, jumpTerrain.frontDepth);
    }
    return point.y;
  }
  get webbed() { return Boolean(this.webHit && this.bout.slows.has(this.config.web.slowSpeed)); }
  get traps() { return this.bout.areas.filter(area => area.sourceId === this.webSource || area.sourceId === this.rainWebSource); }
  webSource = Symbol('spider-web');
  rainWebSource = Symbol('spider-rain-web');

  begin(kind, player, jumpVariant = 'local') {
    const comboWeb = kind === 'web-jump';
    if (comboWeb) kind = 'web';
    if (!Object.hasOwn(frames, kind) || this.busy || this.bout.suspended || !this.bout.playerHp) return false;
    const target = boxCenter(playerFeetBox(player));
    const { bite } = this.config;
    const direction = kind === 'bite' ? spiderBiteDirection(this.point, target, bite) : 0;
    if (kind === 'bite' && (!direction || !this.bout.clearLine(this.point, target) ||
        temporaryTrace(this.bout, this.point, target, .01).blocked)) return false;
    if (kind === 'jump' && !Object.hasOwn(jumpVariants, jumpVariant)) return false;
    this.prepare(kind, target, kind === 'jump' ? jumpVariants[jumpVariant] : undefined);
    if (kind === 'bite') {
      this.attack.direction = this.facing = direction;
      target.y = this.point.y;
    }
    this.attack.comboWeb = comboWeb;
    return true;
  }

  prepare(kind, target, jump) {
    this.faceTarget(target);
    this.attack = { kind, target, from: { ...this.point }, phase: 'windup', age: 0, jump };
  }

  faceTarget(target) {
    const dx = target.x - this.point.x;
    if (Math.abs(dx) >= facingDeadZone) this.facing = Math.sign(dx);
  }

  lockLanding(attack, player) {
    const target = boxCenter(playerFeetBox(attack.aimJump?.(player) ?? player));
    target.x += attack.landingOffsetX ?? 0;
    attack.landing = attack.jump.landing(this.bout, attack.from, target,
      this.config, this.jumpTerrain);
    if (!attack.landing) {
      attack.phase = 'recovery';
      attack.age = 0;
      return;
    }
    attack.vault = this.jumpTerrain?.low.trace(attack.from, attack.landing, this.config.footRadius).blocked;
    this.faceTarget(attack.landing);
  }

  update(dt, player) {
    if (this.bout.suspended || !this.bout.playerHp) return;
    if (this.deathFromAbove) {
      this.deathFromAbove.update(dt, player);
      return;
    }
    const waitingForJump = this.attack?.comboDelay != null;
    this.updateWeb(dt, player);
    const attack = this.attack;
    if (!attack) return;
    if (waitingForJump) attack.comboDelay -= dt;
    const cfg = attack.kind === 'jump' ? this.jumpConfig : this.config[attack.kind];
    attack.age += attack.phase === 'flight' && attack.retreating ? -dt : dt;
    if (attack.kind === 'bite' && attack.phase === 'windup' && attack.biteMove) {
      const { align, alignMs } = attack.biteMove;
      this.moveForBite(toward(this.point, align, distance(attack.from, align) * dt / alignMs), player);
    }
    if (attack.phase === 'windup' && attack.age >= cfg.windup) {
      attack.age -= cfg.windup;
      if (attack.kind === 'jump') {
        if (!attack.landing) this.lockLanding(attack, player);
        if (attack.landing) attack.phase = 'flight';
      } else if (attack.kind === 'web') {
        if (attack.aimWeb) {
          attack.target = attack.aimWeb(player);
          this.faceTarget(attack.target);
        }
        this.launchWeb(attack, cfg);
        attack.phase = 'recovery';
      } else if (attack.kind === 'barrage') {
        attack.patternSide = ++this.barrageCount % 2 ? 1 : -1;
        attack.wave = 0;
        attack.targets = [];
        attack.shots = 0;
        this.lockBarrage(attack, cfg, player);
      } else {
        // A new prop or a body in the way may have prevented reaching the warned lane.
        attack.phase = attack.biteMove && distance(this.point, attack.biteMove.align) > 2 ? 'recovery' : 'strike';
      }
    }
    if (attack.phase === 'strike') this.updateBite(attack, cfg, player);
    if (attack.phase === 'flight') attack.jump.update(this, attack, cfg, player);
    if (attack.phase === 'volley') this.updateBarrage(attack, cfg, player);
    if (attack.phase === 'recovery' && attack.age >= cfg.recovery) {
      if (!attack.comboWeb) this.attack = null;
      else if (attack.comboDelay <= 0) {
        if (attack.followWeb && !attack.followWeb(player)) {
          this.attack = null;
          return;
        }
        this.prepare('jump', boxCenter(playerFeetBox(player)), jumpVariants.local);
        this.attack.comboJump = true;
        this.attack.landingOffsetX = attack.landingOffset?.(player);
        this.lockLanding(this.attack, player);
      }
    }
  }

  updateBite(attack, cfg, player) {
    const { direction } = attack;
    if (attack.biteMove) {
      const { align, advance } = attack.biteMove;
      const progress = Math.min(1, attack.age / cfg.active);
      this.moveForBite({ x: align.x + (advance.x - align.x) * progress, y: this.point.y }, player);
    }
    const { front, tip } = biteLane(this.point, direction, cfg);
    const feet = playerFeetBox(player);
    const forward = direction * (player.x - this.point.x) > 0;
    const hit = forward && segmentContact(front, tip, feet, cfg.width);
    if (!attack.hit && hit && this.bout.clearLine(this.point, hit) && this.bout.clearLine(hit, player) &&
        !temporaryTrace(this.bout, this.point, player, .01).blocked) {
      attack.hit = true;
      this.bout.hurt(cfg.damage, boxCenter(playerBox(player)));
    }
    if (attack.age >= cfg.active) {
      attack.phase = 'recovery';
      attack.age -= cfg.active;
    }
  }

  moveForBite(target, player) {
    const from = this.point;
    if (distance(target, player) < this.config.footRadius + SWAMP_PLAYER_FOOT_RADIUS &&
        distance(target, player) < distance(from, player)) return;
    this.point = traceSpiderGround(this.bout, from, target, this.config.footRadius).point;
  }

  updateLocalJump(attack, cfg, player) {
    const { footRadius } = this.config;
    // If a player-built obstacle changes the route in mid-air, reverse the arc
    // back to the takeoff point without striking or landing in the obstacle.
    if (!attack.retreating && temporaryTrace(this.bout, this.point, attack.landing, footRadius).blocked) {
      attack.retreating = true;
      return;
    }
    const t = clamp(attack.age / cfg.flight, 0, 1);
    const travel = attack.vault ? clamp((t - vaultLiftTime) / (1 - 2 * vaultLiftTime), 0, 1) : t;
    this.point = toward(attack.from, attack.landing, distance(attack.from, attack.landing) * travel);
    if (attack.retreating ? t > 0 : t < 1) {
      this.lift = Math.sin(Math.PI * t) * cfg.height;
      return;
    }
    this.lift = 0;
    attack.phase = 'recovery';
    attack.age = Math.max(0, attack.age - cfg.flight);
    this.impact = { ...this.point };
    if (!attack.retreating && circleTouchesBox(this.point, cfg.radius, playerFeetBox(player)) &&
        this.bout.clearLine(this.point, player) && !temporaryTrace(this.bout, this.point, player, .01).blocked) {
      this.bout.hurt(cfg.damage, boxCenter(playerBox(player)));
    }
  }

  lockBarrage(attack, cfg, player) {
    const { left, right, top, bottom } = STEPHEN.arena;
    const { spread } = cfg, margin = this.config.web.radius;
    const { x: vx = 0, y: vy = 0 } = player.body?.velocity ?? {};
    const speed = Math.hypot(vx, vy);
    const heading = speed > 1 ? Math.atan2(vy, vx) : Math.atan2(player.y - attack.from.y, player.x - attack.from.x);
    const predicted = this.bout.space.trace(player, {
      x: player.x + vx * cfg.predictionMs / 1000,
      y: player.y + vy * cfg.predictionMs / 1000,
    }, SWAMP_PLAYER_FOOT_RADIUS).point;
    const occupied = [...this.traps, ...attack.targets.map(shot => shot.impact)];
    const select = (center, angle, radius) => {
      let best;
      for (const turn of angleOptions) for (const reach of [radius, spread * .68, spread * 1.25]) {
        const candidate = {
          x: clamp(center.x + Math.cos(angle + turn) * reach, left + margin, right - margin),
          y: clamp(center.y + Math.sin(angle + turn) * reach, top + margin, bottom - margin),
        };
        const shot = this.planBarrageShot(attack.from, candidate);
        const separation = Math.min(cfg.minSpacing, ...occupied.map(point => distance(point, shot.impact)));
        const accessible = this.bout.clearLine(player, shot.impact) &&
          !temporaryTrace(this.bout, player, shot.impact, 0.01).blocked;
        // Prefer useful, distinct impacts on Felipe's side. If cover blocks
        // every lane, spread the physical impacts along the near side.
        const score = separation * 4 + (accessible ? 30 : 0) -
          Math.abs(turn) * 7 - Math.abs(reach - radius) * .17 - distance(shot.impact, candidate) * .08;
        if (!best || score > best.score) best = { shot, score };
      }
      attack.targets.push(best.shot);
      occupied.push(best.shot.impact);
    };
    if (!attack.wave) select(player, heading, 0);
    barrageAngles[attack.wave].forEach((angle, i) => {
      const center = attack.wave && i < 2 ? predicted : player;
      const reach = !attack.wave && i === 0 ? spread + distance(player, predicted) : spread;
      select(center, heading + angle * attack.patternSide, reach);
    });
    attack.phase = 'volley';
  }

  planBarrageShot(from, target) {
    const { radius, range } = this.config.web;
    const facing = target.x > from.x ? 1 : -1;
    const point = { x: from.x + facing * 26, y: from.y - 20 };
    const mouth = traceCombatProjectile(this.bout, from, point, radius);
    const end = toward(point, target, range);
    const impact = mouth.blocked ? mouth.point : traceCombatProjectile(this.bout, point, end, radius).point;
    return { point, end, impact, facing, blockedAtMouth: mouth.blocked };
  }

  updateBarrage(attack, cfg, player) {
    const waveAt = (shotsPerWave * cfg.interval + cfg.wavePause) * attack.wave;
    const start = attack.wave * shotsPerWave;
    while (attack.shots < start + shotsPerWave && attack.age >= waveAt + (attack.shots - start) * cfg.interval) {
      const { facing, point, end, impact, blockedAtMouth } = attack.targets[attack.shots++];
      this.facing = facing;
      const mouth = traceCombatProjectile(this.bout, attack.from, point, this.config.web.radius);
      if (mouth.blocked || blockedAtMouth) this.endWeb(mouth.blocked ? mouth.point : impact, cfg);
      else this.projectiles.push({ point, end, barrage: cfg });
    }
    if (!attack.wave && attack.age >= shotsPerWave * cfg.interval + cfg.wavePause) {
      attack.wave = 1;
      this.lockBarrage(attack, cfg, player);
      this.updateBarrage(attack, cfg, player);
    } else if (attack.shots === shotsPerWave * 2) {
      attack.age -= waveAt + (shotsPerWave - 1) * cfg.interval;
      attack.phase = 'recovery';
    }
  }

  launchWeb(attack, cfg) {
    if (attack.webFloor) {
      const shot = this.planFloorWeb(attack.from, attack.webFloor);
      if (shot) {
        this.facing = shot.facing;
        this.projectiles.push({ ...shot, floorTarget: true });
      }
      return;
    }
    const mouth = { x: attack.from.x + this.facing * 26, y: attack.from.y - 20 };
    const trace = this.bout.space.trace(attack.from, mouth, cfg.radius);
    if (trace.blocked) {
      if (attack.comboWeb) this.endWeb(trace.point);
      return;
    }
    const end = rayEnd(mouth, attack.target, cfg.range);
    this.projectiles.push({ point: mouth, end });
  }

  planFloorWeb(from, target) {
    const shot = this.planBarrageShot(from, target);
    if (shot.blockedAtMouth || distance(shot.impact, target) > .01 || distance(shot.end, target) > .01) return null;
    return shot;
  }

  updateWeb(dt, player) {
    this.projectiles = this.projectiles.filter(shot => this.advanceWeb(shot, dt, player));
  }

  advanceWeb(shot, dt, player) {
    const cfg = this.config.web;
    const speed = shot.barrage?.speed ?? cfg.speed;
    const next = toward(shot.point, shot.end, speed * dt / 1000);
    const trace = traceCombatProjectile(this.bout, shot.point, next, cfg.radius);
    // Barrage webs are lobbed at fixed floor marks. Player contact is handled by the trap.
    const hit = !shot.barrage && !shot.floorTarget && segmentContact(shot.point, trace.point, playerBox(player), cfg.radius);
    if (hit && (!trace.blocked || distance(hit, trace.point) > 0.01) && this.bout.clearLine(hit, player)) {
      this.bout.hurt(cfg.damage, hit, 'Slowed', cfg.slowMs, cfg.slowSpeed);
      this.webHit = this.bout.slows.has(cfg.slowSpeed);
      this.endWeb(player);
      return false;
    }
    shot.point = trace.point;
    if (!trace.blocked && distance(shot.point, shot.end) >= 0.01) return true;
    this.endWeb(shot.point, shot.barrage);
    return false;
  }

  endWeb(point, barrage) {
    if (barrage) {
      const { radius, lifetime } = barrage;
      this.bout.addArea('spider-web', this.webSource, point, { radius, lifetime });
    } else this.bout.addArea('spider-web', this.webSource, point);
    if (this.attack?.comboWeb) this.attack.comboDelay = this.config.combo.interval;
  }

  destroy() {
    this.bout.areas = this.bout.areas.filter(area => area.sourceId !== this.webSource && area.sourceId !== this.rainWebSource);
    this.projectiles.length = 0;
    this.attack = this.impact = this.deathFromAbove = null;
    this.lift = 0;
  }
}

const jumpVariants = {
  local: { landing: spiderLanding, update: (spider, attack, cfg, player) => spider.updateLocalJump(attack, cfg, player) },
};
