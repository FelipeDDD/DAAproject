import { boxCenter, circleTouchesBox, clamp, playerBox, playerFeetBox, rayEnd, segmentContact, toward } from '../vfx/lab/combatGeometry.js';
import { obstacleGroundStep, traceCombatProjectile } from '../vfx/lab/defensiveSkills.js';
import { STEPHEN } from './lichStephen.js';

export const SPIDER_ATTACKS = {
  footRadius: 19,
  bite: { triggerRange: 88, reach: 60, width: 13, damage: 12, windup: 380, active: 110, recovery: 290 },
  jump: { range: 275, height: 66, radius: 36, damage: 18, windup: 430, flight: 680, recovery: 500 },
  web: { speed: 218, range: 350, radius: 7, damage: 0, slowSpeed: 0.4, slowMs: 2000, windup: 360, recovery: 310 },
};

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const frames = { bite: [0, 1, 2], jump: [3, 4, 5], web: [6, 7] };

export function spiderLanding(bout, from, aim, config = SPIDER_ATTACKS) {
  const { footRadius } = config;
  const { left, right, top, bottom } = STEPHEN.arena;
  const target = toward(from, {
    x: clamp(aim.x, left + footRadius, right - footRadius),
    y: clamp(aim.y, top + footRadius, bottom - footRadius),
  }, config.jump.range);
  const trace = bout.space.trace(from, target, footRadius);
  const point = trace.blocked ? toward(from, trace.point, Math.max(0, distance(from, trace.point) - 2)) : target;
  return obstacleGroundStep(bout, { spec: { footRadius } }, from, point);
}

export class GiantSpiderAttacks {
  lift = 0;
  facing = -1;

  constructor(bout, point, config = SPIDER_ATTACKS) {
    this.bout = bout;
    this.point = { x: point.x, y: point.y };
    this.config = config;
  }

  get busy() { return Boolean(this.attack || this.projectile); }
  get frame() {
    if (!this.attack) return null;
    const { kind, phase } = this.attack;
    return frames[kind][phase === 'windup' ? 0 : phase === 'recovery' && kind !== 'web' ? 2 : 1];
  }
  get warning() { return this.attack?.phase === 'flight' ? this.attack.landing : null; }
  get webbed() { return Boolean(this.webHit && this.bout.slows.has(this.config.web.slowSpeed)); }

  begin(kind, player) {
    if (!Object.hasOwn(frames, kind) || this.busy || this.bout.suspended || !this.bout.playerHp) return false;
    const target = boxCenter(playerFeetBox(player));
    const { bite } = this.config;
    if (kind === 'bite' && (distance(this.point, target) > bite.triggerRange || !this.bout.clearLine(this.point, target))) return false;
    this.facing = target.x > this.point.x ? 1 : -1;
    this.attack = { kind, target, from: { ...this.point }, phase: 'windup', age: 0 };
    return true;
  }

  update(dt, player) {
    if (this.bout.suspended || !this.bout.playerHp) return;
    this.updateWeb(dt, player);
    const attack = this.attack;
    if (!attack) return;
    const cfg = this.config[attack.kind];
    attack.age += dt;
    if (attack.phase === 'windup' && attack.age >= cfg.windup) {
      attack.age -= cfg.windup;
      if (attack.kind === 'jump') {
        attack.landing = spiderLanding(this.bout, attack.from, boxCenter(playerFeetBox(player)), this.config);
        this.facing = attack.landing.x > attack.from.x ? 1 : -1;
        attack.phase = 'flight';
      } else if (attack.kind === 'web') {
        this.launchWeb(attack, cfg);
        attack.phase = 'recovery';
      } else attack.phase = 'strike';
    }
    if (attack.phase === 'strike') this.updateBite(attack, cfg, player);
    if (attack.phase === 'flight') this.updateJump(attack, cfg, player);
    if (attack.phase === 'recovery' && attack.age >= cfg.recovery) {
      this.attack = null;
    }
  }

  updateBite(attack, cfg, player) {
    const front = rayEnd(attack.from, attack.target, 16);
    const tip = rayEnd(attack.from, attack.target, cfg.reach);
    const hit = segmentContact(front, tip, playerFeetBox(player), cfg.width);
    if (!attack.hit && hit && this.bout.clearLine(attack.from, player)) {
      attack.hit = true;
      this.bout.hurt(cfg.damage, boxCenter(playerBox(player)));
    }
    if (attack.age >= cfg.active) {
      attack.phase = 'recovery';
      attack.age -= cfg.active;
    }
  }

  updateJump(attack, cfg, player) {
    const t = Math.min(1, attack.age / cfg.flight);
    const next = toward(attack.from, attack.landing, distance(attack.from, attack.landing) * t);
    const clipped = obstacleGroundStep(this.bout, { spec: { footRadius: this.config.footRadius } }, this.point, next);
    this.point = clipped;
    if (t < 1 && distance(next, clipped) < 0.01) {
      this.lift = Math.sin(Math.PI * t) * cfg.height;
      return;
    }
    this.lift = 0;
    attack.phase = 'recovery';
    attack.age = Math.max(0, attack.age - cfg.flight);
    this.impact = { ...this.point };
    if (distance(this.point, attack.landing) < 0.01 &&
        circleTouchesBox(this.point, cfg.radius, playerFeetBox(player)) && this.bout.clearLine(this.point, player)) {
      this.bout.hurt(cfg.damage, boxCenter(playerBox(player)));
    }
  }

  launchWeb(attack, cfg) {
    const mouth = { x: attack.from.x + this.facing * 26, y: attack.from.y - 20 };
    if (this.bout.space.trace(attack.from, mouth, cfg.radius).blocked) return;
    this.projectile = { point: mouth, end: rayEnd(mouth, attack.target, cfg.range) };
  }

  updateWeb(dt, player) {
    const shot = this.projectile;
    if (!shot) return;
    const cfg = this.config.web;
    const next = toward(shot.point, shot.end, cfg.speed * dt / 1000);
    const trace = traceCombatProjectile(this.bout, shot.point, next, cfg.radius);
    const hit = segmentContact(shot.point, trace.point, playerBox(player), cfg.radius);
    if (hit && (!trace.blocked || distance(hit, trace.point) > 0.01) && this.bout.clearLine(hit, player)) {
      this.bout.hurt(cfg.damage, hit, 'Slowed', cfg.slowMs, cfg.slowSpeed);
      this.webHit = this.bout.slows.has(cfg.slowSpeed);
      this.projectile = null;
      return;
    }
    shot.point = trace.point;
    if (trace.blocked || distance(shot.point, shot.end) < 0.01) this.projectile = null;
  }
}
