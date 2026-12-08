import { CombatEnemy } from '../vfx/lab/combatEnemy.js';
import { boxCenter, clamp, playerBox, playerFeetBox, toward } from '../vfx/lab/combatGeometry.js';
import { traceSpiderGround, spiderBiteDirection, spiderLanding } from './GiantSpiderAttacks.js';
import { STEPHEN } from './lichStephen.js';
import { SWAMP_PLAYER_FOOT_RADIUS, SWAMP_ROUTING } from './mobConfig.js';
import { createMobRoutes } from './mobRoutes.js';
import { SpiderColumnIntercept } from './SpiderColumnIntercept.js';

export const SPIDER_AI = {
  hp: 140, speed: 160, openingMs: 270, decisionMs: 125, comboRecoveryMs: 380,
  biteRange: 66, biteAlign: 40, biteAlignMs: 230, biteAdvance: 28,
  biteSetupRange: 85, biteOffset: 46, jumpBiteOffset: 40, chaseLeadMs: 105, bodyGap: 36,
  turnDistance: 14, turnCooldownMs: 160, blockedFlankRange: 35,
  jumpMin: 70, jumpMax: 310, jumpLeadMs: 570, webMin: 96, barrageMin: 125,
  spreadLimit: 315, barrageJumpChance: .9, webJumpChance: .55,
  cooldowns: { bite: 1040, jump: 2400, web: 2300, 'web-jump': 4600, barrage: 7200 },
  weights: { jump: 4, web: 3, 'web-jump': 3, barrage: 2 },
};

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const trace = (actor, from, to, radius) => traceSpiderGround(actor.bout, from, to, radius);
const withinArena = (point, margin) => {
  const { left, right, top, bottom } = STEPHEN.arena;
  return { x: clamp(point.x, left + margin, right - margin), y: clamp(point.y, top + margin, bottom - margin) };
};
const spiderSpec = {
  maxHp: SPIDER_AI.hp, size: 1, footRadius: 19, sweepsGroundObstacles: true,
  box: ({ x, y, lift }) => ({ x: x - 36, y: y - 45 - lift, width: 72, height: 45 }),
  update: (actor, player, movementDt, dt) => actor.step(player, movementDt, dt),
};

export class GiantSpiderAI extends CombatEnemy {
  enabled = true;
  clock = 0;
  availableAt = SPIDER_AI.openingMs;
  cooldowns = {};
  turnTravel = 0;
  turnAt = 0;

  constructor(spider, { hp = SPIDER_AI.hp, canStartAttack, limitDamage, columns, onColumnIntercept } = {}) {
    super(spider.bout, 'giant-spider', -5, spider.point, { ...spiderSpec, maxHp: hp });
    this.spider = spider;
    this.speed = SPIDER_AI.speed;
    this.canStartAttack = canStartAttack;
    this.adjustIncomingDamage = (damage, context) => this.spider.deathFromAbove?.airborne
      ? 0 : (limitDamage?.(damage, context) ?? damage);
    if (columns?.length) this.columnIntercept = new SpiderColumnIntercept(this, columns, { onAttempt: onColumnIntercept });
  }

  stop() {
    super.stop();
    this.columnIntercept?.reset();
    this.spider.destroy();
  }

  clearFollowUp() {
    this.followUp = null;
    this.jumpForBite = null;
  }

  webNear(player, margin = 0) {
    return this.spider.traps.some(area => Math.hypot(player.x - area.x,
      (player.y - area.y) / area.squash) <= area.radius + margin && this.bout.clearLine(area, player));
  }

  predict(player, ms) {
    const { x = 0, y = 0 } = player.body?.velocity ?? {};
    const target = withinArena({ x: player.x + x * ms / 1000, y: player.y + y * ms / 1000 }, SWAMP_PLAYER_FOOT_RADIUS);
    return trace(this, player, target, SWAMP_PLAYER_FOOT_RADIUS).point;
  }

  landing(player, aimPoint = player, offset = 0) {
    const { point, config, jumpTerrain } = this.spider;
    const aim = boxCenter(playerFeetBox(aimPoint));
    aim.x += offset;
    const land = spiderLanding(this.bout, point, aim, config, jumpTerrain);
    return land && distance(point, land) >= 26 && distance(land, aim) < 40 &&
      !trace(this, land, player, .01).blocked ? land : null;
  }

  biteOffset(player) {
    if (!this.webNear(player, 8)) return 0;
    const side = Math.sign(this.spider.point.x - player.x) || -this.spider.facing;
    const offset = side * SPIDER_AI.jumpBiteOffset;
    if (this.landing(player, player, offset)) return offset;
    return this.landing(player, player, -offset) ? -offset : 0;
  }

  start(kind, player, biteMove) {
    if (this.canStartAttack && !this.canStartAttack(kind)) return false;
    if (!this.spider.begin(kind, player)) return false;
    const { attack } = this.spider;
    this.cooldowns[kind] = this.clock + SPIDER_AI.cooldowns[kind];
    this.followUp = kind === 'barrage' ? 'barrage-jump' : null;
    if (kind === 'bite') attack.biteMove = biteMove;
    if (kind === 'jump') {
      if (this.webNear(player, 8)) {
        // Keep the longer escape window when Felipe is slowed by a trap.
        attack.comboJump = true;
        attack.landingOffsetX = this.biteOffset(player);
        this.spider.lockLanding(attack, player);
      } else {
        attack.aimJump = p => this.jumpAim(p) ?? p;
      }
    }
    if (kind === 'web' || kind === 'web-jump') attack.aimWeb = p => {
      const { speed } = this.spider.config.web;
      const lead = Math.min(650, distance(attack.from, p) / speed * 1000);
      const aim = this.predict(p, lead);
      return { x: aim.x, y: aim.y + boxCenter(playerBox(p)).y - p.y };
    };
    if (kind === 'web-jump') {
      attack.followWeb = p => this.enabled && this.webNear(p, 5) && !!this.landing(p, p, this.biteOffset(p));
      attack.landingOffset = p => this.biteOffset(p);
    }
    this.jumpForBite = kind === 'web-jump' || kind === 'jump';
    this.availableAt = this.clock + SPIDER_AI.decisionMs;
    return true;
  }

  jumpAim(player) {
    const lead = this.predict(player, SPIDER_AI.jumpLeadMs);
    if (this.landing(player, lead)) return lead;
    return this.landing(player) ? player : null;
  }

  planBite(player) {
    const { point, config: { bite, footRadius } } = this.spider;
    const cfg = SPIDER_AI;
    const feet = boxCenter(playerFeetBox(player));
    const dir = spiderBiteDirection(point, feet, bite);
    if (!dir || distance(point, feet) > cfg.biteRange || trace(this, point, player, .01).blocked) return null;
    const predicted = this.predict(player, bite.windup + bite.active / 2);
    const future = boxCenter(playerFeetBox(predicted));
    const align = trace(this, point, {
      x: point.x, y: point.y + clamp(future.y - point.y, -cfg.biteAlign, cfg.biteAlign),
    }, footRadius).point;
    const step = clamp(dir * (future.x - point.x) - cfg.bodyGap, 0, cfg.biteAdvance);
    const advance = trace(this, align, { x: align.x + dir * step, y: align.y }, footRadius).point;
    if (Math.abs(future.y - align.y) > bite.width + 5 ||
        dir * (future.x - align.x) < 9 || dir * (future.x - advance.x) > bite.reach + 11 ||
        trace(this, advance, future, .01).blocked) return null;
    return { align, advance, alignMs: cfg.biteAlignMs };
  }

  step(player, movementDt, dt) {
    this.clock += dt;
    this.moving = false;
    if (this.spider.deathFromAbove) {
      this.spider.update(dt, player);
      this.syncBody();
      return;
    }
    const before = this.spider.attack;
    const jumped = this.spider.impact;
    if (this.enabled) this.columnIntercept?.observe(player);
    this.spider.update(dt, player);
    if (!this.enabled || !this.bout.playerHp) {
      this.syncBody();
      return;
    }
    if (this.jumpForBite && this.spider.impact !== jumped && !before?.retreating) {
      this.followUp = 'jump-bite';
      this.jumpForBite = null;
    }
    if (!this.spider.busy) {
      if (before) {
        this.turnTravel = 0;
        this.turnAt = this.clock + SPIDER_AI.turnCooldownMs;
        this.availableAt = this.clock + (before.comboBite ? SPIDER_AI.comboRecoveryMs : SPIDER_AI.decisionMs);
      }
      this.decide(player, movementDt);
    }
    this.syncBody();
  }

  syncBody() {
    Object.assign(this.enemy, this.spider.point, { lift: this.spider.lift });
  }

  decide(player, dt) {
    if (this.columnIntercept?.act(player, dt)) return;
    const { point } = this.spider, cfg = SPIDER_AI;
    const gap = distance(point, player);
    const visible = !trace(this, point, player, .01).blocked;
    const close = gap < cfg.biteSetupRange && visible;
    if (!close) this.flankSide = null;
    const flank = close ? this.flankGoal(player, this.spider.config.footRadius) : null;
    const boxedIn = close && (!flank || this.flankBlocked);
    if (this.followUp === 'barrage-jump') {
      this.followUp = null;
      if (gap <= cfg.jumpMax && (this.webNear(player, 52) || gap >= cfg.jumpMin) && this.jumpAim(player) &&
          this.bout.aiRandom() < cfg.barrageJumpChance && this.start('jump', player)) return;
    }
    if (this.followUp === 'jump-bite') {
      this.followUp = null;
      const bite = this.planBite(player);
      if (bite && this.start('bite', player, bite)) {
        this.spider.attack.comboBite = true;
        return;
      }
      this.availableAt = this.clock + cfg.comboRecoveryMs;
    }
    if (this.clock >= this.availableAt) {
      const ready = kind => this.clock >= (this.cooldowns[kind] ?? 0);
      const bite = ready('bite') && this.planBite(player);
      if (bite && this.start('bite', player, bite)) return;
      const canJump = gap >= (boxedIn ? cfg.blockedFlankRange : cfg.jumpMin) &&
        gap <= cfg.jumpMax && this.jumpAim(player);
      const fleeing = canJump && distance(point, canJump) >= gap + 23;
      if (fleeing && ready('jump') && this.start('jump', player)) return;
      const canWeb = visible && gap >= (boxedIn ? cfg.blockedFlankRange : cfg.webMin) && gap <= cfg.spreadLimit;
      const choices = [
        ['jump', canJump],
        ['web', canWeb],
        ['web-jump', canWeb && canJump && !this.webNear(player) && this.bout.aiRandom() < cfg.webJumpChance],
        ['barrage', canWeb && gap >= cfg.barrageMin && this.spider.traps.length < 6],
      ].filter(([kind, possible]) => possible && ready(kind));
      let roll = this.bout.aiRandom() * choices.reduce((sum, [kind]) => sum + cfg.weights[kind], 0);
      for (const [kind] of choices) {
        roll -= cfg.weights[kind];
        if (roll < 0 && this.start(kind, player)) return;
      }
      this.availableAt = this.clock + cfg.decisionMs;
    }
    this.chase(player, dt, flank);
  }

  chase(player, dt, flank) {
    const { point, config: { footRadius } } = this.spider;
    const goal = flank ?? withinArena(player, footRadius);
    this.flankBlocked = false;
    const canReach = (a,b) => !trace(this,a,b,footRadius).blocked;
    if (!canReach(point, goal)) {
      const [wall, ice] = [this.bout.raisedObstacle, this.bout.icePillar];
      if (!this.findRoute || wall !== this.wall || ice !== this.ice) {
        this.findRoute = createMobRoutes({ clear: p => canReach(p,p), canReach,
          sees: (a,b) => !trace(this,a,b,.01).blocked }, STEPHEN.arena, { ...SWAMP_ROUTING, cellSize: 16 });
        this.wall = wall;
        this.ice = ice;
        this.waypoints = null;
        this.routeAt = 0;
      }
      while (this.waypoints?.length > 1 && canReach(point, this.waypoints[1])) this.waypoints.shift();
      if (this.clock >= this.routeAt &&
          (!this.waypoints?.length || distance(this.routeGoal, goal) >= 18 ||
           distance(point, this.waypoints[0]) < 2 || !canReach(point, this.waypoints[0]))) {
        this.waypoints = this.findRoute(point, goal);
        this.routeGoal = goal;
        this.routeAt = this.clock + 420;
      }
      if (!this.waypoints?.length || !canReach(point, this.waypoints[0])) {
        this.flankBlocked = Boolean(flank);
        return;
      }
    } else this.waypoints = null;
    const next = toward(point, this.waypoints?.[0] ?? goal, this.speed * dt / 1000);
    if (distance(next, point) < .01 ||
        distance(next, player) < SPIDER_AI.bodyGap && distance(next, player) < distance(point, player)) return;
    this.moving = true;
    this.faceMovement(next.x - point.x);
    this.spider.point = next;
  }

  faceMovement(dx) {
    this.turnTravel = dx * this.spider.facing < 0 ? this.turnTravel + Math.abs(dx) : 0;
    if (this.turnTravel < SPIDER_AI.turnDistance || this.clock < this.turnAt) return;
    this.spider.facing = Math.sign(dx);
    this.turnTravel = 0;
    this.turnAt = this.clock + SPIDER_AI.turnCooldownMs;
  }

  flankGoal(player, radius) {
    const { point } = this.spider;
    const { bodyGap, biteOffset, chaseLeadMs, turnDistance } = SPIDER_AI;
    const aim = this.predict(player, chaseLeadMs);
    const preferred = this.flankSide ?? (Math.abs(point.x - player.x) >= turnDistance ?
      Math.sign(point.x - player.x) : -this.spider.facing);
    let detour;
    for (const side of [preferred, -preferred]) {
      const goal = withinArena({ x: player.x + side * biteOffset, y: aim.y }, radius);
      if (side * (goal.x - player.x) < bodyGap || trace(this, goal, goal, radius).blocked ||
          trace(this, goal, player, .01).blocked) continue;
      let step = goal;
      if (side * (point.x - player.x) < bodyGap) {
        // Clear Felipe's feet before crossing to the selected side.
        step = { x: goal.x, y: point.y };
        if (Math.abs(point.y - player.y) < bodyGap) {
          const vertical = point.y >= player.y ? 1 : -1;
          const clearance = dir => withinArena({ x: point.x, y: player.y + dir * (bodyGap + 4) }, radius);
          const near = clearance(vertical);
          step = Math.abs(near.y - player.y) >= bodyGap && !trace(this, point, near, radius).blocked
            ? near : clearance(-vertical);
        }
      }
      if (!trace(this, point, step, radius).blocked) {
        this.flankSide = side;
        return step;
      }
      detour ??= { goal, side };
    }
    this.flankSide = detour?.side;
    return detour?.goal;
  }
}
