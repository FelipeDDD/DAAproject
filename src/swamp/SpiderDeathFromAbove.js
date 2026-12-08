import { PLAYER_SPEED } from '../game/settings.js';
import { AREAS } from '../vfx/lab/combatAreas.js';
import { boxCenter, circleTouchesBox, clamp, playerBox, playerFeetBox } from '../vfx/lab/combatGeometry.js';
import { STEPHEN } from './lichStephen.js';
import { SWAMP_PLAYER_FOOT_RADIUS } from './mobConfig.js';
import { traceSpiderGround } from './GiantSpiderAttacks.js';

export const SPIDER_DEATH_FROM_ABOVE = {
  windup: 600, rise: 540, rain: 2750, track: 800, locked: 720, fall: 480, recovery: 570,
  radius: 50, damage: 30,
  web: { first: 120, interval: 380, warning: 560, fall: 310, radius: 32, lifetime: 2000, spacing: 67, lead: 320 },
};

// For the future Phase 5 integration. The standalone DEV attack has no dialogue.
export const SPIDER_DEATH_FROM_ABOVE_LINES = {
  airborne: 'WAIT... WHERE DID THE SPIDER GO?!',
  landed: 'OH! THERE SHE IS!',
};

const webAngles = [.76, -1.12, 1.77, -.63, 1.27, -1.86];
const directions = Array.from({ length: 12 }, (_, i) => i * Math.PI / 6);
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const offset = (p, angle, reach) => ({ x: p.x + Math.cos(angle) * reach, y: p.y + Math.sin(angle) * reach });
const within = (p, margin) => ({ x: clamp(p.x, STEPHEN.arena.left + margin, STEPHEN.arena.right - margin),
  y: clamp(p.y, STEPHEN.arena.top + margin, STEPHEN.arena.bottom - margin) });

export function startDeathFromAbove(spider, player, heightFromCamera, config = SPIDER_DEATH_FROM_ABOVE) {
  if (spider.busy || spider.bout.suspended || !spider.bout.playerHp ||
      traceSpiderGround(spider.bout, spider.point, spider.point, spider.config.footRadius).blocked) return false;
  spider.faceTarget(player);
  spider.deathFromAbove = new DeathFromAbove(spider, heightFromCamera, config);
  return true;
}

class DeathFromAbove {
  phase = 'windup';
  age = 0;
  drops = [];
  nextDrop = 0;

  constructor(spider, heightFromCamera, config) {
    Object.assign(this, { spider, heightFromCamera, config });
    this.origin = { ...spider.point };
  }

  get airborne() { return this.phase !== 'windup' && this.phase !== 'recovery'; }
  get visible() { return !['rain', 'track', 'locked'].includes(this.phase); }
  get frame() { return this.phase === 'windup' ? 3 : this.phase === 'recovery' ? 5 : 4; }
  get duration() { return this.phase === 'locked' ? this.lockedMs : this.config[this.phase]; }
  get progress() { return clamp(this.age / this.duration, 0, 1); }

  enter(phase) {
    this.age = Math.max(0, this.age - this.duration);
    this.phase = phase;
  }

  clear(from, to, radius) { return !traceSpiderGround(this.spider.bout, from, to, radius).blocked; }

  landingNear(aim, observer) {
    const pad = this.spider.config.footRadius + 2;
    const nearest = within(aim, pad);
    for (const point of [nearest, ...[12, 24, 37, 52].flatMap(reach => directions.map(angle => offset(nearest, angle, reach)))]) {
      if (this.clear(point, point, pad) && (!observer || this.clear(observer, point, .01))) return point;
    }
    return null;
  }

  follow(player, dt) {
    const aim = boxCenter(playerFeetBox(player));
    this.shadow ??= this.landingNear(aim, player) ?? this.origin;
    const target = { x: this.shadow.x + (aim.x - this.shadow.x) * Math.min(1, dt / 55),
      y: this.shadow.y + (aim.y - this.shadow.y) * Math.min(1, dt / 55) };
    this.shadow = this.landingNear(target, player) ?? this.shadow;
  }

  lock(player) {
    this.landing = this.shadow;
    const { spider: { bout, traps }, config } = this;
    const nearWeb = traps.some(area => distance(area, player) <= area.radius + config.radius + 16);
    const speed = Math.min(bout.speedFactor, nearWeb ? AREAS['spider-web'].speed : 1);
    // At low speed, keep the target fixed long enough to walk beyond the rim.
    const escapeMs = (config.radius + 14) * 1000 / (PLAYER_SPEED * speed) + 150;
    this.lockedMs = Math.max(config.locked, escapeMs - config.fall);
    this.enter('locked');
  }

  startDrop(player, index) {
    const { spider, config: { web } } = this;
    const velocity = player.body?.velocity ?? { x: 0, y: 0 };
    const moving = Math.hypot(velocity.x, velocity.y) > 5;
    const heading = moving ? Math.atan2(velocity.y, velocity.x) : index * Math.PI / 3;
    const lead = index % 2 ? web.lead / 1000 : 0;
    const predicted = traceSpiderGround(spider.bout, player,
      { x: player.x + velocity.x * lead, y: player.y + velocity.y * lead }, SWAMP_PLAYER_FOOT_RADIUS).point;
    const occupied = [...spider.traps, ...this.drops.map(drop => drop.target)];
    for (const turn of [0, .48, -.48, .98, -.98, Math.PI]) for (const reach of [76, 110, 142]) {
      const target = within(offset(predicted, heading + webAngles[index] + turn, reach), web.radius);
      if (distance(player, target) < web.radius + 12 || !this.clear(target, target, 8) ||
          !this.clear(player, target, .01) || occupied.some(point => distance(point, target) < web.spacing)) continue;
      this.drops.push({ target, age: 0, height: this.heightFromCamera(target) });
      return;
    }
  }

  update(dt, player) {
    const { spider, config } = this;
    this.age += dt;
    switch (this.phase) {
      case 'windup':
        if (this.age >= config.windup) {
          this.height = this.heightFromCamera(this.origin);
          this.enter('rise');
        }
        break;
      case 'rise':
        spider.lift = this.height * this.progress ** 1.85;
        if (this.age >= config.rise) this.enter('rain');
        break;
      case 'rain':
        for (const drop of this.drops) {
          drop.age += dt;
          if (drop.age >= config.web.warning && this.clear(drop.target, drop.target, 8)) {
            spider.bout.addArea('spider-web', spider.rainWebSource, drop.target,
              { radius: config.web.radius, lifetime: config.web.lifetime });
          }
        }
        this.drops = this.drops.filter(drop => drop.age < config.web.warning);
        if (this.nextDrop < webAngles.length && this.age >= config.web.first + this.nextDrop * config.web.interval) {
          this.startDrop(player, this.nextDrop++);
        }
        if (this.age >= config.rain && !this.drops.length) {
          this.enter('track');
          this.follow(player, dt);
        }
        break;
      case 'track':
        this.follow(player, dt);
        if (this.age >= config.track) this.lock(player);
        break;
      case 'locked':
        if (this.age >= this.lockedMs) {
          this.dropPoint = this.clear(this.landing, this.landing, spider.config.footRadius)
            ? this.landing : this.landingNear(this.origin) ?? this.origin;
          this.height = this.heightFromCamera(this.dropPoint);
          spider.point = this.dropPoint;
          spider.lift = this.height;
          this.enter('fall');
        }
        break;
      case 'fall':
        spider.lift = this.height * (1 - this.progress ** 2.15);
        if (this.age < config.fall) break;
        this.impact(player);
        this.enter('recovery');
        break;
      case 'recovery':
        if (this.age >= config.recovery) spider.deathFromAbove = null;
        break;
    }
  }

  impact(player) {
    const { spider, config, dropPoint } = this;
    const valid = this.clear(dropPoint, dropPoint, spider.config.footRadius);
    spider.point = valid ? dropPoint : this.landingNear(this.origin) ?? this.origin;
    spider.lift = 0;
    spider.impact = { ...spider.point, aerial: true };
    if (valid && dropPoint === this.landing && circleTouchesBox(dropPoint, config.radius, playerFeetBox(player)) &&
        this.clear(dropPoint, player, .01)) spider.bout.hurt(config.damage, boxCenter(playerBox(player)));
  }
}
