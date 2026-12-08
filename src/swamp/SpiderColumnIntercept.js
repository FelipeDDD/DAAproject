import { SWAMP_PLAYER_FOOT_RADIUS } from './mobConfig.js';
import { traceSpiderGround } from './GiantSpiderAttacks.js';

const config = {
  sampleMs: 100, watchMs: 3000, minArc: 3.2, detectRadius: 146, releaseRadius: 176,
  coverMs: 450, minGap: 54, stalledMs: 350, planMs: 5500, aimRefreshMs: 350,
};
export const SPIDER_INTERCEPT_COOLDOWN_MS = 2500;
// Tiled collision polygons for the two columns in the Ruins arena.
const columnIds = new Set([8, 11]);
const tau = 2 * Math.PI;
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const angleAt = (point, column) => Math.atan2(point.y - column.y, point.x - column.x);
const onRing = (column, angle, radius) => ({ x: column.x + Math.cos(angle) * radius, y: column.y + Math.sin(angle) * radius });

export function ruinsColumnCenters(source) {
  return source?.layers.find(layer => layer.name === 'Collision' && layer.type === 'objectgroup')?.objects
    .filter(object => columnIds.has(object.id) && object.polygon).map(({ x, y, polygon }) => {
      const middle = axis => (Math.min(...polygon.map(p => p[axis])) + Math.max(...polygon.map(p => p[axis]))) / 2;
      return { x: x + middle('x'), y: y + middle('y') };
    }) ?? [];
}

export class SpiderColumnIntercept {
  constructor(fighter, columns, { cooldownMs = SPIDER_INTERCEPT_COOLDOWN_MS, onAttempt } = {}) {
    Object.assign(this, { fighter, columns, cooldownMs, onAttempt });
    this.retryAt = 0;
  }

  reset() {
    this.finish();
    this.sample = null;
  }

  observe(player) {
    const { fighter, columns } = this;
    const { clock, spider, bout } = fighter;
    // The column collision already excludes its interior. A circular inner
    // bound would discard valid steps along the shorter sides of the polygon.
    const previous = this.sample;
    // Keep an established orbit through the wider corners of a WASD route.
    const column = columns.find(point => distance(point, player) <=
      (point === previous?.column ? config.releaseRadius : config.detectRadius));
    const gap = distance(spider.point, player);
    if (this.plan?.phase === 'jump' && spider.attack !== this.plan.jump) this.finish();
    if (!column) {
      this.loseOrbit();
      return;
    }
    const angle = angleAt(player, column);
    if (previous?.column !== column) {
      this.loseOrbit();
      this.sample = { column, angle, clock, started: clock, gap, arc: 0, cover: 0, quiet: 0, direction: 0 };
      return;
    }
    const dt = clock - previous.clock;
    if (dt < config.sampleMs) return;
    const turn = (angle - previous.angle + 3 * Math.PI) % tau - Math.PI;
    previous.angle = angle;
    previous.clock = clock;
    // Measure arc travel instead of assuming full walking speed while slowed.
    if (Math.abs(turn) * distance(column, player) < 1.8 || Math.abs(turn) > .65) {
      previous.quiet += dt;
      if (previous.quiet >= config.stalledMs) this.loseOrbit();
      return;
    }
    const direction = Math.sign(turn);
    if (previous.direction && direction !== previous.direction) {
      this.loseOrbit();
      this.sample = { ...previous, started: clock, gap, arc: 0, cover: 0, quiet: 0, direction };
      return;
    }
    previous.quiet = 0;
    previous.direction = direction;
    previous.arc += Math.abs(turn);
    if (!bout.clearLine(spider.point, player)) previous.cover += dt;
    if (this.plan && this.plan.phase !== 'jump' && clock >= this.plan.until) {
      this.finish();
      return;
    }
    const stalled = previous.cover >= config.coverMs || (gap >= config.minGap && previous.gap - gap <= 26);
    if (this.plan || clock < this.retryAt || clock - previous.started < config.watchMs || previous.arc < config.minArc || !stalled) return;
    this.plan = { until: clock + config.planMs, phase: 'web', refreshAt: clock };
    this.onAttempt?.();
  }

  loseOrbit() {
    this.sample = null;
    // Once a jump has committed, keep its lock and time the next attempt from landing/recovery.
    if (this.plan?.phase !== 'jump') this.finish();
  }

  finish() {
    if (!this.plan) return;
    if (this.fighter.spider.attack?.orbitWeb && this.fighter.spider.attack.phase === 'windup') {
      this.fighter.spider.attack = null;
    }
    this.plan = null;
    this.retryAt = this.fighter.clock + this.cooldownMs;
  }

  ahead(player, lead) {
    const { column, direction } = this.sample;
    return onRing(column, angleAt(player, column) + lead * direction, distance(player, column));
  }

  clear(from, to, radius) { return !traceSpiderGround(this.fighter.bout, from, to, radius).blocked; }

  webTarget(from, player) {
    const { spider } = this.fighter;
    let fallback;
    for (const lead of [1.32, 1.10, 1.62, .88]) {
      const target = this.ahead(player, lead);
      if (distance(player, target) >= 70 && this.clear(target, target, SWAMP_PLAYER_FOOT_RADIUS) &&
          !spider.traps.some(trap => distance(trap, target) < trap.radius * .8) && spider.planFloorWeb(from, target)) {
        if (!this.lastWeb || distance(this.lastWeb, target) >= 32) return target;
        fallback ??= target;
      }
    }
    return fallback;
  }

  firingPoint(player) {
    const { spider } = this.fighter;
    const { column } = this.sample;
    const radius = Math.max(87, distance(player, column) + 10);
    const candidates = Array.from({ length: 12 }, (_, i) => onRing(column, i * tau / 12, radius));
    const footRadius = spider.config.footRadius;
    return candidates.filter(point => this.clear(point, point, footRadius) && this.webTarget(point, player))
      .map(point => ({ point, cost: distance(point, spider.point) + (this.clear(spider.point, point, footRadius) ? 0 : 95) }))
      .sort((a, b) => a.cost - b.cost)[0]?.point;
  }

  act(player, dt) {
    if (!this.plan) return false;
    const { fighter, plan } = this;
    const { spider, clock, cooldowns } = fighter;
    if (plan.phase === 'jump') {
      if (spider.attack !== plan.jump) this.finish();
      return false;
    }
    if (plan.phase === 'web') {
      const target = this.webTarget(spider.point, player);
      if (target && clock >= (cooldowns.web ?? 0) && fighter.start('web', player)) {
        const { attack } = spider;
        attack.aimWeb = null;
        attack.webFloor = target;
        attack.orbitWeb = true;
        this.lastWeb = target;
        plan.phase = 'cutoff';
        plan.stand = null;
        return true;
      }
      if (clock >= plan.refreshAt && (!plan.stand || distance(spider.point, plan.stand) < 6)) {
        plan.stand = this.firingPoint(player);
        plan.refreshAt = clock + config.aimRefreshMs;
      }
      if (!plan.stand) return true;
      fighter.chase(player, dt, plan.stand);
      return true;
    }
    const radius = spider.config.footRadius;
    let exit;
    for (const lead of [1.55, 1.15, .89]) {
      const ahead = this.ahead(player, lead);
      if (!this.clear(ahead, ahead, radius)) continue;
      const landing = fighter.landing(player, ahead);
      const gap = distance(spider.point, ahead);
      if (landing && gap >= 65 && distance(landing, player) >= 65 && clock >= (cooldowns.jump ?? 0) &&
          fighter.start('jump', player)) {
        spider.attack.aimJump = null;
        spider.attack.landingOffsetX = 0;
        spider.lockLanding(spider.attack, ahead);
        plan.phase = 'jump';
        plan.jump = spider.attack;
        return true;
      }
      exit ??= ahead;
    }
    // Take a route towards a fixed far exit while looking for an earlier jump.
    plan.stand ??= exit;
    if (!plan.stand || distance(spider.point, plan.stand) < 6) { this.finish(); return false; }
    fighter.chase(player, dt, plan.stand);
    return true;
  }
}
